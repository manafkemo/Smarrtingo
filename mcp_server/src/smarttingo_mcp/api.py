from __future__ import annotations

import json
import logging
import re
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI, Header, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from mcp.server.transport_security import TransportSecuritySettings
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .better_auth import BetterAuthBridge
from .config import Settings
from .mcp_app import InternalSlugSigner, create_mcp_server
from .security import SlidingWindowRateLimiter, redact_sensitive_text
from .models import (
    AuthConfigModel,
    AuthResponseModel,
    BetterAuthExchangeRequest,
    BetterAuthWebhookPayload,
    GuestProvisionRequest,
    HabitCategoryModel,
    HabitModel,
    LoginRequest,
    McpClientConfigBundle,
    ProductivitySummaryModel,
    RegisterRequest,
    RotateMcpRequest,
    TaskCategoryModel,
    TaskModel,
    UpdateProfileRequest,
    UserProfileModel,
    UserSnapshotModel,
)
from .repository import (
    DuplicateEmailError,
    NotFoundError,
    SmarttingoRepository,
    SqliteSmarttingoRepository,
)

_PER_USER_MCP_RE = re.compile(r"^/u/([^/]+)/mcp$")
_AUTH_RATE_PREFIXES = (
    "/api/auth/",
    "/api/users/guest",
    "/api/users/me/mcp/rotate",
)


class _BodyTooLargeError(Exception):
    pass


class SecurityGuardMiddleware:
    """Enforces rate limiting, request body caps, and security response headers across REST & MCP."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        settings: Settings,
        limiter: SlidingWindowRateLimiter,
    ) -> None:
        self._app = app
        self._settings = settings
        self._limiter = limiter

    @staticmethod
    def _client_ip(scope: Scope) -> str:
        client = scope.get("client")
        if isinstance(client, tuple) and client:
            return str(client[0])
        return "unknown"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        path = scope.get("path", "")
        client_ip = self._client_ip(scope)

        # 1. Sliding-window rate limiting
        if any(path.startswith(p) for p in _AUTH_RATE_PREFIXES):
            bucket = f"auth:{client_ip}"
            allowed, retry_after = self._limiter.check(
                bucket,
                limit=self._settings.auth_rate_limit,
                window_seconds=self._settings.rate_limit_window_seconds,
            )
            if not allowed:
                resp = JSONResponse(
                    {"detail": "Too many authentication requests. Please retry later."},
                    status_code=429,
                    headers={"Retry-After": str(retry_after)},
                )
                await resp(scope, receive, send)
                return
        elif path == "/mcp" or _PER_USER_MCP_RE.match(path):
            bucket = f"mcp:{client_ip}"
            allowed, retry_after = self._limiter.check(
                bucket,
                limit=self._settings.mcp_rate_limit,
                window_seconds=self._settings.rate_limit_window_seconds,
            )
            if not allowed:
                resp = JSONResponse(
                    {"detail": "MCP rate limit exceeded. Please slow down."},
                    status_code=429,
                    headers={"Retry-After": str(retry_after)},
                )
                await resp(scope, receive, send)
                return

        # 2. Declared Content-Length check
        max_bytes = self._settings.max_request_bytes
        for hk, hv in scope.get("headers", []):
            if hk.lower() == b"content-length":
                try:
                    if int(hv.decode("latin-1")) > max_bytes:
                        resp = JSONResponse(
                            {"detail": f"Request payload exceeds {max_bytes} byte limit."},
                            status_code=413,
                        )
                        await resp(scope, receive, send)
                        return
                except ValueError:
                    pass

        # 3. Streamed body size guard
        total_bytes = 0

        async def bounded_receive() -> Message:
            nonlocal total_bytes
            msg = await receive()
            if msg.get("type") == "http.request":
                body_chunk = msg.get("body", b"")
                total_bytes += len(body_chunk)
                if total_bytes > max_bytes:
                    raise _BodyTooLargeError()
            return msg

        sensitive_path = (
            path.startswith("/api/") or path == "/mcp" or _PER_USER_MCP_RE.match(path) is not None
        )

        async def secure_send(msg: Message) -> None:
            if msg.get("type") == "http.response.start":
                hdrs = list(msg.get("headers", []))
                hdrs.extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (b"x-frame-options", b"DENY"),
                        (b"referrer-policy", b"no-referrer"),
                    ]
                )
                if sensitive_path:
                    hdrs.append((b"cache-control", b"no-store"))
                msg = {**msg, "headers": hdrs}
            await send(msg)

        try:
            await self._app(scope, bounded_receive, secure_send)
        except _BodyTooLargeError:
            resp = JSONResponse(
                {"detail": f"Request payload exceeds {max_bytes} byte limit."},
                status_code=413,
            )
            await resp(scope, receive, secure_send)


def build_mcp_bundle(
    *,
    base_url: str,
    user: UserProfileModel,
    raw_token: str | None = None,
) -> McpClientConfigBundle:
    base = base_url.rstrip("/")
    per_user_url = f"{base}/u/{user.mcpSlug}/mcp"
    bearer_url = f"{base}/mcp"
    token_placeholder = raw_token or f"{user.mcpTokenPrefix}<your_saved_token>"

    return McpClientConfigBundle(
        mcpUrl=per_user_url,
        bearerMcpUrl=bearer_url,
        tokenPrefix=user.mcpTokenPrefix,
        token=raw_token,
        claudeDesktopConfig={
            "mcpServers": {
                "smarttingo": {
                    "url": per_user_url,
                }
            }
        },
        cursorConfig={
            "mcpServers": {
                "smarttingo": {
                    "url": bearer_url,
                    "headers": {
                        "Authorization": f"Bearer {token_placeholder}",
                    },
                }
            }
        },
        genericHttpConfig={
            "transport": "streamable-http",
            "url": per_user_url,
            "bearerEndpoint": bearer_url,
            "headers": {
                "Authorization": f"Bearer {token_placeholder}",
            },
        },
    )


class PerUserMcpMiddleware:
    """Routes `/u/{mcp_slug}/mcp` to `/mcp` with isolated per-user credentials."""

    def __init__(
        self,
        app: ASGIApp,
        repo: SmarttingoRepository,
        slug_signer: InternalSlugSigner,
    ) -> None:
        self._app = app
        self._repo = repo
        self._slug_signer = slug_signer

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return

        path = scope.get("path", "")
        match = _PER_USER_MCP_RE.match(path)
        if not match:
            await self._app(scope, receive, send)
            return

        mcp_slug = match.group(1)
        user = self._repo.resolve_mcp_slug(mcp_slug)
        if user is None:
            resp = JSONResponse(
                {"detail": "Unknown or revoked per-user MCP endpoint."},
                status_code=404,
            )
            await resp(scope, receive, send)
            return

        headers = list(scope.get("headers", []))
        auth_value: str | None = None
        filtered_headers: list[tuple[bytes, bytes]] = []
        for k, v in headers:
            if k.lower() == b"authorization":
                auth_value = v.decode("latin-1")
            else:
                filtered_headers.append((k, v))

        if auth_value is not None:
            if not auth_value.lower().startswith("bearer "):
                resp = JSONResponse({"detail": "Invalid Authorization header."}, status_code=401)
                await resp(scope, receive, send)
                return
            supplied_token = auth_value[7:].strip()
            token_user = self._repo.resolve_mcp_token(supplied_token)
            if token_user is None or token_user.id != user.id:
                resp = JSONResponse(
                    {"detail": "Bearer token does not match this MCP endpoint."},
                    status_code=401,
                )
                await resp(scope, receive, send)
                return

        internal_token = self._slug_signer.sign(user.id)
        filtered_headers.append((b"authorization", f"Bearer {internal_token}".encode("utf-8")))

        updated_scope = dict(scope)
        updated_scope["path"] = "/mcp"
        updated_scope["raw_path"] = b"/mcp"
        updated_scope["headers"] = filtered_headers
        await self._app(updated_scope, receive, send)


def create_app(
    settings: Settings | None = None,
    repo: SmarttingoRepository | None = None,
    better_auth_bridge: BetterAuthBridge | None = None,
) -> FastAPI:
    cfg = settings or Settings.from_env()
    repository: SmarttingoRepository = repo or SqliteSmarttingoRepository(cfg.db_path)
    slug_signer = InternalSlugSigner()
    ba_bridge = better_auth_bridge or BetterAuthBridge(
        better_auth_url=cfg.better_auth_url,
        audience=cfg.better_auth_audience,
        webhook_secret=cfg.better_auth_webhook_secret,
    )

    mcp_server = create_mcp_server(
        repository,
        public_base_url=cfg.public_base_url,
        slug_signer=slug_signer,
        enable_auth=True,
    )

    disable_dns_rebinding = "*" in cfg.allowed_hosts
    transport_security = TransportSecuritySettings(
        enable_dns_rebinding_protection=not disable_dns_rebinding,
        allowed_hosts=[] if disable_dns_rebinding else cfg.allowed_hosts,
        allowed_origins=[] if disable_dns_rebinding else cfg.cors_origins,
    )

    mcp_starlette_app = mcp_server.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=cfg.stateless_http,
        transport_security=transport_security,
        host=cfg.host,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        async with mcp_server.session_manager.run():
            yield

    app = FastAPI(
        title="Smarttingo MCP & Sync API",
        version="1.0.0",
        description="Multi-tenant Model Context Protocol (MCP) server and workspace sync API for Smarttingo.",
        lifespan=lifespan,
    )

    effective_cors = (
        [o for o in cfg.cors_origins if o != "*"]
        if cfg.enforce_https_remote
        else cfg.cors_origins
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=effective_cors,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Accept",
            "Mcp-Session-Id",
            "X-Smarttingo-Signature",
            "X-Smarttingo-Timestamp",
            "X-Guest-Token",
        ],
    )

    @app.exception_handler(Exception)
    async def _safe_unhandled_exception(_request: Request, exc: Exception) -> JSONResponse:
        logging.getLogger("smarttingo_mcp").error(
            "Unhandled server error: %s", redact_sensitive_text(str(exc))
        )
        return JSONResponse({"detail": "Internal server error."}, status_code=500)

    def _base_url(_request: Request) -> str:
        # Always anchor generated endpoints on configured public_base_url to prevent Host-header poisoning.
        return cfg.public_base_url.rstrip("/")

    def _require_auth_user(
        authorization: str | None = Header(default=None),
    ) -> UserProfileModel:
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing Bearer token.",
            )
        token = authorization[7:].strip()
        user = repository.resolve_mcp_token(token)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or revoked token.",
            )
        return user

    # ── Health & AI Plugin Discovery ──────────────────────────────────────────

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "smarttingo-mcp", "version": "1.0.0"}

    @app.get("/.well-known/smarttingo-mcp.json")
    @app.get("/api/plugin/manifest")
    def plugin_manifest(request: Request) -> dict[str, Any]:
        base = _base_url(request)
        return {
            "schema_version": "1.0",
            "name": "Smarttingo",
            "id": "smarttingo",
            "version": "1.0.0",
            "description": (
                "AI-powered task management, habit tracking, recurring schedules, "
                "productivity insights, and emergency execution coaching."
            ),
            "protocol": "mcp",
            "transport": "streamable-http",
            "endpoints": {
                "bearerMcp": f"{base}/mcp",
                "perUserMcpTemplate": f"{base}/u/{{mcpSlug}}/mcp",
                "register": f"{base}/api/auth/register",
                "guestProvision": f"{base}/api/users/guest",
                "rotateCredentials": f"{base}/api/users/me/mcp/rotate",
            },
            "authentication": {
                "methods": ["bearer", "per_user_capability_url"],
                "header": "Authorization: Bearer smt_tok_...",
            },
            "tools": [
                "list_tasks",
                "get_task",
                "create_task",
                "update_task",
                "complete_task",
                "add_subtask",
                "toggle_subtask",
                "delete_task",
                "list_categories",
                "create_category",
                "list_habits",
                "create_habit",
                "log_habit_progress",
                "delete_habit",
                "get_productivity_summary",
                "get_emergency_unblock_context",
            ],
            "resources": [
                "smarttingo://me",
                "smarttingo://tasks",
                "smarttingo://tasks/today",
                "smarttingo://categories",
                "smarttingo://habits",
                "smarttingo://stats/productivity",
            ],
            "prompts": [
                "plan_my_day",
                "break_down_goal",
                "emergency_unblock",
            ],
        }

    # ── User Provisioning & Auth (Local + Better Auth Ready) ──────────────────

    @app.get("/api/auth/config", response_model=AuthConfigModel)
    def auth_config(request: Request) -> AuthConfigModel:
        base = _base_url(request)
        return AuthConfigModel(
            authMode=cfg.auth_mode,
            betterAuthUrl=cfg.better_auth_url,
            endpoints={
                "guest": f"{base}/api/users/guest",
                "register": f"{base}/api/auth/register",
                "login": f"{base}/api/auth/login",
                "betterAuthExchange": f"{base}/api/auth/better-auth/exchange",
                "betterAuthWebhook": f"{base}/api/webhooks/better-auth",
            },
        )

    @app.post("/api/auth/better-auth/exchange", response_model=AuthResponseModel)
    async def better_auth_exchange(
        payload: BetterAuthExchangeRequest,
        request: Request,
        authorization: str | None = Header(default=None),
        x_guest_token: str | None = Header(default=None),
    ) -> AuthResponseModel:
        raw_cred = payload.sessionToken
        if not raw_cred and authorization and authorization.lower().startswith("bearer "):
            raw_cred = authorization[7:].strip()
        if not raw_cred:
            raise HTTPException(
                status_code=401,
                detail="Missing Better Auth sessionToken or Bearer JWT.",
            )

        identity = await ba_bridge.verify_session_or_jwt(raw_cred)
        if identity is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired Better Auth session/JWT.",
            )

        user, raw_token = repository.ensure_external_user(
            external_id=identity.user_id,
            full_name=identity.full_name,
            email=identity.email,
            device_id=payload.deviceId,
            guest_token=payload.guestToken or x_guest_token,
            issue_fresh_token=True,
        )
        return AuthResponseModel(
            user=user,
            mcp=build_mcp_bundle(
                base_url=_base_url(request),
                user=user,
                raw_token=raw_token,
            ),
        )

    @app.post("/api/webhooks/better-auth")
    async def better_auth_webhook(
        request: Request,
        x_smarttingo_signature: str | None = Header(default=None),
        x_smarttingo_timestamp: str | None = Header(default=None),
    ) -> dict[str, Any]:
        raw_body = await request.body()
        if not ba_bridge.verify_webhook_signature(
            raw_body, x_smarttingo_signature, x_smarttingo_timestamp
        ):
            raise HTTPException(
                status_code=401, detail="Invalid or replayed Better Auth webhook signature."
            )

        parsed = BetterAuthWebhookPayload.model_validate(json.loads(raw_body.decode("utf-8")))
        user_obj = parsed.user
        ext_id = str(user_obj.get("id") or "").strip()
        if not ext_id:
            raise HTTPException(status_code=400, detail="Missing user.id in webhook payload.")

        if parsed.event in {"user.created", "user.updated"}:
            user, raw_token = repository.ensure_external_user(
                external_id=ext_id,
                full_name=str(user_obj.get("name") or user_obj.get("email") or "Smarttingo User"),
                email=user_obj.get("email"),
                issue_fresh_token=(parsed.event == "user.created"),
            )
            return {
                "ok": True,
                "event": parsed.event,
                "userId": user.id,
                "mcpUrl": f"{_base_url(request)}/u/{user.mcpSlug}/mcp",
                "provisionedTokenPrefix": user.mcpTokenPrefix,
                "issuedNewToken": raw_token is not None,
            }

        if parsed.event == "user.deleted":
            repository.delete_user(ext_id)
            return {"ok": True, "event": "user.deleted", "userId": ext_id}

        return {"ok": True, "ignored": parsed.event}

    @app.post("/api/users/guest", response_model=AuthResponseModel)
    def provision_guest(payload: GuestProvisionRequest, request: Request) -> AuthResponseModel:
        user, raw_token = repository.provision_guest_user(
            device_id=payload.deviceId,
            full_name=payload.fullName,
        )
        return AuthResponseModel(
            user=user,
            mcp=build_mcp_bundle(
                base_url=_base_url(request),
                user=user,
                raw_token=raw_token,
            ),
        )

    @app.post("/api/auth/register", response_model=AuthResponseModel, status_code=201)
    def register(
        payload: RegisterRequest,
        request: Request,
        x_guest_token: str | None = Header(default=None),
    ) -> AuthResponseModel:
        if cfg.auth_mode == "better_auth":
            raise HTTPException(
                status_code=410,
                detail="Unified Better Auth is active. Sign up via Better Auth and exchange your session at /api/auth/better-auth/exchange.",
            )
        try:
            user, raw_token = repository.register_user(
                full_name=payload.fullName,
                email=payload.email,
                password=payload.password,
                device_id=payload.deviceId,
                guest_token=payload.guestToken or x_guest_token,
            )
        except DuplicateEmailError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

        return AuthResponseModel(
            user=user,
            mcp=build_mcp_bundle(
                base_url=_base_url(request),
                user=user,
                raw_token=raw_token,
            ),
        )

    @app.post("/api/auth/login", response_model=AuthResponseModel)
    def login(payload: LoginRequest, request: Request) -> AuthResponseModel:
        if cfg.auth_mode == "better_auth":
            raise HTTPException(
                status_code=410,
                detail="Unified Better Auth is active. Sign in via Better Auth and exchange your session at /api/auth/better-auth/exchange.",
            )
        user = repository.authenticate_user(email=payload.email, password=payload.password)
        if user is None:
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        # Issue a fresh token on login so client devices stay authenticated cleanly.
        updated_user, raw_token = repository.rotate_mcp_credentials(
            user.id, rotate_slug=False, rotate_token=True
        )
        return AuthResponseModel(
            user=updated_user,
            mcp=build_mcp_bundle(
                base_url=_base_url(request),
                user=updated_user,
                raw_token=raw_token,
            ),
        )

    @app.get("/api/users/me", response_model=AuthResponseModel)
    def get_me(
        request: Request,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> AuthResponseModel:
        return AuthResponseModel(
            user=user,
            mcp=build_mcp_bundle(base_url=_base_url(request), user=user, raw_token=None),
        )

    @app.patch("/api/users/me", response_model=UserProfileModel)
    def update_me(
        payload: UpdateProfileRequest,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> UserProfileModel:
        try:
            return repository.update_user_profile(
                user.id,
                full_name=payload.fullName,
                email=payload.email,
            )
        except DuplicateEmailError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except NotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.delete("/api/users/me", status_code=204)
    def delete_me(user: UserProfileModel = Depends(_require_auth_user)) -> None:
        repository.delete_user(user.id)

    @app.post("/api/users/me/mcp/rotate", response_model=AuthResponseModel)
    def rotate_mcp(
        payload: RotateMcpRequest,
        request: Request,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> AuthResponseModel:
        updated, raw_token = repository.rotate_mcp_credentials(
            user.id,
            rotate_slug=payload.rotateSlug,
            rotate_token=payload.rotateToken,
        )
        return AuthResponseModel(
            user=updated,
            mcp=build_mcp_bundle(
                base_url=_base_url(request),
                user=updated,
                raw_token=raw_token,
            ),
        )

    # ── Sync & Entity REST Endpoints ──────────────────────────────────────────

    @app.get("/api/sync/snapshot", response_model=UserSnapshotModel)
    def get_snapshot(user: UserProfileModel = Depends(_require_auth_user)) -> UserSnapshotModel:
        return repository.export_snapshot(user.id)

    @app.put("/api/sync/snapshot", response_model=UserSnapshotModel)
    def put_snapshot(
        snapshot: UserSnapshotModel,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> UserSnapshotModel:
        return repository.replace_snapshot(user.id, snapshot)

    @app.get("/api/tasks", response_model=list[TaskModel])
    def api_list_tasks(user: UserProfileModel = Depends(_require_auth_user)) -> list[TaskModel]:
        return repository.list_tasks(user.id)

    @app.post("/api/tasks", response_model=TaskModel)
    def api_upsert_task(
        task: TaskModel,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> TaskModel:
        return repository.upsert_task(user.id, task)

    @app.delete("/api/tasks/{task_id}")
    def api_delete_task(
        task_id: str,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> dict[str, Any]:
        return {"deleted": repository.delete_task(user.id, task_id)}

    @app.post("/api/tasks/{task_id}/complete")
    def api_complete_task(
        task_id: str,
        completed: bool = True,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> dict[str, Any]:
        try:
            updated, next_task = repository.set_task_completion(
                user.id, task_id, completed=completed
            )
        except NotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {
            "task": updated.model_dump(),
            "nextRecurringTask": next_task.model_dump() if next_task else None,
        }

    @app.get("/api/categories", response_model=list[TaskCategoryModel])
    def api_list_categories(
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> list[TaskCategoryModel]:
        return repository.list_task_categories(user.id)

    @app.post("/api/categories", response_model=TaskCategoryModel)
    def api_upsert_category(
        category: TaskCategoryModel,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> TaskCategoryModel:
        return repository.upsert_task_category(user.id, category)

    @app.get("/api/habits", response_model=list[HabitModel])
    def api_list_habits(user: UserProfileModel = Depends(_require_auth_user)) -> list[HabitModel]:
        return repository.list_habits(user.id)

    @app.post("/api/habits", response_model=HabitModel)
    def api_upsert_habit(
        habit: HabitModel,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> HabitModel:
        return repository.upsert_habit(user.id, habit)

    @app.delete("/api/habits/{habit_id}")
    def api_delete_habit(
        habit_id: str,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> dict[str, Any]:
        return {"deleted": repository.delete_habit(user.id, habit_id)}

    @app.post("/api/habits/{habit_id}/progress")
    def api_log_habit(
        habit_id: str,
        date_iso: str | None = None,
        delta: int = 1,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> dict[str, Any]:
        try:
            comp = repository.log_habit_progress(
                user.id, habit_id, date_iso=date_iso, delta=delta
            )
        except NotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"completion": comp.model_dump() if comp else None}

    @app.post("/api/habit-categories", response_model=HabitCategoryModel)
    def api_upsert_habit_category(
        category: HabitCategoryModel,
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> HabitCategoryModel:
        return repository.upsert_habit_category(user.id, category)

    @app.get("/api/stats/productivity", response_model=ProductivitySummaryModel)
    def api_productivity_stats(
        user: UserProfileModel = Depends(_require_auth_user),
    ) -> ProductivitySummaryModel:
        return repository.get_productivity_summary(user.id)

    # Mount the multi-tenant MCP ASGI app with per-user URL slug routing.
    app.mount("/", PerUserMcpMiddleware(mcp_starlette_app, repository, slug_signer))
    app.add_middleware(
        SecurityGuardMiddleware,
        settings=cfg,
        limiter=SlidingWindowRateLimiter(),
    )
    return app


app = create_app()

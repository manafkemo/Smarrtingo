from __future__ import annotations

import hmac
import hashlib
import json
import re
import secrets
import time
import uuid
from contextvars import ContextVar
from datetime import datetime, timezone
from typing import Any

from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken, TokenVerifier
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations
from pydantic import AnyHttpUrl

from .models import (
    DEFAULT_TASK_CATEGORIES,
    HabitModel,
    RepeatConfigModel,
    SubTaskModel,
    TODAY_CATEGORY,
    TaskCategoryModel,
    TaskModel,
    utc_now_iso,
)
from .repository import NotFoundError, SmarttingoRepository

# Used in stdio mode when a single local user runs the MCP server directly.
stdio_user_id_var: ContextVar[str | None] = ContextVar("smarttingo_stdio_user_id", default=None)

PRIORITY_LABELS = {0: "none", 1: "low", 2: "medium", 3: "high"}
PRIORITY_BY_NAME = {"none": 0, "low": 1, "medium": 2, "high": 3}
REPEAT_BY_NAME = {"daily": 0, "weekly": 1, "monthly": 2, "yearly": 3}


class InternalSlugSigner:
    """Signs internal slug-authenticated bearer tokens within this process."""

    def __init__(self) -> None:
        self._secret = secrets.token_bytes(32)
        self._prefix = "smt_internal_slug:"

    def sign(self, user_id: str) -> str:
        sig = hmac.new(self._secret, user_id.encode("utf-8"), hashlib.sha256).hexdigest()
        return f"{self._prefix}{user_id}:{sig}"

    def verify(self, token: str) -> str | None:
        if not token.startswith(self._prefix):
            return None
        rest = token[len(self._prefix) :]
        try:
            user_id, sig = rest.rsplit(":", 1)
        except ValueError:
            return None
        expected = hmac.new(self._secret, user_id.encode("utf-8"), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, expected):
            return user_id
        return None


class SmarttingoTokenVerifier(TokenVerifier):
    """Verifies per-user MCP Bearer tokens and internal slug-authenticated tokens."""

    def __init__(self, repo: SmarttingoRepository, slug_signer: InternalSlugSigner) -> None:
        self._repo = repo
        self._slug_signer = slug_signer

    async def verify_token(self, token: str) -> AccessToken | None:
        slug_user_id = self._slug_signer.verify(token)
        if slug_user_id is not None:
            user = self._repo.get_user(slug_user_id)
            if user is None:
                return None
            return AccessToken(
                token=token,
                client_id=user.id,
                subject=user.id,
                scopes=["smarttingo:mcp"],
            )

        user = self._repo.resolve_mcp_token(token)
        if user is None:
            return None
        return AccessToken(
            token=token,
            client_id=user.id,
            subject=user.id,
            scopes=["smarttingo:mcp"],
        )


def _require_user_id(repo: SmarttingoRepository) -> str:
    access_token = get_access_token()
    if access_token is not None and access_token.subject:
        return access_token.subject
    stdio_uid = stdio_user_id_var.get()
    if stdio_uid and repo.get_user(stdio_uid) is not None:
        return stdio_uid
    raise PermissionError("Unauthenticated MCP request: missing valid user credential.")


def _parse_priority(priority: str | int | None) -> int | None:
    if priority is None:
        return None
    if isinstance(priority, int):
        if 0 <= priority <= 3:
            return priority
        raise ValueError("priority must be between 0 (none) and 3 (high).")
    cleaned = str(priority).strip().lower()
    if cleaned in PRIORITY_BY_NAME:
        return PRIORITY_BY_NAME[cleaned]
    raise ValueError("priority must be one of: none, low, medium, high (or 0..3).")


def _resolve_category(
    repo: SmarttingoRepository, user_id: str, category_id: str | None
) -> TaskCategoryModel:
    if not category_id:
        return TODAY_CATEGORY
    cid = category_id.strip().lower()
    if cid == "today":
        return TODAY_CATEGORY
    for cat in repo.list_task_categories(user_id):
        if cat.id.lower() == cid or cat.name.lower() == cid:
            return cat
    for cat in DEFAULT_TASK_CATEGORIES:
        if cat.id.lower() == cid or cat.name.lower() == cid:
            return cat
    raise ValueError(f"Unknown task category '{category_id}'. Call list_categories first.")


_COLOR_HEX_RE = re.compile(r"^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")


def _clean_text(value: str, *, field: str, max_len: int, allow_empty: bool = False) -> str:
    cleaned = value.strip()
    if not allow_empty and not cleaned:
        raise ValueError(f"{field} cannot be empty.")
    if len(cleaned) > max_len:
        raise ValueError(f"{field} exceeds maximum length of {max_len} characters.")
    return cleaned


def _format_task_dict(task: TaskModel) -> dict[str, Any]:
    data = task.model_dump()
    data["priorityLabel"] = PRIORITY_LABELS.get(task.priority, "none")
    return data


def create_mcp_server(
    repo: SmarttingoRepository,
    *,
    public_base_url: str,
    slug_signer: InternalSlugSigner,
    enable_auth: bool = True,
) -> MCPServer:
    verifier = SmarttingoTokenVerifier(repo, slug_signer) if enable_auth else None
    auth_settings = (
        AuthSettings(
            issuer_url=AnyHttpUrl(public_base_url),
            resource_server_url=None,
            validate_token_resource=False,
            required_scopes=["smarttingo:mcp"],
        )
        if enable_auth
        else None
    )

    mcp = MCPServer(
        name="Smarttingo",
        title="Smarttingo Productivity MCP",
        description=(
            "Multi-tenant MCP server for Smarttingo tasks, subtasks, recurring schedules, "
            "categories, habit tracking, productivity analytics, and emergency micro-actions."
        ),
        instructions=(
            "You are connected to a specific user's isolated Smarttingo workspace. "
            "All tools and resources automatically operate on that user's tasks, habits, "
            "categories, and stats. Call list_categories or list_tasks before modifying items "
            "if you need IDs."
        ),
        version="1.0.0",
        token_verifier=verifier,
        auth=auth_settings,
    )

    # ── Task Tools ────────────────────────────────────────────────────────────

    @mcp.tool(
        description="List the current user's tasks with optional filtering by status, category, priority, or search text.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def list_tasks(
        status: str | None = None,
        category_id: str | None = None,
        priority: str | None = None,
        search: str | None = None,
        pinned_only: bool = False,
    ) -> dict[str, Any]:
        """List tasks. status may be 'pending', 'completed', 'overdue', or 'today'. priority may be 'none', 'low', 'medium', 'high'."""
        user_id = _require_user_id(repo)
        prio_int = _parse_priority(priority)
        tasks = repo.list_tasks(
            user_id,
            status=status.strip().lower() if status else None,
            category_id=category_id.strip() if category_id else None,
            priority=prio_int,
            search=search,
            pinned_only=pinned_only,
        )
        return {
            "count": len(tasks),
            "tasks": [_format_task_dict(t) for t in tasks],
        }

    @mcp.tool(
        description="Get full details of a single task by ID, including subtasks and recurrence configuration.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def get_task(task_id: str) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        task = repo.get_task(user_id, task_id)
        if task is None:
            raise ValueError(f"Task '{task_id}' not found.")
        return _format_task_dict(task)

    @mcp.tool(
        description="Create a new task in the user's Smarttingo workspace with optional priority, category, due date, subtasks, and recurrence.",
    )
    def create_task(
        title: str,
        description: str = "",
        priority: str = "medium",
        category_id: str = "today",
        due_date: str | None = None,
        end_time: str | None = None,
        subtasks: list[str] | None = None,
        is_pinned: bool = False,
        repeat_frequency: str | None = None,
        repeat_interval: int = 1,
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        clean_title = _clean_text(title, field="Task title", max_len=300)
        clean_desc = _clean_text(description, field="Task description", max_len=10_000, allow_empty=True)
        if subtasks and len(subtasks) > 100:
            raise ValueError("Cannot attach more than 100 subtasks.")
        if repeat_interval < 1 or repeat_interval > 365:
            raise ValueError("repeat_interval must be between 1 and 365.")

        prio = _parse_priority(priority)
        assert prio is not None
        category = _resolve_category(repo, user_id, category_id)
        due_iso = due_date.strip() if due_date else datetime.now(timezone.utc).isoformat()
        if len(due_iso) > 64:
            raise ValueError("Invalid due_date length.")

        repeat_cfg: RepeatConfigModel | None = None
        if repeat_frequency:
            freq_key = repeat_frequency.strip().lower()
            if freq_key not in REPEAT_BY_NAME:
                raise ValueError("repeat_frequency must be daily, weekly, monthly, or yearly.")
            repeat_cfg = RepeatConfigModel(
                frequency=REPEAT_BY_NAME[freq_key],
                interval=repeat_interval,
            )

        subtask_models = [
            SubTaskModel(
                id=f"sub_{uuid.uuid4().hex[:10]}",
                title=_clean_text(st, field="Subtask title", max_len=300),
                isCompleted=False,
            )
            for st in (subtasks or [])
            if st.strip()
        ]

        task = TaskModel(
            id=f"{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}",
            title=clean_title,
            description=clean_desc,
            priority=prio,
            category=category,
            isCompleted=False,
            date=due_iso,
            createdAt=utc_now_iso(),
            endTime=end_time,
            subtasks=subtask_models,
            repeatConfig=repeat_cfg,
            isPinned=is_pinned,
        )
        saved = repo.upsert_task(user_id, task)
        return _format_task_dict(saved)

    @mcp.tool(
        description="Update fields on an existing task (title, description, priority, category_id, due_date, end_time, is_pinned).",
    )
    def update_task(
        task_id: str,
        title: str | None = None,
        description: str | None = None,
        priority: str | None = None,
        category_id: str | None = None,
        due_date: str | None = None,
        end_time: str | None = None,
        is_pinned: bool | None = None,
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        existing = repo.get_task(user_id, task_id)
        if existing is None:
            raise ValueError(f"Task '{task_id}' not found.")

        updates: dict[str, Any] = {}
        if title is not None:
            updates["title"] = _clean_text(title, field="Task title", max_len=300)
        if description is not None:
            updates["description"] = _clean_text(
                description, field="Task description", max_len=10_000, allow_empty=True
            )
        if priority is not None:
            updates["priority"] = _parse_priority(priority)
        if category_id is not None:
            updates["category"] = _resolve_category(repo, user_id, category_id)
        if due_date is not None:
            updates["date"] = due_date
        if end_time is not None:
            updates["endTime"] = end_time
        if is_pinned is not None:
            updates["isPinned"] = is_pinned

        updated = repo.upsert_task(user_id, existing.model_copy(update=updates))
        return _format_task_dict(updated)

    @mcp.tool(
        description="Mark a task completed or incomplete. Automatically schedules the next occurrence if the task repeats.",
    )
    def complete_task(task_id: str, completed: bool = True) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        try:
            updated, next_task = repo.set_task_completion(user_id, task_id, completed=completed)
        except NotFoundError as exc:
            raise ValueError(str(exc)) from exc
        return {
            "task": _format_task_dict(updated),
            "nextRecurringTask": _format_task_dict(next_task) if next_task else None,
        }

    @mcp.tool(description="Add a new subtask to an existing task.")
    def add_subtask(task_id: str, title: str) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        task = repo.get_task(user_id, task_id)
        if task is None:
            raise ValueError(f"Task '{task_id}' not found.")
        if not title.strip():
            raise ValueError("Subtask title cannot be empty.")
        clean_sub_title = _clean_text(title, field="Subtask title", max_len=300)
        new_sub = SubTaskModel(
            id=f"sub_{uuid.uuid4().hex[:10]}",
            title=clean_sub_title,
            isCompleted=False,
        )
        updated = repo.upsert_task(
            user_id,
            task.model_copy(update={"subtasks": [*task.subtasks, new_sub]}),
        )
        return _format_task_dict(updated)

    @mcp.tool(description="Toggle or set completion of a subtask inside a task.")
    def toggle_subtask(
        task_id: str, subtask_id: str, completed: bool | None = None
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        task = repo.get_task(user_id, task_id)
        if task is None:
            raise ValueError(f"Task '{task_id}' not found.")
        found = False
        new_subs: list[SubTaskModel] = []
        for sub in task.subtasks:
            if sub.id == subtask_id:
                found = True
                target = (not sub.isCompleted) if completed is None else completed
                new_subs.append(sub.model_copy(update={"isCompleted": target}))
            else:
                new_subs.append(sub)
        if not found:
            raise ValueError(f"Subtask '{subtask_id}' not found on task '{task_id}'.")
        updated = repo.upsert_task(user_id, task.model_copy(update={"subtasks": new_subs}))
        return _format_task_dict(updated)

    @mcp.tool(
        description="Delete a task permanently from the user's workspace.",
        annotations=ToolAnnotations(destructiveHint=True),
    )
    def delete_task(task_id: str) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        deleted = repo.delete_task(user_id, task_id)
        if not deleted:
            raise ValueError(f"Task '{task_id}' not found.")
        return {"deleted": True, "taskId": task_id}

    # ── Category Tools ────────────────────────────────────────────────────────

    @mcp.tool(
        description="List all task categories available in the user's workspace.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def list_categories() -> dict[str, Any]:
        user_id = _require_user_id(repo)
        cats = repo.list_task_categories(user_id)
        return {"count": len(cats), "categories": [c.model_dump() for c in cats]}

    @mcp.tool(description="Create a custom task category.")
    def create_category(
        name: str, color_hex: str = "#0F5257", icon_code_point: int = 0xE148
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        clean_name = _clean_text(name, field="Category name", max_len=120)
        cleaned_hex = color_hex.strip().lstrip("#")
        if not _COLOR_HEX_RE.fullmatch(cleaned_hex):
            raise ValueError("color_hex must be a 6-digit or 8-digit hex string (e.g. #0F5257).")
        if len(cleaned_hex) == 6:
            cleaned_hex = f"FF{cleaned_hex}"
        color_val = int(cleaned_hex, 16)
        if icon_code_point < 0 or icon_code_point > 0x10FFFF:
            raise ValueError("icon_code_point must be a valid Unicode code point.")
        cat = TaskCategoryModel(
            id=f"cat_{uuid.uuid4().hex[:8]}",
            name=clean_name,
            iconCodePoint=icon_code_point,
            colorValue=color_val,
        )
        saved = repo.upsert_task_category(user_id, cat)
        return saved.model_dump()

    # ── Habit Tools ───────────────────────────────────────────────────────────

    @mcp.tool(
        description="List all habits along with today's completion count and target.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def list_habits(category: str | None = None) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        habits = repo.list_habits(user_id, category=category)
        completions = repo.list_habit_completions(user_id)
        now = datetime.now(timezone.utc).date()
        today_iso = datetime(now.year, now.month, now.day).isoformat()
        today_progress = {
            c.habitId: c.currentValue for c in completions if c.date == today_iso
        }
        items = []
        for h in habits:
            item = h.model_dump()
            today_val = today_progress.get(h.id, 0)
            item["todayProgress"] = today_val
            item["completedToday"] = today_val >= h.dailyTarget
            items.append(item)
        return {"count": len(items), "habits": items}

    @mcp.tool(description="Create a new habit to track daily or weekly.")
    def create_habit(
        name: str,
        category: str | None = None,
        daily_target: int = 1,
        frequency: str = "daily",
        selected_days: list[int] | None = None,
        color_value: int = 0xFF0F5257,
        icon_code_point: int = 0xE5CA,
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        clean_name = _clean_text(name, field="Habit name", max_len=200)
        if daily_target < 1 or daily_target > 1000:
            raise ValueError("daily_target must be between 1 and 1000.")
        days = selected_days or [1, 2, 3, 4, 5, 6, 7]
        if any(d < 1 or d > 7 for d in days) or len(days) > 7:
            raise ValueError("selected_days must contain up to 7 weekday numbers (1..7).")
        freq_idx = 0 if frequency.strip().lower() == "daily" else 1
        habit = HabitModel(
            id=str(uuid.uuid4()),
            name=clean_name,
            category=_clean_text(category, field="Category", max_len=120, allow_empty=True)
            if category
            else None,
            dailyTarget=daily_target,
            frequency=freq_idx,
            selectedDays=days,
            colorValue=color_value,
            iconCodePoint=icon_code_point,
            createdAt=utc_now_iso(),
        )
        saved = repo.upsert_habit(user_id, habit)
        return saved.model_dump()

    @mcp.tool(
        description="Log or increment progress for a habit (defaults to today by +1).",
    )
    def log_habit_progress(
        habit_id: str, date_iso: str | None = None, delta: int = 1
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        if delta < -1000 or delta > 1000:
            raise ValueError("delta must be between -1000 and 1000.")
        try:
            comp = repo.log_habit_progress(
                user_id, habit_id, date_iso=date_iso, delta=delta
            )
        except NotFoundError as exc:
            raise ValueError(str(exc)) from exc
        habit = repo.get_habit(user_id, habit_id)
        return {
            "habitId": habit_id,
            "currentValue": comp.currentValue if comp else 0,
            "dailyTarget": habit.dailyTarget if habit else 1,
            "completed": bool(comp and habit and comp.currentValue >= habit.dailyTarget),
        }

    @mcp.tool(
        description="Delete a habit and its completion history.",
        annotations=ToolAnnotations(destructiveHint=True),
    )
    def delete_habit(habit_id: str) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        if not repo.delete_habit(user_id, habit_id):
            raise ValueError(f"Habit '{habit_id}' not found.")
        return {"deleted": True, "habitId": habit_id}

    # ── Analytics & Emergency Coach Tools ─────────────────────────────────────

    @mcp.tool(
        description="Get productivity analytics: task completion rates, streaks, overdue items, habit completion today, and insights.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def get_productivity_summary() -> dict[str, Any]:
        user_id = _require_user_id(repo)
        return repo.get_productivity_summary(user_id).model_dump()

    @mcp.tool(
        description="Gather context for Smarttingo's Emergency Execution Coach so an AI agent can give one immediate <=10 minute micro-action.",
        annotations=ToolAnnotations(readOnlyHint=True, idempotentHint=True),
    )
    def get_emergency_unblock_context(
        stuck_on: str | None = None, task_id: str | None = None
    ) -> dict[str, Any]:
        user_id = _require_user_id(repo)
        clean_stuck = (
            _clean_text(stuck_on, field="stuck_on", max_len=1000, allow_empty=True)
            if stuck_on is not None
            else None
        )
        selected_task = repo.get_task(user_id, task_id) if task_id else None
        pending = repo.list_tasks(user_id, status="pending")
        overdue = repo.list_tasks(user_id, status="overdue")
        return {
            "stuckOn": clean_stuck,
            "selectedTask": _format_task_dict(selected_task) if selected_task else None,
            "topPendingAndOverdueTasks": [
                {"id": t.id, "title": t.title, "priority": PRIORITY_LABELS.get(t.priority, "none")}
                for t in (overdue + pending)[:10]
            ],
            "coachingRule": (
                "Give ONE concrete imperative action executable in <=10 minutes with a clear stopping point. "
                "No multi-step lists, no options, no motivational fluff."
            ),
        }

    # ── MCP Resources ─────────────────────────────────────────────────────────

    @mcp.resource(
        "smarttingo://me",
        name="workspace_profile",
        description="Authenticated user profile and isolated MCP workspace identifier.",
        mime_type="application/json",
    )
    def resource_me() -> str:
        user_id = _require_user_id(repo)
        user = repo.get_user(user_id)
        if user is None:
            raise ValueError("User not found.")
        return json.dumps(
            {
                "userId": user.id,
                "fullName": user.fullName,
                "email": user.email,
                "isGuest": user.isGuest,
                "mcpSlug": user.mcpSlug,
            },
            indent=2,
        )

    @mcp.resource(
        "smarttingo://tasks",
        name="all_tasks",
        description="All tasks in the authenticated user's Smarttingo workspace.",
        mime_type="application/json",
    )
    def resource_tasks() -> str:
        user_id = _require_user_id(repo)
        tasks = [_format_task_dict(t) for t in repo.list_tasks(user_id)]
        return json.dumps(tasks, indent=2)

    @mcp.resource(
        "smarttingo://tasks/today",
        name="today_and_overdue_tasks",
        description="Pending tasks due today plus overdue tasks for the authenticated user.",
        mime_type="application/json",
    )
    def resource_tasks_today() -> str:
        user_id = _require_user_id(repo)
        overdue = repo.list_tasks(user_id, status="overdue")
        today = repo.list_tasks(user_id, status="today")
        seen = {t.id for t in overdue}
        combined = overdue + [t for t in today if t.id not in seen]
        return json.dumps([_format_task_dict(t) for t in combined], indent=2)

    @mcp.resource(
        "smarttingo://categories",
        name="task_categories",
        description="Task categories configured in the authenticated user's workspace.",
        mime_type="application/json",
    )
    def resource_categories() -> str:
        user_id = _require_user_id(repo)
        return json.dumps([c.model_dump() for c in repo.list_task_categories(user_id)], indent=2)

    @mcp.resource(
        "smarttingo://habits",
        name="habits",
        description="Habits and today's progress for the authenticated user.",
        mime_type="application/json",
    )
    def resource_habits() -> str:
        user_id = _require_user_id(repo)
        return json.dumps(list_habits(), indent=2)

    @mcp.resource(
        "smarttingo://stats/productivity",
        name="productivity_stats",
        description="Real-time productivity summary and insights for the authenticated user.",
        mime_type="application/json",
    )
    def resource_stats() -> str:
        user_id = _require_user_id(repo)
        return json.dumps(repo.get_productivity_summary(user_id).model_dump(), indent=2)

    # ── MCP Prompts ───────────────────────────────────────────────────────────

    @mcp.prompt(
        name="plan_my_day",
        description="Build an actionable priority plan for today from the user's tasks and habits.",
    )
    def prompt_plan_my_day(focus_hours: str = "4") -> str:
        return (
            f"Read `smarttingo://tasks/today`, `smarttingo://habits`, and `smarttingo://stats/productivity`. "
            f"Create a realistic time-blocked plan fitting within {focus_hours} hours. "
            "Prioritize overdue and high-priority pinned tasks first, and include habit check-ins."
        )

    @mcp.prompt(
        name="break_down_goal",
        description="Break a complex goal into 3-5 Smarttingo tasks with subtasks and create them.",
    )
    def prompt_break_down_goal(goal: str) -> str:
        return (
            f'Break down the goal "{goal}" into 3-5 concrete, actionable tasks in Smarttingo. '
            "Call `list_categories` to pick the best category_id for each task, then call `create_task` "
            "with clear titles, priorities, and 2-4 subtasks per task."
        )

    @mcp.prompt(
        name="emergency_unblock",
        description="Force an immediate <=10-minute micro-action when the user feels stuck or overwhelmed.",
    )
    def prompt_emergency_unblock(stuck_on: str = "") -> str:
        return (
            f'Call `get_emergency_unblock_context(stuck_on="{stuck_on}")`. '
            "Follow its coachingRule strictly: output ONLY one imperative action (<=10 minutes) "
            "and a duration, with no lists, no options, and no motivational fluff."
        )

    return mcp

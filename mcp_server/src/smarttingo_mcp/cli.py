from __future__ import annotations

import argparse
import logging
import os
import sys

import uvicorn

from .config import Settings, is_https_or_loopback, is_loopback_host
from .mcp_app import InternalSlugSigner, create_mcp_server, stdio_user_id_var
from .repository import SqliteSmarttingoRepository
from .security import redact_sensitive_text


class RedactingLogFilter(logging.Filter):
    """Strips private `/u/smt_u_...` capability slugs and `smt_tok_...` secrets from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_sensitive_text(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    redact_sensitive_text(a) if isinstance(a, str) else a for a in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: redact_sensitive_text(v) if isinstance(v, str) else v
                    for k, v in record.args.items()
                }
        return True


def _install_log_redaction() -> None:
    flt = RedactingLogFilter()
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access", "fastapi", "smarttingo_mcp"):
        lg = logging.getLogger(name)
        if not any(isinstance(f, RedactingLogFilter) for f in lg.filters):
            lg.addFilter(flt)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="smarttingo-mcp",
        description="Smarttingo multi-tenant MCP server & sync backend.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    serve_cmd = sub.add_parser("serve", help="Run HTTP MCP + Sync REST server.")
    serve_cmd.add_argument("--host", default=None)
    serve_cmd.add_argument("--port", type=int, default=None)

    stdio_cmd = sub.add_parser("stdio", help="Run stdio MCP server for a single user token.")
    stdio_cmd.add_argument(
        "--token",
        default=os.getenv("SMARTTINGO_MCP_TOKEN"),
        help="Per-user MCP token (or set SMARTTINGO_MCP_TOKEN).",
    )
    stdio_cmd.add_argument(
        "--user-id",
        default=os.getenv("SMARTTINGO_USER_ID"),
        help="Direct user ID (local admin/dev use).",
    )

    args = parser.parse_args()
    settings = Settings.from_env()

    if args.command == "serve":
        host = args.host or settings.host
        port = args.port or settings.port
        _install_log_redaction()
        if not is_loopback_host(host) and not is_https_or_loopback(settings.public_base_url):
            logging.getLogger("smarttingo_mcp").warning(
                "Binding to non-loopback host '%s' while SMARTTINGO_PUBLIC_BASE_URL is '%s'. "
                "Place Smarttingo behind TLS termination and set SMARTTINGO_PUBLIC_BASE_URL=https://...",
                host,
                settings.public_base_url,
            )
        uvicorn.run(
            "smarttingo_mcp.api:app",
            host=host,
            port=port,
            log_level="info",
        )
        return

    if args.command == "stdio":
        repo = SqliteSmarttingoRepository(settings.db_path)
        user = None
        if args.token:
            user = repo.resolve_mcp_token(args.token)
        elif args.user_id:
            user = repo.get_user(args.user_id)

        if user is None:
            print(
                "Error: provide a valid --token (SMARTTINGO_MCP_TOKEN) or --user-id.",
                file=sys.stderr,
            )
            sys.exit(2)

        stdio_user_id_var.set(user.id)
        mcp = create_mcp_server(
            repo,
            public_base_url=settings.public_base_url,
            slug_signer=InternalSlugSigner(),
            enable_auth=False,
        )
        mcp.run(transport="stdio")


if __name__ == "__main__":
    main()

from __future__ import annotations

import argparse
import os
import sys

import uvicorn

from .config import Settings
from .mcp_app import InternalSlugSigner, create_mcp_server, stdio_user_id_var
from .repository import SqliteSmarttingoRepository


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

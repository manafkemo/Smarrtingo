# Better Auth Integration for Smarttingo

Smarttingo's MCP & Sync backend (`mcp_server`) is ready for **Better Auth**:

1. **Set Environment Variables on `mcp_server`**:
   ```bash
   export SMARTTINGO_AUTH_MODE=better_auth
   export BETTER_AUTH_URL=http://127.0.0.1:3000
   export SMARTTINGO_BETTER_AUTH_WEBHOOK_SECRET=your_shared_hmac_secret
   ```
2. **Use `auth.ts` in your Better Auth service**:
   - Enables `emailAndPassword`, `bearer()`, and `jwt()` plugins.
   - Fires `user.created` / `user.deleted` webhooks to `POST /api/webhooks/better-auth` so every newly signed-up user immediately gets their own unique MCP URL (`/u/smt_u_.../mcp`) and Bearer token (`smt_tok_...`).
3. **Client Session Exchange**:
   - After signing in via Better Auth in Flutter or Desktop, call `POST /api/auth/better-auth/exchange` with `{ "sessionToken": "<better_auth_token>", "deviceId": "<optional_guest_device_id>" }`.
   - `mcp_server` verifies the Better Auth session/JWT, migrates any existing guest tasks/habits to that Better Auth `user.id`, and returns the user's unique MCP credentials.

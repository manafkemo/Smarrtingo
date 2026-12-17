// Drop-in Better Auth configuration ready for Smarttingo.
// Install: npm install better-auth
// Env: BETTER_AUTH_SECRET, BETTER_AUTH_URL, SMARTTINGO_MCP_SERVER_URL, SMARTTINGO_BETTER_AUTH_WEBHOOK_SECRET

import crypto from "node:crypto";
import { betterAuth } from "better-auth";
import { bearer, jwt } from "better-auth/plugins";

const SMARTTINGO_MCP_SERVER_URL =
  process.env.SMARTTINGO_MCP_SERVER_URL ?? "http://127.0.0.1:8787";
const WEBHOOK_SECRET = process.env.SMARTTINGO_BETTER_AUTH_WEBHOOK_SECRET ?? "";

async function notifySmarttingoWebhook(event: string, user: Record<string, unknown>) {
  if (!WEBHOOK_SECRET) return;
  const body = JSON.stringify({ event, user });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const sig = crypto
    .createHmac("sha256", WEBHOOK_SECRET)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  await fetch(`${SMARTTINGO_MCP_SERVER_URL}/api/webhooks/better-auth`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Smarttingo-Timestamp": timestamp,
      "X-Smarttingo-Signature": `sha256=${sig}`,
    },
    body,
  });
}

export const auth = betterAuth({
  // database: ... (Postgres / Drizzle / Prisma / SQLite)
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    bearer(),
    jwt(),
  ],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Every new user automatically receives their own unique MCP URL & token
          await notifySmarttingoWebhook("user.created", user);
        },
      },
      delete: {
        after: async (user) => {
          await notifySmarttingoWebhook("user.deleted", user);
        },
      },
    },
  },
});

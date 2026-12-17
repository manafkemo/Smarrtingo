import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { bearer, jwt } from 'better-auth/plugins';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const BETTER_AUTH_PORT = Number(process.env.BETTER_AUTH_PORT || 3000);
export const BETTER_AUTH_HOST = process.env.BETTER_AUTH_HOST || '127.0.0.1';
export const BETTER_AUTH_URL =
  process.env.BETTER_AUTH_URL || `http://${BETTER_AUTH_HOST}:${BETTER_AUTH_PORT}`;

const BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ||
  'smarttingo_dev_better_auth_secret_change_in_production_32chars';

const SMARTTINGO_MCP_SERVER_URL = (
  process.env.SMARTTINGO_MCP_SERVER_URL || 'http://127.0.0.1:8787'
).replace(/\/+$/, '');

const WEBHOOK_SECRET = process.env.SMARTTINGO_BETTER_AUTH_WEBHOOK_SECRET || '';
const DB_PATH = process.env.BETTER_AUTH_DB_PATH || path.join(dataDir, 'better_auth.db');

export const ALLOWED_ORIGINS = [
  'http://127.0.0.1:5174',
  'http://localhost:5174',
  'http://127.0.0.1:1420',
  'http://localhost:1420',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'http://127.0.0.1:8080',
  'http://localhost:8080',
  'tauri://localhost',
  'http://tauri.localhost',
];

async function notifySmarttingoWebhook(event, user) {
  if (!WEBHOOK_SECRET) return;
  try {
    const body = JSON.stringify({ event, user });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const sig = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(`${timestamp}.${body}`)
      .digest('hex');

    await fetch(`${SMARTTINGO_MCP_SERVER_URL}/api/webhooks/better-auth`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Smarttingo-Timestamp': timestamp,
        'X-Smarttingo-Signature': `sha256=${sig}`,
      },
      body,
    });
  } catch {
    // Non-blocking: exchange endpoint also idempotently provisions/updates on login
  }
}

export const db = new DatabaseSync(DB_PATH);

export const auth = betterAuth({
  database: db,
  baseURL: BETTER_AUTH_URL,
  secret: BETTER_AUTH_SECRET,
  trustedOrigins: ALLOWED_ORIGINS,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  plugins: [bearer(), jwt()],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await notifySmarttingoWebhook('user.created', user);
        },
      },
      update: {
        after: async (user) => {
          await notifySmarttingoWebhook('user.updated', user);
        },
      },
      delete: {
        after: async (user) => {
          await notifySmarttingoWebhook('user.deleted', user);
        },
      },
    },
  },
});

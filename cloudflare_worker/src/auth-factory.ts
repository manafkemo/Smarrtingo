import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer, jwt } from 'better-auth/plugins';
import { drizzle } from 'drizzle-orm/d1';
import { schema } from './db/schema';
import type { Env } from './env';
import {
  deleteWorkspaceByUserId,
  ensureRegisteredProfile,
} from './repository';

export const TRUSTED_ORIGINS = [
  'http://127.0.0.1:5174',
  'http://localhost:5174',
  'http://127.0.0.1:1420',
  'http://localhost:1420',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'http://127.0.0.1:8080',
  'http://localhost:8080',
  'http://127.0.0.1:8787',
  'http://localhost:8787',
  'tauri://localhost',
  'http://tauri.localhost',
];

export function isLoopbackOrigin(urlOrOrigin: string): boolean {
  const lower = urlOrOrigin.trim().toLowerCase();
  return (
    lower.startsWith('http://127.0.0.1') ||
    lower.startsWith('http://localhost') ||
    lower.startsWith('http://[::1]')
  );
}

export function createAuth(env: Env, requestOrigin?: string) {
  const db = drizzle(env.DB, { schema });
  const baseURL = (env.BETTER_AUTH_URL || requestOrigin || 'http://127.0.0.1:8787').replace(
    /\/+$/,
    '',
  );
  const envSecret = env.BETTER_AUTH_SECRET?.trim();
  if (!envSecret && !isLoopbackOrigin(baseURL)) {
    throw new Error('BETTER_AUTH_SECRET must be set in non-local environments.');
  }
  const secret =
    envSecret || 'smarttingo_dev_cloudflare_secret_replace_in_production_32ch';

  const extraOrigins = (env.SMARTTINGO_CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    baseURL,
    secret,
    trustedOrigins: [...TRUSTED_ORIGINS, ...extraOrigins, baseURL],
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
        update: {
          after: async (u) => {
            await ensureRegisteredProfile(db, {
              externalId: String(u.id),
              fullName: String(u.name || u.email || 'Smarttingo User'),
              email: u.email ? String(u.email) : null,
              issueFreshToken: false,
            });
          },
        },
        delete: {
          after: async (u) => {
            await deleteWorkspaceByUserId(db, env.UPLOADTHING_TOKEN, String(u.id));
          },
        },
      },
    },
  });
}

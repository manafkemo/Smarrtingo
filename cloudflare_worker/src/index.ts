import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createAuth, TRUSTED_ORIGINS } from './auth-factory';
import { schema } from './db/schema';
import type { Env } from './env';
import { handleMcpJsonRpc } from './mcp';
import {
  buildMcpBundle,
  deleteMediaByKeyForUser,
  deleteWorkspaceByUserId,
  ensureRegisteredProfile,
  exportSnapshot,
  provisionGuestUser,
  replaceSnapshot,
  resolveMcpSlug,
  resolveMcpToken,
  rotateMcpCredentials,
  storeMediaInUploadThing,
  updateUserProfile,
  type SnapshotDto,
  type UserProfileDto,
} from './repository';

const app = new Hono<{ Bindings: Env }>();

function originFromUrl(url: string): string {
  const u = new URL(url);
  return `${u.protocol}//${u.host}`;
}

app.use(
  '*',
  cors({
    origin: (origin, c) => {
      if (!origin) return null;
      const extra = (c.env.SMARTTINGO_CORS_ORIGINS || '')
        .split(',')
        .map((s: string) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean);
      const baUrl = c.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, '');
      const allowed = new Set([...TRUSTED_ORIGINS, ...extra, ...(baUrl ? [baUrl] : [])]);
      const normalized = origin.trim().replace(/\/+$/, '');
      return allowed.has(normalized) ? origin : null;
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'X-Guest-Token'],
    exposeHeaders: ['set-auth-token', 'Set-Auth-Token', 'mcp-session-id'],
  }),
);

async function requireAuthUser(
  env: Env,
  req: Request,
): Promise<UserProfileDto | null> {
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const raw = authHeader.slice(7).trim();
    if (raw.startsWith('smt_tok_')) {
      const db = drizzle(env.DB, { schema });
      return resolveMcpToken(db, raw);
    }
    // Also accept Better Auth session bearer token seamlessly
    const auth = createAuth(env, originFromUrl(req.url));
    const sess = await auth.api.getSession({ headers: req.headers }).catch(() => null);
    if (sess?.user?.id) {
      const db = drizzle(env.DB, { schema });
      const { user } = await ensureRegisteredProfile(db, {
        externalId: String(sess.user.id),
        fullName: String(sess.user.name || sess.user.email || 'Smarttingo User'),
        email: sess.user.email ? String(sess.user.email) : null,
        issueFreshToken: false,
      });
      return user;
    }
  }
  return null;
}

app.get('/health', (c) => {
  return c.json({
    status: 'ok',
    service: 'smarttingo-cloudflare-worker',
    storage: 'cloudflare-d1+uploadthing',
    authMode: 'better_auth',
  });
});

app.get('/.well-known/smarttingo-mcp.json', (c) => {
  const base = originFromUrl(c.req.url);
  return c.json({
    name: 'Smarttingo MCP Server',
    protocol: 'mcp',
    transport: 'streamable-http',
    authMode: 'better_auth',
    betterAuthUrl: c.env.BETTER_AUTH_URL || base,
    bearerEndpoint: `${base}/mcp`,
    tenantUrlPattern: `${base}/u/{mcpSlug}/mcp`,
  });
});

// ── Auth Config & Session Exchange (Mounted BEFORE generic /api/auth/*) ─────

app.get('/api/auth/config', (c) => {
  const base = originFromUrl(c.req.url);
  const baUrl = (c.env.BETTER_AUTH_URL || base).replace(/\/+$/, '');
  return c.json({
    authMode: 'better_auth',
    betterAuthUrl: baUrl,
    storage: 'd1+uploadthing',
    endpoints: {
      guest: `${base}/api/users/guest`,
      betterAuthSignUp: `${baUrl}/api/auth/sign-up/email`,
      betterAuthSignIn: `${baUrl}/api/auth/sign-in/email`,
      betterAuthExchange: `${base}/api/auth/better-auth/exchange`,
      mediaUpload: `${base}/api/media/upload`,
    },
  });
});

app.post('/api/auth/better-auth/exchange', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    sessionToken?: string;
    deviceId?: string | null;
    guestToken?: string | null;
  };
  const authHeader = c.req.header('authorization') || '';
  const bearerFromHeader = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const rawToken = (body.sessionToken || bearerFromHeader).trim();
  if (!rawToken) {
    return c.json({ detail: 'Missing Better Auth sessionToken.' }, 401);
  }

  const origin = originFromUrl(c.req.url);
  const auth = createAuth(c.env, origin);
  const headers = new Headers();
  headers.set('Authorization', `Bearer ${rawToken}`);
  headers.set('Cookie', `better-auth.session_token=${rawToken}`);

  const sess = await auth.api.getSession({ headers }).catch(() => null);
  if (!sess?.user?.id) {
    return c.json({ detail: 'Invalid or expired Better Auth session.' }, 401);
  }

  const db = drizzle(c.env.DB, { schema });
  const guestTok = body.guestToken || c.req.header('x-guest-token') || null;
  const { user, rawToken: mcpToken } = await ensureRegisteredProfile(db, {
    externalId: String(sess.user.id),
    fullName: String(sess.user.name || sess.user.email || 'Smarttingo User'),
    email: sess.user.email ? String(sess.user.email) : null,
    deviceId: body.deviceId ?? null,
    guestToken: guestTok,
    issueFreshToken: true,
  });

  return c.json({
    user,
    mcp: buildMcpBundle(origin, user, mcpToken),
  });
});

// Unified Better Auth routes (/api/auth/sign-up/email, /api/auth/sign-in/email, /api/auth/get-session, /api/auth/jwks, /api/auth/delete-user, etc.)
app.all('/api/auth/*', (c) => {
  const origin = originFromUrl(c.req.url);
  const auth = createAuth(c.env, origin);
  return auth.handler(c.req.raw);
});

// ── Guest & User Account Endpoints ───────────────────────────────────────────

app.post('/api/users/guest', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    deviceId?: string;
    fullName?: string;
  };
  if (!body.deviceId || !body.deviceId.trim()) {
    return c.json({ detail: 'deviceId is required.' }, 400);
  }
  const db = drizzle(c.env.DB, { schema });
  const origin = originFromUrl(c.req.url);
  const { user, rawToken } = await provisionGuestUser(
    db,
    body.deviceId,
    body.fullName || 'Smarttingo User',
  );
  return c.json({ user, mcp: buildMcpBundle(origin, user, rawToken) });
});

app.get('/api/users/me', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  return c.json({
    user,
    mcp: buildMcpBundle(originFromUrl(c.req.url), user, null),
  });
});

app.patch('/api/users/me', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    fullName?: string | null;
    email?: string | null;
  };
  const db = drizzle(c.env.DB, { schema });
  const updated = await updateUserProfile(db, user.id, body);
  return c.json(updated);
});

app.delete('/api/users/me', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const db = drizzle(c.env.DB, { schema });
  await deleteWorkspaceByUserId(db, c.env.UPLOADTHING_TOKEN, user.id);
  return c.body(null, 204);
});

app.post('/api/users/me/mcp/rotate', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    rotateSlug?: boolean;
    rotateToken?: boolean;
  };
  const db = drizzle(c.env.DB, { schema });
  const { user: updated, rawToken } = await rotateMcpCredentials(db, user.id, {
    rotateSlug: body.rotateSlug ?? true,
    rotateToken: body.rotateToken ?? true,
  });
  return c.json({
    user: updated,
    mcp: buildMcpBundle(originFromUrl(c.req.url), updated, rawToken),
  });
});

// ── Snapshot Sync Routes (D1 state + auto UploadThing image offload) ─────────

app.get('/api/sync/snapshot', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const db = drizzle(c.env.DB, { schema });
  return c.json(await exportSnapshot(db, user.id));
});

const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;
const MAX_SNAPSHOT_ITEMS = 5000;

app.put('/api/sync/snapshot', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);

  const clHeader = Number(c.req.header('content-length') || '0');
  if (Number.isFinite(clHeader) && clHeader > MAX_SNAPSHOT_BYTES) {
    return c.json({ detail: 'Snapshot payload exceeds 5 MB limit.' }, 413);
  }

  const rawText = await c.req.text();
  if (new TextEncoder().encode(rawText).byteLength > MAX_SNAPSHOT_BYTES) {
    return c.json({ detail: 'Snapshot payload exceeds 5 MB limit.' }, 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return c.json({ detail: 'Invalid JSON snapshot payload.' }, 400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return c.json({ detail: 'Snapshot payload must be a JSON object.' }, 400);
  }

  const candidate = parsed as Partial<SnapshotDto>;
  const snap: SnapshotDto = {
    tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
    taskCategories: Array.isArray(candidate.taskCategories) ? candidate.taskCategories : [],
    habits: Array.isArray(candidate.habits) ? candidate.habits : [],
    habitCategories: Array.isArray(candidate.habitCategories) ? candidate.habitCategories : [],
    habitCompletions: Array.isArray(candidate.habitCompletions) ? candidate.habitCompletions : [],
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };

  const totalItems =
    snap.tasks.length +
    snap.taskCategories.length +
    snap.habits.length +
    snap.habitCategories.length +
    snap.habitCompletions.length;
  if (totalItems > MAX_SNAPSHOT_ITEMS) {
    return c.json({ detail: `Snapshot exceeds ${MAX_SNAPSHOT_ITEMS} items limit.` }, 413);
  }

  const db = drizzle(c.env.DB, { schema });
  const updated = await replaceSnapshot(
    db,
    c.env.UPLOADTHING_TOKEN,
    user.id,
    snap,
  );
  return c.json(updated);
});

// ── UploadThing Media Storage Endpoints ──────────────────────────────────────

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

app.post('/api/media/upload', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);

  const db = drizzle(c.env.DB, { schema });
  const ctHeader = c.req.header('content-type') || '';

  if (ctHeader.includes('multipart/form-data')) {
    const form = await c.req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return c.json({ detail: 'Missing file in multipart form.' }, 400);
    }
    const uploadedFile = file as File;
    if (!ALLOWED_IMAGE_MIME.has(uploadedFile.type.toLowerCase())) {
      return c.json({ detail: 'Only PNG, JPEG, WebP, or GIF images are allowed.' }, 415);
    }
    if (uploadedFile.size > MAX_UPLOAD_BYTES) {
      return c.json({ detail: 'File exceeds 10 MB limit.' }, 413);
    }
    const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
    const stored = await storeMediaInUploadThing(
      db,
      c.env.UPLOADTHING_TOKEN,
      user.id,
      bytes,
      uploadedFile.type,
      uploadedFile.name,
    );
    return c.json(stored, 201);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    dataUrl?: string;
    filename?: string;
  };
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(
    body.dataUrl || '',
  );
  if (!match || !ALLOWED_IMAGE_MIME.has(match[1].toLowerCase())) {
    return c.json({ detail: 'Invalid image dataUrl.' }, 400);
  }
  const binStr = atob(match[2]);
  if (binStr.length > MAX_UPLOAD_BYTES) {
    return c.json({ detail: 'Image exceeds 10 MB limit.' }, 413);
  }
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  const stored = await storeMediaInUploadThing(
    db,
    c.env.UPLOADTHING_TOKEN,
    user.id,
    bytes,
    match[1],
    body.filename,
  );
  return c.json(stored, 201);
});

app.delete('/api/media/*', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const fileKey = decodeURIComponent(c.req.path.replace(/^\/api\/media\//, ''));
  if (!fileKey) return c.json({ detail: 'Missing media key.' }, 400);

  const db = drizzle(c.env.DB, { schema });
  const outcome = await deleteMediaByKeyForUser(
    db,
    c.env.UPLOADTHING_TOKEN,
    user.id,
    fileKey,
  );
  if (outcome === 'forbidden') return c.json({ detail: 'Forbidden' }, 403);
  if (outcome === 'not_found') return c.json({ detail: 'Not found' }, 404);
  return c.body(null, 204);
});

// ── Streamable HTTP MCP Endpoints (/mcp & /u/:slug/mcp) ──────────────────────

app.post('/mcp', async (c) => {
  const user = await requireAuthUser(c.env, c.req.raw);
  if (!user) return c.json({ detail: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = drizzle(c.env.DB, { schema });
  const res = await handleMcpJsonRpc(
    db,
    c.env.UPLOADTHING_TOKEN,
    user,
    body,
  );
  if (res.status === 202) return c.body(null, 202);
  return c.json(res.payload ?? {});
});

app.post('/u/:slug/mcp', async (c) => {
  const slug = c.req.param('slug');
  const db = drizzle(c.env.DB, { schema });
  const user = await resolveMcpSlug(db, slug);
  if (!user) return c.json({ detail: 'Unknown MCP workspace' }, 404);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const res = await handleMcpJsonRpc(
    db,
    c.env.UPLOADTHING_TOKEN,
    user,
    body,
  );
  if (res.status === 202) return c.body(null, 202);
  return c.json(res.payload ?? {});
});

export default app;

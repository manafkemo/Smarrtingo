import type {
  AppState,
  Habit,
  McpConfigState,
  Task,
  TaskCategory,
} from '../types';

export const DEFAULT_WORKER_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_SMARTTINGO_API_URL) ||
  'http://127.0.0.1:8787';

export function normalizeServerBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  const lower = trimmed.toLowerCase();
  const isHttps = lower.startsWith('https://');
  const isLocalHttp =
    lower.startsWith('http://127.0.0.1') ||
    lower.startsWith('http://localhost') ||
    lower.startsWith('http://[::1]');
  if (!isHttps && !isLocalHttp) {
    throw new Error(
      'Remote URL must use https:// (http:// is allowed only for localhost/127.0.0.1).',
    );
  }
  return trimmed;
}

export interface ServerAuthResponse {
  user: {
    id: string;
    fullName: string;
    email?: string | null;
    isGuest: boolean;
    mcpSlug: string;
  };
  mcp: {
    mcpUrl: string;
    bearerMcpUrl: string;
    tokenPrefix: string;
    token?: string | null;
  };
}

export interface ServerSnapshotResponse {
  tasks: Task[];
  taskCategories: TaskCategory[];
  habits: Habit[];
  habitCategories: AppState['habitCategories'];
  habitCompletions: AppState['habitCompletions'];
  updatedAt?: string;
}

export async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetchWithTimeout(url, init);
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const body = (await resp.json()) as { message?: string; detail?: string };
      detail = body.message || body.detail || detail;
    } catch {
      // Ignore non-JSON error payload
    }
    throw new Error(detail);
  }
  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

export function applyMcpAuthDto(
  mcp: McpConfigState,
  dto: ServerAuthResponse,
  betterAuthSessionToken?: string | null,
): McpConfigState {
  const nextToken =
    dto.mcp.token && dto.mcp.token.length > 0 ? dto.mcp.token : mcp.token;
  return {
    ...mcp,
    userId: dto.user.id,
    fullName: dto.user.fullName,
    email: dto.user.email ?? null,
    isGuest: dto.user.isGuest,
    mcpSlug: dto.user.mcpSlug,
    mcpUrl: dto.mcp.mcpUrl,
    bearerMcpUrl: dto.mcp.bearerMcpUrl,
    tokenPrefix: dto.mcp.tokenPrefix,
    token: nextToken ?? null,
    betterAuthSessionToken:
      betterAuthSessionToken !== undefined
        ? betterAuthSessionToken
        : mcp.betterAuthSessionToken ?? null,
    isConnected: Boolean(nextToken),
    lastError: null,
  };
}

export async function resolveBetterAuthBase(mcp: McpConfigState): Promise<{
  mcpBase: string;
  baBase: string;
  authMode: string;
  betterAuthUrl: string;
}> {
  const mcpBase = normalizeServerBase(mcp.baseUrl || DEFAULT_WORKER_URL);
  let authMode = mcp.authMode || 'better_auth';
  let betterAuthUrl = mcp.betterAuthUrl || mcpBase;

  try {
    const cfg = await fetchJson<{
      authMode?: string;
      betterAuthUrl?: string | null;
    }>(`${mcpBase}/api/auth/config`);
    if (cfg.authMode) authMode = cfg.authMode;
    if (cfg.betterAuthUrl) betterAuthUrl = cfg.betterAuthUrl;
  } catch {
    // Offline fallback uses stored or default Better Auth URL
  }

  return {
    mcpBase,
    baBase: normalizeServerBase(betterAuthUrl),
    authMode,
    betterAuthUrl,
  };
}

function extractSessionToken(resp: Response, body: { token?: string | null }): string {
  const fromBody = body.token?.trim();
  if (fromBody) return fromBody;
  const fromHeader = resp.headers.get('set-auth-token')?.trim();
  if (fromHeader) return fromHeader;
  throw new Error('Better Auth did not return a session token.');
}

export async function signUpWithBetterAuth(
  mcp: McpConfigState,
  fullName: string,
  email: string,
  password: string,
): Promise<McpConfigState> {
  const { mcpBase, baBase, authMode, betterAuthUrl } =
    await resolveBetterAuthBase(mcp);

  const baResp = await fetchWithTimeout(`${baBase}/api/auth/sign-up/email`, {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({
      name: fullName.trim(),
      email: email.trim(),
      password,
    }),
  });
  const baBody = (await baResp.json().catch(() => ({}))) as {
    token?: string | null;
    message?: string;
  };
  if (!baResp.ok) {
    throw new Error(baBody.message || `Better Auth Sign Up failed (${baResp.status})`);
  }

  const sessionToken = extractSessionToken(baResp, baBody);
  const guestToken = mcp.isGuest ? mcp.token : null;
  const dto = await fetchJson<ServerAuthResponse>(
    `${mcpBase}/api/auth/better-auth/exchange`,
    {
      method: 'POST',
      body: JSON.stringify({
        sessionToken,
        deviceId: mcp.deviceId,
        guestToken,
      }),
    },
  );

  return applyMcpAuthDto(
    { ...mcp, authMode, betterAuthUrl },
    dto,
    sessionToken,
  );
}

export async function signInWithBetterAuth(
  mcp: McpConfigState,
  email: string,
  password: string,
): Promise<McpConfigState> {
  const { mcpBase, baBase, authMode, betterAuthUrl } =
    await resolveBetterAuthBase(mcp);

  const baResp = await fetchWithTimeout(`${baBase}/api/auth/sign-in/email`, {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({
      email: email.trim(),
      password,
    }),
  });
  const baBody = (await baResp.json().catch(() => ({}))) as {
    token?: string | null;
    message?: string;
  };
  if (!baResp.ok) {
    throw new Error(baBody.message || `Better Auth Sign In failed (${baResp.status})`);
  }

  const sessionToken = extractSessionToken(baResp, baBody);
  const dto = await fetchJson<ServerAuthResponse>(
    `${mcpBase}/api/auth/better-auth/exchange`,
    {
      method: 'POST',
      body: JSON.stringify({
        sessionToken,
        deviceId: mcp.deviceId,
      }),
    },
  );

  return applyMcpAuthDto(
    { ...mcp, authMode, betterAuthUrl },
    dto,
    sessionToken,
  );
}

export async function signOutBetterAuth(mcp: McpConfigState): Promise<void> {
  const baRaw = mcp.betterAuthUrl || mcp.baseUrl || DEFAULT_WORKER_URL;
  const baBase = normalizeServerBase(baRaw);
  const headers: Record<string, string> = {};
  if (mcp.betterAuthSessionToken) {
    headers.Authorization = `Bearer ${mcp.betterAuthSessionToken}`;
  }
  await fetchWithTimeout(`${baBase}/api/auth/sign-out`, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({}),
  }).catch(() => {});
}

export async function deleteBetterAuthAndMcpUser(
  mcp: McpConfigState,
): Promise<void> {
  let deletedViaBetterAuth = false;
  if (mcp.betterAuthSessionToken) {
    const baBase = normalizeServerBase(
      mcp.betterAuthUrl || mcp.baseUrl || DEFAULT_WORKER_URL,
    );
    const resp = await fetchWithTimeout(`${baBase}/api/auth/delete-user`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${mcp.betterAuthSessionToken}` },
      body: JSON.stringify({}),
    }).catch(() => null);
    deletedViaBetterAuth = Boolean(resp?.ok);
  }
  if (!deletedViaBetterAuth && mcp.token) {
    const mcpBase = normalizeServerBase(mcp.baseUrl || DEFAULT_WORKER_URL);
    await fetchWithTimeout(`${mcpBase}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${mcp.token}` },
    }).catch(() => {});
  }
}

export function extractMediaKey(keyOrUrl: string): string | null {
  const cleaned = keyOrUrl.trim();
  if (!cleaned) return null;
  if (!cleaned.includes('://') && !cleaned.startsWith('data:')) {
    return cleaned.replace(/^\/+/, '');
  }
  try {
    const u = new URL(cleaned);
    const parts = u.pathname.split('/').filter(Boolean);
    const fIdx = parts.indexOf('f');
    if (fIdx !== -1 && parts[fIdx + 1]) return parts[fIdx + 1];
    return parts[parts.length - 1] ?? null;
  } catch {
    return null;
  }
}

export async function uploadImageToMedia(
  mcp: McpConfigState,
  dataUrl: string,
  filename?: string,
): Promise<{ url: string; key: string | null }> {
  if (!dataUrl.startsWith('data:image/') || !mcp.token) {
    return { url: dataUrl, key: null };
  }
  try {
    const base = normalizeServerBase(mcp.baseUrl || DEFAULT_WORKER_URL);
    const res = await fetchJson<{ url?: string; key?: string }>(
      `${base}/api/media/upload`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${mcp.token}` },
        body: JSON.stringify({ dataUrl, filename }),
      },
    );
    const finalUrl = res.url && res.url.length > 0 ? res.url : dataUrl;
    const key = res.key ?? extractMediaKey(finalUrl);
    return { url: finalUrl, key };
  } catch {
    return { url: dataUrl, key: null };
  }
}

export async function deleteMediaByKeyOrUrl(
  mcp: McpConfigState,
  keyOrUrl: string,
): Promise<void> {
  if (!mcp.token) return;
  const key = extractMediaKey(keyOrUrl);
  if (!key) return;
  const base = normalizeServerBase(mcp.baseUrl || DEFAULT_WORKER_URL);
  await fetchWithTimeout(`${base}/api/media/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${mcp.token}` },
  }).catch(() => {});
}

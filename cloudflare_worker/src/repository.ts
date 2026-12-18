import { and, eq } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import {
  habitCategories,
  habitCompletions,
  habits,
  mediaObjects,
  schema,
  smarttingoProfiles,
  taskCategories,
  tasks,
  user,
  userTokens,
} from './db/schema';
import {
  deleteFilesFromUploadThing,
  uploadImageToUploadThing,
} from './uploadthing';

export type WorkerDb = DrizzleD1Database<typeof schema>;

export interface UserProfileDto {
  id: string;
  fullName: string;
  email: string | null;
  isGuest: boolean;
  deviceId: string | null;
  mcpSlug: string;
  mcpTokenPrefix: string;
  createdAt: string;
}

export interface SnapshotDto {
  tasks: Array<{
    id: string;
    title: string;
    description: string;
    priority: number;
    category: Record<string, unknown>;
    isCompleted: boolean;
    date: string;
    createdAt: string;
    endTime?: string | null;
    completedAt?: string | null;
    mediaPaths: string[];
    subtasks: Array<{ id: string; title: string; isCompleted: boolean }>;
    repeatConfig?: Record<string, unknown> | null;
    isPinned: boolean;
  }>;
  taskCategories: Array<{
    id: string;
    name: string;
    iconCodePoint: number;
    iconFontFamily?: string | null;
    iconFontPackage?: string | null;
    colorValue: number;
  }>;
  habits: Array<{
    id: string;
    name: string;
    category?: string | null;
    dailyTarget: number;
    frequency: number;
    selectedDays: number[];
    colorValue: number;
    iconCodePoint: number;
    createdAt: string;
  }>;
  habitCategories: Array<{
    id: string;
    name: string;
    iconCodePoint: number;
  }>;
  habitCompletions: Array<{
    habitId: string;
    date: string;
    currentValue: number;
    status: number;
  }>;
  updatedAt: string;
}

const DEFAULT_CATEGORIES: SnapshotDto['taskCategories'] = [
  { id: 'personal', name: 'Personal', iconCodePoint: 0xe491, iconFontFamily: 'MaterialIcons', colorValue: 0xff5c6bc0 },
  { id: 'work', name: 'Work', iconCodePoint: 0xe6f4, iconFontFamily: 'MaterialIcons', colorValue: 0xffef5350 },
  { id: 'shopping', name: 'Shopping', iconCodePoint: 0xe59c, iconFontFamily: 'MaterialIcons', colorValue: 0xffab47bc },
  { id: 'finance', name: 'Finance', iconCodePoint: 0xe227, iconFontFamily: 'MaterialIcons', colorValue: 0xff43a047 },
  { id: 'family', name: 'Family', iconCodePoint: 0xf068, iconFontFamily: 'MaterialIcons', colorValue: 0xffec407a },
  { id: 'education', name: 'Education', iconCodePoint: 0xe559, iconFontFamily: 'MaterialIcons', colorValue: 0xffffa726 },
  { id: 'goals', name: 'Goals', iconCodePoint: 0xe293, iconFontFamily: 'MaterialIcons', colorValue: 0xff0f5257 },
  { id: 'projects', name: 'Projects', iconCodePoint: 0xe0b0, iconFontFamily: 'MaterialIcons', colorValue: 0xff78909c },
  { id: 'health', name: 'Health', iconCodePoint: 0xe25b, iconFontFamily: 'MaterialIcons', colorValue: 0xff26a69a },
  { id: 'hobbies', name: 'Hobbies & Fun', iconCodePoint: 0xe62a, iconFontFamily: 'MaterialIcons', colorValue: 0xff8d6e63 },
];

export function utcNowIso(): string {
  return new Date().toISOString();
}

function randomUrlsafe(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateUserId(): string {
  return `usr_${randomUrlsafe(10)}`;
}

export function generateMcpSlug(): string {
  return `smt_u_${randomUrlsafe(18)}`;
}

export function generateMcpToken(): string {
  return `smt_tok_${randomUrlsafe(24)}`;
}

export function tokenPrefix(raw: string): string {
  return raw.slice(0, 12);
}

export async function sha256Hex(raw: string): Promise<string> {
  const data = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function toProfileDto(row: typeof smarttingoProfiles.$inferSelect): UserProfileDto {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    isGuest: row.isGuest === 1,
    deviceId: row.deviceId,
    mcpSlug: row.mcpSlug,
    mcpTokenPrefix: row.mcpTokenPrefix,
    createdAt: row.createdAt,
  };
}

export function buildMcpBundle(
  baseUrl: string,
  profile: UserProfileDto,
  rawToken: string | null,
) {
  const base = baseUrl.replace(/\/+$/, '');
  const mcpUrl = `${base}/u/${profile.mcpSlug}/mcp`;
  const bearerMcpUrl = `${base}/mcp`;
  const tokenDisplay = rawToken ?? `${profile.mcpTokenPrefix}<your_token>`;
  return {
    mcpUrl,
    bearerMcpUrl,
    tokenPrefix: profile.mcpTokenPrefix,
    token: rawToken,
    transport: 'streamable-http',
    claudeDesktopConfig: {
      mcpServers: {
        smarttingo: { url: mcpUrl },
      },
    },
    cursorConfig: {
      mcpServers: {
        smarttingo: {
          url: bearerMcpUrl,
          headers: { Authorization: `Bearer ${tokenDisplay}` },
        },
      },
    },
    genericHttpConfig: {
      transport: 'streamable-http',
      url: mcpUrl,
      bearerEndpoint: bearerMcpUrl,
      headers: { Authorization: `Bearer ${tokenDisplay}` },
    },
  };
}

async function seedDefaultCategories(db: WorkerDb, userId: string): Promise<void> {
  for (let pos = 0; pos < DEFAULT_CATEGORIES.length; pos++) {
    const cat = DEFAULT_CATEGORIES[pos];
    await db
      .insert(taskCategories)
      .values({
        userId,
        id: cat.id,
        name: cat.name,
        iconCodePoint: cat.iconCodePoint,
        iconFontFamily: cat.iconFontFamily ?? 'MaterialIcons',
        iconFontPackage: cat.iconFontPackage ?? null,
        colorValue: cat.colorValue,
        position: pos,
      })
      .onConflictDoNothing();
  }
}

export async function provisionGuestUser(
  db: WorkerDb,
  deviceId: string,
  fullName = 'Smarttingo User',
): Promise<{ user: UserProfileDto; rawToken: string | null }> {
  const cleanedDevice = deviceId.trim();
  const existing = await db
    .select()
    .from(smarttingoProfiles)
    .where(
      and(
        eq(smarttingoProfiles.deviceId, cleanedDevice),
        eq(smarttingoProfiles.active, 1),
      ),
    )
    .get();

  if (existing) {
    return { user: toProfileDto(existing), rawToken: null };
  }

  const userId = generateUserId();
  const slug = generateMcpSlug();
  const rawToken = generateMcpToken();
  const tokenHash = await sha256Hex(rawToken);
  const now = utcNowIso();

  await db.insert(smarttingoProfiles).values({
    id: userId,
    fullName: fullName.trim() || 'Smarttingo User',
    email: null,
    isGuest: 1,
    deviceId: cleanedDevice,
    mcpSlug: slug,
    mcpTokenHash: tokenHash,
    mcpTokenPrefix: tokenPrefix(rawToken),
    active: 1,
    createdAt: now,
    updatedAt: now,
  });

  await seedDefaultCategories(db, userId);

  const created = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, userId))
    .get();
  if (!created) throw new Error('Failed to create guest profile in D1.');
  return { user: toProfileDto(created), rawToken };
}

export async function ensureRegisteredProfile(
  db: WorkerDb,
  params: {
    externalId: string;
    fullName: string;
    email?: string | null;
    deviceId?: string | null;
    guestToken?: string | null;
    issueFreshToken: boolean;
  },
): Promise<{ user: UserProfileDto; rawToken: string | null }> {
  const extId = params.externalId.trim();
  const normEmail = params.email ? params.email.trim().toLowerCase() : null;
  const cleanName = params.fullName.trim() || 'Smarttingo User';
  const now = utcNowIso();

  const existing = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, extId))
    .get();

  if (existing) {
    const rawToken = params.issueFreshToken ? generateMcpToken() : null;
    await db
      .update(smarttingoProfiles)
      .set({
        fullName: cleanName,
        email: normEmail ?? existing.email,
        isGuest: 0,
        active: 1,
        updatedAt: now,
      })
      .where(eq(smarttingoProfiles.id, extId));

    if (rawToken) {
      const devId = params.deviceId?.trim() || null;
      if (devId) {
        await db
          .delete(userTokens)
          .where(
            and(eq(userTokens.userId, extId), eq(userTokens.deviceId, devId)),
          );
      }
      await db.insert(userTokens).values({
        tokenHash: await sha256Hex(rawToken),
        userId: extId,
        deviceId: devId,
        createdAt: now,
      });
    }

    const updated = await db
      .select()
      .from(smarttingoProfiles)
      .where(eq(smarttingoProfiles.id, extId))
      .get();
    return { user: toProfileDto(updated!), rawToken };
  }

  // Upgrade verified guest workspace ONLY when caller proves ownership via guestToken + deviceId
  if (params.deviceId?.trim() && params.guestToken?.trim().startsWith('smt_tok_')) {
    const guestRow = await db
      .select()
      .from(smarttingoProfiles)
      .where(
        and(
          eq(smarttingoProfiles.deviceId, params.deviceId.trim()),
          eq(smarttingoProfiles.isGuest, 1),
          eq(smarttingoProfiles.active, 1),
        ),
      )
      .get();

    const guestDigest = await sha256Hex(params.guestToken.trim());
    if (guestRow && constantTimeEquals(guestRow.mcpTokenHash, guestDigest)) {
      const oldId = guestRow.id;
      const preservedSlug = guestRow.mcpSlug;
      const rawToken = generateMcpToken();

      await db
        .update(smarttingoProfiles)
        .set({
          mcpSlug: `__migrating_${oldId}`,
          mcpTokenHash: `__migrating_${oldId}`,
        })
        .where(eq(smarttingoProfiles.id, oldId));

      await db.insert(smarttingoProfiles).values({
        id: extId,
        fullName: cleanName,
        email: normEmail,
        isGuest: 0,
        deviceId: null,
        mcpSlug: preservedSlug,
        mcpTokenHash: await sha256Hex(rawToken),
        mcpTokenPrefix: tokenPrefix(rawToken),
        active: 1,
        createdAt: guestRow.createdAt,
        updatedAt: now,
      });

      await db.update(taskCategories).set({ userId: extId }).where(eq(taskCategories.userId, oldId));
      await db.update(tasks).set({ userId: extId }).where(eq(tasks.userId, oldId));
      await db.update(habits).set({ userId: extId }).where(eq(habits.userId, oldId));
      await db.update(habitCategories).set({ userId: extId }).where(eq(habitCategories.userId, oldId));
      await db.update(habitCompletions).set({ userId: extId }).where(eq(habitCompletions.userId, oldId));
      await db.update(mediaObjects).set({ userId: extId }).where(eq(mediaObjects.userId, oldId));
      await db.delete(smarttingoProfiles).where(eq(smarttingoProfiles.id, oldId));

      const created = await db
        .select()
        .from(smarttingoProfiles)
        .where(eq(smarttingoProfiles.id, extId))
        .get();
      return { user: toProfileDto(created!), rawToken };
    }
  }

  let bindDeviceId: string | null = null;
  if (params.deviceId?.trim()) {
    const devTaken = await db
      .select({ id: smarttingoProfiles.id })
      .from(smarttingoProfiles)
      .where(eq(smarttingoProfiles.deviceId, params.deviceId.trim()))
      .get();
    if (!devTaken) bindDeviceId = params.deviceId.trim();
  }

  const slug = generateMcpSlug();
  const rawToken = generateMcpToken();
  await db.insert(smarttingoProfiles).values({
    id: extId,
    fullName: cleanName,
    email: normEmail,
    isGuest: 0,
    deviceId: bindDeviceId,
    mcpSlug: slug,
    mcpTokenHash: await sha256Hex(rawToken),
    mcpTokenPrefix: tokenPrefix(rawToken),
    active: 1,
    createdAt: now,
    updatedAt: now,
  });

  await seedDefaultCategories(db, extId);
  const created = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, extId))
    .get();
  return { user: toProfileDto(created!), rawToken };
}

export async function resolveMcpToken(
  db: WorkerDb,
  token: string,
): Promise<UserProfileDto | null> {
  const cleaned = token.trim();
  if (!cleaned.startsWith('smt_tok_')) return null;
  const digest = await sha256Hex(cleaned);

  const primary = await db
    .select()
    .from(smarttingoProfiles)
    .where(
      and(
        eq(smarttingoProfiles.mcpTokenHash, digest),
        eq(smarttingoProfiles.active, 1),
      ),
    )
    .get();
  if (primary && constantTimeEquals(primary.mcpTokenHash, digest)) {
    return toProfileDto(primary);
  }

  const devTok = await db
    .select()
    .from(userTokens)
    .where(eq(userTokens.tokenHash, digest))
    .get();
  if (!devTok || !constantTimeEquals(devTok.tokenHash, digest)) return null;

  const owner = await db
    .select()
    .from(smarttingoProfiles)
    .where(
      and(
        eq(smarttingoProfiles.id, devTok.userId),
        eq(smarttingoProfiles.active, 1),
      ),
    )
    .get();
  return owner ? toProfileDto(owner) : null;
}

export async function resolveMcpSlug(
  db: WorkerDb,
  slug: string,
): Promise<UserProfileDto | null> {
  const cleaned = slug.trim();
  if (!cleaned.startsWith('smt_u_')) return null;
  const row = await db
    .select()
    .from(smarttingoProfiles)
    .where(
      and(
        eq(smarttingoProfiles.mcpSlug, cleaned),
        eq(smarttingoProfiles.active, 1),
      ),
    )
    .get();
  if (!row || !constantTimeEquals(row.mcpSlug, cleaned)) return null;
  return toProfileDto(row);
}

export async function rotateMcpCredentials(
  db: WorkerDb,
  userId: string,
  opts: { rotateSlug: boolean; rotateToken: boolean },
): Promise<{ user: UserProfileDto; rawToken: string | null }> {
  const current = await db
    .select()
    .from(smarttingoProfiles)
    .where(and(eq(smarttingoProfiles.id, userId), eq(smarttingoProfiles.active, 1)))
    .get();
  if (!current) throw new Error('User not found.');

  const nextSlug = opts.rotateSlug ? generateMcpSlug() : current.mcpSlug;
  const rawToken = opts.rotateToken ? generateMcpToken() : null;
  const nextHash = rawToken ? await sha256Hex(rawToken) : current.mcpTokenHash;
  const nextPrefix = rawToken ? tokenPrefix(rawToken) : current.mcpTokenPrefix;

  if (opts.rotateToken) {
    await db.delete(userTokens).where(eq(userTokens.userId, userId));
  }

  await db
    .update(smarttingoProfiles)
    .set({
      mcpSlug: nextSlug,
      mcpTokenHash: nextHash,
      mcpTokenPrefix: nextPrefix,
      updatedAt: utcNowIso(),
    })
    .where(eq(smarttingoProfiles.id, userId));

  const updated = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, userId))
    .get();
  return { user: toProfileDto(updated!), rawToken };
}

export async function updateUserProfile(
  db: WorkerDb,
  userId: string,
  params: { fullName?: string | null; email?: string | null },
): Promise<UserProfileDto> {
  const current = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, userId))
    .get();
  if (!current) throw new Error('User not found.');

  const nextName = params.fullName?.trim() || current.fullName;
  const nextEmail =
    params.email !== undefined
      ? params.email?.trim().toLowerCase() || null
      : current.email;

  await db
    .update(smarttingoProfiles)
    .set({ fullName: nextName, email: nextEmail, updatedAt: utcNowIso() })
    .where(eq(smarttingoProfiles.id, userId));

  const updated = await db
    .select()
    .from(smarttingoProfiles)
    .where(eq(smarttingoProfiles.id, userId))
    .get();
  return toProfileDto(updated!);
}

export async function deleteWorkspaceByUserId(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  userId: string,
): Promise<void> {
  const mediaRows = await db
    .select({ objectKey: mediaObjects.objectKey })
    .from(mediaObjects)
    .where(eq(mediaObjects.userId, userId));
  if (mediaRows.length > 0) {
    await deleteFilesFromUploadThing(
      uploadThingToken,
      mediaRows.map((m) => m.objectKey),
    ).catch(() => {});
  }
  await db.batch([
    db.delete(smarttingoProfiles).where(eq(smarttingoProfiles.id, userId)),
    db.delete(user).where(eq(user.id, userId)),
  ]);
}

export async function exportSnapshot(
  db: WorkerDb,
  userId: string,
): Promise<SnapshotDto> {
  const [catRows, taskRows, habitRows, habitCatRows, compRows] = await Promise.all([
    db.select().from(taskCategories).where(eq(taskCategories.userId, userId)),
    db.select().from(tasks).where(eq(tasks.userId, userId)),
    db.select().from(habits).where(eq(habits.userId, userId)),
    db.select().from(habitCategories).where(eq(habitCategories.userId, userId)),
    db.select().from(habitCompletions).where(eq(habitCompletions.userId, userId)),
  ]);

  catRows.sort((a, b) => a.position - b.position);

  return {
    tasks: taskRows.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      priority: t.priority,
      category: JSON.parse(t.categoryJson) as Record<string, unknown>,
      isCompleted: t.isCompleted === 1,
      date: t.dueDate,
      createdAt: t.createdAt,
      endTime: t.endTime,
      completedAt: t.completedAt,
      mediaPaths: JSON.parse(t.mediaPathsJson) as string[],
      subtasks: JSON.parse(t.subtasksJson) as Array<{
        id: string;
        title: string;
        isCompleted: boolean;
      }>,
      repeatConfig: t.repeatConfigJson
        ? (JSON.parse(t.repeatConfigJson) as Record<string, unknown>)
        : null,
      isPinned: t.isPinned === 1,
    })),
    taskCategories: catRows.map((c) => ({
      id: c.id,
      name: c.name,
      iconCodePoint: c.iconCodePoint,
      iconFontFamily: c.iconFontFamily,
      iconFontPackage: c.iconFontPackage,
      colorValue: c.colorValue,
    })),
    habits: habitRows.map((h) => ({
      id: h.id,
      name: h.name,
      category: h.category,
      dailyTarget: h.dailyTarget,
      frequency: h.frequency,
      selectedDays: JSON.parse(h.selectedDaysJson) as number[],
      colorValue: h.colorValue,
      iconCodePoint: h.iconCodePoint,
      createdAt: h.createdAt,
    })),
    habitCategories: habitCatRows.map((hc) => ({
      id: hc.id,
      name: hc.name,
      iconCodePoint: hc.iconCodePoint,
    })),
    habitCompletions: compRows.map((hc) => ({
      habitId: hc.habitId,
      date: hc.completionDate,
      currentValue: hc.currentValue,
      status: hc.status,
    })),
    updatedAt: utcNowIso(),
  };
}

export async function storeMediaInUploadThing(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  userId: string,
  bytes: Uint8Array,
  contentType: string,
  filename?: string,
): Promise<{ key: string; url: string }> {
  const uploaded = await uploadImageToUploadThing(
    uploadThingToken,
    bytes,
    contentType,
    filename,
  );

  await db.insert(mediaObjects).values({
    objectKey: uploaded.key,
    userId,
    contentType,
    sizeBytes: bytes.byteLength,
    createdAt: utcNowIso(),
  });

  return uploaded;
}

export async function deleteMediaByKeyForUser(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  userId: string,
  fileKey: string,
): Promise<'deleted' | 'forbidden' | 'not_found'> {
  const cleanKey = fileKey.trim();
  if (!cleanKey) return 'not_found';

  const row = await db
    .select()
    .from(mediaObjects)
    .where(eq(mediaObjects.objectKey, cleanKey))
    .get();

  if (!row) return 'not_found';
  if (row.userId !== userId) return 'forbidden';

  await deleteFilesFromUploadThing(uploadThingToken, [cleanKey]);
  await db
    .delete(mediaObjects)
    .where(
      and(eq(mediaObjects.objectKey, cleanKey), eq(mediaObjects.userId, userId)),
    );

  return 'deleted';
}

async function offloadDataUrlToUploadThing(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  userId: string,
  rawPath: string,
): Promise<string> {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(rawPath);
  if (!match) return rawPath;

  const contentType = match[1];
  const binStr = atob(match[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const uploaded = await storeMediaInUploadThing(
    db,
    uploadThingToken,
    userId,
    bytes,
    contentType,
  );
  return uploaded.url;
}

export async function replaceSnapshot(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  userId: string,
  snap: SnapshotDto,
): Promise<SnapshotDto> {
  // Never store large base64 images inside D1 — offload inline data URIs to UploadThing
  // Isolate per-image offload errors so a single failure never blocks task sync.
  for (const t of snap.tasks) {
    if (Array.isArray(t.mediaPaths) && t.mediaPaths.length > 0) {
      const sanitized: string[] = [];
      for (const mp of t.mediaPaths) {
        if (typeof mp !== 'string' || !mp.trim()) continue;
        if (mp.startsWith('data:image/')) {
          try {
            const uploadedUrl = await offloadDataUrlToUploadThing(
              db,
              uploadThingToken,
              userId,
              mp,
            );
            sanitized.push(uploadedUrl);
          } catch {
            // Retain small data URL if offload failed transiently; drop oversized raw payloads
            if (mp.length <= 262_144) {
              sanitized.push(mp);
            }
          }
        } else {
          sanitized.push(mp);
        }
      }
      t.mediaPaths = sanitized;
    }
  }

  const stmts: BatchItem<'sqlite'>[] = [
    db.delete(taskCategories).where(eq(taskCategories.userId, userId)),
    ...snap.taskCategories.map((c, pos) =>
      db.insert(taskCategories).values({
        userId,
        id: c.id,
        name: c.name,
        iconCodePoint: c.iconCodePoint,
        iconFontFamily: c.iconFontFamily ?? null,
        iconFontPackage: c.iconFontPackage ?? null,
        colorValue: c.colorValue,
        position: pos,
      }),
    ),
    db.delete(tasks).where(eq(tasks.userId, userId)),
    ...snap.tasks.map((t) =>
      db.insert(tasks).values({
        userId,
        id: t.id,
        title: t.title,
        description: t.description ?? '',
        priority: t.priority ?? 0,
        categoryJson: JSON.stringify(t.category),
        isCompleted: t.isCompleted ? 1 : 0,
        dueDate: t.date,
        createdAt: t.createdAt,
        endTime: t.endTime ?? null,
        completedAt: t.completedAt ?? null,
        mediaPathsJson: JSON.stringify(t.mediaPaths ?? []),
        subtasksJson: JSON.stringify(t.subtasks ?? []),
        repeatConfigJson: t.repeatConfig ? JSON.stringify(t.repeatConfig) : null,
        isPinned: t.isPinned ? 1 : 0,
      }),
    ),
    db.delete(habits).where(eq(habits.userId, userId)),
    ...snap.habits.map((h) =>
      db.insert(habits).values({
        userId,
        id: h.id,
        name: h.name,
        category: h.category ?? null,
        dailyTarget: h.dailyTarget ?? 1,
        frequency: h.frequency ?? 0,
        selectedDaysJson: JSON.stringify(h.selectedDays ?? [1, 2, 3, 4, 5, 6, 7]),
        colorValue: h.colorValue,
        iconCodePoint: h.iconCodePoint,
        createdAt: h.createdAt,
      }),
    ),
    db.delete(habitCategories).where(eq(habitCategories.userId, userId)),
    ...(snap.habitCategories ?? []).map((hc) =>
      db.insert(habitCategories).values({
        userId,
        id: hc.id,
        name: hc.name,
        iconCodePoint: hc.iconCodePoint,
      }),
    ),
    db.delete(habitCompletions).where(eq(habitCompletions.userId, userId)),
    ...(snap.habitCompletions ?? []).map((comp) =>
      db.insert(habitCompletions).values({
        userId,
        habitId: comp.habitId,
        completionDate: comp.date,
        currentValue: comp.currentValue ?? 1,
        status: comp.status ?? 0,
      }),
    ),
  ];

  const [first, ...rest] = stmts;
  if (first) {
    await db.batch([first, ...rest]);
  }

  return exportSnapshot(db, userId);
}

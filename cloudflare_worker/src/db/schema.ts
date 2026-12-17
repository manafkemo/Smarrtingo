import { relations, sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// ── Better Auth Core Tables (Generated from Better Auth CLI + Explicit Indexes) ─

export const user = sqliteTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: integer('email_verified', { mode: 'boolean' })
      .default(false)
      .notNull(),
    image: text('image'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [uniqueIndex('idx_user_email').on(t.email)],
);

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('idx_session_token').on(t.token),
    index('idx_session_user_id').on(t.userId),
  ],
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    scope: text('scope'),
    password: text('password'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_account_user_id').on(t.userId)],
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index('idx_verification_identifier').on(t.identifier)],
);

export const jwks = sqliteTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
  alg: text('alg'),
  crv: text('crv'),
});

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

// ── Smarttingo Multi-Tenant Workspace Tables (D1 / SQLite) ───────────────────

export const smarttingoProfiles = sqliteTable(
  'smarttingo_profiles',
  {
    id: text('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    isGuest: integer('is_guest').notNull().default(1),
    deviceId: text('device_id'),
    mcpSlug: text('mcp_slug').notNull(),
    mcpTokenHash: text('mcp_token_hash').notNull(),
    mcpTokenPrefix: text('mcp_token_prefix').notNull(),
    active: integer('active').notNull().default(1),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('idx_profiles_email').on(t.email),
    uniqueIndex('idx_profiles_device_id').on(t.deviceId),
    uniqueIndex('idx_profiles_mcp_slug').on(t.mcpSlug),
    uniqueIndex('idx_profiles_mcp_token_hash').on(t.mcpTokenHash),
  ],
);

export const userTokens = sqliteTable(
  'user_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    deviceId: text('device_id'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('idx_user_tokens_user_id').on(t.userId)],
);

export const taskCategories = sqliteTable(
  'task_categories',
  {
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    iconCodePoint: integer('icon_code_point').notNull(),
    iconFontFamily: text('icon_font_family'),
    iconFontPackage: text('icon_font_package'),
    colorValue: integer('color_value').notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const tasks = sqliteTable(
  'tasks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    priority: integer('priority').notNull().default(0),
    categoryJson: text('category_json').notNull(),
    isCompleted: integer('is_completed').notNull().default(0),
    dueDate: text('due_date').notNull(),
    createdAt: text('created_at').notNull(),
    endTime: text('end_time'),
    completedAt: text('completed_at'),
    // Stores UploadThing attachment URLs (https://.../f/<key>), never large base64 blobs
    mediaPathsJson: text('media_paths_json').notNull().default('[]'),
    subtasksJson: text('subtasks_json').notNull().default('[]'),
    repeatConfigJson: text('repeat_config_json'),
    isPinned: integer('is_pinned').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index('idx_tasks_user_status').on(t.userId, t.isCompleted, t.isPinned),
  ],
);

export const habits = sqliteTable(
  'habits',
  {
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    category: text('category'),
    dailyTarget: integer('daily_target').notNull().default(1),
    frequency: integer('frequency').notNull().default(0),
    selectedDaysJson: text('selected_days_json')
      .notNull()
      .default('[1,2,3,4,5,6,7]'),
    colorValue: integer('color_value').notNull(),
    iconCodePoint: integer('icon_code_point').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const habitCategories = sqliteTable(
  'habit_categories',
  {
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    iconCodePoint: integer('icon_code_point').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const habitCompletions = sqliteTable(
  'habit_completions',
  {
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    habitId: text('habit_id').notNull(),
    completionDate: text('completion_date').notNull(),
    currentValue: integer('current_value').notNull().default(1),
    status: integer('status').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.habitId, t.completionDate] })],
);

export const mediaObjects = sqliteTable(
  'media_objects',
  {
    objectKey: text('object_key').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => smarttingoProfiles.id, { onDelete: 'cascade' }),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('idx_media_user_id').on(t.userId)],
);

export const schema = {
  user,
  session,
  account,
  verification,
  jwks,
  smarttingoProfiles,
  userTokens,
  taskCategories,
  tasks,
  habits,
  habitCategories,
  habitCompletions,
  mediaObjects,
};

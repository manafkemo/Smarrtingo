import type { SmarttingoApi } from '@smarttingo/app/platform';
import type {
  AiAssistantResponse,
  AppState,
  EmergencyActionResult,
  Habit,
  McpConfigState,
  Task,
  TaskCategory,
} from '@smarttingo/app/types';
import { localYmd } from '@smarttingo/app/types';
import { computeAnalytics } from '@smarttingo/app/utils/analytics';
import {
  DEFAULT_WORKER_URL,
  ServerAuthResponse,
  ServerSnapshotResponse,
  applyMcpAuthDto,
  deleteBetterAuthAndMcpUser,
  deleteMediaByKeyOrUrl,
  fetchJson,
  fetchWithTimeout,
  normalizeServerBase,
  resolveBetterAuthBase,
  signInWithBetterAuth,
  signOutBetterAuth,
  signUpWithBetterAuth,
  uploadImageToMedia,
} from '@smarttingo/app/utils/betterAuthClient';
import { getDayOccurrences, getNextOccurrence } from '@smarttingo/app/utils/recurrence';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
} from './webStorage';

const DEFAULT_CATEGORIES: TaskCategory[] = [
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

const TODAY_CATEGORY: TaskCategory = {
  id: 'today',
  name: 'Today',
  iconCodePoint: 0xe123,
  iconFontFamily: 'MaterialIcons',
  colorValue: 0xff0f5257,
};

function createDeviceId(): string {
  return `web_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function defaultMcpState(
  baseUrl = DEFAULT_WORKER_URL,
  betterAuthUrl = DEFAULT_WORKER_URL,
): McpConfigState {
  return {
    baseUrl,
    deviceId: createDeviceId(),
    userId: null,
    fullName: 'Guest User',
    email: null,
    isGuest: true,
    mcpSlug: null,
    mcpUrl: `${baseUrl}/u/<your_mcp_slug>/mcp`,
    bearerMcpUrl: `${baseUrl}/mcp`,
    token: null,
    tokenPrefix: 'smt_tok_',
    isConnected: false,
    bannerDismissed: false,
    authMode: 'better_auth',
    betterAuthUrl,
    betterAuthSessionToken: null,
    lastSyncAt: null,
    lastError: null,
  };
}

function seedInitialState(onboardingCompleted = false): AppState {
  const now = new Date();
  const today = localYmd(now);
  const yesterday = localYmd(new Date(now.getTime() - 86400000));
  const tomorrow = localYmd(new Date(now.getTime() + 86400000));
  const nowIso = now.toISOString();

  return {
    onboardingCompleted,
    darkMode: false,
    taskCategories: DEFAULT_CATEGORIES,
    tasks: [
      {
        id: 'tsk_1',
        title: 'Connect Claude or Cursor via your unique MCP URL',
        description: 'Open MCP Setup above to copy your Streamable HTTP JSON or copy an agent prompt.',
        priority: 3,
        category: DEFAULT_CATEGORIES[1],
        isCompleted: false,
        date: `${today}T10:00:00`,
        createdAt: nowIso,
        endTime: '11:30',
        completedAt: null,
        mediaPaths: [],
        subtasks: [
          { id: 'sub_1', title: 'Inspect your personal /u/{slug}/mcp endpoint', isCompleted: true },
          { id: 'sub_2', title: 'Drag quadrants in Matrix or start the 60m rotary dial', isCompleted: false },
        ],
        repeatConfig: null,
        isPinned: true,
      },
      {
        id: 'tsk_2',
        title: 'Review weekly goals & repeating cadence',
        description: 'Stored offline in IndexedDB and synced automatically to your Python MCP server.',
        priority: 2,
        category: DEFAULT_CATEGORIES[6],
        isCompleted: false,
        date: `${today}T14:00:00`,
        createdAt: nowIso,
        endTime: '15:00',
        completedAt: null,
        mediaPaths: [],
        subtasks: [],
        repeatConfig: {
          frequency: 1,
          repeatOn: [1, 3, 5],
          repeatMonths: [],
          interval: 1,
          endDate: null,
          occurrences: null,
        },
        isPinned: false,
      },
      {
        id: 'tsk_3',
        title: 'Prepare release checklist & share card',
        description: 'Use the Share icon on any task to export a crisp branded PNG achievement card.',
        priority: 1,
        category: DEFAULT_CATEGORIES[7],
        isCompleted: false,
        date: `${tomorrow}T09:30:00`,
        createdAt: nowIso,
        endTime: null,
        completedAt: null,
        mediaPaths: [],
        subtasks: [],
        repeatConfig: null,
        isPinned: false,
      },
    ],
    habits: [
      {
        id: 'hab_1',
        name: 'Deep Work Block (90m)',
        category: 'Focus',
        dailyTarget: 1,
        frequency: 0,
        selectedDays: [1, 2, 3, 4, 5, 6, 7],
        colorValue: 0xff0f5257,
        iconCodePoint: 0xef5e,
        createdAt: nowIso,
      },
      {
        id: 'hab_2',
        name: 'Hydration (8 glasses)',
        category: 'Health',
        dailyTarget: 8,
        frequency: 0,
        selectedDays: [1, 2, 3, 4, 5, 6, 7],
        colorValue: 0xff26a69a,
        iconCodePoint: 0xe798,
        createdAt: nowIso,
      },
    ],
    habitCategories: [],
    habitCompletions: [
      { habitId: 'hab_1', date: `${yesterday}T00:00:00`, currentValue: 1, status: 1 },
      { habitId: 'hab_1', date: `${today}T00:00:00`, currentValue: 1, status: 1 },
      { habitId: 'hab_2', date: `${today}T00:00:00`, currentValue: 5, status: 0 },
    ],
    focusSessions: [
      {
        id: 'fs_1',
        taskType: 'Deep Work',
        durationMinutes: 25,
        xpEarned: 250,
        completedAt: nowIso,
      },
    ],
    mcp: defaultMcpState(),
    ai: { geminiApiKey: '', deepseekApiKey: '', preferredProvider: 'local' },
  };
}

let inMemoryState: AppState | null = null;

async function ensureState(): Promise<AppState> {
  if (inMemoryState) return inMemoryState;
  const loaded = await loadPersistedState();
  if (loaded) {
    inMemoryState = loaded;
    return loaded;
  }
  const seeded = seedInitialState(false);
  inMemoryState = await savePersistedState(seeded);
  return inMemoryState;
}

async function commitState(next: AppState): Promise<AppState> {
  inMemoryState = next;
  return savePersistedState(next);
}

async function pullSnapshotInto(state: AppState): Promise<AppState> {
  if (!state.mcp.token) return state;
  const base = normalizeServerBase(state.mcp.baseUrl);
  const remote = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${state.mcp.token}` },
  });
  const next: AppState = {
    ...state,
    tasks: remote.tasks ?? state.tasks,
    taskCategories:
      remote.taskCategories && remote.taskCategories.length > 0
        ? remote.taskCategories
        : state.taskCategories,
    habits: remote.habits ?? state.habits,
    habitCategories: remote.habitCategories ?? state.habitCategories,
    habitCompletions: remote.habitCompletions ?? state.habitCompletions,
    mcp: {
      ...state.mcp,
      isConnected: true,
      lastSyncAt: new Date().toISOString(),
      lastError: null,
    },
  };
  return commitState(next);
}

export const webApi: SmarttingoApi = {
  getAppState: () => ensureState(),

  getAnalytics: async () => computeAnalytics(await ensureState()),

  completeOnboarding: async (completed) => {
    const s = await ensureState();
    return commitState({ ...s, onboardingCompleted: completed });
  },

  toggleTheme: async (darkMode) => {
    const s = await ensureState();
    return commitState({ ...s, darkMode });
  },

  setMcpBannerDismissed: async (dismissed) => {
    const s = await ensureState();
    return commitState({ ...s, mcp: { ...s.mcp, bannerDismissed: dismissed } });
  },

  saveAiSettings: async (geminiApiKey, deepseekApiKey, preferredProvider) => {
    const s = await ensureState();
    return commitState({
      ...s,
      ai: { geminiApiKey, deepseekApiKey, preferredProvider },
    });
  },

  updateUserProfile: async (fullName, email) => {
    const s = await ensureState();
    const trimmedName = fullName.trim() || s.mcp.fullName;
    const trimmedEmail = email?.trim() || null;

    if (s.mcp.token) {
      try {
        const base = normalizeServerBase(s.mcp.baseUrl);
        await fetchJson(`${base}/api/users/me`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${s.mcp.token}` },
          body: JSON.stringify({ fullName: trimmedName, email: trimmedEmail }),
        });
      } catch {
        // Persist locally offline
      }
    }

    return commitState({
      ...s,
      mcp: { ...s.mcp, fullName: trimmedName, email: trimmedEmail },
    });
  },

  createTask: async (inp) => {
    const s = await ensureState();
    const cat =
      inp.categoryId === 'today'
        ? TODAY_CATEGORY
        : s.taskCategories.find((c) => c.id === inp.categoryId) ?? TODAY_CATEGORY;
    const created: Task = {
      id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: inp.title,
      description: inp.description || '',
      priority: inp.priority ?? 0,
      category: cat,
      isCompleted: false,
      date: inp.date,
      createdAt: new Date().toISOString(),
      endTime: inp.endTime ?? null,
      completedAt: null,
      mediaPaths: inp.mediaPaths ?? [],
      mediaKeys: inp.mediaKeys ?? [],
      subtasks: (inp.subtasks ?? []).map((t, idx) => ({
        id: `sub_${Date.now()}_${idx}`,
        title: t,
        isCompleted: false,
      })),
      repeatConfig: inp.repeatConfig ?? null,
      isPinned: Boolean(inp.isPinned),
    };
    return commitState({ ...s, tasks: [created, ...s.tasks] });
  },

  updateTask: async (task) => {
    const s = await ensureState();
    return commitState({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? task : t)),
    });
  },

  deleteTask: async (taskId) => {
    const s = await ensureState();
    return commitState({
      ...s,
      tasks: s.tasks.filter((t) => t.id !== taskId),
    });
  },

  reorderTasks: async (orderedIds) => {
    const s = await ensureState();
    const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
    const nextTasks = [...s.tasks].sort((a, b) => {
      const ra = rank.get(a.id) ?? 99999;
      const rb = rank.get(b.id) ?? 99999;
      return ra - rb;
    });
    return commitState({ ...s, tasks: nextTasks });
  },

  toggleTaskPin: async (taskId) => {
    const s = await ensureState();
    return commitState({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId ? { ...t, isPinned: !t.isPinned } : t,
      ),
    });
  },

  toggleTaskCompletion: async (taskId) => {
    const s = await ensureState();
    const target = s.tasks.find((t) => t.id === taskId);
    if (!target) return s;

    const nowCompleted = !target.isCompleted;
    const updatedTasks = s.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            isCompleted: nowCompleted,
            completedAt: nowCompleted ? new Date().toISOString() : null,
          }
        : t,
    );

    if (nowCompleted && target.repeatConfig) {
      const nextDate = getNextOccurrence(target);
      if (nextDate) {
        const nextOcc =
          target.repeatConfig.occurrences != null
            ? target.repeatConfig.occurrences - 1
            : null;
        const alreadySpawned = updatedTasks.some(
          (t) =>
            !t.isCompleted &&
            t.title === target.title &&
            t.date.slice(0, 10) === nextDate.slice(0, 10),
        );
        if (!alreadySpawned) {
          updatedTasks.unshift({
            ...target,
            id: `tsk_${Date.now()}_rec`,
            isCompleted: false,
            completedAt: null,
            date: nextDate,
            createdAt: new Date().toISOString(),
            repeatConfig: { ...target.repeatConfig, occurrences: nextOcc },
            subtasks: target.subtasks.map((st) => ({ ...st, isCompleted: false })),
          });
        }
      }
    }

    return commitState({ ...s, tasks: updatedTasks });
  },

  toggleSubtaskCompletion: async (taskId, subtaskId) => {
    const s = await ensureState();
    return commitState({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((sub) =>
                sub.id === subtaskId
                  ? { ...sub, isCompleted: !sub.isCompleted }
                  : sub,
              ),
            }
          : t,
      ),
    });
  },

  addSubtask: async (taskId, title) => {
    const s = await ensureState();
    return commitState({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: `sub_${Date.now()}`, title, isCompleted: false },
              ],
            }
          : t,
      ),
    });
  },

  createTaskCategory: async (name, colorValue, iconCodePoint) => {
    const s = await ensureState();
    const cat: TaskCategory = {
      id: `cat_${Date.now()}`,
      name,
      colorValue,
      iconCodePoint,
      iconFontFamily: 'MaterialIcons',
    };
    return commitState({ ...s, taskCategories: [...s.taskCategories, cat] });
  },

  updateTaskCategory: async (category) => {
    const s = await ensureState();
    return commitState({
      ...s,
      taskCategories: s.taskCategories.map((c) =>
        c.id === category.id ? category : c,
      ),
      tasks: s.tasks.map((t) =>
        t.category.id === category.id ? { ...t, category } : t,
      ),
    });
  },

  deleteTaskCategory: async (categoryId) => {
    const s = await ensureState();
    return commitState({
      ...s,
      taskCategories: s.taskCategories.filter((c) => c.id !== categoryId),
    });
  },

  createHabit: async (inp) => {
    const s = await ensureState();
    const created: Habit = {
      ...inp,
      id: `hab_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    return commitState({ ...s, habits: [...s.habits, created] });
  },

  updateHabit: async (habit) => {
    const s = await ensureState();
    return commitState({
      ...s,
      habits: s.habits.map((h) => (h.id === habit.id ? habit : h)),
    });
  },

  deleteHabit: async (habitId) => {
    const s = await ensureState();
    return commitState({
      ...s,
      habits: s.habits.filter((h) => h.id !== habitId),
      habitCompletions: s.habitCompletions.filter((c) => c.habitId !== habitId),
    });
  },

  incrementHabitProgress: async (habitId) => {
    const s = await ensureState();
    const habit = s.habits.find((h) => h.id === habitId);
    if (!habit) return s;

    const today = localYmd(new Date());
    const existing = s.habitCompletions.find(
      (c) => c.habitId === habit.id && c.date.slice(0, 10) === today,
    );
    const cur = existing?.currentValue ?? 0;
    const nextVal = cur >= habit.dailyTarget ? 0 : cur + 1;
    const status = nextVal >= habit.dailyTarget ? 1 : 0;

    const nextCompletions = existing
      ? s.habitCompletions.map((c) =>
          c.habitId === habit.id && c.date.slice(0, 10) === today
            ? { ...c, currentValue: nextVal, status }
            : c,
        )
      : [
          ...s.habitCompletions,
          { habitId: habit.id, date: `${today}T00:00:00`, currentValue: nextVal, status },
        ];

    return commitState({ ...s, habitCompletions: nextCompletions });
  },

  setHabitCompletionValue: async (habitId, value) => {
    const s = await ensureState();
    const habit = s.habits.find((h) => h.id === habitId);
    const target = habit?.dailyTarget ?? 1;
    const today = localYmd(new Date());
    const status = value >= target ? 1 : 0;

    const exists = s.habitCompletions.some(
      (c) => c.habitId === habitId && c.date.slice(0, 10) === today,
    );

    const nextCompletions = exists
      ? s.habitCompletions.map((c) =>
          c.habitId === habitId && c.date.slice(0, 10) === today
            ? { ...c, currentValue: value, status }
            : c,
        )
      : [
          ...s.habitCompletions,
          { habitId, date: `${today}T00:00:00`, currentValue: value, status },
        ];

    return commitState({ ...s, habitCompletions: nextCompletions });
  },

  recordFocusSession: async (taskType, durationMinutes) => {
    const s = await ensureState();
    return commitState({
      ...s,
      focusSessions: [
        ...s.focusSessions,
        {
          id: `fs_${Date.now()}`,
          taskType,
          durationMinutes,
          xpEarned: durationMinutes * 10,
          completedAt: new Date().toISOString(),
        },
      ],
    });
  },

  getCalendarDayOccurrences: async (dateYmd) => {
    const s = await ensureState();
    return getDayOccurrences(s.tasks, dateYmd);
  },

  aiChatAssistant: async (prompt) => {
    const res: AiAssistantResponse = {
      reply: 'Local task breakdown ready.',
      suggestedTasks: [
        {
          title: prompt || 'Focus step',
          description: '',
          priority: 2,
          subtasks: ['Outline key outcome', 'Complete first 5-minute action'],
        },
      ],
    };
    return res;
  },

  aiEmergencyAction: async (stuckOn) => {
    const s = await ensureState();
    const topTask = [...s.tasks]
      .filter((t) => !t.isCompleted)
      .sort((a, b) => b.priority - a.priority || a.date.localeCompare(b.date))[0];
    const target = stuckOn?.trim() || topTask?.title || 'your highest-priority task';
    const res: EmergencyActionResult = {
      action: `Open "${target}", complete ONLY the very first concrete step for 5 minutes, and stop.`,
      duration: '5 min',
      minutes: 5,
    };
    return res;
  },

  mcpConnect: async (serverUrl) => {
    const s = await ensureState();
    const baseUrl = normalizeServerBase(serverUrl ?? s.mcp.baseUrl);
    let nextMcp: McpConfigState = { ...s.mcp, baseUrl, lastError: null };

    try {
      const { mcpBase, baBase, authMode, betterAuthUrl } =
        await resolveBetterAuthBase(nextMcp);
      nextMcp = { ...nextMcp, authMode, betterAuthUrl };

      // Check existing Better Auth browser cookie or stored session token first
      if (nextMcp.betterAuthSessionToken || authMode === 'better_auth') {
        try {
          const headers: Record<string, string> = {};
          if (nextMcp.betterAuthSessionToken) {
            headers.Authorization = `Bearer ${nextMcp.betterAuthSessionToken}`;
          }
          const sessResp = await fetchWithTimeout(`${baBase}/api/auth/get-session`, {
            method: 'GET',
            credentials: 'include',
            headers,
          });
          if (sessResp.ok) {
            const sessData = (await sessResp.json()) as {
              user?: { id?: string } | null;
              session?: { token?: string } | null;
            };
            const refreshedTok =
              sessData.session?.token || nextMcp.betterAuthSessionToken;
            if (sessData.user?.id && refreshedTok) {
              const dto = await fetchJson<ServerAuthResponse>(
                `${mcpBase}/api/auth/better-auth/exchange`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    sessionToken: refreshedTok,
                    deviceId: nextMcp.deviceId,
                    guestToken: nextMcp.isGuest ? nextMcp.token : null,
                  }),
                },
              );
              nextMcp = applyMcpAuthDto(nextMcp, dto, refreshedTok);
              const nextState = await commitState({ ...s, mcp: nextMcp });
              return pullSnapshotInto(nextState).catch(() => nextState);
            }
          }
        } catch {
          // Better Auth offline or no active session yet
        }
      }

      if (nextMcp.token) {
        try {
          const me = await fetchJson<ServerAuthResponse>(`${mcpBase}/api/users/me`, {
            headers: { Authorization: `Bearer ${nextMcp.token}` },
          });
          nextMcp = applyMcpAuthDto(nextMcp, me);
          return commitState({ ...s, mcp: nextMcp });
        } catch {
          // Re-provision guest cleanly below
        }
      }

      const provisioned = await fetchJson<ServerAuthResponse>(
        `${mcpBase}/api/users/guest`,
        {
          method: 'POST',
          body: JSON.stringify({
            deviceId: nextMcp.deviceId,
            fullName: nextMcp.fullName,
          }),
        },
      );
      nextMcp = applyMcpAuthDto(nextMcp, provisioned, null);
      return commitState({ ...s, mcp: nextMcp });
    } catch (err) {
      nextMcp.isConnected = false;
      nextMcp.lastError =
        err instanceof Error ? err.message : 'MCP server offline (local mode active)';
      return commitState({ ...s, mcp: nextMcp });
    }
  },

  mcpRegister: async (fullName, email, password) => {
    const s = await ensureState();
    const nextMcp = await signUpWithBetterAuth(s.mcp, fullName, email, password);
    const nextState = await commitState({ ...s, mcp: nextMcp });
    return webApi.mcpSyncPush().catch(() => nextState);
  },

  mcpLogin: async (email, password) => {
    const s = await ensureState();
    const nextMcp = await signInWithBetterAuth(s.mcp, email, password);
    const signedIn = await commitState({ ...s, mcp: nextMcp });
    return pullSnapshotInto(signedIn).catch(() => signedIn);
  },

  mcpExchangeBetterAuth: async (sessionToken) => {
    const s = await ensureState();
    const base = normalizeServerBase(s.mcp.baseUrl);
    const cleaned = sessionToken.trim();
    const guestToken = s.mcp.isGuest ? s.mcp.token : null;
    const dto = await fetchJson<ServerAuthResponse>(
      `${base}/api/auth/better-auth/exchange`,
      {
        method: 'POST',
        body: JSON.stringify({
          sessionToken: cleaned,
          deviceId: s.mcp.deviceId,
          guestToken,
        }),
      },
    );
    const linked = await commitState({
      ...s,
      mcp: applyMcpAuthDto(s.mcp, dto, cleaned),
    });
    return pullSnapshotInto(linked).catch(() => linked);
  },

  mcpRotate: async () => {
    const s = await ensureState();
    if (!s.mcp.token) throw new Error('Connect to MCP server first.');
    const base = normalizeServerBase(s.mcp.baseUrl);
    const dto = await fetchJson<ServerAuthResponse>(`${base}/api/users/me/mcp/rotate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${s.mcp.token}` },
      body: JSON.stringify({ rotateSlug: true, rotateToken: true }),
    });
    return commitState({ ...s, mcp: applyMcpAuthDto(s.mcp, dto) });
  },

  mcpLogout: async () => {
    const s = await ensureState();
    await signOutBetterAuth(s.mcp);
    const base = s.mcp.baseUrl;
    const baUrl = s.mcp.betterAuthUrl || base;
    return commitState({
      ...s,
      mcp: defaultMcpState(base, baUrl),
    });
  },

  mcpDeleteAccount: async () => {
    const s = await ensureState();
    await deleteBetterAuthAndMcpUser(s.mcp);
    await clearPersistedState();
    const fresh = seedInitialState(true);
    fresh.mcp = defaultMcpState(s.mcp.baseUrl, s.mcp.betterAuthUrl || s.mcp.baseUrl);
    return commitState(fresh);
  },

  uploadMedia: async (dataUrl, filename) => {
    const s = await ensureState();
    return uploadImageToMedia(s.mcp, dataUrl, filename);
  },

  deleteMedia: async (keyOrUrl) => {
    const s = await ensureState();
    await deleteMediaByKeyOrUrl(s.mcp, keyOrUrl);
  },

  mcpSyncPush: async () => {
    const s = await ensureState();
    if (!s.mcp.token) return s;
    const base = normalizeServerBase(s.mcp.baseUrl);
    const pushed = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${s.mcp.token}` },
      body: JSON.stringify({
        tasks: s.tasks,
        taskCategories: s.taskCategories,
        habits: s.habits,
        habitCategories: s.habitCategories,
        habitCompletions: s.habitCompletions,
        updatedAt: new Date().toISOString(),
      }),
    });
    return commitState({
      ...s,
      tasks: pushed.tasks,
      taskCategories:
        pushed.taskCategories.length > 0 ? pushed.taskCategories : s.taskCategories,
      habits: pushed.habits,
      habitCategories: pushed.habitCategories,
      habitCompletions: pushed.habitCompletions,
      mcp: { ...s.mcp, isConnected: true, lastSyncAt: new Date().toISOString(), lastError: null },
    });
  },

  mcpSyncPull: async () => {
    const s = await ensureState();
    if (!s.mcp.token) return s;
    return pullSnapshotInto(s);
  },

  mcpBuildPrompt: async (template, includeToken) => {
    const s = await ensureState();
    const url = s.mcp.mcpUrl ?? `${s.mcp.baseUrl}/u/<your_mcp_slug>/mcp`;
    const bearerUrl = s.mcp.bearerMcpUrl ?? `${s.mcp.baseUrl}/mcp`;
    const tok = includeToken
      ? s.mcp.token ?? `${s.mcp.tokenPrefix ?? 'smt_tok_'}<your_token>`
      : '<YOUR_SMT_TOKEN>';

    if (template === 'planner') {
      return `Connect to my Smarttingo MCP server:\n- Unique URL: ${url}\n- Bearer Endpoint: ${bearerUrl}\n- Token: ${tok}\n\nRead smarttingo://tasks/today, smarttingo://habits, and smarttingo://stats/productivity, then propose my optimal Q1-Q4 Eisenhower schedule for today.`;
    }
    if (template === 'breakdown') {
      return `Connect to my Smarttingo MCP server:\n- Unique URL: ${url}\n- Bearer Endpoint: ${bearerUrl}\n- Token: ${tok}\n\nInspect my pending high-priority tasks and call create_task / add subtasks so each goal has clear 10-minute actionable steps.`;
    }
    return `Connect to my personal Smarttingo MCP server:\n- Transport: Streamable HTTP\n- Unique MCP URL: ${url}\n- Authorization Bearer Endpoint: ${bearerUrl}\n- Bearer Token: ${tok}\n\nVerify connection by reading smarttingo://tasks/today and summarizing what I should focus on first.`;
  },
};

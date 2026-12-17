import {
  DEFAULT_WORKER_URL,
  applyMcpAuthDto,
  deleteBetterAuthAndMcpUser,
  fetchJson,
  normalizeServerBase,
  signInWithBetterAuth,
  signOutBetterAuth,
  signUpWithBetterAuth,
  type ServerAuthResponse,
  type ServerSnapshotResponse,
} from '@smarttingo/app/utils/betterAuthClient';
import { computeAnalytics } from '@smarttingo/app/utils/analytics';
import { getDayOccurrences } from '@smarttingo/app/utils/recurrence';
import {
  AiAssistantResponse,
  AppState,
  EmergencyActionResult,
  Habit,
  Task,
  TaskCategory,
  localYmd,
} from './types';

const STORAGE_KEY = 'smarttingo_desktop_web_state_v1';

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

function seedInitialState(): AppState {
  const now = new Date();
  const today = localYmd(now);
  const tomorrow = localYmd(new Date(now.getTime() + 86400000));
  const nowIso = now.toISOString();

  return {
    onboardingCompleted: true,
    darkMode: false,
    taskCategories: DEFAULT_CATEGORIES,
    tasks: [
      {
        id: 'tsk_1',
        title: 'Test Smarttingo Desktop & MCP live sync',
        description: 'Open MCP Setup in the top bar to copy your Claude Desktop or Cursor config.',
        priority: 3,
        category: DEFAULT_CATEGORIES[1],
        isCompleted: false,
        date: `${today}T10:00:00`,
        createdAt: nowIso,
        endTime: '11:30',
        completedAt: null,
        mediaPaths: [],
        subtasks: [
          { id: 'sub_1', title: 'Add or complete a task here', isCompleted: true },
          { id: 'sub_2', title: 'Try Priority Matrix, Habits, and Pomodoro tabs', isCompleted: false },
        ],
        repeatConfig: null,
        isPinned: true,
      },
      {
        id: 'tsk_2',
        title: 'Review weekly goals & repeating cadence',
        description: 'Runs offline locally in browser or Tauri Rust engine.',
        priority: 2,
        category: DEFAULT_CATEGORIES[6],
        isCompleted: false,
        date: `${today}T14:00:00`,
        createdAt: nowIso,
        endTime: '15:00',
        completedAt: null,
        mediaPaths: [],
        subtasks: [],
        repeatConfig: { frequency: 1, repeatOn: [1, 3, 5], repeatMonths: [], interval: 1, endDate: null, occurrences: null },
        isPinned: false,
      },
      {
        id: 'tsk_3',
        title: 'Prepare product changelog draft',
        description: 'Export PNG goal card when done.',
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
      { habitId: 'hab_1', date: `${today}T00:00:00`, currentValue: 1, status: 1 },
      { habitId: 'hab_2', date: `${today}T00:00:00`, currentValue: 5, status: 0 },
    ],
    focusSessions: [
      { id: 'fs_1', taskType: 'Deep Work', durationMinutes: 25, xpEarned: 250, completedAt: nowIso },
    ],
    mcp: {
      baseUrl: DEFAULT_WORKER_URL,
      deviceId: `desktop_web_${Math.random().toString(36).slice(2, 10)}`,
      userId: null,
      fullName: 'Guest User',
      email: null,
      isGuest: true,
      mcpSlug: null,
      mcpUrl: `${DEFAULT_WORKER_URL}/u/<your_mcp_slug>/mcp`,
      bearerMcpUrl: `${DEFAULT_WORKER_URL}/mcp`,
      token: null,
      tokenPrefix: 'smt_tok_',
      isConnected: false,
      bannerDismissed: false,
      authMode: 'better_auth',
      betterAuthUrl: DEFAULT_WORKER_URL,
      betterAuthSessionToken: null,
      lastSyncAt: null,
      lastError: null,
    },
    ai: { geminiApiKey: '', deepseekApiKey: '', preferredProvider: 'local' },
  };
}

function loadState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {
    // Fallback to initial seed
  }
  const seeded = seedInitialState();
  saveState(seeded);
  return seeded;
}

function saveState(state: AppState): AppState {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
  return state;
}

export async function webFallbackInvoke<T>(
  cmd: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const state = loadState();
  const today = localYmd(new Date());

  switch (cmd) {
    case 'get_app_state':
      return state as unknown as T;
    case 'get_productivity_analytics':
      return computeAnalytics(state) as unknown as T;
    case 'complete_onboarding':
      state.onboardingCompleted = Boolean(args.completed);
      return saveState(state) as unknown as T;
    case 'toggle_theme':
      state.darkMode = Boolean(args.darkMode);
      return saveState(state) as unknown as T;
    case 'set_mcp_banner_dismissed':
      state.mcp.bannerDismissed = Boolean(args.dismissed);
      return saveState(state) as unknown as T;
    case 'update_user_profile':
      state.mcp.fullName = String(args.fullName ?? state.mcp.fullName);
      state.mcp.email = (args.email as string | null) ?? null;
      return saveState(state) as unknown as T;
    case 'create_task': {
      const inp = args.input as {
        title: string;
        description: string;
        priority: number;
        categoryId: string;
        date: string;
        endTime?: string | null;
        subtasks: string[];
        repeatConfig?: Task['repeatConfig'];
        mediaPaths?: string[];
        mediaKeys?: string[];
        isPinned: boolean;
      };
      const cat =
        inp.categoryId === 'today'
          ? TODAY_CATEGORY
          : state.taskCategories.find((c) => c.id === inp.categoryId) ?? TODAY_CATEGORY;
      const created: Task = {
        id: `tsk_${Date.now()}`,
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
      state.tasks.unshift(created);
      return saveState(state) as unknown as T;
    }
    case 'update_task': {
      const task = args.task as Task;
      state.tasks = state.tasks.map((t) => (t.id === task.id ? task : t));
      return saveState(state) as unknown as T;
    }
    case 'delete_task':
      state.tasks = state.tasks.filter((t) => t.id !== args.taskId);
      return saveState(state) as unknown as T;
    case 'toggle_task_pin':
      state.tasks = state.tasks.map((t) =>
        t.id === args.taskId ? { ...t, isPinned: !t.isPinned } : t,
      );
      return saveState(state) as unknown as T;
    case 'toggle_task_completion':
      state.tasks = state.tasks.map((t) =>
        t.id === args.taskId
          ? {
              ...t,
              isCompleted: !t.isCompleted,
              completedAt: !t.isCompleted ? new Date().toISOString() : null,
            }
          : t,
      );
      return saveState(state) as unknown as T;
    case 'toggle_subtask_completion':
      state.tasks = state.tasks.map((t) =>
        t.id === args.taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === args.subtaskId ? { ...s, isCompleted: !s.isCompleted } : s,
              ),
            }
          : t,
      );
      return saveState(state) as unknown as T;
    case 'add_subtask':
      state.tasks = state.tasks.map((t) =>
        t.id === args.taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: `sub_${Date.now()}`, title: String(args.title ?? ''), isCompleted: false },
              ],
            }
          : t,
      );
      return saveState(state) as unknown as T;
    case 'create_task_category':
      state.taskCategories.push({
        id: `cat_${Date.now()}`,
        name: String(args.name),
        colorValue: Number(args.colorValue),
        iconCodePoint: Number(args.iconCodePoint),
        iconFontFamily: 'MaterialIcons',
      });
      return saveState(state) as unknown as T;
    case 'update_task_category': {
      const cat = args.category as TaskCategory;
      state.taskCategories = state.taskCategories.map((c) => (c.id === cat.id ? cat : c));
      return saveState(state) as unknown as T;
    }
    case 'delete_task_category':
      state.taskCategories = state.taskCategories.filter((c) => c.id !== args.categoryId);
      return saveState(state) as unknown as T;
    case 'create_habit': {
      const inp = args.input as Omit<Habit, 'id' | 'createdAt'>;
      state.habits.push({ ...inp, id: `hab_${Date.now()}`, createdAt: new Date().toISOString() });
      return saveState(state) as unknown as T;
    }
    case 'update_habit': {
      const hab = args.habit as Habit;
      state.habits = state.habits.map((h) => (h.id === hab.id ? hab : h));
      return saveState(state) as unknown as T;
    }
    case 'delete_habit':
      state.habits = state.habits.filter((h) => h.id !== args.habitId);
      return saveState(state) as unknown as T;
    case 'increment_habit_progress': {
      const habit = state.habits.find((h) => h.id === args.habitId);
      if (habit) {
        const existing = state.habitCompletions.find(
          (c) => c.habitId === habit.id && c.date.slice(0, 10) === today,
        );
        const cur = existing?.currentValue ?? 0;
        const nextVal = cur >= habit.dailyTarget ? 0 : cur + 1;
        if (existing) {
          existing.currentValue = nextVal;
          existing.status = nextVal >= habit.dailyTarget ? 1 : 0;
        } else {
          state.habitCompletions.push({
            habitId: habit.id,
            date: `${today}T00:00:00`,
            currentValue: nextVal,
            status: nextVal >= habit.dailyTarget ? 1 : 0,
          });
        }
      }
      return saveState(state) as unknown as T;
    }
    case 'set_habit_completion_value': {
      const val = Number(args.value ?? 0);
      const existing = state.habitCompletions.find(
        (c) => c.habitId === args.habitId && c.date.slice(0, 10) === today,
      );
      if (existing) {
        existing.currentValue = val;
      } else {
        state.habitCompletions.push({
          habitId: String(args.habitId),
          date: `${today}T00:00:00`,
          currentValue: val,
          status: 0,
        });
      }
      return saveState(state) as unknown as T;
    }
    case 'record_focus_session': {
      const mins = Number(args.durationMinutes ?? 25);
      state.focusSessions.push({
        id: `fs_${Date.now()}`,
        taskType: String(args.taskType ?? 'Focus Session'),
        durationMinutes: mins,
        xpEarned: mins * 10,
        completedAt: new Date().toISOString(),
      });
      return saveState(state) as unknown as T;
    }
    case 'get_calendar_day_occurrences': {
      const ymd = String(args.dateYmd ?? today);
      return getDayOccurrences(state.tasks, ymd) as unknown as T;
    }
    case 'mcp_connect': {
      try {
        const base = normalizeServerBase(String(args.serverUrl ?? state.mcp.baseUrl));
        state.mcp.baseUrl = base;
        if (!state.mcp.token) {
          const dto = await fetchJson<ServerAuthResponse>(`${base}/api/users/guest`, {
            method: 'POST',
            body: JSON.stringify({ deviceId: state.mcp.deviceId, fullName: state.mcp.fullName }),
          });
          state.mcp = applyMcpAuthDto(state.mcp, dto);
        }
      } catch {
        state.mcp.isConnected = false;
      }
      return saveState(state) as unknown as T;
    }
    case 'mcp_register': {
      state.mcp = await signUpWithBetterAuth(
        state.mcp,
        String(args.fullName ?? ''),
        String(args.email ?? ''),
        String(args.password ?? ''),
      );
      if (state.mcp.token) {
        const base = normalizeServerBase(state.mcp.baseUrl);
        const pushed = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${state.mcp.token}` },
          body: JSON.stringify({
            tasks: state.tasks,
            taskCategories: state.taskCategories,
            habits: state.habits,
            habitCategories: state.habitCategories,
            habitCompletions: state.habitCompletions,
            updatedAt: new Date().toISOString(),
          }),
        }).catch(() => null);
        if (pushed) {
          state.tasks = pushed.tasks;
          if (pushed.taskCategories.length > 0) state.taskCategories = pushed.taskCategories;
          state.habits = pushed.habits;
          state.habitCategories = pushed.habitCategories;
          state.habitCompletions = pushed.habitCompletions;
        }
      }
      return saveState(state) as unknown as T;
    }
    case 'mcp_login': {
      state.mcp = await signInWithBetterAuth(
        state.mcp,
        String(args.email ?? ''),
        String(args.password ?? ''),
      );
      if (state.mcp.token) {
        const base = normalizeServerBase(state.mcp.baseUrl);
        const snap = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
          headers: { Authorization: `Bearer ${state.mcp.token}` },
        }).catch(() => null);
        if (snap) {
          state.tasks = snap.tasks;
          if (snap.taskCategories.length > 0) state.taskCategories = snap.taskCategories;
          state.habits = snap.habits;
          state.habitCategories = snap.habitCategories;
          state.habitCompletions = snap.habitCompletions;
        }
      }
      return saveState(state) as unknown as T;
    }
    case 'mcp_exchange_better_auth': {
      const base = normalizeServerBase(state.mcp.baseUrl);
      const tok = String(args.sessionToken ?? '').trim();
      const dto = await fetchJson<ServerAuthResponse>(`${base}/api/auth/better-auth/exchange`, {
        method: 'POST',
        body: JSON.stringify({
          sessionToken: tok,
          deviceId: state.mcp.deviceId,
          guestToken: state.mcp.isGuest ? state.mcp.token : null,
        }),
      });
      state.mcp = applyMcpAuthDto(state.mcp, dto, tok);
      return saveState(state) as unknown as T;
    }
    case 'mcp_logout': {
      await signOutBetterAuth(state.mcp);
      state.mcp.userId = null;
      state.mcp.email = null;
      state.mcp.isGuest = true;
      state.mcp.token = null;
      state.mcp.betterAuthSessionToken = null;
      state.mcp.isConnected = false;
      return saveState(state) as unknown as T;
    }
    case 'mcp_delete_account': {
      await deleteBetterAuthAndMcpUser(state.mcp);
      const fresh = seedInitialState();
      return saveState(fresh) as unknown as T;
    }
    case 'mcp_sync_push': {
      if (state.mcp.token) {
        const base = normalizeServerBase(state.mcp.baseUrl);
        const pushed = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${state.mcp.token}` },
          body: JSON.stringify({
            tasks: state.tasks,
            taskCategories: state.taskCategories,
            habits: state.habits,
            habitCategories: state.habitCategories,
            habitCompletions: state.habitCompletions,
            updatedAt: new Date().toISOString(),
          }),
        });
        state.tasks = pushed.tasks;
        if (pushed.taskCategories.length > 0) state.taskCategories = pushed.taskCategories;
        state.habits = pushed.habits;
        state.habitCategories = pushed.habitCategories;
        state.habitCompletions = pushed.habitCompletions;
        state.mcp.lastSyncAt = new Date().toISOString();
      }
      return saveState(state) as unknown as T;
    }
    case 'mcp_sync_pull': {
      if (state.mcp.token) {
        const base = normalizeServerBase(state.mcp.baseUrl);
        const snap = await fetchJson<ServerSnapshotResponse>(`${base}/api/sync/snapshot`, {
          headers: { Authorization: `Bearer ${state.mcp.token}` },
        });
        state.tasks = snap.tasks;
        if (snap.taskCategories.length > 0) state.taskCategories = snap.taskCategories;
        state.habits = snap.habits;
        state.habitCategories = snap.habitCategories;
        state.habitCompletions = snap.habitCompletions;
        state.mcp.lastSyncAt = new Date().toISOString();
      }
      return saveState(state) as unknown as T;
    }
    case 'ai_chat_assistant': {
      const res: AiAssistantResponse = {
        reply: 'Local task breakdown ready.',
        suggestedTasks: [{ title: String(args.prompt ?? 'Focus step'), description: '', priority: 2, subtasks: ['Draft outline', 'Complete first milestone'] }],
      };
      return res as unknown as T;
    }
    case 'ai_emergency_action': {
      const stuck = args.stuckOn ? String(args.stuckOn) : 'your top pending task';
      const res: EmergencyActionResult = {
        action: `Open ${stuck}, write ONLY the first 2 small concrete lines, and stop.`,
        duration: '5 min',
        minutes: 5,
      };
      return res as unknown as T;
    }
    case 'mcp_build_prompt':
      return `Connect to Smarttingo MCP at ${state.mcp.mcpUrl ?? `${state.mcp.baseUrl}/mcp`} and read smarttingo://tasks/today.` as unknown as T;
    default:
      return saveState(state) as unknown as T;
  }
}

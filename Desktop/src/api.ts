import { invoke } from '@tauri-apps/api/core';
import type {
  AiAssistantResponse,
  AppState,
  CalendarOccurrence,
  EmergencyActionResult,
  Habit,
  ProductivityAnalytics,
  RepeatConfig,
  Task,
} from './types';
import { webFallbackInvoke } from './webFallback';

async function callBackend<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const hasTauri =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
  if (hasTauri) {
    return invoke<T>(cmd, args);
  }
  return webFallbackInvoke<T>(cmd, args);
}

export const api = {
  getAppState: () => callBackend<AppState>('get_app_state'),
  getAnalytics: () => callBackend<ProductivityAnalytics>('get_productivity_analytics'),
  completeOnboarding: (completed: boolean) =>
    callBackend<AppState>('complete_onboarding', { completed }),
  toggleTheme: (darkMode: boolean) => callBackend<AppState>('toggle_theme', { darkMode }),
  setMcpBannerDismissed: (dismissed: boolean) =>
    callBackend<AppState>('set_mcp_banner_dismissed', { dismissed }),
  saveAiSettings: (
    geminiApiKey: string,
    deepseekApiKey: string,
    preferredProvider: string,
  ) =>
    callBackend<AppState>('save_ai_settings', {
      geminiApiKey,
      deepseekApiKey,
      preferredProvider,
    }),
  updateUserProfile: (fullName: string, email: string | null) =>
    callBackend<AppState>('update_user_profile', { fullName, email }),

  createTask: (input: {
    title: string;
    description: string;
    priority: number;
    categoryId: string;
    date: string;
    endTime?: string | null;
    subtasks: string[];
    repeatConfig?: RepeatConfig | null;
    mediaPaths?: string[];
    mediaKeys?: string[];
    isPinned: boolean;
  }) => callBackend<AppState>('create_task', { input }),
  updateTask: (task: Task) => callBackend<AppState>('update_task', { task }),
  deleteTask: (taskId: string) => callBackend<AppState>('delete_task', { taskId }),
  toggleTaskPin: (taskId: string) => callBackend<AppState>('toggle_task_pin', { taskId }),
  toggleTaskCompletion: (taskId: string) =>
    callBackend<AppState>('toggle_task_completion', { taskId }),
  toggleSubtaskCompletion: (taskId: string, subtaskId: string) =>
    callBackend<AppState>('toggle_subtask_completion', { taskId, subtaskId }),
  addSubtask: (taskId: string, title: string) =>
    callBackend<AppState>('add_subtask', { taskId, title }),
  createTaskCategory: (name: string, colorValue: number, iconCodePoint: number) =>
    callBackend<AppState>('create_task_category', { name, colorValue, iconCodePoint }),
  updateTaskCategory: (category: import('./types').TaskCategory) =>
    callBackend<AppState>('update_task_category', { category }),
  deleteTaskCategory: (categoryId: string) =>
    callBackend<AppState>('delete_task_category', { categoryId }),

  createHabit: (input: {
    name: string;
    category?: string | null;
    dailyTarget: number;
    frequency: number;
    selectedDays: number[];
    colorValue: number;
    iconCodePoint: number;
  }) => callBackend<AppState>('create_habit', { input }),
  updateHabit: (habit: Habit) => callBackend<AppState>('update_habit', { habit }),
  deleteHabit: (habitId: string) => callBackend<AppState>('delete_habit', { habitId }),
  incrementHabitProgress: (habitId: string) =>
    callBackend<AppState>('increment_habit_progress', { habitId }),
  setHabitCompletionValue: (habitId: string, value: number) =>
    callBackend<AppState>('set_habit_completion_value', { habitId, value }),

  recordFocusSession: (taskType: string, durationMinutes: number) =>
    callBackend<AppState>('record_focus_session', { taskType, durationMinutes }),
  getCalendarDayOccurrences: (dateYmd: string) =>
    callBackend<CalendarOccurrence[]>('get_calendar_day_occurrences', { dateYmd }),

  aiChatAssistant: (prompt: string) =>
    callBackend<AiAssistantResponse>('ai_chat_assistant', { prompt }),
  aiEmergencyAction: (stuckOn: string | null) =>
    callBackend<EmergencyActionResult>('ai_emergency_action', { stuckOn }),

  mcpConnect: (serverUrl?: string) =>
    callBackend<AppState>('mcp_connect', { serverUrl: serverUrl ?? null }),
  mcpRegister: (fullName: string, email: string, password: string) =>
    callBackend<AppState>('mcp_register', { fullName, email, password }),
  mcpLogin: (email: string, password: string) =>
    callBackend<AppState>('mcp_login', { email, password }),
  mcpRotate: () => callBackend<AppState>('mcp_rotate'),
  mcpExchangeBetterAuth: (sessionToken: string) =>
    callBackend<AppState>('mcp_exchange_better_auth', { sessionToken }),
  mcpLogout: () => callBackend<AppState>('mcp_logout'),
  mcpDeleteAccount: () => callBackend<AppState>('mcp_delete_account'),
  mcpSyncPush: () => callBackend<AppState>('mcp_sync_push'),
  mcpSyncPull: () => callBackend<AppState>('mcp_sync_pull'),
  mcpBuildPrompt: (template: string, includeToken: boolean) =>
    callBackend<string>('mcp_build_prompt', { template, includeToken }),
};

export function playAudioAsset(asset: 'success' | 'done'): void {
  try {
    const audio = new Audio(`/assets/${asset}.mp3`);
    audio.volume = 0.6;
    void audio.play().catch(() => {});
  } catch {
    // Ignore audio errors in headless/muted environments
  }
}

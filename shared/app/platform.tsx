import React, { createContext, useContext } from 'react';
import type {
  AiAssistantResponse,
  AppState,
  CalendarOccurrence,
  EmergencyActionResult,
  Habit,
  ProductivityAnalytics,
  RepeatConfig,
  Task,
  TaskCategory,
} from './types';

export type PlatformKind = 'desktop' | 'web';

export interface UploadedMediaResult {
  url: string;
  key: string | null;
}

export interface CreateTaskInput {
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
}

export interface CreateHabitInput {
  name: string;
  category?: string | null;
  dailyTarget: number;
  frequency: number;
  selectedDays: number[];
  colorValue: number;
  iconCodePoint: number;
}

export interface SmarttingoApi {
  getAppState: () => Promise<AppState>;
  getAnalytics: () => Promise<ProductivityAnalytics>;
  completeOnboarding: (completed: boolean) => Promise<AppState>;
  toggleTheme: (darkMode: boolean) => Promise<AppState>;
  setMcpBannerDismissed: (dismissed: boolean) => Promise<AppState>;
  saveAiSettings: (
    geminiApiKey: string,
    deepseekApiKey: string,
    preferredProvider: string,
  ) => Promise<AppState>;
  updateUserProfile: (fullName: string, email: string | null) => Promise<AppState>;

  createTask: (input: CreateTaskInput) => Promise<AppState>;
  updateTask: (task: Task) => Promise<AppState>;
  deleteTask: (taskId: string) => Promise<AppState>;
  reorderTasks?: (orderedIds: string[]) => Promise<AppState>;
  toggleTaskPin: (taskId: string) => Promise<AppState>;
  toggleTaskCompletion: (taskId: string) => Promise<AppState>;
  toggleSubtaskCompletion: (taskId: string, subtaskId: string) => Promise<AppState>;
  addSubtask: (taskId: string, title: string) => Promise<AppState>;

  createTaskCategory: (
    name: string,
    colorValue: number,
    iconCodePoint: number,
  ) => Promise<AppState>;
  updateTaskCategory: (category: TaskCategory) => Promise<AppState>;
  deleteTaskCategory: (categoryId: string) => Promise<AppState>;

  createHabit: (input: CreateHabitInput) => Promise<AppState>;
  updateHabit: (habit: Habit) => Promise<AppState>;
  deleteHabit: (habitId: string) => Promise<AppState>;
  incrementHabitProgress: (habitId: string) => Promise<AppState>;
  setHabitCompletionValue: (habitId: string, value: number) => Promise<AppState>;

  recordFocusSession: (taskType: string, durationMinutes: number) => Promise<AppState>;
  getCalendarDayOccurrences: (dateYmd: string) => Promise<CalendarOccurrence[]>;

  aiChatAssistant: (prompt: string) => Promise<AiAssistantResponse>;
  aiEmergencyAction: (stuckOn: string | null) => Promise<EmergencyActionResult>;

  mcpConnect: (serverUrl?: string) => Promise<AppState>;
  mcpRegister: (fullName: string, email: string, password: string) => Promise<AppState>;
  mcpLogin: (email: string, password: string) => Promise<AppState>;
  mcpRotate: () => Promise<AppState>;
  mcpExchangeBetterAuth: (sessionToken: string) => Promise<AppState>;
  mcpLogout: () => Promise<AppState>;
  mcpDeleteAccount: () => Promise<AppState>;
  mcpSyncPush: () => Promise<AppState>;
  mcpSyncPull: () => Promise<AppState>;
  mcpBuildPrompt: (template: string, includeToken: boolean) => Promise<string>;
  uploadMedia?: (dataUrl: string, filename?: string) => Promise<UploadedMediaResult>;
  deleteMedia?: (keyOrUrl: string) => Promise<void>;
}

interface PlatformContextValue {
  api: SmarttingoApi;
  platform: PlatformKind;
  appLabel: string;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export const PlatformProvider: React.FC<{
  api: SmarttingoApi;
  platform: PlatformKind;
  appLabel?: string;
  children: React.ReactNode;
}> = ({ api, platform, appLabel, children }) => {
  return (
    <PlatformContext.Provider
      value={{
        api,
        platform,
        appLabel: appLabel ?? (platform === 'desktop' ? 'Smarttingo Desktop' : 'Smarttingo Web'),
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function useSmarttingoApi(): SmarttingoApi {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('useSmarttingoApi must be used inside PlatformProvider');
  }
  return ctx.api;
}

export function usePlatform(): { platform: PlatformKind; appLabel: string } {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    return { platform: 'web', appLabel: 'Smarttingo' };
  }
  return { platform: ctx.platform, appLabel: ctx.appLabel };
}

export function playAudioAsset(asset: 'success' | 'done'): void {
  try {
    const audio = new Audio(`/assets/${asset}.mp3`);
    audio.volume = 0.6;
    void audio.play().catch(() => {});
  } catch {
    // Ignore audio errors in headless/muted environments
  }
}

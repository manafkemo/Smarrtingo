export interface TaskCategory {
  id: string;
  name: string;
  iconCodePoint: number;
  iconFontFamily?: string | null;
  iconFontPackage?: string | null;
  colorValue: number;
}

export interface SubTask {
  id: string;
  title: string;
  isCompleted: boolean;
}

export interface RepeatConfig {
  frequency: number; // 0=daily, 1=weekly, 2=monthly, 3=yearly
  repeatOn: number[];
  repeatMonths: number[];
  interval: number;
  endDate?: string | null;
  occurrences?: number | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: number; // 0=none, 1=low, 2=medium, 3=high
  category: TaskCategory;
  isCompleted: boolean;
  date: string;
  createdAt: string;
  endTime?: string | null;
  completedAt?: string | null;
  mediaPaths: string[];
  mediaKeys?: string[];
  subtasks: SubTask[];
  repeatConfig?: RepeatConfig | null;
  isPinned: boolean;
}

export interface Habit {
  id: string;
  name: string;
  category?: string | null;
  dailyTarget: number;
  frequency: number; // 0=daily, 1=weekly
  selectedDays: number[];
  colorValue: number;
  iconCodePoint: number;
  createdAt: string;
}

export interface HabitCompletion {
  habitId: string;
  date: string;
  currentValue: number;
  status: number;
}

export interface HabitCategory {
  id: string;
  name: string;
  iconCodePoint: number;
}

export interface FocusSession {
  id: string;
  taskType: string;
  durationMinutes: number;
  xpEarned: number;
  completedAt: string;
}

export interface McpConfigState {
  baseUrl: string;
  deviceId: string;
  userId?: string | null;
  fullName: string;
  email?: string | null;
  isGuest: boolean;
  mcpSlug?: string | null;
  mcpUrl?: string | null;
  bearerMcpUrl?: string | null;
  token?: string | null;
  tokenPrefix?: string | null;
  isConnected: boolean;
  bannerDismissed: boolean;
  authMode: string;
  betterAuthUrl?: string | null;
  betterAuthSessionToken?: string | null;
  lastSyncAt?: string | null;
  lastError?: string | null;
}

export interface AiSettings {
  geminiApiKey: string;
  deepseekApiKey: string;
  preferredProvider: string;
}

export interface AppState {
  tasks: Task[];
  taskCategories: TaskCategory[];
  habits: Habit[];
  habitCategories: HabitCategory[];
  habitCompletions: HabitCompletion[];
  focusSessions: FocusSession[];
  darkMode: boolean;
  onboardingCompleted: boolean;
  mcp: McpConfigState;
  ai: AiSettings;
}

export interface HabitMetrics {
  habitId: string;
  todayValue: number;
  completedToday: boolean;
  scheduledToday: boolean;
  currentStreak: number;
  bestStreak: number;
  totalCompletedDays: number;
  monthlyRate: number;
}

export interface ProductivityAnalytics {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  completionPercentage: number;
  currentTaskStreak: number;
  completionRateByPriority: Record<string, number>;
  overdueCountByPriority: Record<string, number>;
  completionRateByCategory: Record<string, number>;
  last7DaysCompleted: [string, number][];
  insights: string[];
  totalHabits: number;
  habitsCompletedToday: number;
  totalFocusMinutes: number;
  totalFocusSessions: number;
  totalFocusXp: number;
  habitMetrics: Record<string, HabitMetrics>;
}

export interface CalendarOccurrence {
  task: Task;
  occurrenceDate: string;
  isProjectedRepeat: boolean;
}

export interface EmergencyActionResult {
  action: string;
  duration: string;
  minutes: number;
}

export interface AiSuggestedTask {
  title: string;
  description: string;
  priority: number;
  subtasks: string[];
}

export interface AiAssistantResponse {
  reply: string;
  suggestedTasks: AiSuggestedTask[];
}

export const HABIT_PALETTE_COLORS = [
  0xff0f5257, // Primary Teal
  0xff8dbfaf, // Details Teal
  0xff26a69a, // Teal Accent
  0xffef5350, // Red
  0xffab47bc, // Purple
  0xff43a047, // Green
  0xffffa726, // Orange
  0xff5c6bc0, // Indigo
  0xffec407a, // Pink
  0xff78909c, // Blue Grey
  0xff8d6e63, // Brown
];

export function argbToHex(colorValue: number): string {
  const rgb = colorValue & 0x00ffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

export function hexToArgb(hex: string): number {
  const cleaned = hex.replace('#', '');
  return parseInt(`ff${cleaned}`, 16);
}

export function priorityMeta(priority: number): { label: string; color: string } {
  switch (priority) {
    case 3:
      return { label: 'High', color: '#EF5350' };
    case 2:
      return { label: 'Medium', color: '#FFA726' };
    case 1:
      return { label: 'Low', color: '#43A047' };
    default:
      return { label: 'None', color: '#9E9E9E' };
  }
}

export function localYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const HERO_COPY = {
  headlineLead: 'The local task system you’ll',
  headlineAccent: 'actually own.',
  subheadline:
    'Plan your tasks, lock in 60-minute deep focus, and build lasting streaks on your device — ready for Claude, Cursor, or any AI agent whenever you want.',
  ctaPrimary: 'Download',
  platformNote:
    'Available natively for Windows, Mac, Linux, iPhone, and Android',
};

export interface HeroTask {
  id: string;
  title: string;
  category: string;
  catColor: string;
  due: string;
  quadrant: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  completed: boolean;
  mcpNote: string;
}

export const INITIAL_HERO_TASKS: HeroTask[] = [
  {
    id: 't1',
    title: 'Ship Windows .exe release via Tauri v2',
    category: 'Work',
    catColor: '#E11D48',
    due: 'Today · 10:00 AM',
    quadrant: 'Q1',
    completed: false,
    mcpNote: 'Claude Desktop -> create_task() saved to local Rust JSON',
  },
  {
    id: 't2',
    title: 'Link Cursor to isolated /u/alex-9f3a1c/mcp URL',
    category: 'MCP',
    catColor: '#0F5257',
    due: 'Today · 2:30 PM',
    quadrant: 'Q1',
    completed: false,
    mcpNote: 'Cursor -> read smarttingo://tasks/today (15s live delta)',
  },
  {
    id: 't3',
    title: 'Plan deep work reading block & weekly cadence',
    category: 'Goals',
    catColor: '#D97706',
    due: 'Tomorrow · 9:00 AM',
    quadrant: 'Q2',
    completed: false,
    mcpNote: 'Agent -> prioritize_matrix(t3, "Q2 Schedule")',
  },
  {
    id: 't4',
    title: 'Export PNG achievement goal card',
    category: 'Personal',
    catColor: '#059669',
    due: 'Done',
    quadrant: 'Q3',
    completed: true,
    mcpNote: 'Smarttingo -> completed cleanly offline',
  },
];

export const INITIAL_HABITS = [
  { id: 'h1', name: 'Deep Work Block (60m)', streak: 14, doneToday: true, target: '1/1', color: '#0F5257' },
  { id: 'h2', name: 'Hydration (8 glasses)', streak: 9, doneToday: false, target: '6/8', color: '#059669' },
  { id: 'h3', name: 'Evening Review & Zero Inbox', streak: 21, doneToday: true, target: '1/1', color: '#D97706' },
];

export const ARCHITECTURE_BADGES = [
  { title: 'Rust + Tauri v2', sub: 'Offline JSON engine & native .exe / .dmg' },
  { title: '/u/{slug}/mcp', sub: 'Isolated per-user endpoint + Bearer auth' },
  { title: 'Flutter Parity', sub: 'Mobile & desktop sync every 15 seconds' },
];

export interface CalloutTab {
  id: string;
  label: string;
  title: string;
  body: string;
  accent: string;
  illustration: string;
}

export const SPLIT_WORKFLOW_TABS: CalloutTab[] = [
  {
    id: 'tasks',
    label: '01 · Fast Capture',
    title: 'Capture tasks, subtasks & repeating masks offline',
    body: 'Organize Work, Personal, Finance, and Goals with custom repeat rules and instant PNG share cards — stored locally on your disk in Rust JSON.',
    accent: '#E11D48',
    illustration: '/assets/to_do_list.png',
  },
  {
    id: 'dial',
    label: '02 · Focus Dial',
    title: 'Spin the 60-minute rotary dial with ambient white noise',
    body: 'Drag around the tactile clock dial from 1 to 60 minutes, name your focus session, toggle white noise, and earn 10 Focus XP per focused minute.',
    accent: '#D97706',
    illustration: '/assets/pomodoro_timer.png',
  },
  {
    id: 'habits',
    label: '03 · 52w Habits',
    title: 'Track daily streaks across 52-week completion heatmaps',
    body: 'Log multi-target habits, pin weekday schedules, and inspect your consistency across monthly and full-year visual heatmaps.',
    accent: '#059669',
    illustration: '/assets/habit_tracker.png',
  },
];

export const SPLIT_CONTROL_TABS: CalloutTab[] = [
  {
    id: 'matrix',
    label: '01 · Eisenhower Matrix',
    title: 'Triage work on four deterministic priority quadrants',
    body: 'Separate Do First, Schedule, Quick Wins, and Backlog visually instead of burying critical engineering tasks in flat lists.',
    accent: '#4F46E5',
    illustration: '/assets/priority_matrix.png',
  },
  {
    id: 'calendar',
    label: '02 · Weekly Cadence',
    title: 'Map routines across calendar blocks & dark-mode parity',
    body: 'Move seamlessly between Light warm paper and OLED Dark Slate across both Tauri desktop and Flutter mobile with identical color tokens.',
    accent: '#0F5257',
    illustration: '/assets/calender_view.png',
  },
  {
    id: 'sync',
    label: '03 · Multi-Tenant MCP',
    title: 'Hand execution over to Claude, Cursor, or custom bots',
    body: 'Every workspace exposes 16 structured MCP tools and 6 resources over its own scoped URL without forcing an in-app AI subscription.',
    accent: '#0D9488',
    illustration: '/assets/AI_break_down_ideas.png',
  },
];

export const MCP_CLIENTS = {
  claude: {
    label: 'Claude Desktop',
    filename: 'claude_desktop_config.json',
    code: `{
  "mcpServers": {
    "smarttingo": {
      "url": "https://sync.smarttingo.app/u/alex-9f3a1c/mcp"
    }
  }
}`,
  },
  cursor: {
    label: 'Cursor / IDE',
    filename: '.cursor/mcp.json',
    code: `{
  "mcpServers": {
    "smarttingo": {
      "url": "https://sync.smarttingo.app/u/alex-9f3a1c/mcp",
      "headers": {
        "Authorization": "Bearer smt_live_your_token"
      }
    }
  }
}`,
  },
  prompt: {
    label: 'Agent Prompt',
    filename: 'paste-into-any-agent.txt',
    code: `Connect to my Smarttingo MCP server at https://sync.smarttingo.app/u/alex-9f3a1c/mcp.
List urgent Q1 tasks due today, verify my active habit streaks, and schedule a 45-minute deep work block.`,
  },
};

export const ILLUSTRATED_PILLARS = [
  {
    title: 'Checklist & Subtasks',
    caption: 'Categories, repeats & share cards',
    image: '/assets/to_do_list.png',
    tone: '#F9ECE9',
  },
  {
    title: 'Priority Matrix',
    caption: '4-quadrant Eisenhower board',
    image: '/assets/priority_matrix.png',
    tone: '#EDF2FB',
  },
  {
    title: '52-Week Habits',
    caption: 'Streaks & multi-target check-ins',
    image: '/assets/habit_tracker.png',
    tone: '#EAF6F0',
  },
  {
    title: '60m Focus Dial',
    caption: 'Rotary timer + Focus XP',
    image: '/assets/pomodoro_timer.png',
    tone: '#FBF3E4',
  },
  {
    title: 'Calendar Sync',
    caption: 'Desktop & Flutter parity',
    image: '/assets/calender_view.png',
    tone: '#E7F5F4',
  },
];

export const COMPARE_ROWS = [
  {
    capability: 'Local-first workspace ownership',
    smarttingo: 'Rust + Tauri JSON',
    todoist: 'Cloud subscription sync',
    ticktick: 'Cloud subscription sync',
    things3: 'Apple-only local',
  },
  {
    capability: 'Isolated per-user MCP URL (/u/slug/mcp)',
    smarttingo: 'Built-in + Bearer token',
    todoist: 'Workspace MCP add-on',
    ticktick: 'None listed',
    things3: 'None',
  },
  {
    capability: '60m Rotary Dial, Matrix & 52w Habits',
    smarttingo: 'Included natively',
    todoist: 'No built-in matrix/habits',
    ticktick: 'Paid Pro ($49.99/yr)',
    things3: 'No habits or matrix',
  },
  {
    capability: 'Cross-platform Rust + Flutter apps',
    smarttingo: 'Win · Mac · Linux · Mobile',
    todoist: 'Web / Desktop / Mobile',
    ticktick: 'Web / Desktop / Mobile',
    things3: 'Apple devices only',
  },
];

export const DOWNLOAD_TARGETS = [
  {
    id: 'windows',
    name: 'Windows',
    packageLabel: 'Windows 10 / 11 (.exe installer)',
    detail: 'Native Tauri v2 + Rust desktop installer for Windows.',
    installUrl: 'https://github.com/manafkemo/Smarrtingo/releases/latest',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'mac',
    name: 'Mac',
    packageLabel: 'macOS Apple Silicon & Intel (.dmg)',
    detail: 'Universal native macOS Tauri v2 + Rust bundle.',
    installUrl: 'https://github.com/manafkemo/Smarrtingo/releases/latest',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'linux',
    name: 'Linux',
    packageLabel: 'Linux (.AppImage / .deb)',
    detail: 'Fast Rust + WebKitGTK desktop package for Linux.',
    installUrl: 'https://github.com/manafkemo/Smarrtingo/releases/latest',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'iphone',
    name: 'iPhone',
    packageLabel: 'iOS 15+ (Flutter app)',
    detail: 'Native Flutter mobile app with 15s sync and rotary focus dial.',
    installUrl: 'https://github.com/manafkemo/Smarrtingo/releases/latest',
    command: 'flutter pub get && flutter build ios',
  },
  {
    id: 'android',
    name: 'Android',
    packageLabel: 'Android 10+ (.apk)',
    detail: 'Native Flutter Android package synced with your private MCP workspace.',
    installUrl: 'https://github.com/manafkemo/Smarrtingo/releases/latest',
    command: 'flutter pub get && flutter build apk --release',
  },
];

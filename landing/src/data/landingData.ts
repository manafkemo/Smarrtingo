export const HERO_COPY = {
  headline: 'Local Rust tasks with native MCP access.',
  subheadline:
    'Offline tasks, habits, and focus timers in Tauri and Flutter — connect Claude or Cursor directly.',
  ctaLabel: 'Download Desktop',
};

export interface ReminderTask {
  id: string;
  title: string;
  due: string;
  completed: boolean;
  mcpNote?: string;
}

export const INITIAL_REMINDERS: ReminderTask[] = [
  {
    id: 'r1',
    title: 'Build Windows .exe via Tauri',
    due: 'Today',
    completed: false,
    mcpNote: 'Claude -> create_task() synced locally in Rust state',
  },
  {
    id: 'r2',
    title: 'Link Claude Desktop to personal MCP URL',
    due: 'Today',
    completed: false,
    mcpNote: 'Cursor -> reading smarttingo://tasks/today (15s sync)',
  },
  {
    id: 'r3',
    title: 'Export PNG goal achievement card',
    due: 'Done',
    completed: true,
  },
];

export interface ShowcaseScreen {
  id: string;
  label: string;
  caption: string;
  src: string;
  alt: string;
}

export const SHOWCASE_SCREENS: ShowcaseScreen[] = [
  {
    id: 'tasks',
    label: 'Tasks',
    caption: 'Categories, nested subtasks, repeat masks, and PNG share cards stored locally in Rust.',
    src: '/assets/app/desktop-tasks.png',
    alt: 'Smarttingo Desktop Tasks view showing categories, subtasks, and live MCP status',
  },
  {
    id: 'matrix',
    label: 'Priority Matrix',
    caption: 'Four deterministic Eisenhower quadrants with instant priority triage and MCP prompt handoff.',
    src: '/assets/app/desktop-matrix.png',
    alt: 'Smarttingo Desktop Eisenhower Priority Matrix board',
  },
  {
    id: 'habits',
    label: 'Habits Heatmap',
    caption: 'Multi-target daily check-ins, weekday schedules, streaks, and monthly completion grids.',
    src: '/assets/app/desktop-habits.png',
    alt: 'Smarttingo Desktop Habit Tracker with monthly heatmaps and streaks',
  },
  {
    id: 'timer',
    label: 'Pomodoro Dial',
    caption: 'Interactive 60-minute rotary dial awarding 10 Focus XP per focused minute.',
    src: '/assets/app/desktop-timer.png',
    alt: 'Smarttingo Desktop rotary Pomodoro timer dial',
  },
  {
    id: 'dark',
    label: 'Dark Mode',
    caption: 'High-contrast OLED-ready dark theme synced identically across Desktop and Flutter.',
    src: '/assets/app/desktop-tasks-dark.png',
    alt: 'Smarttingo Desktop tasks workspace in Dark Mode',
  },
  {
    id: 'overview',
    label: 'Desktop + Mobile',
    caption: 'Native Tauri desktop and Flutter mobile sharing one offline-first snapshot model.',
    src: '/assets/generated/smarttingo-hero-architecture.jpg',
    alt: 'Studio render of Smarttingo running on laptop and smartphone',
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
    label: 'Cursor',
    filename: '.cursor/mcp.json',
    code: `{
  "mcpServers": {
    "smarttingo": {
      "url": "https://sync.smarttingo.app/mcp",
      "headers": {
        "Authorization": "Bearer smt_live_your_token"
      }
    }
  }
}`,
  },
};

export const COMPARE_ROWS = [
  {
    capability: 'Local-first storage',
    smarttingo: 'Rust + Tauri JSON',
    ticktick: 'Cloud sync app',
    todoist: 'Cloud sync app',
    things3: 'Apple-only local',
  },
  {
    capability: 'Per-user MCP URL (/u/slug/mcp)',
    smarttingo: 'Built in (16 tools)',
    ticktick: 'Not listed (Dec 2026)',
    todoist: 'Not listed (Dec 2026)',
    things3: 'None',
  },
  {
    capability: 'Eisenhower Matrix & Habits',
    smarttingo: 'Included free',
    ticktick: 'Paid ($49.99/yr)',
    todoist: 'Filters / add-ons',
    things3: 'No habits or matrix',
  },
  {
    capability: 'Windows, macOS, Linux & Mobile',
    smarttingo: 'Tauri + Flutter',
    ticktick: 'All platforms',
    todoist: 'All platforms',
    things3: 'Apple platforms only',
  },
];

export const DOWNLOAD_TARGETS = [
  {
    id: 'macos',
    name: 'macOS',
    detail: 'Apple Silicon & Intel via Tauri v2 (.app / .dmg)',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'windows',
    name: 'Windows',
    detail: 'Windows 10/11 installer via Tauri v2 (.exe / .msi)',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'linux',
    name: 'Linux',
    detail: 'AppImage & .deb built with Rust + WebKitGTK',
    command: 'cd Desktop && npm install && npm run tauri build',
  },
  {
    id: 'web',
    name: 'Web & Mobile (Flutter + Self-Hosted MCP)',
    detail: 'Run Flutter client alongside FastAPI MCP server',
    command: 'cd mcp_server && uv run smarttingo-mcp-http --port 8765',
  },
];

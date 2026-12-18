import {
  exportSnapshot,
  replaceSnapshot,
  type SnapshotDto,
  type UserProfileDto,
  type WorkerDb,
} from './repository';

interface JsonRpcReq {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: 'list_tasks',
    description: 'List user tasks (optionally filter pending only).',
    inputSchema: {
      type: 'object',
      properties: { pendingOnly: { type: 'boolean' } },
    },
  },
  {
    name: 'get_task',
    description: 'Get a single task by ID.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: { taskId: { type: 'string' } },
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task in D1.',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'integer' },
        categoryId: { type: 'string' },
        date: { type: 'string' },
        isPinned: { type: 'boolean' },
      },
    },
  },
  {
    name: 'update_task',
    description: 'Update an existing task title, description, priority, category, date, or completion.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: {
        taskId: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'integer' },
        categoryId: { type: 'string' },
        date: { type: 'string' },
        isCompleted: { type: 'boolean' },
        isPinned: { type: 'boolean' },
      },
    },
  },
  {
    name: 'complete_task',
    description: 'Mark a task completed.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: { taskId: { type: 'string' } },
    },
  },
  {
    name: 'add_subtask',
    description: 'Add a checklist subtask to a task.',
    inputSchema: {
      type: 'object',
      required: ['taskId', 'title'],
      properties: {
        taskId: { type: 'string' },
        title: { type: 'string' },
      },
    },
  },
  {
    name: 'toggle_subtask',
    description: 'Toggle a subtask completion state on a task.',
    inputSchema: {
      type: 'object',
      required: ['taskId', 'subtaskId'],
      properties: {
        taskId: { type: 'string' },
        subtaskId: { type: 'string' },
      },
    },
  },
  {
    name: 'delete_task',
    description: 'Delete a task by ID.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: { taskId: { type: 'string' } },
    },
  },
  {
    name: 'list_categories',
    description: 'List task categories.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_category',
    description: 'Create a custom task category.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        colorValue: { type: 'integer' },
        iconCodePoint: { type: 'integer' },
      },
    },
  },
  {
    name: 'list_habits',
    description: 'List user habits and completions.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_habit',
    description: 'Create a new daily or weekly habit.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        category: { type: 'string' },
        dailyTarget: { type: 'integer' },
        frequency: { type: 'integer' },
        selectedDays: { type: 'array', items: { type: 'integer' } },
        colorValue: { type: 'integer' },
        iconCodePoint: { type: 'integer' },
      },
    },
  },
  {
    name: 'log_habit_progress',
    description: 'Log or increment completion progress for a habit on a given date.',
    inputSchema: {
      type: 'object',
      required: ['habitId'],
      properties: {
        habitId: { type: 'string' },
        date: { type: 'string' },
        value: { type: 'integer' },
      },
    },
  },
  {
    name: 'delete_habit',
    description: 'Delete a habit and its completions by ID.',
    inputSchema: {
      type: 'object',
      required: ['habitId'],
      properties: { habitId: { type: 'string' } },
    },
  },
  {
    name: 'get_productivity_summary',
    description: 'Summarize task and habit stats.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_emergency_unblock_context',
    description: 'Return the highest-priority pending task and small-step unblock guidance.',
    inputSchema: { type: 'object', properties: {} },
  },
];

const RESOURCES = [
  { uri: 'smarttingo://me', name: 'Profile', mimeType: 'application/json' },
  { uri: 'smarttingo://tasks', name: 'Tasks', mimeType: 'application/json' },
  { uri: 'smarttingo://tasks/today', name: 'Today Tasks', mimeType: 'application/json' },
  { uri: 'smarttingo://categories', name: 'Categories', mimeType: 'application/json' },
  { uri: 'smarttingo://habits', name: 'Habits', mimeType: 'application/json' },
  { uri: 'smarttingo://stats/productivity', name: 'Productivity Stats', mimeType: 'application/json' },
];

const PROMPTS = [
  {
    name: 'daily_plan',
    description: 'Build an Eisenhower Q1-Q4 focus plan from today tasks and habits.',
    arguments: [],
  },
  {
    name: 'goal_breakdown',
    description: 'Break a user goal into actionable Smarttingo tasks and subtasks.',
    arguments: [{ name: 'goal', description: 'Target goal', required: false }],
  },
  {
    name: 'emergency_unblock',
    description: 'Pick one urgent task and turn it into immediate 5-minute action steps.',
    arguments: [],
  },
];

function computeProductivitySummary(snap: SnapshotDto) {
  const completed = snap.tasks.filter((t) => t.isCompleted).length;
  const today = new Date().toISOString().slice(0, 10);
  const dueToday = snap.tasks.filter((t) => !t.isCompleted && t.date.slice(0, 10) <= today).length;
  const completedHabitsToday = snap.habitCompletions.filter(
    (c) => c.date.slice(0, 10) === today && c.currentValue > 0,
  ).length;
  return {
    totalTasks: snap.tasks.length,
    completedTasks: completed,
    pendingTasks: snap.tasks.length - completed,
    dueToday,
    totalCategories: snap.taskCategories.length,
    totalHabits: snap.habits.length,
    completedHabitsToday,
  };
}

export async function handleMcpJsonRpc(
  db: WorkerDb,
  uploadThingToken: string | undefined,
  user: UserProfileDto,
  body: JsonRpcReq,
): Promise<{ status: number; payload?: Record<string, unknown> }> {
  const id = body.id ?? null;
  const method = body.method ?? '';

  if (method === 'notifications/initialized') {
    return { status: 202 };
  }

  if (method === 'initialize') {
    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: {}, resources: {}, prompts: {} },
          serverInfo: { name: 'smarttingo-cloudflare-mcp', version: '1.0.0' },
        },
      },
    };
  }

  if (method === 'tools/list') {
    return {
      status: 200,
      payload: { jsonrpc: '2.0', id, result: { tools: TOOLS } },
    };
  }

  if (method === 'resources/list') {
    return {
      status: 200,
      payload: { jsonrpc: '2.0', id, result: { resources: RESOURCES } },
    };
  }

  if (method === 'resources/read') {
    const uri = String(body.params?.uri ?? '');
    const snap = await exportSnapshot(db, user.id);
    const today = new Date().toISOString().slice(0, 10);
    let data: unknown = snap;
    if (uri === 'smarttingo://me') data = user;
    else if (uri === 'smarttingo://tasks') data = snap.tasks;
    else if (uri === 'smarttingo://tasks/today') {
      data = snap.tasks.filter((t) => !t.isCompleted && t.date.slice(0, 10) <= today);
    } else if (uri === 'smarttingo://categories') data = snap.taskCategories;
    else if (uri === 'smarttingo://habits' || uri === 'smarttingo://habits/summary') {
      data = { habits: snap.habits, completions: snap.habitCompletions };
    } else if (uri === 'smarttingo://stats/productivity') {
      data = computeProductivitySummary(snap);
    }

    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data) }],
        },
      },
    };
  }

  if (method === 'prompts/list') {
    return {
      status: 200,
      payload: { jsonrpc: '2.0', id, result: { prompts: PROMPTS } },
    };
  }

  if (method === 'prompts/get') {
    const name = String(body.params?.name ?? 'daily_plan');
    const goal = String((body.params?.arguments as Record<string, unknown> | undefined)?.goal ?? 'my top priority');
    const textByPrompt: Record<string, string> = {
      daily_plan:
        'Read smarttingo://tasks/today, smarttingo://habits, and smarttingo://stats/productivity, then organize today into Q1-Q4 Eisenhower blocks.',
      goal_breakdown:
        `Call list_categories and break "${goal}" into 3-5 concrete tasks with checklist subtasks using create_task and add_subtask.`,
      emergency_unblock:
        'Call get_emergency_unblock_context and guide the user through the first 5-minute step of their top urgent task.',
    };
    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          description: PROMPTS.find((p) => p.name === name)?.description ?? 'Smarttingo prompt',
          messages: [
            {
              role: 'user',
              content: { type: 'text', text: textByPrompt[name] ?? textByPrompt.daily_plan },
            },
          ],
        },
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = String(body.params?.name ?? '');
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
    const snap = await exportSnapshot(db, user.id);
    let out: unknown = { ok: true };

    if (toolName === 'list_tasks') {
      const pendingOnly = Boolean(args.pendingOnly);
      out = pendingOnly ? snap.tasks.filter((t) => !t.isCompleted) : snap.tasks;
    } else if (toolName === 'get_task') {
      const tid = String(args.taskId ?? '');
      out = snap.tasks.find((t) => t.id === tid) ?? { error: 'Task not found' };
    } else if (toolName === 'list_categories') {
      out = snap.taskCategories;
    } else if (toolName === 'create_category') {
      const newCat = {
        id: `cat_${Date.now()}`,
        name: String(args.name ?? 'Custom').trim() || 'Custom',
        iconCodePoint: Number(args.iconCodePoint ?? 0xe293),
        iconFontFamily: 'MaterialIcons',
        iconFontPackage: null,
        colorValue: Number(args.colorValue ?? 0xff0f5257),
      };
      snap.taskCategories.push(newCat);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = newCat;
    } else if (toolName === 'list_habits') {
      out = { habits: snap.habits, completions: snap.habitCompletions };
    } else if (toolName === 'create_habit') {
      const newHabit = {
        id: `hab_${Date.now()}`,
        name: String(args.name ?? 'New Habit').trim() || 'New Habit',
        category: args.category ? String(args.category) : null,
        dailyTarget: Math.max(1, Number(args.dailyTarget ?? 1)),
        frequency: Number(args.frequency ?? 0),
        selectedDays: Array.isArray(args.selectedDays)
          ? args.selectedDays.map(Number)
          : [1, 2, 3, 4, 5, 6, 7],
        colorValue: Number(args.colorValue ?? 0xff0f5257),
        iconCodePoint: Number(args.iconCodePoint ?? 0xe86c),
        createdAt: new Date().toISOString(),
      };
      snap.habits.unshift(newHabit);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = newHabit;
    } else if (toolName === 'log_habit_progress') {
      const hid = String(args.habitId ?? '');
      const ymd = String(args.date ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
      const habit = snap.habits.find((h) => h.id === hid);
      if (!habit) {
        out = { error: 'Habit not found' };
      } else {
        const existing = snap.habitCompletions.find(
          (c) => c.habitId === hid && c.date.slice(0, 10) === ymd,
        );
        const nextVal =
          args.value !== undefined
            ? Number(args.value)
            : (existing?.currentValue ?? 0) + 1;
        const status = nextVal >= habit.dailyTarget ? 1 : 0;
        if (existing) {
          existing.currentValue = nextVal;
          existing.status = status;
        } else {
          snap.habitCompletions.push({
            habitId: hid,
            date: ymd,
            currentValue: nextVal,
            status,
          });
        }
        await replaceSnapshot(db, uploadThingToken, user.id, snap);
        out = { habitId: hid, date: ymd, currentValue: nextVal, status };
      }
    } else if (toolName === 'delete_habit') {
      const hid = String(args.habitId ?? '');
      snap.habits = snap.habits.filter((h) => h.id !== hid);
      snap.habitCompletions = snap.habitCompletions.filter((c) => c.habitId !== hid);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = { deleted: hid };
    } else if (toolName === 'get_productivity_summary') {
      out = computeProductivitySummary(snap);
    } else if (toolName === 'get_emergency_unblock_context') {
      const pending = snap.tasks
        .filter((t) => !t.isCompleted)
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.priority - a.priority);
      const topTask = pending[0] ?? null;
      out = {
        topTask,
        pendingCount: pending.length,
        guidance: topTask
          ? `Focus exclusively on "${topTask.title}" for the next 5 minutes.`
          : 'No pending tasks found.',
      };
    } else if (toolName === 'create_task') {
      const cat =
        snap.taskCategories.find((c) => c.id === String(args.categoryId ?? 'personal')) ??
        snap.taskCategories[0] ?? {
          id: 'personal',
          name: 'Personal',
          iconCodePoint: 0xe491,
          colorValue: 0xff5c6bc0,
        };
      const newTask = {
        id: `tsk_${Date.now()}`,
        title: String(args.title ?? 'Untitled task'),
        description: String(args.description ?? ''),
        priority: Number(args.priority ?? 1),
        category: cat,
        isCompleted: false,
        date: String(args.date ?? new Date().toISOString()),
        createdAt: new Date().toISOString(),
        endTime: null,
        completedAt: null,
        mediaPaths: [],
        subtasks: [],
        repeatConfig: null,
        isPinned: Boolean(args.isPinned ?? false),
      };
      snap.tasks.unshift(newTask);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = newTask;
    } else if (toolName === 'update_task') {
      const tid = String(args.taskId ?? '');
      const task = snap.tasks.find((t) => t.id === tid);
      if (!task) {
        out = { error: 'Task not found' };
      } else {
        if (args.title !== undefined) task.title = String(args.title);
        if (args.description !== undefined) task.description = String(args.description);
        if (args.priority !== undefined) task.priority = Number(args.priority);
        if (args.date !== undefined) task.date = String(args.date);
        if (args.isPinned !== undefined) task.isPinned = Boolean(args.isPinned);
        if (args.categoryId !== undefined) {
          const foundCat = snap.taskCategories.find((c) => c.id === String(args.categoryId));
          if (foundCat) task.category = foundCat;
        }
        if (args.isCompleted !== undefined) {
          task.isCompleted = Boolean(args.isCompleted);
          task.completedAt = task.isCompleted ? new Date().toISOString() : null;
        }
        await replaceSnapshot(db, uploadThingToken, user.id, snap);
        out = task;
      }
    } else if (toolName === 'complete_task') {
      const tid = String(args.taskId ?? '');
      for (const t of snap.tasks) {
        if (t.id === tid) {
          t.isCompleted = true;
          t.completedAt = new Date().toISOString();
          out = t;
        }
      }
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
    } else if (toolName === 'add_subtask') {
      const tid = String(args.taskId ?? '');
      const task = snap.tasks.find((t) => t.id === tid);
      if (!task) {
        out = { error: 'Task not found' };
      } else {
        const sub = {
          id: `sub_${Date.now()}`,
          title: String(args.title ?? 'Step'),
          isCompleted: false,
        };
        task.subtasks.push(sub);
        await replaceSnapshot(db, uploadThingToken, user.id, snap);
        out = task;
      }
    } else if (toolName === 'toggle_subtask') {
      const tid = String(args.taskId ?? '');
      const sid = String(args.subtaskId ?? '');
      const task = snap.tasks.find((t) => t.id === tid);
      if (!task) {
        out = { error: 'Task not found' };
      } else {
        const sub = task.subtasks.find((s) => s.id === sid);
        if (sub) sub.isCompleted = !sub.isCompleted;
        await replaceSnapshot(db, uploadThingToken, user.id, snap);
        out = task;
      }
    } else if (toolName === 'delete_task') {
      const tid = String(args.taskId ?? '');
      snap.tasks = snap.tasks.filter((t) => t.id !== tid);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = { deleted: tid };
    } else {
      return {
        status: 200,
        payload: {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        },
      };
    }

    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(out) }],
        },
      },
    };
  }

  return {
    status: 200,
    payload: {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    },
  };
}

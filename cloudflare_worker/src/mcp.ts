import {
  exportSnapshot,
  replaceSnapshot,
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
      },
    },
  },
  {
    name: 'complete_task',
    description: 'Toggle or mark a task completed.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: { taskId: { type: 'string' } },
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
    name: 'list_habits',
    description: 'List user habits and completions.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_productivity_summary',
    description: 'Summarize task and habit stats.',
    inputSchema: { type: 'object', properties: {} },
  },
];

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
          capabilities: { tools: {}, resources: {} },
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
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            { uri: 'smarttingo://me', name: 'Profile', mimeType: 'application/json' },
            { uri: 'smarttingo://tasks', name: 'Tasks', mimeType: 'application/json' },
            { uri: 'smarttingo://tasks/today', name: 'Today Tasks', mimeType: 'application/json' },
            { uri: 'smarttingo://categories', name: 'Categories', mimeType: 'application/json' },
            { uri: 'smarttingo://habits', name: 'Habits', mimeType: 'application/json' },
          ],
        },
      },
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
    else if (uri === 'smarttingo://habits') data = { habits: snap.habits, completions: snap.habitCompletions };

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

  if (method === 'tools/call') {
    const toolName = String(body.params?.name ?? '');
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
    const snap = await exportSnapshot(db, user.id);
    let out: unknown = { ok: true };

    if (toolName === 'list_tasks') {
      const pendingOnly = Boolean(args.pendingOnly);
      out = pendingOnly ? snap.tasks.filter((t) => !t.isCompleted) : snap.tasks;
    } else if (toolName === 'list_categories') {
      out = snap.taskCategories;
    } else if (toolName === 'list_habits') {
      out = { habits: snap.habits, completions: snap.habitCompletions };
    } else if (toolName === 'get_productivity_summary') {
      const completed = snap.tasks.filter((t) => t.isCompleted).length;
      out = {
        totalTasks: snap.tasks.length,
        completedTasks: completed,
        pendingTasks: snap.tasks.length - completed,
        totalHabits: snap.habits.length,
      };
    } else if (toolName === 'create_task') {
      const cat =
        snap.taskCategories.find((c) => c.id === String(args.categoryId ?? 'personal')) ??
        snap.taskCategories[0];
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
        isPinned: false,
      };
      snap.tasks.unshift(newTask);
      await replaceSnapshot(db, uploadThingToken, user.id, snap);
      out = newTask;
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

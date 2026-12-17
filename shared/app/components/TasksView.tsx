import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Edit2,
  Flag,
  GripVertical,
  Image as ImageIcon,
  ListChecks,
  Paperclip,
  Pin,
  Plus,
  Repeat,
  Search,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { playAudioAsset, useSmarttingoApi } from '../platform';
import {
  AppState,
  RepeatConfig,
  Task,
  TaskCategory,
  argbToHex,
  hexToArgb,
  localYmd,
  priorityMeta,
} from '../types';
import {
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_ICON_OPTIONS,
  renderSmarttingoIcon,
} from '../utils/iconMap';
import { ShareTaskModal } from './ShareTaskModal';
import { SmarttingoMascot } from './SmarttingoMascot';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  onSyncAfterChange: () => void;
  onShowToast: (msg: string, undo?: () => void) => void;
}

const DEFAULT_CAT_IDS = new Set([
  'personal',
  'work',
  'shopping',
  'finance',
  'family',
  'education',
  'goals',
  'projects',
  'health',
  'hobbies',
]);

const WEEKDAYS = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [7, 'Sun'],
] as const;

function formatSmartDueLabel(task: Task): string {
  const parsed = new Date(task.date);
  if (Number.isNaN(parsed.getTime())) return task.date.slice(0, 10);

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const taskMid = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const diffDays = Math.round((taskMid - todayMid) / 86400000);

  const shortDate = parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  if (task.isCompleted) {
    if (diffDays === 0) return 'Completed today';
    if (diffDays === -1) return 'Completed yesterday';
    return `Completed ${shortDate}`;
  }
  if (diffDays === 0) return `Due today, ${timeStr}`;
  if (diffDays === 1) return `Due tomorrow, ${timeStr}`;
  if (diffDays < 0) return `Overdue - ${shortDate}`;
  return `Due ${shortDate}`;
}

export const TasksView: React.FC<Props> = ({
  state,
  onStateChange,
  onSyncAfterChange,
  onShowToast,
}) => {
  const api = useSmarttingoApi();
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<number | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCat, setEditingCat] = useState<TaskCategory | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [shareTask, setShareTask] = useState<Task | null>(null);

  // Add Task Form State (matching Flutter AddTaskScreen)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(0);
  const [categoryId, setCategoryId] = useState('personal');
  const [dueDate, setDueDate] = useState(() => localYmd(new Date()));
  const [dueTime, setDueTime] = useState('09:00');
  const [endTime, setEndTime] = useState('');
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [repeatFreq, setRepeatFreq] = useState(0);
  const [repeatOn, setRepeatOn] = useState<number[]>([]);
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [repeatEndType, setRepeatEndType] = useState<'never' | 'date' | 'count'>('never');
  const [repeatEndDate, setRepeatEndDate] = useState('');
  const [repeatOccurrences, setRepeatOccurrences] = useState(5);

  const [subtaskDrafts, setSubtaskDrafts] = useState<string[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [showSubtasksInput, setShowSubtasksInput] = useState(false);
  const [mediaDrafts, setMediaDrafts] = useState<
    Array<{ url: string; key: string | null }>
  >([]);
  const [isPinned, setIsPinned] = useState(false);

  // Add/Edit Category Form State
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#0F5257');
  const [catIconCode, setCatIconCode] = useState(0xe491);

  const [detailSubtaskInput, setDetailSubtaskInput] = useState('');

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 18) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const todayFormatted = useMemo(() => {
    return new Date()
      .toLocaleDateString('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
      .toUpperCase();
  }, []);

  const todayStr = localYmd(new Date());

  const todayCount = useMemo(
    () =>
      state.tasks.filter(
        (t) => !t.isCompleted && t.date.slice(0, 10) === todayStr,
      ).length,
    [state.tasks, todayStr],
  );

  const completedCount = useMemo(
    () => state.tasks.filter((t) => t.isCompleted).length,
    [state.tasks],
  );

  const filteredTasks = useMemo(() => {
    let list: Task[];
    if (selectedCatId === null) {
      list = state.tasks.filter((t) => !t.isCompleted);
    } else if (selectedCatId === 'completed') {
      list = state.tasks.filter((t) => t.isCompleted);
    } else if (selectedCatId === 'today') {
      list = state.tasks.filter(
        (t) => !t.isCompleted && t.date.slice(0, 10) === todayStr,
      );
    } else {
      list = state.tasks.filter(
        (t) => !t.isCompleted && t.category.id === selectedCatId,
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.name.toLowerCase().includes(q),
      );
    }
    if (priorityFilter !== null) {
      list = list.filter((t) => t.priority === priorityFilter);
    }
    return [...list].sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
  }, [state.tasks, selectedCatId, todayStr, searchQuery, priorityFilter]);

  const selectedCatLabel = useMemo(() => {
    if (!selectedCatId) return null;
    if (selectedCatId === 'today') return 'Today';
    if (selectedCatId === 'completed') return 'Completed';
    return state.taskCategories.find((c) => c.id === selectedCatId)?.name ?? null;
  }, [selectedCatId, state.taskCategories]);

  const readFilesAsUploadedMedia = (
    files: FileList | null,
    onDone: (items: Array<{ url: string; key: string | null }>) => void,
  ) => {
    if (!files || files.length === 0) return;
    const promises = Array.from(files).map(
      (file) =>
        new Promise<{ url: string; key: string | null } | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = async () => {
            const raw = String(reader.result ?? '');
            if (!raw) {
              resolve(null);
              return;
            }
            if (api.uploadMedia) {
              try {
                resolve(await api.uploadMedia(raw, file.name));
                return;
              } catch {
                // Keep inline fallback if upload fails while offline
              }
            }
            resolve({ url: raw, key: null });
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        }),
    );
    void Promise.all(promises).then((res) =>
      onDone(
        res.filter((item): item is { url: string; key: string | null } =>
          Boolean(item && item.url),
        ),
      ),
    );
  };

  const handleToggleComplete = async (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    const wasCompleted = task.isCompleted;
    if (!wasCompleted) {
      playAudioAsset('success');
    }
    const next = await api.toggleTaskCompletion(task.id);
    onStateChange(next);
    onSyncAfterChange();
    onShowToast(
      wasCompleted ? `Reopened "${task.title}"` : `Completed "${task.title}"`,
      () => {
        void api.toggleTaskCompletion(task.id).then((restored) => {
          onStateChange(restored);
          onSyncAfterChange();
        });
      },
    );
  };

  const handleDropReorder = async (targetTaskId: string) => {
    const sourceId = draggingTaskId;
    setDraggingTaskId(null);
    if (!sourceId || sourceId === targetTaskId || !api.reorderTasks) return;
    const ids = state.tasks.map((t) => t.id);
    const fromIdx = ids.indexOf(sourceId);
    const toIdx = ids.indexOf(targetTaskId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextIds = [...ids];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    const next = await api.reorderTasks(nextIds);
    onStateChange(next);
    onSyncAfterChange();
  };

  const handleTogglePin = async (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    const next = await api.toggleTaskPin(task.id);
    onStateChange(next);
    onSyncAfterChange();
  };

  const handleDeleteTask = async (taskId: string) => {
    const next = await api.deleteTask(taskId);
    onStateChange(next);
    onSyncAfterChange();
    if (detailTask?.id === taskId) setDetailTask(null);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const isoDate = `${dueDate}T${dueTime}:00`;
    const repeatConfig: RepeatConfig | null = !repeatEnabled
      ? null
      : {
          frequency: repeatFreq,
          repeatOn: repeatFreq === 1 ? repeatOn : [],
          repeatMonths: [],
          interval: Math.max(1, repeatInterval),
          endDate:
            repeatEndType === 'date' && repeatEndDate
              ? `${repeatEndDate}T23:59:59`
              : null,
          occurrences: repeatEndType === 'count' ? repeatOccurrences : null,
        };

    const next = await api.createTask({
      title: title.trim(),
      description: description.trim(),
      priority,
      categoryId,
      date: isoDate,
      endTime: endTime ? `${dueDate}T${endTime}:00` : null,
      subtasks: subtaskDrafts,
      repeatConfig,
      mediaPaths: mediaDrafts.map((m) => m.url),
      mediaKeys: mediaDrafts
        .map((m) => m.key)
        .filter((k): k is string => Boolean(k)),
      isPinned,
    });
    onStateChange(next);
    onSyncAfterChange();
    setTitle('');
    setDescription('');
    setPriority(0);
    setEndTime('');
    setSubtaskDrafts([]);
    setShowSubtasksInput(false);
    setMediaDrafts([]);
    setRepeatEnabled(false);
    setRepeatOn([]);
    setRepeatInterval(1);
    setRepeatEndType('never');
    setIsPinned(false);
    setShowAddTask(false);
  };

  const openCategoryModal = (cat?: TaskCategory) => {
    if (cat) {
      setEditingCat(cat);
      setCatName(cat.name);
      setCatColor(argbToHex(cat.colorValue));
      setCatIconCode(cat.iconCodePoint || 0xe491);
    } else {
      setEditingCat(null);
      setCatName('');
      setCatColor('#0F5257');
      setCatIconCode(0xe491);
    }
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const colorVal = hexToArgb(catColor);
    if (editingCat) {
      const next = await api.updateTaskCategory({
        ...editingCat,
        name: catName.trim(),
        colorValue: colorVal,
        iconCodePoint: catIconCode,
      });
      onStateChange(next);
    } else {
      const next = await api.createTaskCategory(catName.trim(), colorVal, catIconCode);
      onStateChange(next);
    }
    onSyncAfterChange();
    setShowCategoryModal(false);
  };

  const activeDetailTask = useMemo(() => {
    if (!detailTask) return null;
    return state.tasks.find((t) => t.id === detailTask.id) ?? null;
  }, [detailTask, state.tasks]);

  return (
    <div className="container-inner" style={{ paddingBottom: 72 }}>
      {/* Header Greeting (Flutter HomeContent) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <div>
          <h1 className="greeting-title">
            <span>{greeting}</span>
            <Sparkles size={24} color="#8DBFAF" />
          </h1>
          <div className="greeting-date">{todayFormatted}</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddTask(true)}>
          <Plus size={16} /> New Task
        </button>
      </div>

      {/* Categories Header with Circular Mint + Button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 21, fontWeight: 800, color: 'var(--text)' }}>
          Categories
        </span>
        <button
          type="button"
          title="Add Category"
          onClick={() => openCategoryModal()}
          style={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: 'none',
            background: '#C8F3F0',
            color: '#0F5257',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Plus size={22} />
        </button>
      </div>

      {/* Flutter TodayCategoryCard Hero Card */}
      <div
        className={`today-focus-card ${selectedCatId === 'today' ? 'selected' : ''}`}
        onClick={() => setSelectedCatId(selectedCatId === 'today' ? null : 'today')}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="today-circle-badge">
            <Calendar size={20} color="#ffffff" />
          </div>
          <div>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: 1.1,
                color: 'rgba(200, 243, 240, 0.85)',
              }}
            >
              TODAY&apos;S FOCUS
            </div>
            <div style={{ fontSize: 21, fontWeight: 800, color: '#ffffff', marginTop: 2 }}>
              {todayCount} {todayCount === 1 ? 'Task' : 'Tasks'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {selectedCatId === 'today' && (
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.16)',
              }}
            >
              Filtering Today
            </span>
          )}
          <div className="today-arrow-badge">
            <ArrowRight size={18} color="#ffffff" />
          </div>
        </div>
      </div>

      {/* Horizontal Category Cards (Vertical Icon + Name + Bold Count like Flutter CategoryCard) */}
      <div className="category-strip">
        <div
          className={`category-card-flutter ${
            selectedCatId === 'completed' ? 'selected' : ''
          }`}
          onClick={() =>
            setSelectedCatId(selectedCatId === 'completed' ? null : 'completed')
          }
        >
          <div
            className="category-icon-circle"
            style={{ background: 'rgba(15, 82, 87, 0.14)', color: '#0F5257' }}
          >
            <Check size={18} />
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
            Completed
          </div>
          <div style={{ marginTop: 4, display: 'flex', alignItems: 'baseline', gap: 4 }}>
            <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>
              {completedCount}
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
              {completedCount === 1 ? 'Task' : 'Tasks'}
            </span>
          </div>
        </div>

        {state.taskCategories.map((cat: TaskCategory) => {
          const count = state.tasks.filter(
            (t) => !t.isCompleted && t.category.id === cat.id,
          ).length;
          const color = argbToHex(cat.colorValue);
          const isCustom = !DEFAULT_CAT_IDS.has(cat.id);
          return (
            <div
              key={cat.id}
              className={`category-card-flutter ${
                selectedCatId === cat.id ? 'selected' : ''
              }`}
              onClick={() =>
                setSelectedCatId(selectedCatId === cat.id ? null : cat.id)
              }
            >
              {isCustom && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 24,
                    height: 24,
                  }}
                  title="Edit / Delete Category"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCategoryModal(cat);
                  }}
                >
                  <Edit2 size={12} />
                </button>
              )}
              <div
                className="category-icon-circle"
                style={{ background: `${color}24`, color }}
              >
                {renderSmarttingoIcon(cat.iconCodePoint, cat.id || cat.name, 19, color)}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--text)',
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {cat.name}
              </div>
              <div style={{ marginTop: 4, display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>
                  {count}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                  {count === 1 ? 'Task' : 'Tasks'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search + Priority Filter Toolbar */}
      <div className="tasks-search-bar">
        <div className="tasks-search-input-wrap">
          <Search size={15} color="var(--text-muted)" />
          <input
            type="search"
            className="tasks-search-input"
            placeholder="Search tasks, notes, or categories..."
            aria-label="Search tasks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {(
            [
              [null, 'All Priorities'],
              [3, 'High'],
              [2, 'Med'],
              [1, 'Low'],
            ] as const
          ).map(([lvl, lbl]) => (
            <button
              key={lbl}
              type="button"
              className={`chip ${priorityFilter === lvl ? 'selected' : ''}`}
              style={{ padding: '5px 10px', fontSize: 11.5 }}
              onClick={() => setPriorityFilter(lvl)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Indicator Row when filtering */}
      {selectedCatLabel && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 10,
            fontSize: 13,
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Showing <strong>{selectedCatLabel}</strong> ({filteredTasks.length})
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setSelectedCatId(null)}
          >
            Show All Pending
          </button>
        </div>
      )}

      {/* Task List (Flutter TaskTile) */}
      {filteredTasks.length === 0 ? (
        <div
          className="card"
          style={{ padding: 44, textAlign: 'center', color: 'var(--text-muted)' }}
        >
          <div style={{ margin: '0 auto 12px', display: 'flex', justifyContent: 'center' }}>
            <SmarttingoMascot size={92} color="var(--primary)" />
          </div>
          <div style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 6 }}>
            {selectedCatLabel ? `No Tasks In ${selectedCatLabel}` : 'No Tasks Yet!'}
          </div>
          <div style={{ fontSize: 13, marginBottom: 16 }}>
            Add a task below or let an external AI agent organize your day via MCP.
          </div>
          <button className="btn btn-primary" onClick={() => setShowAddTask(true)}>
            <Plus size={15} /> Create Task
          </button>
        </div>
      ) : (
        filteredTasks.map((task) => {
          const pInfo = priorityMeta(task.priority);
          const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;
          return (
            <div
              key={task.id}
              draggable={Boolean(api.reorderTasks)}
              onDragStart={() => setDraggingTaskId(task.id)}
              onDragOver={(e) => {
                if (api.reorderTasks) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                void handleDropReorder(task.id);
              }}
              onDragEnd={() => setDraggingTaskId(null)}
              className={`task-tile-flutter ${task.isCompleted ? 'completed' : ''}`}
              style={{ opacity: draggingTaskId === task.id ? 0.5 : undefined }}
              onClick={() => setDetailTask(task)}
            >
              {/* Left vertical priority stripe (matching Flutter TaskTile) */}
              <div
                className="task-priority-bar"
                style={{ background: task.isCompleted ? '#0F5257' : pInfo.color }}
              />

              {api.reorderTasks && (
                <div
                  title="Drag to reorder"
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 8,
                    color: 'var(--text-muted)',
                    cursor: 'grab',
                  }}
                >
                  <GripVertical size={15} />
                </div>
              )}

              {/* Task body */}
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '15px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {task.isPinned && (
                      <Pin size={14} color="#0F5257" fill="#0F5257" style={{ flexShrink: 0 }} />
                    )}
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 15,
                        color: task.isCompleted ? 'var(--text-muted)' : 'var(--text-strong)',
                        textDecoration: task.isCompleted ? 'line-through' : 'none',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {task.title}
                    </div>
                  </div>

                  {/* Category + Dot + Human Due Label (Flutter TaskTile lines 232-271) */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 5,
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 600,
                        color: task.isCompleted ? 'var(--text-muted)' : 'var(--primary)',
                      }}
                    >
                      <Tag size={12} />
                      {task.category.name}
                    </span>
                    <span
                      style={{
                        width: 3,
                        height: 3,
                        borderRadius: '50%',
                        background: 'var(--text-muted)',
                        opacity: 0.65,
                      }}
                    />
                    <span>{formatSmartDueLabel(task)}</span>
                  </div>

                  {/* Badges row (Subtasks + Attachments + Repeat + Priority) */}
                  {(task.subtasks.length > 0 ||
                    task.mediaPaths.length > 0 ||
                    task.repeatConfig ||
                    task.priority > 0) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginTop: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      {task.subtasks.length > 0 && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 8,
                            background: '#E0F2F1',
                            color: '#0F5257',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          <ListChecks size={13} />
                          {doneSubs}/{task.subtasks.length}
                        </span>
                      )}
                      {task.mediaPaths.length > 0 && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 8,
                            background: '#FFF3E0',
                            color: '#E65100',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          <Paperclip size={13} />
                          {task.mediaPaths.length}
                        </span>
                      )}
                      {task.repeatConfig && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 8,
                            background: 'rgba(45, 118, 123, 0.12)',
                            color: 'var(--teal-focus)',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          <Repeat size={12} /> Repeats
                        </span>
                      )}
                      {task.priority > 0 && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            fontSize: 11,
                            fontWeight: 700,
                            color: pInfo.color,
                          }}
                        >
                          <Flag size={11} /> {pInfo.label}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Quick Actions + Circular Checkbox (matching Flutter TaskTile) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    className="icon-btn"
                    title="Share Task Card"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShareTask(task);
                    }}
                  >
                    <Share2 size={16} />
                  </button>
                  <button
                    className="icon-btn"
                    title={task.isPinned ? 'Unpin' : 'Pin to top'}
                    onClick={(e) => handleTogglePin(e, task)}
                  >
                    <Pin
                      size={16}
                      style={{
                        color: task.isPinned ? '#0F5257' : 'var(--text-muted)',
                        fill: task.isPinned ? '#0F5257' : 'none',
                      }}
                    />
                  </button>
                  <button
                    className={`task-circle-check ${task.isCompleted ? 'checked' : ''}`}
                    title={task.isCompleted ? 'Mark incomplete' : 'Mark complete'}
                    onClick={(e) => handleToggleComplete(e, task)}
                  >
                    {task.isCompleted && <Check size={15} />}
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* Flutter Floating Action Button on Tasks */}
      <button
        className="floating-add-fab"
        title="Add New Task"
        onClick={() => setShowAddTask(true)}
      >
        <Plus size={28} />
      </button>

      {/* Add Task Modal (Flutter AddTaskScreen visual style) */}
      {showAddTask && (
        <div className="modal-backdrop" onClick={() => setShowAddTask(false)}>
          <div
            className="modal-card"
            style={{ padding: 0, overflow: 'hidden', maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Thick Flutter top bar */}
            <div style={{ height: 7, background: '#0F5257', width: '100%' }} />

            <div style={{ padding: '22px 24px', maxHeight: '86vh', overflowY: 'auto' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 20,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 23, fontWeight: 800 }}>
                    Add New Task
                  </h3>
                  <div style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    Define your next small win
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 14,
                    border: 'none',
                    background: 'rgba(200, 243, 240, 0.55)',
                    color: '#0F5257',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateTask} style={{ display: 'grid', gap: 16 }}>
                <input
                  className="input"
                  style={{
                    fontSize: 16.5,
                    padding: '15px 18px',
                    borderRadius: 18,
                    borderColor: '#CBEAE6',
                  }}
                  placeholder="Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  autoFocus
                />

                <textarea
                  className="textarea"
                  rows={2}
                  style={{ borderRadius: 16 }}
                  placeholder="Add description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                {/* Flutter Quick Action Strip: Subtasks, Attachments, Repeat, Pin */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className={`chip ${showSubtasksInput || subtaskDrafts.length > 0 ? 'selected' : ''}`}
                    onClick={() => setShowSubtasksInput((v) => !v)}
                    title="Subtasks"
                  >
                    <ListChecks size={15} /> Subtasks
                  </button>
                  <label className="chip" style={{ cursor: 'pointer' }} title="Attach Images">
                    <ImageIcon size={15} /> Attach ({mediaDrafts.length})
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) =>
                        readFilesAsUploadedMedia(e.target.files, (items) =>
                          setMediaDrafts((prev) => [...prev, ...items]),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className={`chip ${repeatEnabled ? 'selected' : ''}`}
                    onClick={() => setRepeatEnabled((v) => !v)}
                    title="Repeat schedule"
                  >
                    <Repeat size={15} /> Repeat
                  </button>
                  <button
                    type="button"
                    className={`chip ${isPinned ? 'selected' : ''}`}
                    onClick={() => setIsPinned((v) => !v)}
                  >
                    <Pin size={14} /> Pin
                  </button>
                </div>

                {/* Inline Subtasks Drawer */}
                {(showSubtasksInput || subtaskDrafts.length > 0) && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        placeholder="Add sub-task step..."
                        value={newSubtaskText}
                        onChange={(e) => setNewSubtaskText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newSubtaskText.trim()) {
                            e.preventDefault();
                            setSubtaskDrafts((p) => [...p, newSubtaskText.trim()]);
                            setNewSubtaskText('');
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          if (newSubtaskText.trim()) {
                            setSubtaskDrafts((p) => [...p, newSubtaskText.trim()]);
                            setNewSubtaskText('');
                          }
                        }}
                      >
                        Add
                      </button>
                    </div>
                    {subtaskDrafts.map((s, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 8px',
                          marginTop: 6,
                          background: 'var(--surface)',
                          borderRadius: 10,
                          fontSize: 13,
                        }}
                      >
                        <span>{s}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 24, height: 24 }}
                          onClick={() =>
                            setSubtaskDrafts((p) => p.filter((_, i) => i !== idx))
                          }
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Media thumbnails */}
                {mediaDrafts.length > 0 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {mediaDrafts.map((item, idx) => (
                      <div key={idx} style={{ position: 'relative' }}>
                        <img
                          src={item.url}
                          alt="attachment"
                          style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover' }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (item.key) void api.deleteMedia?.(item.key);
                            setMediaDrafts((p) => p.filter((_, i) => i !== idx));
                          }}
                          style={{
                            position: 'absolute',
                            top: -5,
                            right: -5,
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            border: 'none',
                            background: '#ef4444',
                            color: '#fff',
                            fontSize: 11,
                            cursor: 'pointer',
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Date, Start Time, Optional End Time */}
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                    Date & Time
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                    <input
                      type="date"
                      className="input"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                    <input
                      type="time"
                      className="input"
                      value={dueTime}
                      onChange={(e) => setDueTime(e.target.value)}
                    />
                    <div style={{ position: 'relative' }}>
                      <input
                        type="time"
                        className="input"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        title="Optional end time"
                      />
                      {!endTime && (
                        <span
                          style={{
                            position: 'absolute',
                            right: 34,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            pointerEvents: 'none',
                          }}
                        >
                          End (opt)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Flutter Modern Priority Chips */}
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                    Priority
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                    {[0, 1, 2, 3].map((lvl) => {
                      const info = priorityMeta(lvl);
                      const active = priority === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setPriority(lvl)}
                          style={{
                            padding: '10px 8px',
                            borderRadius: 14,
                            border: active ? `2px solid ${info.color}` : '1.5px solid var(--border)',
                            background: active ? `${info.color}18` : 'var(--surface)',
                            color: active ? info.color : 'var(--text-strong)',
                            fontWeight: 700,
                            fontSize: 13,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                          }}
                        >
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: info.color,
                            }}
                          />
                          {info.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Category Picker with Icons */}
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                    Category
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {state.taskCategories.map((c) => {
                      const active = categoryId === c.id;
                      const hex = argbToHex(c.colorValue);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCategoryId(c.id)}
                          className={`chip ${active ? 'selected' : ''}`}
                          style={
                            active
                              ? { background: hex, borderColor: hex, color: '#fff' }
                              : undefined
                          }
                        >
                          {renderSmarttingoIcon(
                            c.iconCodePoint,
                            c.id || c.name,
                            14,
                            active ? '#ffffff' : hex,
                          )}
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Repeat Configuration */}
                {repeatEnabled && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--border)',
                      display: 'grid',
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 90px',
                        gap: 8,
                      }}
                    >
                      <select
                        className="select"
                        value={repeatFreq}
                        onChange={(e) => setRepeatFreq(Number(e.target.value))}
                      >
                        <option value={0}>Daily</option>
                        <option value={1}>Weekly</option>
                        <option value={2}>Monthly</option>
                        <option value={3}>Yearly</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        className="input"
                        value={repeatInterval}
                        onChange={(e) =>
                          setRepeatInterval(Math.max(1, Number(e.target.value)))
                        }
                        title="Repeat interval"
                      />
                    </div>

                    {repeatFreq === 1 && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {WEEKDAYS.map(([wd, lbl]) => {
                          const active = repeatOn.includes(wd);
                          return (
                            <button
                              key={wd}
                              type="button"
                              className={`chip ${active ? 'selected' : ''}`}
                              onClick={() =>
                                setRepeatOn((prev) =>
                                  prev.includes(wd)
                                    ? prev.filter((x) => x !== wd)
                                    : [...prev, wd].sort(),
                                )
                              }
                            >
                              {lbl}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <select
                        className="select"
                        value={repeatEndType}
                        onChange={(e) =>
                          setRepeatEndType(
                            e.target.value as 'never' | 'date' | 'count',
                          )
                        }
                      >
                        <option value="never">Ends: Never</option>
                        <option value="date">Ends: On Date</option>
                        <option value="count">Ends: After Count</option>
                      </select>
                      {repeatEndType === 'date' && (
                        <input
                          type="date"
                          className="input"
                          value={repeatEndDate}
                          onChange={(e) => setRepeatEndDate(e.target.value)}
                        />
                      )}
                      {repeatEndType === 'count' && (
                        <input
                          type="number"
                          min={1}
                          className="input"
                          value={repeatOccurrences}
                          onChange={(e) =>
                            setRepeatOccurrences(
                              Math.max(1, Number(e.target.value)),
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '14px 20px', fontSize: 15 }}
                >
                  <Check size={17} /> Save Task
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal (Flutter AddCategoryScreen with Icon Grid & Color Swatches) */}
      {showCategoryModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowCategoryModal(false)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 460, padding: 0, overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ height: 14, background: '#0F5257' }} />
            <div style={{ height: 6, background: '#2E8B92' }} />
            <div style={{ padding: 22 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 14,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 20 }}>
                    {editingCat ? 'Edit Category' : 'New Category'}
                  </h3>
                  {!editingCat && (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Create a new space for your tasks
                    </div>
                  )}
                </div>
                <button
                  className="icon-btn"
                  style={{ background: '#C8F3F0', color: '#0F5257' }}
                  onClick={() => setShowCategoryModal(false)}
                >
                  <X size={17} />
                </button>
              </div>

              <form onSubmit={handleSaveCategory} style={{ display: 'grid', gap: 16 }}>
                <div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: 'var(--primary)',
                      letterSpacing: 0.9,
                      marginBottom: 6,
                    }}
                  >
                    CATEGORY NAME
                  </div>
                  <input
                    className="input"
                    placeholder="e.g. Health & Wellness"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: 'var(--primary)',
                      letterSpacing: 0.9,
                      marginBottom: 8,
                    }}
                  >
                    SELECT ICON
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, 1fr)',
                      gap: 8,
                      padding: 10,
                      borderRadius: 14,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {CATEGORY_ICON_OPTIONS.map((opt) => {
                      const active = catIconCode === opt.codePoint;
                      return (
                        <button
                          key={opt.codePoint}
                          type="button"
                          title={opt.label}
                          onClick={() => setCatIconCode(opt.codePoint)}
                          style={{
                            height: 40,
                            borderRadius: 11,
                            border: 'none',
                            background: active ? '#0F5257' : 'var(--surface)',
                            color: active ? '#ffffff' : 'var(--text-muted)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          {opt.render(18, active ? '#ffffff' : 'currentColor')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: 'var(--primary)',
                      letterSpacing: 0.9,
                      marginBottom: 8,
                    }}
                  >
                    COLOR THEME
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {CATEGORY_COLOR_SWATCHES.map((swatch) => {
                      const active = catColor.toUpperCase() === swatch.toUpperCase();
                      return (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setCatColor(swatch)}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: swatch,
                            border: active ? '2px solid #ffffff' : 'none',
                            boxShadow: active ? '0 0 0 2.5px #0F5257' : 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff',
                            cursor: 'pointer',
                          }}
                        >
                          {active && <Check size={16} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginTop: 6,
                  }}
                >
                  {editingCat ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={async () => {
                        const next = await api.deleteTaskCategory(editingCat.id);
                        onStateChange(next);
                        onSyncAfterChange();
                        if (selectedCatId === editingCat.id) setSelectedCatId(null);
                        setShowCategoryModal(false);
                      }}
                    >
                      Delete
                    </button>
                  ) : (
                    <span />
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowCategoryModal(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      {editingCat ? 'Update Category' : 'Save Category'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Task Detail Modal (Flutter TaskDetailSheet style) */}
      {activeDetailTask && (
        <div className="modal-backdrop" onClick={() => setDetailTask(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: '#F1FDFB',
                  color: '#0F5257',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {renderSmarttingoIcon(
                  activeDetailTask.category.iconCodePoint,
                  activeDetailTask.category.id,
                  15,
                  argbToHex(activeDetailTask.category.colorValue),
                )}
                {activeDetailTask.category.name}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  className="icon-btn"
                  title="Cycle Priority Flag"
                  onClick={async () => {
                    const nextPriority = (activeDetailTask.priority + 1) % 4;
                    onStateChange(
                      await api.updateTask({
                        ...activeDetailTask,
                        priority: nextPriority,
                      }),
                    );
                    onSyncAfterChange();
                  }}
                >
                  <Flag
                    size={18}
                    color={priorityMeta(activeDetailTask.priority).color}
                  />
                </button>
                <button
                  className="icon-btn"
                  title="Share Task"
                  onClick={() => setShareTask(activeDetailTask)}
                >
                  <Share2 size={17} />
                </button>
                <button
                  className="icon-btn"
                  title="Delete Task"
                  onClick={() => handleDeleteTask(activeDetailTask.id)}
                >
                  <Trash2 size={17} color="#ef4444" />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setDetailTask(null)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
                fontSize: 12.5,
                color: 'var(--text-muted)',
              }}
            >
              <Clock size={14} />
              <span>{formatSmartDueLabel(activeDetailTask)}</span>
            </div>

            <input
              className="input"
              style={{ fontWeight: 800, fontSize: 19, marginBottom: 10 }}
              value={activeDetailTask.title}
              onChange={async (e) => {
                const updated = { ...activeDetailTask, title: e.target.value };
                onStateChange(await api.updateTask(updated));
                onSyncAfterChange();
              }}
            />
            <textarea
              className="textarea"
              rows={3}
              value={activeDetailTask.description}
              placeholder="Add description or notes..."
              onChange={async (e) => {
                const updated = {
                  ...activeDetailTask,
                  description: e.target.value,
                };
                onStateChange(await api.updateTask(updated));
                onSyncAfterChange();
              }}
            />

            {/* Date, Time, Category & Repeat Editor inside Detail */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 8,
                marginTop: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Due Date
                </div>
                <input
                  type="date"
                  className="input"
                  value={activeDetailTask.date.slice(0, 10)}
                  onChange={async (e) => {
                    if (!e.target.value) return;
                    const timePart = activeDetailTask.date.includes('T')
                      ? activeDetailTask.date.slice(10)
                      : 'T09:00:00';
                    onStateChange(
                      await api.updateTask({
                        ...activeDetailTask,
                        date: `${e.target.value}${timePart}`,
                      }),
                    );
                    onSyncAfterChange();
                  }}
                />
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Time
                </div>
                <input
                  type="time"
                  className="input"
                  value={
                    activeDetailTask.date.includes('T')
                      ? activeDetailTask.date.slice(11, 16)
                      : '09:00'
                  }
                  onChange={async (e) => {
                    const dayPart = activeDetailTask.date.slice(0, 10);
                    onStateChange(
                      await api.updateTask({
                        ...activeDetailTask,
                        date: `${dayPart}T${e.target.value || '09:00'}:00`,
                      }),
                    );
                    onSyncAfterChange();
                  }}
                />
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Category
                </div>
                <select
                  className="select"
                  value={activeDetailTask.category.id}
                  onChange={async (e) => {
                    const cat =
                      state.taskCategories.find((c) => c.id === e.target.value) ??
                      activeDetailTask.category;
                    onStateChange(
                      await api.updateTask({ ...activeDetailTask, category: cat }),
                    );
                    onSyncAfterChange();
                  }}
                >
                  {state.taskCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                padding: 10,
                borderRadius: 12,
                background: 'var(--surface-alt)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Repeat size={13} /> Repeat Schedule
                </span>
                <button
                  type="button"
                  className={`chip ${activeDetailTask.repeatConfig ? 'selected' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={async () => {
                    const nextCfg: RepeatConfig | null = activeDetailTask.repeatConfig
                      ? null
                      : {
                          frequency: 0,
                          repeatOn: [],
                          repeatMonths: [],
                          interval: 1,
                          endDate: null,
                          occurrences: null,
                        };
                    onStateChange(
                      await api.updateTask({
                        ...activeDetailTask,
                        repeatConfig: nextCfg,
                      }),
                    );
                    onSyncAfterChange();
                  }}
                >
                  {activeDetailTask.repeatConfig ? 'Enabled' : 'Enable Repeat'}
                </button>
              </div>

              {activeDetailTask.repeatConfig && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8, marginTop: 8 }}>
                  <select
                    className="select"
                    value={activeDetailTask.repeatConfig.frequency}
                    onChange={async (e) => {
                      onStateChange(
                        await api.updateTask({
                          ...activeDetailTask,
                          repeatConfig: {
                            ...activeDetailTask.repeatConfig!,
                            frequency: Number(e.target.value),
                          },
                        }),
                      );
                      onSyncAfterChange();
                    }}
                  >
                    <option value={0}>Daily</option>
                    <option value={1}>Weekly</option>
                    <option value={2}>Monthly</option>
                    <option value={3}>Yearly</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    className="input"
                    value={activeDetailTask.repeatConfig.interval}
                    onChange={async (e) => {
                      onStateChange(
                        await api.updateTask({
                          ...activeDetailTask,
                          repeatConfig: {
                            ...activeDetailTask.repeatConfig!,
                            interval: Math.max(1, Number(e.target.value) || 1),
                          },
                        }),
                      );
                      onSyncAfterChange();
                    }}
                    title="Repeat every N intervals"
                  />
                </div>
              )}
            </div>

            {/* Media Attachments in Detail */}
            <div style={{ marginTop: 14 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700 }}>
                  Attachments ({activeDetailTask.mediaPaths.length})
                </span>
                <label className="btn btn-sm btn-outline" style={{ cursor: 'pointer' }}>
                  <ImageIcon size={13} /> Add Image
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) =>
                      readFilesAsUploadedMedia(e.target.files, async (items) => {
                        const nextKeys = [
                          ...(activeDetailTask.mediaKeys ?? []),
                          ...items
                            .map((item) => item.key)
                            .filter((k): k is string => Boolean(k)),
                        ];
                        const updated = {
                          ...activeDetailTask,
                          mediaPaths: [
                            ...activeDetailTask.mediaPaths,
                            ...items.map((item) => item.url),
                          ],
                          mediaKeys: nextKeys,
                        };
                        onStateChange(await api.updateTask(updated));
                        onSyncAfterChange();
                      })
                    }
                  />
                </label>
              </div>
              {activeDetailTask.mediaPaths.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {activeDetailTask.mediaPaths.map((src, idx) => (
                    <div key={idx} style={{ position: 'relative' }}>
                      <img
                        src={src}
                        alt="attachment"
                        style={{
                          width: 68,
                          height: 68,
                          borderRadius: 10,
                          objectFit: 'cover',
                        }}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const removedKey = activeDetailTask.mediaKeys?.[idx] ?? src;
                          void api.deleteMedia?.(removedKey);
                          const updated = {
                            ...activeDetailTask,
                            mediaPaths: activeDetailTask.mediaPaths.filter(
                              (_, i) => i !== idx,
                            ),
                            mediaKeys: (activeDetailTask.mediaKeys ?? []).filter(
                              (_, i) => i !== idx,
                            ),
                          };
                          onStateChange(await api.updateTask(updated));
                          onSyncAfterChange();
                        }}
                        style={{
                          position: 'absolute',
                          top: -6,
                          right: -6,
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          border: 'none',
                          background: '#ef4444',
                          color: '#fff',
                          fontSize: 11,
                          cursor: 'pointer',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                Subtasks ({activeDetailTask.subtasks.length})
              </div>
              {activeDetailTask.subtasks.map((sub) => (
                <label
                  key={sub.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 4px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={sub.isCompleted}
                    onChange={async () => {
                      const next = await api.toggleSubtaskCompletion(
                        activeDetailTask.id,
                        sub.id,
                      );
                      onStateChange(next);
                      onSyncAfterChange();
                    }}
                  />
                  <span
                    style={{
                      textDecoration: sub.isCompleted ? 'line-through' : 'none',
                      fontSize: 13.5,
                    }}
                  >
                    {sub.title}
                  </span>
                </label>
              ))}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  placeholder="Add Step..."
                  value={detailSubtaskInput}
                  onChange={(e) => setDetailSubtaskInput(e.target.value)}
                />
                <button
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    if (!detailSubtaskInput.trim()) return;
                    const next = await api.addSubtask(
                      activeDetailTask.id,
                      detailSubtaskInput.trim(),
                    );
                    onStateChange(next);
                    onSyncAfterChange();
                    setDetailSubtaskInput('');
                  }}
                >
                  Add Step
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {shareTask && (
        <ShareTaskModal
          task={shareTask}
          onShowToast={onShowToast}
          onClose={() => setShareTask(null)}
        />
      )}
    </div>
  );
};

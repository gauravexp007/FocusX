import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Columns3,
  List,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AcademicTask, Priority, TaskStatus } from '../types';
import { ClockTimePicker, ClockTimePopoverTrigger } from './ClockTimePicker';
import {
  AnimatedModal,
  FLOW_EASE,
  FLOW_SPRING,
  flowItem,
  SegmentedControl,
  staggerContainer,
} from './MotionPrimitives';
import {
  TASK_ADD_ANIM_MS,
  TASK_DUST_DURATION_MS,
  TaskAddGlowOverlay,
  TaskDustBurst,
} from './TaskDustEffects';

interface TaskManagerSectionProps {
  tasks: AcademicTask[];
  globalSearch: string;
  onAddTask: (task: Omit<AcademicTask, 'id'>) => void;
  onToggleTask: (id: string) => void;
  onUpdateStatus: (id: string, status: TaskStatus) => void;
  onDeleteTask: (id: string) => void;
  onFocusTask: (task: AcademicTask) => void;
}

const PRIORITY_STYLES: Record<Priority, { label: string; text: string }> = {
  high: { label: 'High priority', text: 'text-[#BA1A1A] dark:text-[#FCA5A5]' },
  medium: { label: 'Medium priority', text: 'text-[#B45309] dark:text-[#FCD34D]' },
  low: { label: 'Low priority', text: 'text-[#574146] dark:text-[#B5A8B2]' },
};

export const TaskManagerSection: React.FC<TaskManagerSectionProps> = ({
  tasks,
  globalSearch,
  onAddTask,
  onToggleTask,
  onUpdateStatus,
  onDeleteTask,
  onFocusTask,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(true);

  // Inline quick-add state directly inside the to-do list (no subject, with clock time)
  const [quickTitle, setQuickTitle] = useState('');
  const [quickTime, setQuickTime] = useState('09:30 AM');
  const [quickPriority, setQuickPriority] = useState<Priority>('medium');

  // Add Task Modal Form State (no subject, with interactive clock time)
  const todayIsoDate = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayIsoDate);
  const [dueTime, setDueTime] = useState('10:00 AM');
  const [priority, setPriority] = useState<Priority>('medium');
  const [estimatedBlocks, setEstimatedBlocks] = useState(2);
  const [notes, setNotes] = useState('');

  // Dust-particle disintegration tracking when completing tasks
  const [completingIds, setCompletingIds] = useState<Record<string, boolean>>({});
  const dustTimersRef = useRef<Record<string, number>>({});

  // Unique entrance animation tracking for newly added tasks
  const knownIdsRef = useRef<Set<string>>(new Set(tasks.map((t) => t.id)));
  const [newlyAddedIds, setNewlyAddedIds] = useState<Record<string, boolean>>({});
  const addTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const incomingNew: string[] = [];
    for (const task of tasks) {
      if (!knownIdsRef.current.has(task.id)) {
        knownIdsRef.current.add(task.id);
        incomingNew.push(task.id);
      }
    }
    if (incomingNew.length > 0) {
      setNewlyAddedIds((prev) => {
        const next = { ...prev };
        for (const id of incomingNew) next[id] = true;
        return next;
      });
      for (const id of incomingNew) {
        if (addTimersRef.current[id]) {
          window.clearTimeout(addTimersRef.current[id]);
        }
        addTimersRef.current[id] = window.setTimeout(() => {
          setNewlyAddedIds((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
          delete addTimersRef.current[id];
        }, TASK_ADD_ANIM_MS);
      }
    }
  }, [tasks]);

  useEffect(() => {
    const dustMap = dustTimersRef.current;
    const addMap = addTimersRef.current;
    return () => {
      Object.values(dustMap).forEach((timerId) => window.clearTimeout(timerId));
      Object.values(addMap).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const triggerDustCompletion = (taskId: string, commit: () => void) => {
    if (completingIds[taskId]) return;
    setCompletingIds((prev) => ({ ...prev, [taskId]: true }));
    dustTimersRef.current[taskId] = window.setTimeout(() => {
      commit();
      setCompletingIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      delete dustTimersRef.current[taskId];
    }, TASK_DUST_DURATION_MS);
  };

  const handleToggleWithDust = (task: AcademicTask) => {
    if (task.status !== 'done') {
      triggerDustCompletion(task.id, () => onToggleTask(task.id));
    } else {
      onToggleTask(task.id);
    }
  };

  const handleStatusChangeWithDust = (task: AcademicTask, nextStatus: TaskStatus) => {
    if (nextStatus === 'done' && task.status !== 'done') {
      triggerDustCompletion(task.id, () => onUpdateStatus(task.id, 'done'));
    } else {
      onUpdateStatus(task.id, nextStatus);
    }
  };

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (
        effectiveSearch &&
        !t.title.toLowerCase().includes(effectiveSearch) &&
        !(t.subject ?? '').toLowerCase().includes(effectiveSearch) &&
        !(t.dueTime ?? '').toLowerCase().includes(effectiveSearch)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, statusFilter, priorityFilter, effectiveSearch]);

  // Strictly separate Remaining tasks from Completed tasks
  const remainingTasks = useMemo(
    () => filteredTasks.filter((t) => t.status !== 'done'),
    [filteredTasks]
  );

  const completedTasks = useMemo(
    () => filteredTasks.filter((t) => t.status === 'done'),
    [filteredTasks]
  );

  const counts = useMemo(
    () => ({
      all: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      inProgress: tasks.filter((t) => t.status === 'in-progress').length,
      done: tasks.filter((t) => t.status === 'done').length,
    }),
    [tasks]
  );

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const todayFormatted = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    onAddTask({
      title: quickTitle.trim(),
      dueDate: todayIsoDate(),
      dueLabel: `Due ${todayFormatted}`,
      dueTime: quickTime,
      priority: quickPriority,
      status: 'todo',
      estimatedBlocks: 2,
      completedBlocks: 0,
    });
    setQuickTitle('');
    if (statusFilter === 'done') {
      setStatusFilter('all');
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const formattedDue = dueDate
      ? new Date(`${dueDate}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : 'Upcoming';
    onAddTask({
      title: title.trim(),
      dueDate: dueDate || todayIsoDate(),
      dueLabel: `Due ${formattedDue}`,
      dueTime,
      priority,
      status: 'todo',
      estimatedBlocks,
      completedBlocks: 0,
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setNotes('');
    setShowAddModal(false);
    if (statusFilter === 'done') {
      setStatusFilter('all');
    }
  };

  const renderTaskRow = (task: AcademicTask, isCompletedSection: boolean) => {
    const done = task.status === 'done';
    const isDissolving = Boolean(completingIds[task.id]);
    const isNewlyAdded = Boolean(newlyAddedIds[task.id]);
    const blockPct = Math.min(
      100,
      Math.round((task.completedBlocks / Math.max(1, task.estimatedBlocks)) * 100)
    );

    return (
      <motion.div
        layout
        key={task.id}
        initial={
          isNewlyAdded
            ? { opacity: 0, y: -16, rotateX: -28, scale: 0.96, transformPerspective: 900 }
            : { opacity: 0, y: 8 }
        }
        animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1, transformPerspective: 900 }}
        exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
        transition={
          isNewlyAdded
            ? { type: 'spring', stiffness: 320, damping: 24, mass: 0.85 }
            : { duration: 0.22, ease: FLOW_EASE }
        }
        style={{ transformOrigin: 'top center' }}
        className={`relative p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          isDissolving
            ? 'pointer-events-none overflow-visible'
            : isCompletedSection
              ? 'hover:bg-[#E7E2ED]/55 dark:hover:bg-[#1E1A28]/70'
              : 'hover:bg-[#EFEBF4]/70 dark:hover:bg-[#231F2F]/70'
        } ${
          isNewlyAdded
            ? 'bg-[#F8ECF5]/80 dark:bg-[#2A2034]/85 ring-1 ring-[#F56498]/35 dark:ring-[#F56498]/40 rounded-xl'
            : ''
        }`}
      >
        {/* Unique Task-Added Materialize Beam + Sparkles */}
        {isNewlyAdded && !isDissolving && <TaskAddGlowOverlay />}

        {/* Dust Particle Cloud on Completion */}
        {isDissolving && <TaskDustBurst />}

        {/* Row Content (dissolves cleanly into dust when completing) */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full ${
            isDissolving ? 'fx-task-dissolve' : ''
          }`}
        >
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.85 }}
              disabled={isDissolving}
              onClick={() => handleToggleWithDust(task)}
              aria-label={done ? 'Mark incomplete' : 'Mark complete'}
              className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors border cursor-pointer ${
                done || isDissolving
                  ? 'bg-[#006948] border-[#006948] text-white dark:bg-[#58CD9B] dark:border-[#58CD9B] dark:text-[#072116]'
                  : 'border-[#C9B8C2] dark:border-[#4A4154] hover:border-[#A3265B]'
              }`}
            >
              {(done || isDissolving) && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
            </motion.button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-sm font-semibold transition-colors ${
                    done || isDissolving
                      ? 'line-through text-[#8A7177] dark:text-[#7D717C]'
                      : 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                  }`}
                >
                  {task.title}
                </span>
                {isNewlyAdded && !done && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#A3265B] dark:text-[#FFB1C6]">
                    <Sparkles className="w-3 h-3" />
                    Added
                  </span>
                )}
              </div>
              {task.notes && (
                <p className="text-xs text-[#574146] dark:text-[#B5A8B2] mt-0.5 line-clamp-1">
                  {task.notes}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8A7177] dark:text-[#9D8F99] mt-1.5">
                {task.subject && (
                  <>
                    <span className="font-medium text-[#006782] dark:text-[#7DD3FC]">{task.subject}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3 h-3" />
                  {task.dueLabel}
                </span>
                {task.dueTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#A3265B] dark:text-[#FFB1C6] fx-lemon text-[11px]">
                      <Clock className="w-3 h-3" />
                      {task.dueTime}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${PRIORITY_STYLES[task.priority].text}`}>
                  {PRIORITY_STYLES[task.priority].label}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <span>
                    {task.completedBlocks}/{task.estimatedBlocks} blocks
                  </span>
                  <span className="w-12 h-1.5 rounded-full bg-[#DED8E6] dark:bg-[#2E2836] overflow-hidden inline-block">
                    <span
                      className="block h-full bg-[#006948] dark:bg-[#58CD9B] rounded-full transition-all duration-300"
                      style={{ width: `${blockPct}%` }}
                    />
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            {done ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onUpdateStatus(task.id, 'todo')}
                className="fx-neu-raised inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Restore
              </motion.button>
            ) : (
              <>
                <select
                  value={task.status}
                  onChange={(e) => handleStatusChangeWithDust(task, e.target.value as TaskStatus)}
                  aria-label="Task status"
                  className="fx-neu-inset rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                >
                  <option value="todo">To Do</option>
                  <option value="in-progress">In Progress</option>
                  <option value="done">Completed</option>
                </select>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onFocusTask(task)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#006948] hover:bg-[#00573B] text-white dark:bg-[#58CD9B] dark:text-[#072116] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  Focus
                </motion.button>
              </>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => onDeleteTask(task.id)}
              aria-label="Delete task"
              className="p-1.5 rounded-lg text-[#8A7177] hover:text-[#BA1A1A] hover:bg-[#FFDAD6]/40 dark:hover:bg-[#4A1C22] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Header */}
      <motion.div variants={flowItem} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="fx-luxury-kicker text-[#A3265B] dark:text-[#FFB1C6]">
            Structured Academic Queue
          </span>
          <h1 className="fx-luxury-heading text-3xl sm:text-4xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] mt-0.5">
            Task Manager
          </h1>
          <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-1 tabular-nums">
            {counts.todo + counts.inProgress} remaining · {counts.done} completed
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <SegmentedControl
            layoutId="tasks-view-mode"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { id: 'list', label: 'List', icon: <List className="w-3.5 h-3.5" /> },
              { id: 'board', label: 'Board', icon: <Columns3 className="w-3.5 h-3.5" /> },
            ]}
          />

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Task
          </motion.button>
        </div>
      </motion.div>

      {/* Filter & Search Bar (no wobble) */}
      <motion.div
        variants={flowItem}
        data-no-wobble="true"
        className="fx-card rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3"
      >
        <div className="fx-neu-inset flex items-center rounded-xl px-3 py-2 flex-1 max-w-md focus-within:ring-1 focus-within:ring-[#A3265B]/50 transition-all">
          <Search className="w-4 h-4 text-[#8A7177] mr-2 shrink-0" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Filter tasks by title or course..."
            className="w-full bg-transparent text-xs text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            layoutId="tasks-status-filter"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'All', count: counts.all },
              { id: 'todo', label: 'To Do', count: counts.todo },
              { id: 'in-progress', label: 'Active', count: counts.inProgress },
              { id: 'done', label: 'Done', count: counts.done },
            ]}
          />

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            aria-label="Filter by priority"
            className="fx-neu-inset rounded-xl px-3 py-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
        </div>
      </motion.div>

      {/* View Content with smooth List/Board transition */}
      <motion.div variants={flowItem}>
        <AnimatePresence mode="wait" initial={false}>
          {viewMode === 'list' ? (
            <motion.div
              key="list-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FLOW_EASE }}
              className="flex flex-col gap-5"
            >
              {/* 1. REMAINING TASKS SECTION (strictly active/todo tasks only, no wobble) */}
              {statusFilter !== 'done' && (
                <section
                  data-no-wobble="true"
                  className="fx-card rounded-2xl overflow-visible"
                >
                  {/* Section header + inline quick-add bar */}
                  <div className="p-4 sm:px-5 border-b border-[#E3DCEB] dark:border-[#2C2638] flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h2 className="fx-luxury-heading text-xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                          Remaining Tasks
                        </h2>
                        <span className="fx-neu-inset px-2 py-0.5 rounded-lg text-[11px] font-mono text-[#A3265B] dark:text-[#FFB1C6]">
                          {remainingTasks.length}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                        Check off to dissolve into Completed
                      </span>
                    </div>

                    {/* Inline Quick Add inside To-Do List */}
                    <form
                      onSubmit={handleQuickAdd}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                    >
                      <div className="fx-neu-inset flex items-center gap-2 rounded-xl px-3 py-2 flex-1 focus-within:ring-1 focus-within:ring-[#A3265B]/45">
                        <Plus className="w-4 h-4 text-[#A3265B] dark:text-[#F56498] shrink-0" />
                        <input
                          type="text"
                          value={quickTitle}
                          onChange={(e) => setQuickTitle(e.target.value)}
                          placeholder="Quick add a study task right into your list..."
                          className="w-full bg-transparent text-xs sm:text-sm text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <ClockTimePopoverTrigger
                          value={quickTime}
                          onChange={setQuickTime}
                          align="right"
                        />
                        <select
                          value={quickPriority}
                          onChange={(e) => setQuickPriority(e.target.value as Priority)}
                          aria-label="Quick task priority"
                          className="fx-neu-inset rounded-xl px-2.5 py-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                        >
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.94 }}
                          disabled={!quickTitle.trim()}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] disabled:opacity-45 text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </motion.button>
                      </div>
                    </form>
                  </div>

                  {/* Remaining Task Rows */}
                  {remainingTasks.length === 0 ? (
                    <div className="p-10 text-center flex flex-col items-center gap-2">
                      <CheckCircle2 className="w-7 h-7 text-[#006948] dark:text-[#58CD9B]" />
                      <p className="fx-luxury-heading text-xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                        All remaining tasks cleared
                      </p>
                      <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] max-w-sm">
                        Add a new assignment above or adjust your active filters to plan your next study block.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E3DCEB] dark:divide-[#2B2536]">
                      <AnimatePresence initial={false}>
                        {remainingTasks.map((task) => renderTaskRow(task, false))}
                      </AnimatePresence>
                    </div>
                  )}
                </section>
              )}

              {/* 2. COMPLETED TASKS SECTION (all completed tasks grouped cleanly together, no wobble) */}
              {(statusFilter === 'all' || statusFilter === 'done') && (
                <section
                  data-no-wobble="true"
                  className="fx-surface-tinted rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setCompletedOpen((prev) => !prev)}
                    className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#E7E1EE]/50 dark:hover:bg-[#241E30]/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="fx-neu-inset w-7 h-7 rounded-lg flex items-center justify-center text-[#006948] dark:text-[#58CD9B]">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="fx-luxury-heading text-xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                            Completed Tasks
                          </h2>
                          <span className="fx-neu-inset px-2 py-0.5 rounded-lg text-[11px] font-mono text-[#006948] dark:text-[#58CD9B]">
                            {completedTasks.length}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                          All finished assignments grouped together
                        </p>
                      </div>
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 text-[#8A7177] transition-transform duration-200 ${
                        completedOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {completedOpen && (
                      <motion.div
                        key="completed-list-body"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: FLOW_EASE }}
                        className="border-t border-[#E3DCEB] dark:border-[#2C2638]"
                      >
                        {completedTasks.length === 0 ? (
                          <p className="p-6 text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                            No completed tasks yet — check off a remaining task to see it dissolve here.
                          </p>
                        ) : (
                          <div className="divide-y divide-[#E3DCEB] dark:divide-[#2B2536]">
                            <AnimatePresence initial={false}>
                              {completedTasks.map((task) => renderTaskRow(task, true))}
                            </AnimatePresence>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              )}
            </motion.div>
          ) : (
            /* Kanban Board View (no wobble on any column or card) */
            <motion.div
              key="board-view"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FLOW_EASE }}
              className="grid grid-cols-1 md:grid-cols-3 gap-5"
            >
              {(
                [
                  { id: 'todo' as TaskStatus, label: 'To Do', accent: 'text-[#574146] dark:text-[#B5A8B2]' },
                  { id: 'in-progress' as TaskStatus, label: 'In Progress', accent: 'text-[#A3265B] dark:text-[#FFB1C6]' },
                  { id: 'done' as TaskStatus, label: 'Completed', accent: 'text-[#006948] dark:text-[#6EE7B7]' },
                ]
              ).map((col) => {
                const colTasks = filteredTasks.filter((t) => t.status === col.id);
                return (
                  <div
                    key={col.id}
                    data-no-wobble="true"
                    className="fx-surface-tinted rounded-2xl p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between px-1">
                      <h3 className={`fx-luxury-heading text-lg font-semibold ${col.accent}`}>
                        {col.label}
                      </h3>
                      <span className="fx-neu-inset px-2 py-0.5 rounded-lg text-xs font-mono tabular-nums text-[#8A7177] dark:text-[#9D8F99]">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="flex flex-col gap-3">
                      <AnimatePresence initial={false}>
                        {colTasks.map((task) => {
                          const isDissolving = Boolean(completingIds[task.id]);
                          const isNewlyAdded = Boolean(newlyAddedIds[task.id]);
                          return (
                            <motion.div
                              layout
                              key={task.id}
                              initial={
                                isNewlyAdded
                                  ? { opacity: 0, y: -14, rotateX: -24, scale: 0.95, transformPerspective: 800 }
                                  : { opacity: 0, scale: 0.96 }
                              }
                              animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1, transformPerspective: 800 }}
                              exit={{ opacity: 0, scale: 0.95 }}
                              transition={FLOW_SPRING}
                              className="relative fx-neu-raised rounded-xl p-4 flex flex-col gap-2.5 overflow-visible"
                            >
                              {isNewlyAdded && !isDissolving && <TaskAddGlowOverlay />}
                              {isDissolving && <TaskDustBurst />}

                              <div className={`flex flex-col gap-2.5 ${isDissolving ? 'fx-task-dissolve' : ''}`}>
                                <div className="flex items-start justify-between gap-2">
                                  {task.dueTime ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] fx-lemon text-[#A3265B] dark:text-[#FFB1C6]">
                                      <Clock className="w-3 h-3" />
                                      {task.dueTime}
                                    </span>
                                  ) : task.subject ? (
                                    <span className="text-xs font-semibold text-[#006782] dark:text-[#7DD3FC]">
                                      {task.subject}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-medium text-[#8A7177] dark:text-[#9D8F99]">
                                      {task.dueLabel}
                                    </span>
                                  )}
                                  <span className={`text-[11px] font-semibold capitalize ${PRIORITY_STYLES[task.priority].text}`}>
                                    {task.priority}
                                  </span>
                                </div>
                                <div
                                  className={`text-sm font-semibold leading-snug ${
                                    col.id === 'done' || isDissolving
                                      ? 'line-through text-[#8A7177] dark:text-[#7D717C]'
                                      : 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                                  }`}
                                >
                                  {task.title}
                                </div>
                                <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] tabular-nums">
                                  {task.dueLabel} · {task.completedBlocks}/{task.estimatedBlocks} blocks
                                </div>
                                <div className="flex items-center justify-between pt-2 border-t border-[#E3DCEB] dark:border-[#2B2536]">
                                  <div className="flex items-center gap-1.5">
                                    {col.id !== 'done' && (
                                      <button
                                        type="button"
                                        onClick={() => onFocusTask(task)}
                                        className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                                      >
                                        Focus
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {col.id === 'todo' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => onUpdateStatus(task.id, 'in-progress')}
                                          className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
                                        >
                                          Start →
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleStatusChangeWithDust(task, 'done')}
                                          className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                                        >
                                          Done ✓
                                        </button>
                                      </>
                                    )}
                                    {col.id === 'in-progress' && (
                                      <button
                                        type="button"
                                        onClick={() => handleStatusChangeWithDust(task, 'done')}
                                        className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                                      >
                                        Complete ✓
                                      </button>
                                    )}
                                    {col.id === 'done' && (
                                      <button
                                        type="button"
                                        onClick={() => onUpdateStatus(task.id, 'todo')}
                                        className="text-xs font-medium text-[#8A7177] hover:underline cursor-pointer"
                                      >
                                        Reopen
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                      {colTasks.length === 0 && (
                        <p className="text-xs text-center text-[#8A7177] dark:text-[#847782] py-6">
                          No tasks in {col.label}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Animated Create Task Modal (No Subject + Interactive Analog Clock Time Picker) */}
      <AnimatedModal open={showAddModal} onClose={() => setShowAddModal(false)} maxWidthClass="max-w-lg">
        <div className="p-6 flex flex-col gap-4 max-h-[88vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                New Task
              </h2>
              <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                Set your task details and spin the clock dial to choose a time
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                Task Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Complete Lab Report #5"
                className="fx-neu-inset rounded-xl px-3.5 py-2.5 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:ring-1 focus:ring-[#A3265B]"
              />
            </div>

            {/* Interactive Analog Clock Time Selector + Schedule Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
              <div className="sm:col-span-6 fx-surface-tinted rounded-2xl p-4" data-no-wobble="true">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#574146] dark:text-[#C4B7C1] mb-2.5">
                  <Clock className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#F56498]" />
                  Task Time
                </div>
                <ClockTimePicker value={dueTime} onChange={setDueTime} compact />
              </div>

              <div className="sm:col-span-6 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="fx-neu-inset rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:ring-1 focus:ring-[#A3265B]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="fx-neu-inset rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Est. Focus Blocks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={estimatedBlocks}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      setEstimatedBlocks(
                        Number.isFinite(raw) ? Math.max(1, Math.min(12, Math.floor(raw))) : 1
                      );
                    }}
                    className="fx-neu-inset rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key chapters or checklist notes..."
                    className="fx-neu-inset rounded-xl px-3 py-2 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none resize-none focus:ring-1 focus:ring-[#A3265B]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3DCEB] dark:border-[#2C2638]">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="fx-neu-raised px-4 py-2 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
              >
                Create Task
              </motion.button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </motion.div>
  );
};

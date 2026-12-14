import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  FileText,
  Flame,
  Headphones,
  Pause,
  Pencil,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AcademicTask,
  BookItem,
  FocusSessionLog,
  HandwritingArtifact,
  SectionId,
  SoundscapeId,
  StudyNote,
  UserPreferences,
} from '../types';
import {
  AudioWaveBars,
  FLOW_EASE,
  FLOW_SPRING,
  flowItem,
  SegmentedControl,
  staggerContainer,
} from './MotionPrimitives';
import { GsapMagneticButton } from '../utils/gsapMotion';
import {
  TASK_ADD_ANIM_MS,
  TASK_DUST_DURATION_MS,
  TaskAddGlowOverlay,
  TaskDustBurst,
} from './TaskDustEffects';
import { ClockTimePopoverTrigger } from './ClockTimePicker';

interface OverviewSectionProps {
  preferences: UserPreferences;
  tasks: AcademicTask[];
  books: BookItem[];
  notes: StudyNote[];
  focusLogs: FocusSessionLog[];
  artifacts: HandwritingArtifact[];
  streakDays: number;
  todayHours: number;
  totalLoggedHours: number;
  weeklyChartData: Array<{ day: string; hours: number; isToday?: boolean }>;
  onNavigate: (section: SectionId) => void;
  onAddTask: (task: Omit<AcademicTask, 'id'>) => void;
  onToggleTask: (id: string) => void;
  onOpenArtifact: (artifact: HandwritingArtifact) => void;
  timerSecondsLeft: number;
  timerTotalSeconds: number;
  timerRunning: boolean;
  timerMode: 'focus' | 'break';
  timerSubject: string;
  soundscape: SoundscapeId;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onSkipTimer: () => void;
  onSelectSubject: (subject: string) => void;
  onSelectSoundscape: (sound: SoundscapeId) => void;
  onStartQuickPomodoro: () => void;
  isAuthenticated?: boolean;
  onEditProfile?: () => void;
}

const SUBJECTS = ['Deep Focus', 'Reading', 'Problem Solving', 'Revision'];
const SOUNDSCAPE_LABELS: Record<SoundscapeId, string> = {
  rain: 'Library Rain',
  brown: 'Warm Brown Noise',
  binaural: '40Hz Focus Hum',
  cafe: 'Quiet Study Room',
  muted: 'Audio Muted',
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  preferences,
  tasks,
  books,
  notes,
  focusLogs,
  artifacts,
  streakDays,
  todayHours,
  totalLoggedHours,
  weeklyChartData,
  onNavigate,
  onAddTask,
  onToggleTask,
  onOpenArtifact,
  timerSecondsLeft,
  timerTotalSeconds,
  timerRunning,
  timerMode,
  timerSubject,
  soundscape,
  onToggleTimer,
  onResetTimer,
  onSkipTimer,
  onSelectSubject,
  onSelectSoundscape,
  onStartQuickPomodoro,
  isAuthenticated = false,
  onEditProfile,
}) => {
  const [vitalsRange, setVitalsRange] = useState<'today' | 'week' | 'month'>('month');
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskTime, setQuickTaskTime] = useState('09:30 AM');
  const [showCompletedGroup, setShowCompletedGroup] = useState(true);
  const [completingIds, setCompletingIds] = useState<Record<string, boolean>>({});
  const dustTimersRef = useRef<Record<string, number>>({});

  const knownTaskIdsRef = useRef<Set<string>>(new Set(tasks.map((t) => t.id)));
  const [newlyAddedIds, setNewlyAddedIds] = useState<Record<string, boolean>>({});
  const addTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const incoming: string[] = [];
    for (const task of tasks) {
      if (!knownTaskIdsRef.current.has(task.id)) {
        knownTaskIdsRef.current.add(task.id);
        incoming.push(task.id);
      }
    }
    if (incoming.length > 0) {
      setNewlyAddedIds((prev) => {
        const next = { ...prev };
        for (const id of incoming) next[id] = true;
        return next;
      });
      for (const id of incoming) {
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

  const handleToggleChecklistTask = (task: AcademicTask) => {
    if (task.status !== 'done') {
      if (completingIds[task.id]) return;
      setCompletingIds((prev) => ({ ...prev, [task.id]: true }));
      dustTimersRef.current[task.id] = window.setTimeout(() => {
        onToggleTask(task.id);
        setCompletingIds((prev) => {
          const next = { ...prev };
          delete next[task.id];
          return next;
        });
        delete dustTimersRef.current[task.id];
      }, TASK_DUST_DURATION_MS);
    } else {
      onToggleTask(task.id);
    }
  };

  const handleQuickChecklistAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayLabel = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    onAddTask({
      title: quickTaskTitle.trim(),
      dueDate: todayIso,
      dueLabel: `Due ${todayLabel}`,
      dueTime: quickTaskTime,
      priority: 'medium',
      status: 'todo',
      estimatedBlocks: 2,
      completedBlocks: 0,
    });
    setQuickTaskTitle('');
  };

  const dailyPct = Math.min(100, Math.round((todayHours / Math.max(0.5, preferences.dailyGoalHours)) * 100));
  const radialCircumference = 2 * Math.PI * 40;
  const radialOffset = radialCircumference * (1 - dailyPct / 100);

  const timerRingCircumference = 2 * Math.PI * 44;
  const timerFraction = timerTotalSeconds > 0 ? 1 - timerSecondsLeft / timerTotalSeconds : 0;
  const timerRingOffset = Math.max(0, Math.min(timerRingCircumference, timerFraction * timerRingCircumference));

  const weeklyTotalHours = weeklyChartData.reduce((acc, d) => acc + d.hours, 0);
  const studyTimeValue =
    vitalsRange === 'today'
      ? `${todayHours.toFixed(1)}h`
      : vitalsRange === 'week'
        ? `${weeklyTotalHours.toFixed(1)}h`
        : `${totalLoggedHours.toFixed(1)}h`;

  const finishedBooksCount = books.filter((b) => b.shelf === 'finished').length;
  const readingBooks = books.filter((b) => b.shelf === 'reading').slice(0, 3);
  const activeTasks = tasks.filter((t) => t.status !== 'done');
  const completedTasks = tasks.filter((t) => t.status === 'done');
  const firstName = (preferences.studentName || 'Scholar').trim().split(' ')[0];

  const upcomingDeadlines = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 3);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6 lg:gap-8"
    >
      {/* 1. Personalized Welcome Banner & Daily Focus Goal (No Wobble + Luxury Editorial Typography + Neumorphism) */}
      <motion.section
        variants={flowItem}
        data-no-wobble="true"
        className="relative overflow-hidden rounded-3xl fx-surface-tinted p-6 lg:p-8"
      >
        <div className="absolute -right-14 -top-16 w-72 h-72 rounded-full bg-[#FFB9F9]/20 dark:bg-[#F56498]/12 blur-3xl pointer-events-none" />
        <div className="absolute right-44 -bottom-24 w-64 h-64 rounded-full bg-[#BAE8FF]/22 dark:bg-[#38BDF8]/8 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col gap-2.5 max-w-xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#574146] dark:text-[#B5A8B2]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#92400E] dark:text-[#FCD34D]">
                <Flame className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24]" />
                <span className="tabular-nums">{streakDays}</span>
                <span className="fx-luxury-subtitle text-sm not-italic font-semibold tracking-wide">
                  Day Study Streak
                </span>
              </span>
              {preferences.termLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="fx-luxury-kicker text-[#7B646D] dark:text-[#B5A8B2]">
                    Term {preferences.termLabel} · Week {preferences.termWeek}
                  </span>
                </>
              )}
            </div>

            {/* Luxury Editorial Greeting + Preserved LEMON MILK Bold User Name */}
            <h1 className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 leading-tight">
              <span className="fx-luxury-heading italic font-semibold text-3xl sm:text-4xl lg:text-[42px] text-[#261B23] dark:text-[#F4EAF0]">
                Welcome back,
              </span>
              <span className="fx-lemon text-xl sm:text-2xl lg:text-[28px] font-bold tracking-wider text-[#A3265B] dark:text-[#FFB9F9]">
                {firstName}
              </span>
            </h1>

            <p className="text-sm text-[#574146] dark:text-[#C4B7C1] leading-relaxed">
              You have completed{' '}
              <strong className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                {dailyPct}%
              </strong>{' '}
              of today’s focus goal with{' '}
              <strong className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                {activeTasks.length}
              </strong>{' '}
              academic tasks on deck in FocusX.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <GsapMagneticButton
                type="button"
                onClick={onStartQuickPomodoro}
                className="inline-flex items-center gap-2 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shadow-[4px_4px_12px_rgba(163,38,91,0.22),-3px_-3px_10px_rgba(255,255,255,0.75)] dark:shadow-[4px_4px_14px_rgba(6,4,10,0.65),-3px_-3px_10px_rgba(245,100,152,0.18)]"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Pomodoro ({preferences.defaultFocusMinutes}m)
              </GsapMagneticButton>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-2 fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3] text-xs font-semibold px-4 py-2.5 rounded-xl cursor-pointer whitespace-nowrap"
              >
                Review Task Queue
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
              {isAuthenticated && onEditProfile && (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onEditProfile}
                  className="inline-flex items-center gap-2 fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3] text-xs font-semibold px-4 py-2.5 rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                  Edit Profile
                </motion.button>
              )}
            </div>
          </div>

          {/* Sculpted Neumorphic Radial Target Dial */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => onNavigate('analytics')}
            className="text-left flex items-center gap-5 fx-neu-inset p-4 rounded-2xl self-start lg:self-center transition-all cursor-pointer"
          >
            <div className="relative w-24 h-24 rounded-full fx-neu-raised flex items-center justify-center shrink-0">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7.5"
                  className="text-[#DDD6E4] dark:text-[#2A2438]"
                />
                <motion.circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeDasharray={radialCircumference}
                  initial={{ strokeDashoffset: radialCircumference }}
                  animate={{ strokeDashoffset: radialOffset }}
                  transition={{ duration: 0.9, ease: FLOW_EASE }}
                  className="text-[#F56498] dark:text-[#FFB1C6]"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums leading-none">
                  {dailyPct}%
                </span>
                <span className="text-[10px] text-[#7D666F] dark:text-[#A89AA4] mt-1 font-medium">
                  Daily Goal
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 pr-2">
              <span className="fx-luxury-kicker text-[#7D666F] dark:text-[#A89AA4]">Logged Today</span>
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="font-mono text-2xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  {todayHours.toFixed(1)}h
                </span>
                <span className="text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  / {preferences.dailyGoalHours.toFixed(1)}h
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-[#006948] dark:text-[#6EE7B7] mt-0.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{focusLogs.length} sessions logged</span>
              </div>
            </div>
          </motion.button>
        </div>
      </motion.section>

      {/* 2. Academic Vitals (7 cols) + Quick Actions (5 cols) */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Academic Vitals 2x2 */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Academic Vitals
            </h2>
            <SegmentedControl
              layoutId="overview-vitals-range"
              variant="rose"
              value={vitalsRange}
              onChange={setVitalsRange}
              options={[
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 flex-1">
            {[
              {
                label: 'Study Time',
                value: studyTimeValue,
                sub:
                  focusLogs.length > 0
                    ? `${focusLogs.length} focus ${focusLogs.length === 1 ? 'session' : 'sessions'} logged`
                    : `Daily goal: ${preferences.dailyGoalHours.toFixed(1)}h`,
                cta: 'View full analytics',
                icon: Clock,
                accent: 'text-[#006948] dark:text-[#6EE7B7]',
                hoverBorder: 'hover:border-[#006948]/50 dark:hover:border-[#6EE7B7]/40',
                target: 'analytics' as SectionId,
                animKey: `${vitalsRange}-${studyTimeValue}`,
              },
              {
                label: 'Study Notes',
                value: `${notes.length + artifacts.length} files`,
                sub: `${notes.filter((n) => n.saved).length} saved guides · ${artifacts.length} sheets`,
                cta: 'Browse library',
                icon: FileText,
                accent: 'text-[#006782] dark:text-[#7DD3FC]',
                hoverBorder: 'hover:border-[#006782]/50 dark:hover:border-[#7DD3FC]/40',
                target: 'notes' as SectionId,
                animKey: `notes-${notes.length + artifacts.length}`,
              },
              {
                label: 'Reading Bookshelf',
                value: `${finishedBooksCount} finished`,
                sub: `${readingBooks.length} currently reading`,
                cta: `Goal: ${preferences.readingGoalBooks} books/yr`,
                icon: BookOpen,
                accent: 'text-[#B45309] dark:text-[#FBBF24]',
                hoverBorder: 'hover:border-[#B45309]/50 dark:hover:border-[#FBBF24]/40',
                target: 'reading' as SectionId,
                animKey: `books-${finishedBooksCount}`,
              },
              {
                label: 'Task Completion',
                value: `${completedTasks.length} / ${tasks.length}`,
                sub: `${activeTasks.filter((t) => t.priority === 'high').length} high-priority open`,
                cta: 'Open task board',
                icon: Sparkles,
                accent: 'text-[#A3265B] dark:text-[#F56498]',
                hoverBorder: 'hover:border-[#A3265B]/50 dark:hover:border-[#F56498]/40',
                target: 'tasks' as SectionId,
                animKey: `tasks-${completedTasks.length}`,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={card.label}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={FLOW_SPRING}
                  onClick={() => onNavigate(card.target)}
                  className={`group text-left fx-card ${card.hoverBorder} rounded-2xl p-5 flex flex-col justify-between transition-colors cursor-pointer`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#574146] dark:text-[#B5A8B2]">
                    <span>{card.label}</span>
                    <Icon className={`w-4 h-4 ${card.accent} transition-transform duration-200 group-hover:scale-110`} />
                  </div>
                  <div className="my-2.5">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={card.animKey}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.16, ease: FLOW_EASE }}
                        className="font-display text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums"
                      >
                        {card.value}
                      </motion.div>
                    </AnimatePresence>
                    <p className={`text-xs ${card.accent} font-medium mt-1`}>{card.sub}</p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#8A7177] dark:text-[#9D8F99] pt-2.5 border-t border-[#F0E5EB] dark:border-[#2B2533]">
                    <span>{card.cta}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Quick Actions 2x2 */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Quick Actions
            </h2>
            <span className="fx-luxury-subtitle text-sm text-[#7D666F] dark:text-[#A89AA4]">Curated studios</span>
          </div>

          <div className="grid grid-cols-2 gap-4 flex-1">
            {[
              {
                label: 'Read a Book',
                sub: 'Update page progress',
                icon: BookOpen,
                gradient: 'from-amber-500 via-rose-500 to-pink-500',
                target: 'reading' as SectionId,
              },
              {
                label: 'Explore Notes',
                sub: 'Search peer guides',
                icon: Compass,
                gradient: 'from-teal-600 via-emerald-500 to-cyan-500',
                target: 'notes' as SectionId,
              },
              {
                label: 'Handwritten Notes',
                sub: 'Convert typed text',
                icon: PenTool,
                gradient: 'from-indigo-500 via-violet-500 to-fuchsia-500',
                target: 'handwriting' as SectionId,
              },
              {
                label: 'Mind & Logic Games',
                sub: '24-Math & memory',
                icon: Sparkles,
                gradient: 'from-pink-500 via-fuchsia-500 to-rose-500',
                target: 'games' as SectionId,
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <motion.button
                  key={action.label}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.97 }}
                  transition={FLOW_SPRING}
                  onClick={() => onNavigate(action.target)}
                  className="group fx-card hover:border-[#A3265B]/45 dark:hover:border-[#F56498]/45 rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-3 transition-colors cursor-pointer"
                >
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${action.gradient} text-white flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-108 group-hover:-rotate-3`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors">
                      {action.label}
                    </div>
                    <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                      {action.sub}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </motion.div>

      {/* 3. Interactive Live Focus Studio (5 cols) + Weekly Chart & To-Do List (7 cols) */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Live Focus Studio */}
        <section className="lg:col-span-5 fx-surface-tinted rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {timerRunning && (
                <span className="w-2 h-2 rounded-full bg-[#006948] dark:bg-[#6EE7B7] animate-pulse" />
              )}
              <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Live Focus Studio
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('focus')}
              className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer whitespace-nowrap"
            >
              Expand Studio →
            </button>
          </div>

          {/* Circular Timer Face with Active Halo */}
          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative w-52 h-52 flex items-center justify-center">
              {timerRunning && (
                <motion.div
                  animate={{ scale: [1, 1.06, 1], opacity: [0.35, 0.6, 0.35] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                  className={`absolute inset-0 rounded-full blur-xl pointer-events-none ${
                    timerMode === 'focus'
                      ? 'bg-[#F56498]/30 dark:bg-[#F56498]/25'
                      : 'bg-[#006948]/30 dark:bg-[#58CD9B]/25'
                  }`}
                />
              )}
              <div className="relative w-52 h-52 rounded-full fx-neu-inset flex items-center justify-center">
                <svg className="absolute inset-0 w-full h-full -rotate-90 p-2" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    className="text-[#F0E5EB] dark:text-[#332C3D]"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={timerRingCircumference}
                    strokeDashoffset={timerRingOffset}
                    className={`transition-all duration-700 ease-linear ${
                      timerMode === 'focus'
                        ? 'text-[#F56498] dark:text-[#FFB1C6]'
                        : 'text-[#006948] dark:text-[#6EE7B7]'
                    }`}
                  />
                </svg>
                <div className="relative z-10 flex flex-col items-center select-none">
                  <span className="font-mono text-4xl font-bold tracking-tight text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                    {formatClock(timerSecondsLeft)}
                  </span>
                  <span className="text-xs font-medium text-[#8A7177] dark:text-[#9D8F99] mt-1">
                    {timerMode === 'focus' ? 'Deep Work Block' : 'Rest & Recharge'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-center gap-3">
              <motion.button
                type="button"
                whileHover={{ rotate: -25 }}
                whileTap={{ scale: 0.9 }}
                onClick={onResetTimer}
                aria-label="Reset timer"
                className="w-10 h-10 rounded-full fx-neu-raised text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={onToggleTimer}
                className="flex-1 max-w-[200px] flex items-center justify-center gap-2 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] font-semibold text-sm py-2.5 px-5 rounded-xl transition-all cursor-pointer shadow-[4px_4px_12px_rgba(163,38,91,0.22),-3px_-3px_10px_rgba(255,255,255,0.72)] dark:shadow-[4px_4px_14px_rgba(6,4,10,0.65)]"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                <span>{timerRunning ? 'Pause Focus' : 'Start Focus'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={onSkipTimer}
                aria-label="Switch interval"
                title="Switch between Focus and Break"
                className="w-10 h-10 rounded-full fx-neu-raised text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </motion.button>
            </div>

            {/* Active Coursework Module */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-[#8A7177] dark:text-[#9D8F99]">
                Active Coursework Module
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECTS.map((subj) => {
                  const selected = timerSubject === subj;
                  return (
                    <motion.button
                      key={subj}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => onSelectSubject(subj)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'text-white dark:text-[#072116] font-semibold'
                          : 'bg-white dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] border border-[#EAE0E5] dark:border-[#363041] hover:text-[#1F1A1E] dark:hover:text-white'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="overview-subject-chip"
                          transition={FLOW_SPRING}
                          className="absolute inset-0 rounded-lg bg-[#006948] dark:bg-[#58CD9B]"
                        />
                      )}
                      <span className="relative z-10">{subj}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Soundscape chooser */}
            <div className="flex items-center justify-between fx-neu-inset px-3.5 py-2.5 rounded-xl">
              <span className="flex items-center gap-2 text-xs text-[#574146] dark:text-[#C4B7C1]">
                <Headphones className="w-4 h-4 text-[#006782] dark:text-[#7DD3FC]" />
                <span>Soundscape</span>
                <AudioWaveBars active={soundscape !== 'muted'} className="ml-1" />
              </span>
              <select
                value={soundscape}
                onChange={(e) => onSelectSoundscape(e.target.value as SoundscapeId)}
                aria-label="Select ambient soundscape"
                className="bg-transparent text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] outline-none cursor-pointer"
              >
                {(Object.keys(SOUNDSCAPE_LABELS) as SoundscapeId[]).map((key) => (
                  <option key={key} value={key} className="bg-white dark:bg-[#1B1722] text-[#1F1A1E] dark:text-[#F5EFF3]">
                    {SOUNDSCAPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Right 7 Cols: Weekly Study Chart + Active To-Do List */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Weekly Study Time Recharts Bar Chart */}
          <section className="fx-card rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  Today &amp; Weekly Study Time
                </h2>
                <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5 tabular-nums">
                  Today: {todayHours.toFixed(1)}h · Weekly Total: {weeklyTotalHours.toFixed(1)}h
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
              >
                Full Report →
              </button>
            </div>

            <div className="w-full h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#8A7177' }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#8A7177' }}
                    unit="h"
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(245, 100, 152, 0.08)' }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #EAE0E5',
                      fontSize: '12px',
                      backgroundColor: 'rgba(255,255,255,0.96)',
                      color: '#1F1A1E',
                    }}
                    formatter={(val) => [`${Number(val ?? 0).toFixed(1)} hrs`, 'Study Time']}
                  />
                  <Bar dataKey="hours" radius={[8, 8, 4, 4]} maxBarSize={36} animationDuration={650}>
                    {weeklyChartData.map((entry) => (
                      <Cell
                        key={entry.day}
                        fill={entry.isToday ? '#F56498' : entry.hours > 0 ? '#006948' : '#E5DCE1'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Active To-Do Preview (No Wobble, Dust Completion, Separated Completed Group, Unique Add Animation) */}
          <section
            data-no-wobble="true"
            className="fx-card rounded-2xl p-6 flex flex-col gap-4 flex-1"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  Priority Study Checklist
                </h2>
                <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5 tabular-nums">
                  {activeTasks.length} remaining · {completedTasks.length} completed
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1.5 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Manage Tasks
              </motion.button>
            </div>

            {/* Inline Quick-Add directly inside Checklist with Clock Time Picker */}
            <form onSubmit={handleQuickChecklistAdd} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="fx-neu-inset flex items-center gap-2 rounded-xl px-3 py-1.5 flex-1 min-w-[140px] focus-within:ring-1 focus-within:ring-[#A3265B]/45">
                <Plus className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#F56498] shrink-0" />
                <input
                  type="text"
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  placeholder="Quick add a priority task..."
                  className="w-full bg-transparent text-xs text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none"
                />
              </div>
              <ClockTimePopoverTrigger
                value={quickTaskTime}
                onChange={setQuickTaskTime}
                align="right"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.94 }}
                disabled={!quickTaskTitle.trim()}
                className="fx-neu-raised px-3 py-2 rounded-xl text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] disabled:opacity-40 cursor-pointer shrink-0"
              >
                Add
              </motion.button>
            </form>

            {/* Remaining Tasks Only */}
            <div className="flex flex-col divide-y divide-[#E3DCEB] dark:divide-[#2B2536]">
              {activeTasks.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  All priority tasks completed — add one above to keep momentum.
                </p>
              ) : (
                <AnimatePresence initial={false}>
                  {activeTasks.slice(0, 5).map((task) => {
                    const isDissolving = Boolean(completingIds[task.id]);
                    const isNewlyAdded = Boolean(newlyAddedIds[task.id]);
                    return (
                      <motion.div
                        layout
                        key={task.id}
                        initial={
                          isNewlyAdded
                            ? { opacity: 0, y: -14, rotateX: -26, scale: 0.96, transformPerspective: 850 }
                            : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1, transformPerspective: 850 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={
                          isNewlyAdded
                            ? { type: 'spring', stiffness: 320, damping: 24 }
                            : { duration: 0.2, ease: FLOW_EASE }
                        }
                        style={{ transformOrigin: 'top center' }}
                        className={`relative py-2.5 px-1.5 -mx-1.5 flex items-center justify-between gap-3 group ${
                          isDissolving ? 'pointer-events-none overflow-visible' : ''
                        } ${
                          isNewlyAdded
                            ? 'bg-[#F8ECF5]/80 dark:bg-[#2A2034]/85 rounded-xl ring-1 ring-[#F56498]/35'
                            : ''
                        }`}
                      >
                        {isNewlyAdded && !isDissolving && <TaskAddGlowOverlay />}
                        {isDissolving && <TaskDustBurst />}

                        <div
                          className={`flex items-center justify-between gap-3 w-full ${
                            isDissolving ? 'fx-task-dissolve' : ''
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isDissolving}
                            onClick={() => handleToggleChecklistTask(task)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <motion.span
                              whileTap={{ scale: 0.85 }}
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors border ${
                                isDissolving
                                  ? 'bg-[#006948] border-[#006948] text-white dark:bg-[#58CD9B] dark:border-[#58CD9B] dark:text-[#072116]'
                                  : 'border-[#C9B8C2] dark:border-[#4A4154] group-hover:border-[#A3265B] dark:group-hover:border-[#F56498]'
                              }`}
                            >
                              {isDissolving && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            </motion.span>
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-medium truncate transition-colors ${
                                  isDissolving
                                    ? 'line-through text-[#8A7177] dark:text-[#7D717C]'
                                    : 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                                }`}
                              >
                                {task.title}
                              </div>
                              <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] truncate flex items-center gap-1.5">
                                <span>
                                  {[task.subject, task.dueLabel].filter(Boolean).join(' · ')}
                                </span>
                                {task.dueTime && (
                                  <span className="inline-flex items-center gap-0.5 text-[#A3265B] dark:text-[#FFB1C6] fx-lemon text-[10px]">
                                    <Clock className="w-2.5 h-2.5" />
                                    {task.dueTime}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                          <span
                            className={`text-xs font-semibold shrink-0 capitalize ${
                              task.priority === 'high'
                                ? 'text-[#BA1A1A] dark:text-[#FCA5A5]'
                                : task.priority === 'medium'
                                  ? 'text-[#B45309] dark:text-[#FCD34D]'
                                  : 'text-[#8A7177] dark:text-[#9D8F99]'
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>

            {/* Completed Tasks — Strictly Grouped Together Separately */}
            {completedTasks.length > 0 && (
              <div className="fx-neu-inset rounded-xl p-3 flex flex-col gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setShowCompletedGroup((prev) => !prev)}
                  className="flex items-center justify-between gap-2 w-full text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#006948] dark:text-[#58CD9B]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Completed ({completedTasks.length})
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8A7177] transition-transform duration-200 ${
                      showCompletedGroup ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {showCompletedGroup && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: FLOW_EASE }}
                      className="flex flex-col divide-y divide-[#DBD4E5] dark:divide-[#272133]"
                    >
                      {completedTasks.slice(0, 4).map((task) => (
                        <div
                          key={task.id}
                          className="py-1.5 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleChecklistTask(task)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            <span className="w-4 h-4 rounded-md bg-[#006948] dark:bg-[#58CD9B] text-white dark:text-[#072116] flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3 stroke-[2.5]" />
                            </span>
                            <span className="text-xs font-medium line-through text-[#8A7177] dark:text-[#8E818D] truncate group-hover:text-[#574146] dark:group-hover:text-[#C4B7C1] transition-colors">
                              {task.title}
                            </span>
                          </button>
                          <span className="text-[11px] text-[#8A7177] dark:text-[#7D717C] shrink-0">
                            {task.dueTime || task.subject || task.dueLabel}
                          </span>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </section>
        </div>
      </motion.div>

      {/* 4. Bottom Split: Reading Progress (6 cols) + Upcoming Deadlines (6 cols) */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Reading Progress */}
        <section className="lg:col-span-6 fx-card rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Reading Progress
              </h3>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                {readingBooks.length} volumes actively in progress
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reading')}
              className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
            >
              Open Bookshelf →
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {readingBooks.length === 0 ? (
              <div className="fx-neu-inset rounded-xl p-5 text-center flex flex-col items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#8A7177] dark:text-[#9D8F99]" />
                <p className="text-xs font-medium text-[#574146] dark:text-[#C4B7C1]">
                  No books on your shelf yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('reading')}
                  className="text-xs font-semibold text-[#006948] dark:text-[#58CD9B] hover:underline cursor-pointer"
                >
                  Upload or add your first book →
                </button>
              </div>
            ) : (
              readingBooks.map((book) => {
                const total = Math.max(1, book.totalPages);
                const read = Math.max(0, Math.min(total, book.currentPage || 0));
                const exactFrac = read / total;
                const rawPct = exactFrac * 100;
                const pctLabel =
                  rawPct === 0 || rawPct === 100 ? `${Math.round(rawPct)}%` : `${Number(rawPct.toFixed(1))}%`;
                return (
                  <div key={book.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="truncate">
                        <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                          {book.title}
                        </span>
                        <span className="text-xs text-[#8A7177] dark:text-[#9D8F99]">
                          {' '}
                          · {book.author}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#006948] dark:text-[#6EE7B7] tabular-nums shrink-0">
                        {read}/{total} p · {pctLabel}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full fx-neu-inset overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: exactFrac }}
                        transition={{ duration: 0.75, ease: FLOW_EASE }}
                        style={{ transformOrigin: 'left' }}
                        className="h-full w-full rounded-full bg-[#006948] dark:bg-[#58CD9B]"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Upcoming Deadlines */}
        <section className="lg:col-span-6 fx-card rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Upcoming Deadlines
              </h3>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                Critical submissions & exam checkpoints
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
            >
              View All ({activeTasks.length}) →
            </button>
          </div>

          <div className="flex flex-col divide-y divide-[#F0E5EB] dark:divide-[#2B2533]">
            {upcomingDeadlines.length === 0 ? (
              <div className="fx-neu-inset rounded-xl p-5 text-center flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#8A7177] dark:text-[#9D8F99]" />
                <p className="text-xs font-medium text-[#574146] dark:text-[#C4B7C1]">
                  No upcoming deadlines yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-xs font-semibold text-[#006948] dark:text-[#58CD9B] hover:underline cursor-pointer"
                >
                  Add your first task →
                </button>
              </div>
            ) : (
              upcomingDeadlines.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-left group cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5 truncate">
                      {[item.subject, item.dueTime, `${item.estimatedBlocks} focus blocks est.`]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                      item.priority === 'high'
                        ? 'text-[#BA1A1A] dark:text-[#FCA5A5]'
                        : 'text-[#B45309] dark:text-[#FCD34D]'
                    }`}
                  >
                    {item.dueLabel}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>
      </motion.div>

      {/* 5. Recent Handwriting Studio Artifacts */}
      <motion.section variants={flowItem} className="fx-card rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Recent Handwriting Studio Sheets
            </h3>
            <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
              Click any saved sheet to reopen and customize in the Text-to-Handwriting studio
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('handwriting')}
            className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer whitespace-nowrap"
          >
            New Sheet →
          </button>
        </div>

        {artifacts.length === 0 ? (
          <div className="fx-neu-inset rounded-xl p-6 text-center flex flex-col items-center gap-2">
            <PenTool className="w-5 h-5 text-[#8A7177] dark:text-[#9D8F99]" />
            <p className="text-xs font-medium text-[#574146] dark:text-[#C4B7C1]">
              No saved handwriting sheets yet.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('handwriting')}
              className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
            >
              Create your first handwriting sheet →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {artifacts.slice(0, 3).map((art) => (
              <motion.button
                key={art.id}
                type="button"
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                transition={FLOW_SPRING}
                onClick={() => onOpenArtifact(art)}
                className="group text-left rounded-xl fx-neu-raised overflow-hidden transition-all cursor-pointer"
              >
                <div className="h-28 p-4 paper-ruled overflow-hidden relative border-b border-[#EAE0E5] dark:border-[#312B3A]">
                  <p
                    className="text-[#1E3A8A] text-lg leading-6 line-clamp-3 select-none transition-transform duration-200 group-hover:scale-[1.02]"
                    style={{ fontFamily: '"Caveat", cursive' }}
                  >
                    {art.text.replace(/^#\s*/, '')}
                  </p>
                  <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#FEFDFB] to-transparent" />
                </div>
                <div className="p-3.5">
                  <div className="text-sm font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] truncate transition-colors">
                    {art.title}
                  </div>
                  <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                    {art.subject} · {art.pages} {art.pages === 1 ? 'page' : 'pages'} · {art.updatedAt}
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </motion.section>
    </motion.div>
  );
};

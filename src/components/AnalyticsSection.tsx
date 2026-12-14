import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Clock, Flame, TrendingUp } from 'lucide-react';
import { FocusSessionLog, UserPreferences } from '../types';
import {
  FLOW_EASE,
  FLOW_SPRING,
  flowItem,
  SegmentedControl,
  staggerContainer,
} from './MotionPrimitives';

interface AnalyticsSectionProps {
  focusLogs: FocusSessionLog[];
  weeklyChartData: Array<{ day: string; hours: number; isToday?: boolean }>;
  preferences: UserPreferences;
  streakDays: number;
  todayHours: number;
}

const SUBJECT_COLORS = ['#006948', '#F56498', '#006782', '#D97706', '#7C3AED', '#0D9488'];

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveLogDateKey(log: FocusSessionLog): string | null {
  if (log.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(log.isoDate)) {
    return log.isoDate;
  }
  const tsMatch = /^f-(\d{12,})$/.exec(log.id);
  if (tsMatch) {
    const dt = new Date(Number(tsMatch[1]));
    if (!Number.isNaN(dt.getTime())) {
      return toLocalDateKey(dt);
    }
  }
  return null;
}

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  focusLogs,
  weeklyChartData,
  preferences,
  streakDays,
  todayHours,
}) => {
  const [chartWindow, setChartWindow] = useState<'week' | 'fortnight'>('week');
  const [hoveredHeatDay, setHoveredHeatDay] = useState<{ date: string; hours: number } | null>(null);

  const weeklyTotal = weeklyChartData.reduce((acc, d) => acc + d.hours, 0);
  const activeDaysCount = weeklyChartData.filter((d) => d.hours > 0).length;
  const dailyAverage = activeDaysCount > 0 ? weeklyTotal / activeDaysCount : 0;

  const minutesByDate = useMemo(() => {
    const map = new Map<string, number>();
    focusLogs.forEach((log) => {
      const key = resolveLogDateKey(log);
      if (!key) return;
      map.set(key, (map.get(key) || 0) + log.durationMinutes);
    });
    return map;
  }, [focusLogs]);

  const longestStreak = useMemo(() => {
    const sortedKeys = Array.from(minutesByDate.keys()).sort();
    if (sortedKeys.length === 0) return streakDays;
    let best = 1;
    let run = 1;
    for (let i = 1; i < sortedKeys.length; i++) {
      const prev = new Date(`${sortedKeys[i - 1]}T12:00:00`);
      const curr = new Date(`${sortedKeys[i]}T12:00:00`);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
      if (diffDays === 1) {
        run += 1;
        if (run > best) best = run;
      } else if (diffDays > 1) {
        run = 1;
      }
    }
    return Math.max(best, streakDays);
  }, [minutesByDate, streakDays]);

  const avgSessionMinutes = useMemo(() => {
    if (focusLogs.length === 0) return 0;
    const total = focusLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
    return Math.round(total / focusLogs.length);
  }, [focusLogs]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, { minutes: number; sessions: number }>();
    focusLogs.forEach((log) => {
      const prev = map.get(log.subject) || { minutes: 0, sessions: 0 };
      map.set(log.subject, {
        minutes: prev.minutes + log.durationMinutes,
        sessions: prev.sessions + 1,
      });
    });
    const totalMinutes = Array.from(map.values()).reduce((a, b) => a + b.minutes, 0) || 1;
    return Array.from(map.entries())
      .map(([name, val], idx) => ({
        name,
        hours: Number((val.minutes / 60).toFixed(1)),
        sessions: val.sessions,
        share: Math.round((val.minutes / totalMinutes) * 100),
        color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
      }))
      .sort((a, b) => b.hours - a.hours);
  }, [focusLogs]);

  const trendSeries = useMemo(() => {
    const count = chartWindow === 'week' ? 7 : 14;
    const now = new Date();
    const out: Array<{ day: string; hours: number }> = [];
    for (let offset = count - 1; offset >= 0; offset--) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalDateKey(dt);
      const mins = minutesByDate.get(key) || 0;
      const hours = offset === 0 ? Number(Math.max(todayHours, mins / 60).toFixed(1)) : Number((mins / 60).toFixed(1));
      const label =
        offset === 0
          ? 'Today'
          : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      out.push({ day: label, hours });
    }
    return out;
  }, [chartWindow, minutesByDate, todayHours]);

  const heatmapData = useMemo(() => {
    const now = new Date();
    const out: Array<{ date: string; hours: number }> = [];
    for (let offset = 27; offset >= 0; offset--) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalDateKey(dt);
      const mins = minutesByDate.get(key) || 0;
      const hours = offset === 0 ? Number(Math.max(todayHours, mins / 60).toFixed(1)) : Number((mins / 60).toFixed(1));
      const label =
        offset === 0
          ? 'Today'
          : dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
      out.push({ date: label, hours });
    }
    return out;
  }, [minutesByDate, todayHours]);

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
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            Study Analytics
          </h1>
          <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-1">
            Daily & weekly study rhythm, subject balance, and focus session trends from your saved logs.
          </p>
        </div>

        <SegmentedControl
          layoutId="analytics-window"
          variant="rose"
          value={chartWindow}
          onChange={setChartWindow}
          options={[
            { id: 'week', label: 'Last 7 Days' },
            { id: 'fortnight', label: 'Last 14 Days' },
          ]}
        />
      </motion.div>

      {/* 4-Column Summary KPI Strip */}
      <motion.div variants={flowItem} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Weekly Total',
            value: `${weeklyTotal.toFixed(1)}h`,
            sub: `Goal: ${(preferences.dailyGoalHours * 5).toFixed(0)}h / wk`,
            icon: Clock,
            tone: 'text-[#006948] dark:text-[#6EE7B7]',
          },
          {
            label: 'Daily Average',
            value: `${dailyAverage.toFixed(1)}h`,
            sub: activeDaysCount > 0 ? `Across ${activeDaysCount} active ${activeDaysCount === 1 ? 'day' : 'days'}` : 'No sessions logged yet',
            icon: TrendingUp,
            tone: 'text-[#A3265B] dark:text-[#FFB1C6]',
          },
          {
            label: 'Focus Consistency',
            value: `${streakDays} ${streakDays === 1 ? 'day' : 'days'}`,
            sub: `Longest streak: ${longestStreak} ${longestStreak === 1 ? 'day' : 'days'}`,
            icon: Flame,
            tone: 'text-[#B45309] dark:text-[#FCD34D]',
          },
          {
            label: 'Sessions Logged',
            value: `${focusLogs.length}`,
            sub: avgSessionMinutes > 0 ? `${avgSessionMinutes}m avg session` : 'Complete a focus block to track',
            icon: Award,
            tone: 'text-[#006782] dark:text-[#7DD3FC]',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.label}
              whileHover={{ y: -2 }}
              transition={FLOW_SPRING}
              className="fx-card rounded-2xl p-5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#574146] dark:text-[#B5A8B2]">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.tone}`} />
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                {kpi.value}
              </div>
              <div className="text-xs text-[#8A7177] dark:text-[#9D8F99]">{kpi.sub}</div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Main Charts Row */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Study Time Bar Chart (7 cols) */}
        <section className="lg:col-span-7 fx-card rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Weekly Study Hours vs Daily Goal
              </h2>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                Dashed line marks your {preferences.dailyGoalHours.toFixed(1)}h daily target
              </p>
            </div>
          </div>

          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 12, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(138,113,119,0.18)" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#8A7177' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8A7177' }} unit="h" />
                <Tooltip
                  cursor={{ fill: 'rgba(245, 100, 152, 0.08)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #EAE0E5',
                    fontSize: '12px',
                    backgroundColor: 'rgba(255,255,255,0.96)',
                    color: '#1F1A1E',
                  }}
                  formatter={(v) => [`${Number(v ?? 0).toFixed(1)} hrs`, 'Logged']}
                />
                <ReferenceLine
                  y={preferences.dailyGoalHours}
                  stroke="#F56498"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Bar dataKey="hours" radius={[8, 8, 4, 4]} maxBarSize={42} animationDuration={650}>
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

        {/* Subject Distribution Donut + Animated Share Bars (5 cols) */}
        <section className="lg:col-span-5 fx-card rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Subject Allocation
            </h2>
            <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
              Distribution across your logged focus subjects
            </p>
          </div>

          {subjectBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-xl bg-[#FCF1F6] dark:bg-[#231E2B]">
              <Clock className="w-6 h-6 text-[#8A7177] dark:text-[#9D8F99] mb-2" />
              <p className="text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                No focus sessions logged yet
              </p>
              <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-1 max-w-xs">
                Log a Focus Mode block to see your real time allocation by subject here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={subjectBreakdown}
                      dataKey="hours"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      animationDuration={700}
                    >
                      {subjectBreakdown.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #EAE0E5',
                        fontSize: '12px',
                        backgroundColor: 'rgba(255,255,255,0.96)',
                        color: '#1F1A1E',
                      }}
                      formatter={(v) => [`${Number(v ?? 0)} hrs`, 'Total']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex-1 w-full flex flex-col gap-3">
                {subjectBreakdown.map((sub) => (
                  <div key={sub.name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="font-medium text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                          {sub.name}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[#574146] dark:text-[#B5A8B2] shrink-0">
                        {sub.hours}h · {sub.share}%
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#F3E7EE] dark:bg-[#2A2433] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: sub.share / 100 }}
                        transition={{ duration: 0.7, ease: FLOW_EASE }}
                        style={{ transformOrigin: 'left', backgroundColor: sub.color }}
                        className="h-full w-full rounded-full"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </motion.div>

      {/* Productivity Trend Area Chart + 28-Day Heatmap */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Productivity Trend */}
        <section className="lg:col-span-7 fx-card rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Focus Hours Trend
            </h2>
            <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
              Logged study hours across recent calendar days
            </p>
          </div>
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="hoursGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F56498" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F56498" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(138,113,119,0.16)" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8A7177' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8A7177' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #EAE0E5',
                    fontSize: '12px',
                    backgroundColor: 'rgba(255,255,255,0.96)',
                    color: '#1F1A1E',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="hours"
                  name="Hours Studied"
                  stroke="#F56498"
                  strokeWidth={2.5}
                  fill="url(#hoursGrad)"
                  animationDuration={650}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 28-Day Consistency Heatmap */}
        <section className="lg:col-span-5 fx-card rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                28-Day Study Consistency
              </h2>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5 tabular-nums">
                {hoveredHeatDay
                  ? `${hoveredHeatDay.date}: ${hoveredHeatDay.hours.toFixed(1)} hrs logged`
                  : 'Hover or tap any day tile to inspect logged hours'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span
                key={`${d}-${i}`}
                className="text-center text-[11px] font-semibold text-[#8A7177] dark:text-[#9D8F99]"
              >
                {d}
              </span>
            ))}
            {heatmapData.map((cell) => {
              const intensity =
                cell.hours >= 5
                  ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                  : cell.hours >= 3.5
                    ? 'bg-[#2EAA7B]/80 text-white dark:bg-[#2EAA7B]/85 dark:text-[#072116]'
                    : cell.hours > 0
                      ? 'bg-[#85F8C3]/75 text-[#003724] dark:bg-[#1A4D3B] dark:text-[#A7F3D0]'
                      : 'bg-[#F3E7EE] text-[#8A7177] dark:bg-[#26212E] dark:text-[#9D8F99]';

              return (
                <motion.button
                  key={cell.date}
                  type="button"
                  whileHover={{ scale: 1.12, y: -2 }}
                  whileTap={{ scale: 0.94 }}
                  transition={FLOW_SPRING}
                  onMouseEnter={() => setHoveredHeatDay(cell)}
                  onFocus={() => setHoveredHeatDay(cell)}
                  onClick={() => setHoveredHeatDay(cell)}
                  onMouseLeave={() => setHoveredHeatDay(null)}
                  className={`aspect-square rounded-lg text-[11px] font-mono font-semibold tabular-nums flex items-center justify-center cursor-pointer ${intensity}`}
                  title={`${cell.date}: ${cell.hours}h`}
                >
                  {cell.hours > 0 ? cell.hours.toFixed(0) : '0'}
                </motion.button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#8A7177] dark:text-[#9D8F99] pt-2 border-t border-[#F0E5EB] dark:border-[#2B2533]">
            <span>0h</span>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-[#F3E7EE] dark:bg-[#26212E]" />
              <span className="w-3 h-3 rounded-xs bg-[#85F8C3]/75 dark:bg-[#1A4D3B]" />
              <span className="w-3 h-3 rounded-xs bg-[#2EAA7B]/80" />
              <span className="w-3 h-3 rounded-xs bg-[#006948] dark:bg-[#58CD9B]" />
            </div>
            <span>5h+ deep day</span>
          </div>
        </section>
      </motion.div>
    </motion.div>
  );
};

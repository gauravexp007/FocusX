import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Flame, X } from 'lucide-react';
import { FocusSessionLog } from '../types';
import { FLOW_EASE, FLOW_SPRING } from './MotionPrimitives';

interface StreakModalProps {
  open: boolean;
  onClose: () => void;
  streakDays: number;
  focusLogs: FocusSessionLog[];
}

interface DayStreakCell {
  dayNum: number;
  isToday: boolean;
  isFuture: boolean;
  active: boolean;
  inCurrentStreak: boolean;
  hours: number;
  sessions: number;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const StreakModal: React.FC<StreakModalProps> = ({
  open,
  onClose,
  streakDays,
  focusLogs,
}) => {
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<DayStreakCell | null>(null);

  useEffect(() => {
    if (!open) return;
    setMonthOffset(0);
    setSelectedDay(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const calendar = useMemo(() => {
    const now = new Date();
    const viewDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const viewYear = viewDate.getFullYear();
    const viewMonth = viewDate.getMonth();
    const monthLabel = viewDate.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });

    const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayDate = now.getDate();
    const isViewingCurrentMonth = monthOffset === 0;

    // Aggregate real logged minutes & session counts per local YYYY-MM-DD date
    const byDate = new Map<string, { minutes: number; sessions: number }>();
    const pad2 = (n: number) => String(n).padStart(2, '0');
    focusLogs.forEach((log) => {
      let key: string | null =
        log.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(log.isoDate) ? log.isoDate : null;
      if (!key) {
        const tsMatch = /^f-(\d{12,})$/.exec(log.id);
        if (tsMatch) {
          const dt = new Date(Number(tsMatch[1]));
          if (!Number.isNaN(dt.getTime())) {
            key = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
          }
        }
      }
      if (!key) return;
      const prev = byDate.get(key) || { minutes: 0, sessions: 0 };
      byDate.set(key, {
        minutes: prev.minutes + log.durationMinutes,
        sessions: prev.sessions + 1,
      });
    });

    // Compute exact set of date keys belonging to the current consecutive streak
    const streakDateKeys = new Set<string>();
    if (streakDays > 0) {
      const todayKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
      const startOffset = byDate.has(todayKey) ? 0 : 1;
      for (let i = 0; i < streakDays; i++) {
        const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (startOffset + i));
        streakDateKeys.add(`${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`);
      }
    }

    const cells: Array<DayStreakCell | null> = [];
    for (let pad = 0; pad < firstWeekday; pad++) cells.push(null);

    let activeDaysCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = isViewingCurrentMonth && d === todayDate;
      const isFuture = isViewingCurrentMonth && d > todayDate;
      const dateKey = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      const rec = !isFuture ? byDate.get(dateKey) : undefined;
      const active = Boolean(rec && rec.sessions > 0);
      const inCurrentStreak = active && streakDateKeys.has(dateKey);
      const sessions = rec ? rec.sessions : 0;
      const hours = rec ? Number((rec.minutes / 60).toFixed(1)) : 0;

      if (active) activeDaysCount += 1;

      cells.push({
        dayNum: d,
        isToday,
        isFuture,
        active,
        inCurrentStreak,
        hours,
        sessions,
      });
    }

    const elapsedDays = isViewingCurrentMonth ? todayDate : daysInMonth;

    return {
      monthLabel,
      cells,
      activeDaysCount,
      elapsedDays,
    };
  }, [monthOffset, streakDays, focusLogs]);

  const streakModal = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: FLOW_EASE }}
          onClick={onClose}
          data-lenis-prevent
          className="fixed inset-0 z-[90] bg-[#120B17]/82 backdrop-blur-xl overflow-y-auto overscroll-contain flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Monthly Study Streak"
        >
          {/* Floating Top-Right Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close streak preview"
            className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white/85 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Boxless Centered Content — Responsive on all viewport heights & widths */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={FLOW_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-[380px] sm:max-w-[420px] flex flex-col items-center text-center gap-4 sm:gap-5 py-2"
          >
            {/* Pure Floating Animated Fire — No Box */}
            <div className="flex flex-col items-center">
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#F97316]/45 via-[#F59E0B]/35 to-[#EF4444]/30 blur-2xl animate-pulse pointer-events-none" />
                <svg viewBox="0 0 80 80" className="relative w-full h-full overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="streak-fire-outer" x1="40" y1="8" x2="40" y2="72" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FDE047" />
                      <stop offset="45%" stopColor="#F97316" />
                      <stop offset="100%" stopColor="#DC2626" />
                    </linearGradient>
                    <linearGradient id="streak-fire-inner" x1="40" y1="28" x2="40" y2="68" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#FEF9C3" />
                      <stop offset="65%" stopColor="#FBBF24" />
                      <stop offset="100%" stopColor="#EA580C" />
                    </linearGradient>
                  </defs>

                  <circle
                    cx="26"
                    cy="30"
                    r="2.4"
                    fill="#FDE047"
                    className="fx-ember"
                    style={{ ['--ember-dx' as string]: '-10px', animationDelay: '0s' }}
                  />
                  <circle
                    cx="54"
                    cy="28"
                    r="2"
                    fill="#FB923C"
                    className="fx-ember"
                    style={{ ['--ember-dx' as string]: '11px', animationDelay: '0.55s' }}
                  />
                  <circle
                    cx="40"
                    cy="18"
                    r="2.2"
                    fill="#FEF08A"
                    className="fx-ember"
                    style={{ ['--ember-dx' as string]: '4px', animationDelay: '1.05s' }}
                  />

                  <path
                    className="fx-flame-outer"
                    fill="url(#streak-fire-outer)"
                    d="M41.5 10C41.5 10 56 22.8 58 37.8C59.1 45.8 56.2 51.6 56.2 51.6C56.2 51.6 62.5 46.8 63.5 39.2C67.4 45.6 67 57.5 60.2 64.2C54.6 69.7 47.4 72 40 72C27.2 72 17 62.6 17 49.8C17 38.6 24.4 29.8 29.8 24.2C29.8 24.2 28.4 31.8 32.8 35.6C31.4 25.4 35.8 15.2 41.5 10Z"
                  />
                  <path
                    className="fx-flame-inner"
                    fill="url(#streak-fire-inner)"
                    d="M40.5 30C40.5 30 49.2 39 50 48.2C50.7 56.4 46.2 65.5 39.8 65.5C33.4 65.5 29 59.8 29 52.2C29 45.2 33.8 40.4 36.2 37.2C36.2 37.2 36.5 41.4 38.8 42.6C38 37.4 39 33 40.5 30Z"
                  />
                </svg>
              </div>

              {/* Days written directly below the fire — zero box */}
              <div className="fx-lemon text-3xl sm:text-4xl font-bold tracking-wide text-white mt-1 tabular-nums drop-shadow-[0_4px_20px_rgba(249,115,22,0.45)]">
                {streakDays} DAYS
              </div>
            </div>

            {/* Clean, Boxless Responsive Month Streak Grid */}
            <div className="w-full flex flex-col gap-2.5 sm:gap-3 px-1">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset((m) => Math.max(-2, m - 1));
                    setSelectedDay(null);
                  }}
                  disabled={monthOffset <= -2}
                  aria-label="Previous month"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/85 flex items-center justify-center cursor-pointer disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <span className="fx-lemon text-xs sm:text-sm text-white/95 tracking-wider uppercase">
                  {calendar.monthLabel}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset((m) => Math.min(0, m + 1));
                    setSelectedDay(null);
                  }}
                  disabled={monthOffset >= 0}
                  aria-label="Next month"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/85 flex items-center justify-center cursor-pointer disabled:opacity-30 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] sm:text-[11px] font-semibold text-white/55">
                {WEEKDAYS.map((wd, i) => (
                  <div key={`${wd}-${i}`}>{wd}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {calendar.cells.map((cell, idx) => {
                  if (!cell) return <div key={`pad-${idx}`} className="aspect-square" />;
                  const isSelected = selectedDay?.dayNum === cell.dayNum;
                  return (
                    <motion.button
                      key={`${monthOffset}-${cell.dayNum}`}
                      type="button"
                      disabled={cell.isFuture}
                      whileHover={cell.isFuture ? undefined : { scale: 1.08 }}
                      whileTap={cell.isFuture ? undefined : { scale: 0.94 }}
                      onClick={() => setSelectedDay(cell)}
                      className={`relative aspect-square rounded-xl flex flex-col items-center justify-center text-[11px] sm:text-xs fx-lemon tabular-nums transition-colors ${
                        cell.isFuture
                          ? 'bg-white/[0.04] text-white/25 cursor-default'
                          : cell.inCurrentStreak
                            ? 'bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white shadow-[0_4px_14px_-3px_rgba(234,88,12,0.65)] cursor-pointer'
                            : cell.active
                              ? 'bg-[#F59E0B]/22 text-[#FDE68A] cursor-pointer'
                              : 'bg-white/[0.08] text-white/55 cursor-pointer'
                      } ${
                        cell.isToday
                          ? 'ring-2 ring-[#FFB9F9]'
                          : isSelected
                            ? 'ring-2 ring-[#6EE7B7]'
                            : ''
                      }`}
                    >
                      <span className="leading-none">{cell.dayNum}</span>
                      {cell.active && (
                        <Flame
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 mt-0.5 ${
                            cell.inCurrentStreak
                              ? 'text-[#FEF08A] fill-[#FEF08A]/75'
                              : 'text-[#FBBF24]'
                          }`}
                        />
                      )}
                    </motion.button>
                  );
                })}
              </div>

              {/* Minimal inline status line — no box */}
              <p className="text-[11px] sm:text-xs text-white/70 mt-1 min-h-[18px]">
                {selectedDay
                  ? selectedDay.active
                    ? `${calendar.monthLabel.split(' ')[0]} ${selectedDay.dayNum} · ${selectedDay.hours}h across ${selectedDay.sessions} focus blocks`
                    : `${calendar.monthLabel.split(' ')[0]} ${selectedDay.dayNum} · Rest day`
                  : `${calendar.activeDaysCount}/${calendar.elapsedDays} active days this month`}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(streakModal, document.body);
};

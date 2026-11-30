import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, X } from 'lucide-react';
import { FLOW_EASE } from './MotionPrimitives';

export interface ParsedClockTime {
  hour: number; // 1..12
  minute: number; // 0..59
  period: 'AM' | 'PM';
}

export function formatClockTime(hour: number, minute: number, period: 'AM' | 'PM'): string {
  const h = Math.max(1, Math.min(12, Math.round(hour)));
  const m = Math.max(0, Math.min(59, Math.round(minute)));
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
}

export function parseClockTime(value?: string): ParsedClockTime {
  if (!value) return { hour: 9, minute: 0, period: 'AM' };
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return { hour: 9, minute: 0, period: 'AM' };
  const rawHour = parseInt(match[1], 10);
  const rawMin = parseInt(match[2], 10);
  const period = match[3].toUpperCase() === 'PM' ? 'PM' : 'AM';
  const hour = rawHour >= 1 && rawHour <= 12 ? rawHour : 12;
  const minute = Math.max(0, Math.min(59, rawMin));
  return { hour, minute, period };
}

interface ClockTimePickerProps {
  value: string;
  onChange: (nextTime: string) => void;
  compact?: boolean;
  onDone?: () => void;
}

const HOUR_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTE_NUMBERS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export const ClockTimePicker: React.FC<ClockTimePickerProps> = ({
  value,
  onChange,
  compact = false,
  onDone,
}) => {
  const parsed = parseClockTime(value);
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const dialSize = compact ? 184 : 204;
  const center = dialSize / 2;
  const labelRadius = compact ? 67 : 76;
  const handLength = labelRadius - 12;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // Angle in degrees where 12 o'clock is 0 deg, clockwise 0..360
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;

    if (mode === 'hour') {
      const idx = Math.round(deg / 30) % 12;
      const nextHour = idx === 0 ? 12 : idx;
      onChange(formatClockTime(nextHour, parsed.minute, parsed.period));
    } else {
      const nextMin = Math.round(deg / 6) % 60;
      onChange(formatClockTime(parsed.hour, nextMin, parsed.period));
    }
  };

  const handleDialPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleDialPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handleDialPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (mode === 'hour') {
      setMode('minute');
    }
  };

  const activeAngleDeg =
    mode === 'hour' ? (parsed.hour % 12) * 30 : parsed.minute * 6;
  const activeRad = ((activeAngleDeg - 90) * Math.PI) / 180;
  const tipX = center + labelRadius * Math.cos(activeRad);
  const tipY = center + labelRadius * Math.sin(activeRad);
  const handEndX = center + handLength * Math.cos(activeRad);
  const handEndY = center + handLength * Math.sin(activeRad);

  const items = mode === 'hour' ? HOUR_NUMBERS : MINUTE_NUMBERS;

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Digital Readout + Mode Switch + AM/PM */}
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('hour')}
            className={`px-2.5 py-1 rounded-xl text-xl fx-lemon leading-none transition-all cursor-pointer ${
              mode === 'hour'
                ? 'bg-[#FFB9F9]/85 text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] shadow-xs'
                : 'fx-neu-inset text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
            }`}
            title="Select Hour"
          >
            {parsed.hour.toString().padStart(2, '0')}
          </button>
          <span className="fx-lemon text-lg text-[#8A7177] dark:text-[#9D8F99]">:</span>
          <button
            type="button"
            onClick={() => setMode('minute')}
            className={`px-2.5 py-1 rounded-xl text-xl fx-lemon leading-none transition-all cursor-pointer ${
              mode === 'minute'
                ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] shadow-xs'
                : 'fx-neu-inset text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
            }`}
            title="Select Minute"
          >
            {parsed.minute.toString().padStart(2, '0')}
          </button>
        </div>

        {/* AM / PM Switch */}
        <div className="fx-neu-inset p-0.5 rounded-xl inline-flex items-center gap-0.5">
          {(['AM', 'PM'] as const).map((p) => {
            const active = parsed.period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChange(formatClockTime(parsed.hour, parsed.minute, p))}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wider transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1F1A1E] text-white dark:bg-[#F5EFF3] dark:text-[#1A1624] shadow-xs'
                    : 'text-[#8A7177] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Hint */}
      <div className="w-full flex items-center justify-between text-[11px] text-[#8A7177] dark:text-[#9D8F99] -mt-1">
        <span>
          {mode === 'hour' ? 'Drag or tap hour on dial' : 'Drag or tap minute on dial'}
        </span>
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
          >
            Done
          </button>
        )}
      </div>

      {/* Sculpted Neumorphic Analog Clock Face */}
      <div
        ref={dialRef}
        onPointerDown={handleDialPointerDown}
        onPointerMove={handleDialPointerMove}
        onPointerUp={handleDialPointerUp}
        onPointerCancel={handleDialPointerUp}
        style={{ width: dialSize, height: dialSize, touchAction: 'none' }}
        className="relative rounded-full fx-neu-inset cursor-pointer flex items-center justify-center"
        role="application"
        aria-label={`Analog clock ${mode} selector`}
      >
        {/* Subtle inner decorative ring & 60 minute ticks */}
        <svg
          width={dialSize}
          height={dialSize}
          viewBox={`0 0 ${dialSize} ${dialSize}`}
          className="absolute inset-0 pointer-events-none"
        >
          {/* 60 subtle minute ticks */}
          {Array.from({ length: 60 }, (_, idx) => {
            const isMajor = idx % 5 === 0;
            const ang = ((idx * 6 - 90) * Math.PI) / 180;
            const rOuter = center - 6;
            const rInner = rOuter - (isMajor ? 6 : 3);
            return (
              <line
                key={idx}
                x1={center + rInner * Math.cos(ang)}
                y1={center + rInner * Math.sin(ang)}
                x2={center + rOuter * Math.cos(ang)}
                y2={center + rOuter * Math.sin(ang)}
                stroke="currentColor"
                strokeWidth={isMajor ? 1.5 : 1}
                className={
                  isMajor
                    ? 'text-[#B8ACB8] dark:text-[#4A4159]'
                    : 'text-[#D6CEE0] dark:text-[#2F293D]'
                }
              />
            );
          })}

          {/* Clock Hand Line */}
          <line
            x1={center}
            y1={center}
            x2={handEndX}
            y2={handEndY}
            stroke={mode === 'hour' ? '#A3265B' : '#006948'}
            strokeWidth={2.5}
            strokeLinecap="round"
            className={mode === 'hour' ? 'dark:stroke-[#F56498]' : 'dark:stroke-[#58CD9B]'}
          />

          {/* Selection Halo at Tip */}
          <circle
            cx={tipX}
            cy={tipY}
            r={compact ? 14 : 15.5}
            fill={mode === 'hour' ? '#F56498' : '#006948'}
            className={mode === 'hour' ? 'dark:fill-[#F56498]' : 'dark:fill-[#58CD9B]'}
          />

          {/* Exact minute dot if minute isn't on a 5-min mark */}
          {mode === 'minute' && parsed.minute % 5 !== 0 && (
            <circle
              cx={tipX}
              cy={tipY}
              r={3}
              fill="#FFFFFF"
              className="dark:fill-[#072116]"
            />
          )}

          {/* Center Pivot Pin */}
          <circle
            cx={center}
            cy={center}
            r={4.5}
            fill={mode === 'hour' ? '#A3265B' : '#006948'}
            className={mode === 'hour' ? 'dark:fill-[#F56498]' : 'dark:fill-[#58CD9B]'}
          />
          <circle cx={center} cy={center} r={1.8} fill="#FFFFFF" />
        </svg>

        {/* Clock Numbers */}
        {items.map((num, idx) => {
          const ang = ((idx * 30 - 90) * Math.PI) / 180;
          const x = center + labelRadius * Math.cos(ang);
          const y = center + labelRadius * Math.sin(ang);
          const isSelected =
            mode === 'hour' ? parsed.hour === num : parsed.minute === num;
          const displayLabel = mode === 'hour' ? String(num) : num.toString().padStart(2, '0');

          return (
            <span
              key={num}
              style={{
                left: x,
                top: y,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute pointer-events-none fx-lemon text-[11px] leading-none transition-colors ${
                isSelected
                  ? mode === 'hour'
                    ? 'text-white dark:text-[#1A0814]'
                    : 'text-white dark:text-[#072116]'
                  : 'text-[#3A2F38] dark:text-[#DDD4E2]'
              }`}
            >
              {displayLabel}
            </span>
          );
        })}
      </div>
    </div>
  );
};

interface ClockTimePopoverProps {
  value: string;
  onChange: (nextTime: string) => void;
  align?: 'left' | 'right';
}

export const ClockTimePopoverTrigger: React.FC<ClockTimePopoverProps> = ({
  value,
  onChange,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Pick task time with clock"
        className={`fx-neu-inset inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
          open
            ? 'ring-1 ring-[#A3265B] text-[#A3265B] dark:text-[#FFB1C6]'
            : 'text-[#1F1A1E] dark:text-[#F5EFF3] hover:text-[#A3265B] dark:hover:text-[#FFB1C6]'
        }`}
      >
        <Clock className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#F56498] shrink-0" />
        <span className="fx-lemon text-[11px]">{value}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.16, ease: FLOW_EASE }}
            data-no-wobble="true"
            className={`fx-card absolute top-full mt-2 z-50 rounded-2xl p-4 w-[240px] ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                Pick Task Time
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close clock picker"
                className="p-1 rounded-lg text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ClockTimePicker
              value={value}
              onChange={onChange}
              compact
              onDone={() => setOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

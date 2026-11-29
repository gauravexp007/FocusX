import React, { useCallback, useRef, useState } from 'react';

interface VerticalBarsSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  bars?: number;
  accent?: 'rose' | 'emerald' | 'amber' | 'sky';
  heightClass?: string;
  ariaLabel: string;
  onChange: (value: number) => void;
  className?: string;
}

const ACCENT_ACTIVE: Record<NonNullable<VerticalBarsSliderProps['accent']>, string> = {
  rose: 'bg-[#A3265B] dark:bg-[#F56498]',
  emerald: 'bg-[#006948] dark:bg-[#58CD9B]',
  amber: 'bg-[#D97706] dark:bg-[#FBBF24]',
  sky: 'bg-[#0284C7] dark:bg-[#38BDF8]',
};

const ACCENT_HEAD: Record<NonNullable<VerticalBarsSliderProps['accent']>, string> = {
  rose: 'bg-[#8C0A48] dark:bg-[#FFB9F9] shadow-[0_0_10px_rgba(245,100,152,0.55)]',
  emerald: 'bg-[#00553A] dark:bg-[#6EE7B7] shadow-[0_0_10px_rgba(88,205,155,0.55)]',
  amber: 'bg-[#B45309] dark:bg-[#FDE68A] shadow-[0_0_10px_rgba(251,191,36,0.55)]',
  sky: 'bg-[#0369A1] dark:bg-[#7DD3FC] shadow-[0_0_10px_rgba(56,189,248,0.55)]',
};

/**
 * Tactile parallel-vertical-lines slider (replaces standard horizontal loading-bar inputs)
 * for setting duration, volume, ink size, line height, brush width, and page scrubbing.
 */
export const VerticalBarsSlider: React.FC<VerticalBarsSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  bars = 25,
  accent = 'rose',
  heightClass = 'h-9',
  ariaLabel,
  onChange,
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const clampedVal = Math.max(min, Math.min(max, value));
  const ratio = max > min ? (clampedVal - min) / (max - min) : 0;
  const activeCount = Math.round(ratio * (bars - 1));

  const commitFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const raw = min + pct * (max - min);
      const snapped = Math.round((raw - min) / step) * step + min;
      const clamped = Number(Math.max(min, Math.min(max, snapped)).toFixed(4));
      onChange(clamped);
    },
    [min, max, step, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    commitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      setHoverIdx(Math.round(pct * (bars - 1)));
    }
    if (draggingRef.current) {
      commitFromClientX(e.clientX);
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Number(Math.min(max, clampedVal + step).toFixed(4)));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Number(Math.max(min, clampedVal - step).toFixed(4)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clampedVal}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        draggingRef.current = false;
        setHoverIdx(null);
      }}
      onKeyDown={handleKeyDown}
      className={`relative flex items-end justify-between gap-[3px] px-1.5 py-1 rounded-xl select-none touch-none cursor-ew-resize outline-none focus-visible:ring-2 focus-visible:ring-[#A3265B]/60 ${heightClass} ${className}`}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const isHead = idx === activeCount;
        const isActive = idx <= activeCount;
        const isMajor = idx === 0 || idx === bars - 1 || idx % 5 === 0;
        const distFromHover = hoverIdx !== null ? Math.abs(hoverIdx - idx) : 99;
        const hoverBoost = distFromHover === 0 ? 18 : distFromHover === 1 ? 10 : distFromHover === 2 ? 4 : 0;

        // Subtle graduated height with major ticks taller and the active head standing proud
        const basePct = isHead ? 96 : isMajor ? 74 : isActive ? 58 : 42;
        const finalPct = Math.min(100, basePct + hoverBoost);

        return (
          <span
            key={idx}
            aria-hidden="true"
            style={{ height: `${finalPct}%` }}
            className={`w-[3px] rounded-full transition-[height,background-color,transform] duration-150 ${
              isHead
                ? `${ACCENT_HEAD[accent]} w-[4px]`
                : isActive
                  ? ACCENT_ACTIVE[accent]
                  : 'bg-[#D6C5CE] dark:bg-[#3F374C]'
            }`}
          />
        );
      })}
    </div>
  );
};

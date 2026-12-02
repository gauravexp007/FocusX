import React, { useEffect, useRef } from 'react';

export const TASK_DUST_DURATION_MS = 1050;
export const TASK_ADD_ANIM_MS = 1150;

interface CanvasDustGrain {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  size: number;
  delay: number;
  life: number;
  baseAlpha: number;
  wobbleAmp: number;
  wobbleFreq: number;
  wobblePhase: number;
  isTinySquare: boolean;
}

interface SparkSpec {
  id: number;
  leftPct: number;
  topPct: number;
  size: number;
  dx: number;
  dy: number;
  delayMs: number;
  color: string;
}

const ADD_SPARKS: SparkSpec[] = [
  { id: 0, leftPct: 6, topPct: 24, size: 6, dx: -10, dy: -16, delayMs: 40, color: '#F56498' },
  { id: 1, leftPct: 12, topPct: 72, size: 5, dx: 12, dy: 14, delayMs: 90, color: '#58CD9B' },
  { id: 2, leftPct: 24, topPct: 18, size: 7, dx: 14, dy: -18, delayMs: 130, color: '#FBBF24' },
  { id: 3, leftPct: 38, topPct: 78, size: 5, dx: 18, dy: 12, delayMs: 180, color: '#F56498' },
  { id: 4, leftPct: 52, topPct: 22, size: 6, dx: 16, dy: -16, delayMs: 220, color: '#6EE7B7' },
  { id: 5, leftPct: 66, topPct: 74, size: 6, dx: 20, dy: 14, delayMs: 270, color: '#C084FC' },
  { id: 6, leftPct: 79, topPct: 24, size: 5, dx: 16, dy: -14, delayMs: 320, color: '#FBBF24' },
  { id: 7, leftPct: 90, topPct: 62, size: 6, dx: 18, dy: 10, delayMs: 370, color: '#58CD9B' },
];

/**
 * High-efficiency single-color fine-grain dust disintegration effect.
 * Renders ~165 tiny monochrome dust motes on a single DPR-scaled canvas layer at 60fps.
 */
export const TaskDustBurst: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(120, Math.round(rect.width));
    const height = Math.max(48, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Canvas extends slightly beyond the task row (padY = 22px, padRight = 32px, padLeft = 8px)
    const padLeft = 8;
    const padRight = 32;
    const padY = 22;
    const rowW = Math.max(80, width - padLeft - padRight);
    const rowH = Math.max(24, height - padY * 2);

    // Single unified monochrome dust tone (warm graphite ash in light mode, pale silver dust in dark mode)
    const isDark = document.documentElement.classList.contains('dark');
    const dustRgb = isDark ? '218, 212, 228' : '98, 90, 108';

    // Dense, ultra-fine micro-grains distributed organically across text & row area
    const particleCount = Math.min(185, Math.max(125, Math.round(rowW * 0.32)));
    const grains: CanvasDustGrain[] = Array.from({ length: particleCount }, (_, i) => {
      const s1 = Math.sin(i * 12.9898 + 1.17) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 3.91) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 6.43) * 19531.3211;
      const r3 = s3 - Math.floor(s3);
      const s4 = Math.sin(i * 53.719 + 9.27) * 31415.9265;
      const r4 = s4 - Math.floor(s4);

      const xFrac = Math.max(0.01, Math.min(0.98, (i + r1) / particleCount));
      // Concentrate slightly around text band (center 74% vertically) with soft edge scatter
      const yFrac = 0.14 + r2 * 0.72;

      const x0 = padLeft + xFrac * rowW;
      const y0 = padY + yFrac * rowH;

      // Tiny fine dust particles: mostly 1.0px–2.2px micro-specks
      const size = 0.95 + Math.pow(r3, 1.55) * 1.55;

      // Progressive left-to-right wind erosion delay (0..310ms)
      const delay = xFrac * 270 + r4 * 65;
      // Extended gentle float duration (560..760ms) so the full effect spans ~1050ms
      const life = 540 + r3 * 220;

      // Gentle breeze drifting right & softly upward with varied velocity
      const vx = 26 + r1 * 56;
      const vy = -18 + (r2 - 0.62) * 30;

      return {
        x0,
        y0,
        vx,
        vy,
        size,
        delay,
        life,
        baseAlpha: 0.42 + r4 * 0.52,
        wobbleAmp: 2 + r2 * 5.5,
        wobbleFreq: 3.5 + r3 * 4.5,
        wobblePhase: r1 * Math.PI * 2,
        isTinySquare: i % 3 === 0,
      };
    });

    let rafId = 0;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let anyAlive = false;

      for (let i = 0; i < grains.length; i++) {
        const g = grains[i];
        const localT = elapsed - g.delay;
        if (localT < 0) {
          anyAlive = true;
          continue;
        }

        const p = localT / g.life;
        if (p >= 1) continue;
        anyAlive = true;

        // Smooth ease-out drift with subtle atmospheric swirl
        const easeOut = 1 - Math.pow(1 - p, 2.15);
        const driftX = g.x0 + g.vx * easeOut;
        const driftY =
          g.y0 +
          g.vy * easeOut +
          Math.sin(p * g.wobbleFreq + g.wobblePhase) * g.wobbleAmp * p;

        // Fast crisp spawn (first 12%), gradual airy dissolution tail
        const fadeIn = Math.min(1, p / 0.12);
        const fadeOut = Math.pow(1 - p, 1.45);
        const alpha = g.baseAlpha * fadeIn * fadeOut;

        if (alpha <= 0.01) continue;

        const radius = g.size * (1 - p * 0.42);
        ctx.fillStyle = `rgba(${dustRgb}, ${alpha.toFixed(3)})`;

        if (g.isTinySquare) {
          ctx.fillRect(driftX - radius * 0.5, driftY - radius * 0.5, radius, radius);
        } else {
          ctx.beginPath();
          ctx.arc(driftX, driftY, radius * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (anyAlive && elapsed < TASK_DUST_DURATION_MS + 60) {
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-[22px] -bottom-[22px] -left-2 -right-8 w-[calc(100%+40px)] h-[calc(100%+44px)] z-20"
    />
  );
};

export const TaskAddGlowOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl z-10"
    >
      {/* Left accent silk ribbon pulse */}
      <span className="fx-task-edge-ribbon absolute left-0 top-1.5 bottom-1.5 w-1 rounded-full bg-gradient-to-b from-[#F56498] via-[#A3265B] to-[#006948] dark:from-[#FFB9F9] dark:via-[#F56498] dark:to-[#58CD9B]" />

      {/* Luminous sweeping aurora beam */}
      <span
        className="fx-task-beam absolute inset-y-0 w-1/3"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(245, 100, 152, 0.22) 38%, rgba(255, 255, 255, 0.55) 54%, rgba(88, 205, 155, 0.22) 72%, transparent 100%)',
        }}
      />

      {/* Shimmering micro star-sparks */}
      {ADD_SPARKS.map((s) => (
        <span
          key={s.id}
          className="fx-task-spark absolute"
          style={
            {
              left: `${s.leftPct}%`,
              top: `${s.topPct}%`,
              width: `${s.size}px`,
              height: `${s.size}px`,
              backgroundColor: s.color,
              clipPath: 'polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%)',
              boxShadow: `0 0 8px ${s.color}`,
              '--spark-dx': `${s.dx}px`,
              '--spark-dy': `${s.dy}px`,
              '--spark-delay': `${s.delayMs}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

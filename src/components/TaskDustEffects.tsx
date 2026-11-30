import React from 'react';

export const TASK_DUST_DURATION_MS = 620;
export const TASK_ADD_ANIM_MS = 1150;

interface DustParticleSpec {
  id: number;
  leftPct: number;
  topPct: number;
  size: number;
  dx: number;
  dy: number;
  rot: number;
  delayMs: number;
  durMs: number;
  color: string;
  isSquare: boolean;
}

const DUST_PALETTE = [
  '#34D399', // emerald dust
  '#6EE7B7', // soft mint dust
  '#F56498', // focusx rose dust
  '#FBBF24', // gilded sand dust
  '#C4B5FD', // soft lavender dust
  '#D6C9DF', // warm alabaster dust
];

// Deterministic pseudo-random dust cloud spread smoothly across the task row
const DUST_PARTICLES: DustParticleSpec[] = Array.from({ length: 44 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const s2 = Math.sin(i * 78.233 + 4.56) * 24634.6345;
  const r2 = s2 - Math.floor(s2);
  const s3 = Math.sin(i * 39.425 + 7.89) * 19531.3211;
  const r3 = s3 - Math.floor(s3);

  const leftPct = 3 + ((i / 43) * 90 + (r1 - 0.5) * 8);
  const clampedLeft = Math.max(2, Math.min(96, leftPct));
  const topPct = 12 + r2 * 76;
  const size = 2.2 + r3 * 3.8;
  const dx = 28 + r1 * 88;
  const dy = -34 + r2 * 44;
  const rot = (r3 - 0.5) * 260;
  // Sweeping breeze delay from left to right
  const delayMs = Math.round((clampedLeft / 100) * 175 + r2 * 55);
  const durMs = Math.round(370 + r3 * 220);

  return {
    id: i,
    leftPct: clampedLeft,
    topPct,
    size,
    dx,
    dy,
    rot,
    delayMs,
    durMs,
    color: DUST_PALETTE[i % DUST_PALETTE.length],
    isSquare: i % 3 === 0,
  };
});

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

export const TaskDustBurst: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible z-20"
    >
      {DUST_PARTICLES.map((p) => (
        <span
          key={p.id}
          className={`fx-dust-mote absolute block ${p.isSquare ? 'rounded-[1px]' : 'rounded-full'}`}
          style={
            {
              left: `${p.leftPct}%`,
              top: `${p.topPct}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow: `0 0 ${Math.round(p.size * 2.2)}px ${p.color}`,
              '--dust-dx': `${p.dx}px`,
              '--dust-dy': `${p.dy}px`,
              '--dust-rot': `${p.rot}deg`,
              '--dust-delay': `${p.delayMs}ms`,
              '--dust-dur': `${p.durMs}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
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

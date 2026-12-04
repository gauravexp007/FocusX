import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../utils/gsapMotion';

export type ParticleShapeId =
  | 'hero'
  | 'focus'
  | 'tasks'
  | 'reading'
  | 'analytics'
  | 'notes'
  | 'handwriting'
  | 'games';

interface LandingParticleCanvasProps {
  activeShape: ParticleShapeId;
  disintegratePulse: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  size: number;
  baseAlpha: number;
  alpha: number;
  color: string;
  phase: number;
  speed: number;
  spring: number;
  friction: number;
  isAmbient: boolean;
  disintegrated: number; // 0..1 scatter factor when cursor/transition disrupts particle
}

const PALETTE = [
  'rgba(0, 105, 72, ',   // FocusX emerald
  'rgba(236, 72, 153, ', // soft rose
  'rgba(139, 92, 246, ', // lavender iris
  'rgba(14, 165, 233, ', // crisp sky
  'rgba(245, 158, 11, ', // warm amber dust
  'rgba(71, 85, 105, ',  // refined graphite
];

function computeShapeTargets(
  shape: ParticleShapeId,
  count: number,
  w: number,
  h: number
): Array<{ x: number; y: number }> {
  const targets: Array<{ x: number; y: number }> = [];
  const cx = w * 0.5;
  const cy = h * 0.5;
  const scale = Math.min(w, h) * 0.34;

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = t * Math.PI * 2;
    let x = cx;
    let y = cy;

    switch (shape) {
      case 'hero': {
        // Double luminous FocusX orbital halo + subtle X-spark arcs around center
        if (i % 5 === 0) {
          // Outer soft ring
          const r = scale * 1.18 + Math.sin(angle * 6) * 14;
          x = cx + Math.cos(angle) * r * 1.25;
          y = cy + Math.sin(angle) * r * 0.78;
        } else if (i % 5 === 1 || i % 5 === 2) {
          // Sweeping diagonal X ribbons framing the title
          const s = (t * 2 - 1) * scale * 1.35;
          const diag = i % 2 === 0 ? 1 : -1;
          const jitter = Math.sin(i * 1.7) * 16;
          x = cx + s * 1.15 + jitter;
          y = cy + diag * s * 0.58 + Math.cos(i * 1.3) * 14;
        } else {
          // Inner breathing ellipse
          const r = scale * 0.86 + Math.cos(angle * 4) * 12;
          x = cx + Math.cos(angle) * r * 1.32;
          y = cy + Math.sin(angle) * r * 0.72;
        }
        break;
      }

      case 'focus': {
        // Concentric chronometer rings + radial ticks
        const ringIdx = i % 3;
        const r =
          ringIdx === 0
            ? scale * 0.96
            : ringIdx === 1
              ? scale * 0.68
              : scale * 0.42 + (i % 12) * 3;
        x = cx + Math.cos(angle) * r;
        y = cy + Math.sin(angle) * r;
        break;
      }

      case 'tasks': {
        // Sweeping checkmark + rising spark trail
        if (t < 0.35) {
          const p = t / 0.35;
          x = cx - scale * 0.75 + p * scale * 0.52;
          y = cy - scale * 0.05 + p * scale * 0.55;
        } else if (t < 0.85) {
          const p = (t - 0.35) / 0.5;
          x = cx - scale * 0.23 + p * scale * 1.08;
          y = cy + scale * 0.5 - p * scale * 1.12;
        } else {
          const a = ((t - 0.85) / 0.15) * Math.PI * 2;
          x = cx + Math.cos(a) * scale * 1.05;
          y = cy + Math.sin(a) * scale * 0.65;
        }
        x += Math.sin(i * 3.1) * 11;
        y += Math.cos(i * 2.7) * 11;
        break;
      }

      case 'reading': {
        // Open book double butterfly pages
        const side = i % 2 === 0 ? -1 : 1;
        const p = ((i % Math.max(1, Math.floor(count / 2))) / Math.max(1, count / 2));
        const wingX = p * scale * 1.05;
        const arch = Math.sin(p * Math.PI) * scale * 0.44;
        const row = ((i % 7) - 3) * (scale * 0.11);
        x = cx + side * wingX;
        y = cy + row - arch + Math.abs(wingX) * 0.14;
        break;
      }

      case 'analytics': {
        // Harmonic rising wave & bar crest
        const p = t * 2 - 1;
        const waveY =
          Math.sin(p * Math.PI * 2.2) * scale * 0.34 -
          p * scale * 0.32 +
          Math.cos(p * Math.PI * 5) * 14;
        const layer = ((i % 4) - 1.5) * 26;
        x = cx + p * scale * 1.25;
        y = cy + waveY + layer;
        break;
      }

      case 'notes': {
        // Floating folded origami / diamond constellation
        const u = t * Math.PI * 2;
        const r = scale * (0.78 + 0.28 * Math.cos(4 * u));
        x = cx + Math.cos(u) * r * 1.12;
        y = cy + Math.sin(u) * r * 0.85;
        break;
      }

      case 'handwriting': {
        // Flowing infinity calligraphy lemniscate
        const u = t * Math.PI * 2;
        const denom = 1 + Math.sin(u) * Math.sin(u);
        const lx = (Math.cos(u) / denom) * scale * 1.32;
        const ly = ((Math.sin(u) * Math.cos(u)) / denom) * scale * 1.15;
        const spread = ((i % 5) - 2) * 7;
        x = cx + lx + spread * 0.6;
        y = cy + ly + spread;
        break;
      }

      case 'games': {
        // Sacred hex / neural lattice flower
        const u = t * Math.PI * 2;
        const petals = 6;
        const r = scale * (0.62 + 0.36 * Math.cos(petals * u));
        x = cx + Math.cos(u) * r;
        y = cy + Math.sin(u) * r;
        break;
      }
    }

    targets.push({ x, y });
  }

  return targets;
}

export const LandingParticleCanvas: React.FC<LandingParticleCanvasProps> = ({
  activeShape,
  disintegratePulse,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shapeRef = useRef<ParticleShapeId>(activeShape);
  const particlesRef = useRef<Particle[]>([]);
  const pointerRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    active: boolean;
    speed: number;
  }>({
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    active: false,
    speed: 0,
  });

  // Trigger particle disintegration -> morphism burst whenever activeShape changes
  useEffect(() => {
    const prev = shapeRef.current;
    shapeRef.current = activeShape;
    const canvas = canvasRef.current;
    if (!canvas || particlesRef.current.length === 0) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const morphParticles = particlesRef.current.filter((p) => !p.isAmbient);
    const nextTargets = computeShapeTargets(activeShape, morphParticles.length, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const shouldScatter = prev !== activeShape;

    morphParticles.forEach((p, idx) => {
      const target = nextTargets[idx];
      if (!target) return;
      p.tx = target.x;
      p.ty = target.y;
      if (shouldScatter) {
        // Brief outward disintegration impulse before morphing smoothly into the new shape
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const swirlAngle = Math.atan2(dy, dx) + 0.72;
        const burst = 2.6 + (idx % 7) * 0.65;
        p.vx += (dx / dist) * burst + Math.cos(swirlAngle) * 1.8;
        p.vy += (dy / dist) * burst + Math.sin(swirlAngle) * 1.8;
        p.disintegrated = 0.85;
      }
    });
  }, [activeShape]);

  // External click/stage disintegration pulse
  useEffect(() => {
    if (disintegratePulse === 0) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.45;
    for (const p of particlesRef.current) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const push = Math.max(2.2, 11 - dist / 95);
      p.vx += (dx / dist) * push + (Math.random() - 0.5) * 3.5;
      p.vy += (dy / dist) * push - Math.random() * 2.4;
      p.disintegrated = 1;
    }
  }, [disintegratePulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const buildParticles = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isCompact = width < 768;
      const morphCount = isCompact ? 110 : 195;
      const ambientCount = isCompact ? 34 : 62;
      const targets = computeShapeTargets(shapeRef.current, morphCount, width, height);

      const list: Particle[] = [];

      for (let i = 0; i < morphCount; i++) {
        const target = targets[i];
        // Start slightly dispersed so the very first frame smoothly coalesces
        const angle = Math.random() * Math.PI * 2;
        const spread = 60 + Math.random() * 210;
        list.push({
          x: target.x + Math.cos(angle) * spread,
          y: target.y + Math.sin(angle) * spread,
          vx: (Math.random() - 0.5) * 1.4,
          vy: (Math.random() - 0.5) * 1.4,
          tx: target.x,
          ty: target.y,
          size: 1.55 + (i % 5) * 0.52,
          baseAlpha: 0.24 + (i % 4) * 0.08,
          alpha: 0.28,
          color: PALETTE[i % PALETTE.length],
          phase: Math.random() * Math.PI * 2,
          speed: 0.008 + Math.random() * 0.012,
          spring: 0.016 + (i % 6) * 0.0024,
          friction: 0.87 + (i % 4) * 0.012,
          isAmbient: false,
          disintegrated: 0.4,
        });
      }

      for (let i = 0; i < ambientCount; i++) {
        const ax = Math.random() * width;
        const ay = Math.random() * height;
        list.push({
          x: ax,
          y: ay,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          tx: ax,
          ty: ay,
          size: 1.1 + (i % 4) * 0.45,
          baseAlpha: 0.14 + (i % 3) * 0.06,
          alpha: 0.16,
          color: PALETTE[(i + 2) % PALETTE.length],
          phase: Math.random() * Math.PI * 2,
          speed: 0.005 + Math.random() * 0.009,
          spring: 0.005,
          friction: 0.94,
          isAmbient: true,
          disintegrated: 0,
        });
      }

      particlesRef.current = list;
    };

    buildParticles();

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const morphParticles = particlesRef.current.filter((p) => !p.isAmbient);
      const targets = computeShapeTargets(shapeRef.current, morphParticles.length, width, height);
      morphParticles.forEach((p, idx) => {
        if (targets[idx]) {
          p.tx = targets[idx].x;
          p.ty = targets[idx].y;
        }
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointerRef.current;
      const nx = e.clientX;
      const ny = e.clientY;
      const dvx = prev.active ? nx - prev.x : 0;
      const dvy = prev.active ? ny - prev.y : 0;
      prev.vx = prev.vx * 0.65 + dvx * 0.35;
      prev.vy = prev.vy * 0.65 + dvy * 0.35;
      prev.x = nx;
      prev.y = ny;
      prev.active = true;
      prev.speed = Math.min(32, Math.hypot(prev.vx, prev.vy));
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.speed = 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      // Radial cursor-centered particle disintegration burst
      const cx = e.clientX;
      const cy = e.clientY;
      for (const p of particlesRef.current) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 240 && dist > 0.1) {
          const force = (1 - dist / 240) * 11.5;
          const swirl = Math.atan2(dy, dx) + 0.5;
          p.vx += (dx / dist) * force + Math.cos(swirl) * force * 0.35;
          p.vy += (dy / dist) * force + Math.sin(swirl) * force * 0.35;
          p.disintegrated = 1;
        }
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      const ptr = pointerRef.current;
      const cursorRadius = 148 + ptr.speed * 2.2;
      const particles = particlesRef.current;

      // Subtle silk web lines between close morphed particles (very restrained for luxury clarity)
      ctx.lineWidth = 0.7;
      const maxConnectDist = 76;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += p.speed;

        if (!reduced) {
          if (p.isAmbient) {
            // Soft floating dust drift
            p.vx += Math.cos(p.phase + tick * 0.004) * 0.012;
            p.vy += Math.sin(p.phase * 1.1 + tick * 0.004) * 0.012;
          } else {
            // Smooth spring morphism toward target silhouette + gentle living breath
            const breathX = Math.cos(p.phase + tick * 0.006) * 7.5;
            const breathY = Math.sin(p.phase * 1.15 + tick * 0.006) * 7.5;
            const goalX = p.tx + breathX;
            const goalY = p.ty + breathY;

            // Slightly softer pull while freshly disintegrated so particles float like dust before re-forming
            const pull = p.spring * (1 - p.disintegrated * 0.55);
            p.vx += (goalX - p.x) * pull;
            p.vy += (goalY - p.y) * pull;
          }

          // Cursor-reactive particle disintegration + fluid vortex scatter
          if (ptr.active) {
            const dx = p.x - ptr.x;
            const dy = p.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < cursorRadius * cursorRadius && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const falloff = 1 - dist / cursorRadius;
              const repel = falloff * falloff * (3.6 + ptr.speed * 0.14);
              const nx = dx / dist;
              const ny = dy / dist;

              // Tangential swirl makes disintegration feel airy and organic like fine dust
              const swirlX = -ny * falloff * 1.45;
              const swirlY = nx * falloff * 1.45;

              p.vx += nx * repel + swirlX + ptr.vx * falloff * 0.06;
              p.vy += ny * repel + swirlY + ptr.vy * falloff * 0.06;
              p.disintegrated = Math.min(1, p.disintegrated + falloff * 0.34);
            }
          }

          p.vx *= p.friction;
          p.vy *= p.friction;
          p.x += p.vx;
          p.y += p.vy;

          // Wrap ambient dust softly around viewport
          if (p.isAmbient) {
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;
            if (p.y < -20) p.y = height + 20;
            if (p.y > height + 20) p.y = -20;
          }

          p.disintegrated = Math.max(0, p.disintegrated - 0.014);
        }

        // Subtle connecting filaments for cohesive morphed particles (fade out when disintegrated)
        if (!p.isAmbient && p.disintegrated < 0.35 && i % 2 === 0) {
          for (let j = i + 1; j < Math.min(i + 9, particles.length); j++) {
            const q = particles[j];
            if (q.isAmbient || q.disintegrated > 0.35) continue;
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const d = Math.hypot(dx, dy);
            if (d < maxConnectDist) {
              const lineAlpha = (1 - d / maxConnectDist) * 0.085 * (1 - p.disintegrated);
              ctx.strokeStyle = `${p.color}${lineAlpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.stroke();
            }
          }
        }

        // When disintegrated near cursor, particles fracture into tinier, brighter shimmering dust motes
        const renderSize = p.size * (1 - p.disintegrated * 0.34) + Math.sin(p.phase) * 0.25;
        const renderAlpha = Math.min(
          0.72,
          p.baseAlpha + p.disintegrated * 0.28 + Math.sin(p.phase) * 0.04
        );

        ctx.fillStyle = `${p.color}${renderAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.65, renderSize), 0, Math.PI * 2);
        ctx.fill();

        // Secondary twin micro-mote when strongly disintegrated (fine dust fracture look)
        if (p.disintegrated > 0.42) {
          const dustAlpha = (p.disintegrated - 0.42) * 0.45;
          ctx.fillStyle = `${p.color}${dustAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(
            p.x - p.vx * 1.9 + Math.cos(p.phase * 3) * 4,
            p.y - p.vy * 1.9 + Math.sin(p.phase * 3) * 4,
            Math.max(0.5, renderSize * 0.55),
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      // Gentle pointer velocity decay
      ptr.vx *= 0.9;
      ptr.vy *= 0.9;
      ptr.speed *= 0.92;

      if (!reduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[1] pointer-events-none select-none"
    />
  );
};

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
  phase: number;
  speed: number;
  spring: number;
  friction: number;
  isAmbient: boolean;
  disintegrated: number;
}

// Single semitransparent FocusX emerald-teal color with crisp visibility on white
const PARTICLE_RGB = '0, 105, 72';

/**
 * Draws bold, crisp topic silhouettes onto an offscreen canvas and samples
 * dense, evenly distributed coordinates so high-count particles clearly form
 * each section's figure (FocusX emblem, Stopwatch, Checklist, Open Book,
 * Rising Analytics Chart, Note Sheet, Fountain Pen Nib, and Puzzle Piece).
 */
function sampleTopicSilhouette(
  shape: ParticleShapeId,
  count: number,
  w: number,
  h: number
): Array<{ x: number; y: number }> {
  const off = document.createElement('canvas');
  const size = 280;
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return [];

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = size / 2;
  const cy = size / 2;

  switch (shape) {
    case 'hero': {
      // Crisp, bold, unmistakable "FX" monogram inside a clean rounded emblem ring
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.roundRect(24, 24, 232, 232, 54);
      ctx.stroke();

      // Solid bold filled "F" so dense particles clearly render every stem and bar
      ctx.fillRect(62, 74, 22, 132);
      ctx.fillRect(62, 74, 72, 22);
      ctx.fillRect(62, 128, 56, 20);

      // Solid bold filled "X" diagonals with clean rounded caps
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(146, 84);
      ctx.lineTo(212, 196);
      ctx.moveTo(212, 84);
      ctx.lineTo(146, 196);
      ctx.stroke();
      break;
    }

    case 'focus': {
      // Bold Stopwatch / Pomodoro Timer
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 14, 88, 0, Math.PI * 2);
      ctx.stroke();

      // Inner active sweep arc
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 14, 67, -Math.PI * 0.5, Math.PI * 0.92);
      ctx.stroke();

      // Top crown + side trigger
      ctx.lineWidth = 10.5;
      ctx.beginPath();
      ctx.moveTo(cx - 26, 36);
      ctx.lineTo(cx + 26, 36);
      ctx.moveTo(cx, 36);
      ctx.lineTo(cx, 62);
      ctx.moveTo(cx + 62, 76);
      ctx.lineTo(cx + 80, 58);
      ctx.stroke();

      // Clock hands + center hub
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 14);
      ctx.lineTo(cx, cy - 42);
      ctx.moveTo(cx, cy + 14);
      ctx.lineTo(cx + 42, cy + 30);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy + 14, 9, 0, Math.PI * 2);
      ctx.fill();

      // Hour ticks
      ctx.lineWidth = 6;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 74, cy + 14 + Math.sin(a) * 74);
        ctx.lineTo(cx + Math.cos(a) * 82, cy + 14 + Math.sin(a) * 82);
        ctx.stroke();
      }
      break;
    }

    case 'tasks': {
      // Bold Clipboard Checklist with Checkmarks
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(56, 48, 168, 198, 24);
      ctx.stroke();

      // Top clasp
      ctx.beginPath();
      ctx.roundRect(102, 30, 76, 30, 10);
      ctx.fill();

      // Row 1 check + line
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(80, 110);
      ctx.lineTo(94, 124);
      ctx.lineTo(118, 96);
      ctx.moveTo(132, 112);
      ctx.lineTo(198, 112);
      ctx.stroke();

      // Row 2 check + line
      ctx.beginPath();
      ctx.moveTo(80, 158);
      ctx.lineTo(94, 172);
      ctx.lineTo(118, 144);
      ctx.moveTo(132, 160);
      ctx.lineTo(192, 160);
      ctx.stroke();

      // Row 3 checkbox + line
      ctx.lineWidth = 8;
      ctx.strokeRect(82, 194, 26, 26);
      ctx.beginPath();
      ctx.moveTo(132, 207);
      ctx.lineTo(182, 207);
      ctx.stroke();
      break;
    }

    case 'reading': {
      // Bold Open Book with Curved Pages, Text Lines & Bookmark Ribbon
      ctx.lineWidth = 10;
      // Left wing
      ctx.beginPath();
      ctx.moveTo(cx, 82);
      ctx.bezierCurveTo(cx - 32, 58, 58, 58, 28, 78);
      ctx.lineTo(28, 204);
      ctx.bezierCurveTo(66, 188, cx - 32, 190, cx, 214);
      ctx.stroke();

      // Right wing
      ctx.beginPath();
      ctx.moveTo(cx, 82);
      ctx.bezierCurveTo(cx + 32, 58, 222, 58, 252, 78);
      ctx.lineTo(252, 204);
      ctx.bezierCurveTo(214, 188, cx + 32, 190, cx, 214);
      ctx.stroke();

      // Center spine
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(cx, 82);
      ctx.lineTo(cx, 214);
      ctx.stroke();

      // Bottom page stack thickness
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(22, 216);
      ctx.quadraticCurveTo(cx - 56, 202, cx, 226);
      ctx.quadraticCurveTo(cx + 56, 202, 258, 216);
      ctx.stroke();

      // Curved text lines on left page
      ctx.lineWidth = 5.5;
      for (let i = 0; i < 4; i++) {
        const y = 104 + i * 22;
        ctx.beginPath();
        ctx.moveTo(52, y);
        ctx.quadraticCurveTo(88, y - 7, 120, y + 4);
        ctx.stroke();
      }

      // Silk ribbon bookmark on right page
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(182, 70);
      ctx.lineTo(182, 152);
      ctx.lineTo(198, 138);
      ctx.lineTo(214, 152);
      ctx.lineTo(214, 70);
      ctx.stroke();
      break;
    }

    case 'analytics': {
      // Bold Rising Bar Chart + Upward Trend Arrow
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(42, 54);
      ctx.lineTo(42, 224);
      ctx.lineTo(242, 224);
      ctx.stroke();

      const bars = [
        { x: 64, h: 52 },
        { x: 106, h: 86 },
        { x: 148, h: 120 },
        { x: 190, h: 152 },
      ];
      ctx.lineWidth = 8;
      for (const b of bars) {
        ctx.beginPath();
        ctx.roundRect(b.x, 220 - b.h, 28, b.h, 7);
        ctx.stroke();
      }

      // Sweeping upward trend arrow
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(64, 144);
      ctx.lineTo(116, 108);
      ctx.lineTo(154, 118);
      ctx.lineTo(222, 46);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(194, 46);
      ctx.lineTo(222, 46);
      ctx.lineTo(222, 74);
      ctx.stroke();
      break;
    }

    case 'notes': {
      // Bold Layered Note Sheets with Folded Corner
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(82, 34, 142, 178, 16);
      ctx.stroke();

      ctx.clearRect(52, 58, 146, 182);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(56, 62);
      ctx.lineTo(158, 62);
      ctx.lineTo(196, 100);
      ctx.lineTo(196, 236);
      ctx.lineTo(56, 236);
      ctx.closePath();
      ctx.stroke();

      // Dog-ear crease
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(158, 62);
      ctx.lineTo(158, 100);
      ctx.lineTo(196, 100);
      ctx.stroke();

      // Written lines
      ctx.lineWidth = 7.5;
      for (let i = 0; i < 4; i++) {
        const y = 126 + i * 25;
        ctx.beginPath();
        ctx.moveTo(80, y);
        ctx.lineTo(i === 3 ? 148 : 172, y);
        ctx.stroke();
      }
      break;
    }

    case 'handwriting': {
      // Bold Fountain Pen Nib + Flowing Signature Wave
      ctx.save();
      ctx.translate(cx + 8, cy - 26);
      ctx.rotate(0.56);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 82);
      ctx.lineTo(-38, 10);
      ctx.lineTo(-27, -62);
      ctx.lineTo(27, -62);
      ctx.lineTo(38, 10);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-29, -38);
      ctx.lineTo(29, -38);
      ctx.stroke();

      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(0, 80);
      ctx.lineTo(0, 14);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 5, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Calligraphy signature wave
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(34, 214);
      ctx.bezierCurveTo(76, 174, 114, 240, 158, 198);
      ctx.bezierCurveTo(192, 166, 220, 224, 250, 192);
      ctx.stroke();
      break;
    }

    case 'games': {
      // Bold Iconic Game Controller / Gamepad Silhouette with D-pad & Diamond Buttons
      // Top shoulder bumpers
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.roundRect(64, 68, 48, 16, 8);
      ctx.roundRect(168, 68, 48, 16, 8);
      ctx.stroke();

      // Ergonomic twin-grip controller body contour
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(78, 86);
      ctx.lineTo(202, 86);
      // Right outer grip curve
      ctx.bezierCurveTo(238, 86, 256, 128, 252, 178);
      ctx.bezierCurveTo(248, 214, 224, 226, 202, 206);
      // Bottom inner arch
      ctx.bezierCurveTo(186, 190, 174, 172, 140, 172);
      ctx.bezierCurveTo(106, 172, 94, 190, 78, 206);
      // Left outer grip curve
      ctx.bezierCurveTo(56, 226, 32, 214, 28, 178);
      ctx.bezierCurveTo(24, 128, 42, 86, 78, 86);
      ctx.closePath();
      ctx.stroke();

      // Left D-Pad cross (solid crisp strokes)
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(86, 114);
      ctx.lineTo(86, 158);
      ctx.moveTo(64, 136);
      ctx.lineTo(108, 136);
      ctx.stroke();

      // Right 4-button diamond cluster (filled bold circles)
      const btnCoords = [
        { x: 194, y: 114 }, // top
        { x: 214, y: 134 }, // right
        { x: 194, y: 154 }, // bottom
        { x: 174, y: 134 }, // left
      ];
      for (const b of btnCoords) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center menu / start indicator bars
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(126, 134);
      ctx.lineTo(136, 134);
      ctx.moveTo(144, 134);
      ctx.lineTo(154, 134);
      ctx.stroke();
      break;
    }
  }

  const img = ctx.getImageData(0, 0, size, size).data;
  const rawPoints: Array<{ x: number; y: number }> = [];
  const step = 2;

  for (let py = 0; py < size; py += step) {
    for (let px = 0; px < size; px += step) {
      const alpha = img[(py * size + px) * 4 + 3];
      if (alpha > 70) {
        rawPoints.push({ x: px, y: py });
      }
    }
  }

  if (rawPoints.length === 0) return [];

  const scale = Math.min(w, h) * (shape === 'hero' ? (w < 768 ? 0.68 : 0.6) : w < 768 ? 0.8 : 0.74);
  const offsetX = w * 0.5;
  const offsetY = shape === 'hero' ? h * 0.57 : h * 0.5;

  // Uniform deterministic sampling across the entire silhouette so every contour is densely filled
  const result: Array<{ x: number; y: number }> = [];
  const len = rawPoints.length;
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(((i + 0.5) / count) * len) % len;
    const pt = rawPoints[idx];
    const normX = pt.x / size - 0.5;
    const normY = pt.y / size - 0.5;
    const jx = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 2.2 - 1.1;
    const jy = ((Math.cos(i * 78.233) * 43758.5453) % 1) * 2.2 - 1.1;
    result.push({
      x: offsetX + normX * scale + jx,
      y: offsetY + normY * scale + jy,
    });
  }

  return result;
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

  // Trigger particle disintegration -> morphism whenever section shape changes
  useEffect(() => {
    const prev = shapeRef.current;
    shapeRef.current = activeShape;
    if (particlesRef.current.length === 0) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const morphParticles = particlesRef.current.filter((p) => !p.isAmbient);
    const nextTargets = sampleTopicSilhouette(activeShape, morphParticles.length, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const shouldScatter = prev !== activeShape;

    morphParticles.forEach((p, idx) => {
      // Permute target assignment during morphs so particles stream organically across the figure
      const mappedIdx = (idx * 37) % nextTargets.length;
      const target = nextTargets[mappedIdx];
      if (!target) return;
      p.tx = target.x;
      p.ty = target.y;
      if (shouldScatter) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const swirlAngle = Math.atan2(dy, dx) + 0.65;
        const burst = 2.0 + (idx % 9) * 0.45;
        p.vx += (dx / dist) * burst + Math.cos(swirlAngle) * 1.65;
        p.vy += (dy / dist) * burst + Math.sin(swirlAngle) * 1.65;
        p.disintegrated = 0.85;
      }
    });
  }, [activeShape]);

  // External burst pulse
  useEffect(() => {
    if (disintegratePulse === 0) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = pointerRef.current.active ? pointerRef.current.x : w * 0.5;
    const cy = pointerRef.current.active ? pointerRef.current.y : h * 0.44;
    for (const p of particlesRef.current) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const push = Math.max(1.5, 8.8 - dist / 100);
      p.vx += (dx / dist) * push + (Math.random() - 0.5) * 2.8;
      p.vy += (dy / dist) * push - Math.random() * 1.9;
      p.disintegrated = Math.min(1, p.disintegrated + 0.8);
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
      // High particle density so every silhouette figure (including FX emblem) is unmistakable
      const morphCount = isCompact ? 760 : 1380;
      const ambientCount = isCompact ? 80 : 140;
      const targets = sampleTopicSilhouette(shapeRef.current, morphCount, width, height);

      const list: Particle[] = [];

      for (let i = 0; i < morphCount; i++) {
        const target = targets[i] ?? { x: width * 0.5, y: height * 0.5 };
        const angle = Math.random() * Math.PI * 2;
        const spread = 45 + Math.random() * 210;
        list.push({
          x: target.x + Math.cos(angle) * spread,
          y: target.y + Math.sin(angle) * spread,
          vx: (Math.random() - 0.5) * 1.1,
          vy: (Math.random() - 0.5) * 1.1,
          tx: target.x,
          ty: target.y,
          // Clear, refined particle size & readable semitransparent opacity
          size: 1.38 + (i % 5) * 0.28,
          baseAlpha: 0.34 + (i % 4) * 0.085,
          phase: Math.random() * Math.PI * 2,
          speed: 0.008 + Math.random() * 0.013,
          spring: 0.026 + (i % 7) * 0.003,
          friction: 0.84 + (i % 4) * 0.012,
          isAmbient: false,
          disintegrated: 0.5,
        });
      }

      for (let i = 0; i < ambientCount; i++) {
        const ax = Math.random() * width;
        const ay = Math.random() * height;
        list.push({
          x: ax,
          y: ay,
          vx: (Math.random() - 0.5) * 0.25,
          vy: (Math.random() - 0.5) * 0.25,
          tx: ax,
          ty: ay,
          size: 0.95 + (i % 4) * 0.22,
          baseAlpha: 0.14 + (i % 3) * 0.05,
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
      const targets = sampleTopicSilhouette(shapeRef.current, morphParticles.length, width, height);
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
      prev.speed = Math.min(34, Math.hypot(prev.vx, prev.vy));
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.speed = 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      const cx = e.clientX;
      const cy = e.clientY;
      for (const p of particlesRef.current) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < 225 && dist > 0.1) {
          const force = (1 - dist / 225) * 10.5;
          const swirl = Math.atan2(dy, dx) + 0.52;
          p.vx += (dx / dist) * force + Math.cos(swirl) * force * 0.36;
          p.vy += (dy / dist) * force + Math.sin(swirl) * force * 0.36;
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
      const cursorRadius = 136 + ptr.speed * 2.1;
      const cursorRadiusSq = cursorRadius * cursorRadius;
      const particles = particlesRef.current;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += p.speed;

        if (!reduced) {
          if (p.isAmbient) {
            p.vx += Math.cos(p.phase + tick * 0.004) * 0.011;
            p.vy += Math.sin(p.phase * 1.15 + tick * 0.004) * 0.011;
          } else {
            // Subtle micro-breath so the figure stays super sharp & readable
            const breathX = Math.cos(p.phase + tick * 0.005) * 1.45;
            const breathY = Math.sin(p.phase * 1.1 + tick * 0.005) * 1.45;
            const goalX = p.tx + breathX;
            const goalY = p.ty + breathY;

            const pull = p.spring * (1 - p.disintegrated * 0.56);
            p.vx += (goalX - p.x) * pull;
            p.vy += (goalY - p.y) * pull;
          }

          // Cursor-reactive fine dust disintegration & swirl
          if (ptr.active) {
            const dx = p.x - ptr.x;
            const dy = p.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < cursorRadiusSq && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const falloff = 1 - dist / cursorRadius;
              const repel = falloff * falloff * (3.3 + ptr.speed * 0.13);
              const nx = dx / dist;
              const ny = dy / dist;

              const swirlX = -ny * falloff * 1.3;
              const swirlY = nx * falloff * 1.3;

              p.vx += nx * repel + swirlX + ptr.vx * falloff * 0.055;
              p.vy += ny * repel + swirlY + ptr.vy * falloff * 0.055;
              p.disintegrated = Math.min(1, p.disintegrated + falloff * 0.36);
            }
          }

          p.vx *= p.friction;
          p.vy *= p.friction;
          p.x += p.vx;
          p.y += p.vy;

          if (p.isAmbient) {
            if (p.x < -16) p.x = width + 16;
            if (p.x > width + 16) p.x = -16;
            if (p.y < -16) p.y = height + 16;
            if (p.y > height + 16) p.y = -16;
          }

          p.disintegrated = Math.max(0, p.disintegrated - 0.016);
        }

        // Single semitransparent color with increased visibility & crispness
        const renderSize = Math.max(
          0.72,
          p.size * (1 - p.disintegrated * 0.34) + Math.sin(p.phase) * 0.14
        );
        const renderAlpha = Math.min(
          0.68,
          p.baseAlpha + p.disintegrated * 0.16 + Math.sin(p.phase) * 0.03
        );

        ctx.fillStyle = `rgba(${PARTICLE_RGB}, ${renderAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, renderSize, 0, Math.PI * 2);
        ctx.fill();

        // Micro fracture speck when disintegrated by cursor or shape morph
        if (p.disintegrated > 0.45 && i % 2 === 0) {
          const dustAlpha = (p.disintegrated - 0.45) * 0.38;
          ctx.fillStyle = `rgba(${PARTICLE_RGB}, ${dustAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(
            p.x - p.vx * 1.6 + Math.cos(p.phase * 3) * 3.4,
            p.y - p.vy * 1.6 + Math.sin(p.phase * 3) * 3.4,
            Math.max(0.55, renderSize * 0.56),
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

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

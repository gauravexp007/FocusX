import React, { useEffect, useRef, useState } from 'react';
import { motion, MotionValue, useTransform } from 'motion/react';
import { SectionId } from '../types';
import { prefersReducedMotion } from '../utils/gsapMotion';

export type LandingFeatureId = Exclude<SectionId, 'overview' | 'profile'>;

/**
 * Scroll-triggered typing animation that runs strictly ONCE when the element
 * first enters the viewport, while reserving exact container height so there
 * is zero layout jump while typing.
 */
export const ScrollTypewriterText: React.FC<{
  text: string;
  className?: string;
  speedMs?: number;
}> = ({ text, className = '', speedMs = 15 }) => {
  const reduced = prefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(reduced);
  const [displayed, setDisplayed] = useState(reduced ? text : '');
  const [done, setDone] = useState(reduced);

  useEffect(() => {
    if (reduced || startedRef.current) return;
    const el = ref.current;
    if (!el) return;

    let timerId: number | undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || !entry.isIntersecting || startedRef.current) return;
        startedRef.current = true;
        observer.disconnect();

        let idx = 0;
        const tick = () => {
          idx += 1;
          setDisplayed(text.slice(0, idx));
          if (idx < text.length) {
            const ch = text[idx - 1];
            const jitter = ch === ',' || ch === '.' ? 52 : speedMs + (idx % 3) * 4;
            timerId = window.setTimeout(tick, jitter);
          } else {
            setDone(true);
          }
        };
        timerId = window.setTimeout(tick, 140);
      },
      { threshold: 0.35 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (timerId) window.clearTimeout(timerId);
    };
  }, [reduced, speedMs, text]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <p aria-hidden="true" className="invisible select-none pointer-events-none">
        {text}
      </p>
      <p className="absolute inset-0">
        <span>{displayed}</span>
        {!done && startedRef.current && (
          <span
            aria-hidden="true"
            className="inline-block w-[2px] h-[1em] ml-0.5 align-[-0.12em] rounded-full bg-[#006948] fx-typing-caret"
          />
        )}
      </p>
    </div>
  );
};

/**
 * Topic-related BACKGROUND layer for each landing section (moves slowly behind
 * content as the user scrolls for deep multi-plane editorial parallax).
 */
export const SectionBackgroundLayer: React.FC<{
  featureId: LandingFeatureId;
  progress: MotionValue<number>;
}> = ({ featureId, progress }) => {
  const y = useTransform(progress, [0, 1], [72, -72]);
  const x = useTransform(progress, [0, 1], [-22, 22]);
  const rotate = useTransform(progress, [0, 1], [-4, 4]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ y, x, rotate }}
      className="pointer-events-none select-none absolute -inset-x-8 inset-y-0 z-0 flex items-center justify-center overflow-hidden opacity-[0.46] will-change-transform"
    >
      {featureId === 'focus' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#F472B6]" fill="none">
          <circle cx="560" cy="180" r="142" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" strokeDasharray="7 9" />
          <circle cx="560" cy="180" r="102" stroke="#006948" strokeOpacity="0.2" strokeWidth="1.3" />
          <circle cx="560" cy="180" r="64" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.1" />
          <path d="M40 165 Q 130 92, 220 165 T 400 165" stroke="#006948" strokeOpacity="0.18" strokeWidth="1.6" />
          <path d="M40 195 Q 130 122, 220 195 T 400 195" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.3" />
        </svg>
      )}

      {featureId === 'tasks' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#006948]" fill="none">
          <circle cx="150" cy="180" r="118" stroke="currentColor" strokeOpacity="0.18" strokeWidth="1.5" />
          <circle cx="150" cy="180" r="88" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1.1" strokeDasharray="4 6" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={150 + Math.cos(a) * 98}
                y1={180 + Math.sin(a) * 98}
                x2={150 + Math.cos(a) * 112}
                y2={180 + Math.sin(a) * 112}
                stroke="currentColor"
                strokeOpacity="0.25"
                strokeWidth="1.8"
              />
            );
          })}
          <path d="M340 104H660 M340 156H628 M340 208H648 M340 260H590" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.3" strokeDasharray="5 7" />
        </svg>
      )}

      {featureId === 'reading' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#D97706]" fill="none">
          <path
            d="M360 98 C 275 48, 145 52, 68 100 L 68 282 C 162 248, 275 250, 360 294 C 445 250, 558 248, 652 282 L 652 100 C 575 52, 445 48, 360 98 Z"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="1.6"
          />
          <line x1="360" y1="98" x2="360" y2="294" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <path d="M110 142 Q 210 124, 318 148 M110 184 Q 210 166, 318 190 M110 226 Q 210 208, 318 232" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.3" />
          <path d="M526 78 V 196 L 548 178 L 570 196 V 82" stroke="#E11D6C" strokeOpacity="0.24" strokeWidth="1.6" />
        </svg>
      )}

      {featureId === 'analytics' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#4F46E5]" fill="none">
          {/* Coordinate grid backdrop */}
          {[84, 144, 204, 264].map((gy) => (
            <line key={gy} x1="48" y1={gy} x2="672" y2={gy} stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
          ))}
          {[140, 260, 380, 500, 620].map((gx) => (
            <line key={gx} x1={gx} y1="54" x2={gx} y2="294" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
          ))}
          <path d="M54 256 C 160 242, 232 172, 336 184 C 436 196, 520 96, 654 68" stroke="currentColor" strokeOpacity="0.28" strokeWidth="2" />
          <path d="M54 274 C 178 262, 268 214, 378 222 C 476 230, 558 158, 654 124" stroke="#006948" strokeOpacity="0.2" strokeWidth="1.5" strokeDasharray="6 8" />
        </svg>
      )}

      {featureId === 'notes' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#8B5CF6]" fill="none">
          <rect x="424" y="42" width="206" height="256" rx="22" transform="rotate(7 527 170)" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
          <rect x="86" y="56" width="194" height="236" rx="22" transform="rotate(-6 183 174)" stroke="#006948" strokeOpacity="0.17" strokeWidth="1.4" />
          <path d="M294 176 C 338 140, 376 140, 418 176" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" strokeDasharray="5 7" />
        </svg>
      )}

      {featureId === 'handwriting' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#EC4899]" fill="none">
          {[82, 134, 186, 238, 290].map((lineY) => (
            <line key={lineY} x1="40" y1={lineY} x2="680" y2={lineY} stroke="#6366F1" strokeOpacity="0.14" strokeWidth="1.1" />
          ))}
          <line x1="136" y1="36" x2="136" y2="324" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
          <path
            d="M164 238 C 234 122, 298 294, 372 168 C 442 54, 526 270, 634 136"
            stroke="#4338CA"
            strokeOpacity="0.22"
            strokeWidth="2"
          />
        </svg>
      )}

      {featureId === 'games' && (
        <svg viewBox="0 0 720 360" className="w-full max-w-[740px] h-auto text-[#0F766E]" fill="none">
          {[
            { cx: 152, cy: 146, r: 48 },
            { cx: 236, cy: 194, r: 48 },
            { cx: 544, cy: 132, r: 58 },
            { cx: 594, cy: 226, r: 40 },
          ].map((h, i) => (
            <polygon
              key={i}
              points={Array.from({ length: 6 })
                .map((_, k) => {
                  const a = (k / 6) * Math.PI * 2 - Math.PI / 6;
                  return `${(h.cx + Math.cos(a) * h.r).toFixed(1)},${(h.cy + Math.sin(a) * h.r).toFixed(1)}`;
                })
                .join(' ')}
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeWidth="1.5"
            />
          ))}
        </svg>
      )}
    </motion.div>
  );
};

/* ============================================================================
 * SCROLL-DRIVEN FOREGROUND LAYER 1:
 * 3D BOOK THAT SLIDES IN FROM THE RIGHT SIDE -> RIGHT CORNER -> OPENS -> FLIPS PAGES
 * ============================================================================ */
const ScrollBookCornerLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  // 1. Glide in smoothly from the right edge to the right corner of Reading section
  const enterX = useTransform(progress, [0.02, 0.26, 0.88, 1], [230, 0, -6, 40]);
  const enterY = useTransform(progress, [0.02, 0.26, 0.85, 1], [34, 0, -24, -44]);
  const enterOpacity = useTransform(progress, [0.02, 0.16, 0.9, 1], [0, 1, 1, 0.25]);
  const bookTiltZ = useTransform(progress, [0.02, 0.28, 0.85], [11, -2.5, 1.5]);

  // 2. Open the front hardcover smoothly in 3D as scrolling progresses
  const coverRotateY = useTransform(progress, [0.24, 0.42], [0, -162]);

  // 3. Flip 3 inner pages sequentially as the user continues scrolling
  const page1RotateY = useTransform(progress, [0.41, 0.56], [0, -158]);
  const page2RotateY = useTransform(progress, [0.54, 0.69], [0, -154]);
  const page3RotateY = useTransform(progress, [0.67, 0.83], [0, -148]);

  // Subtle ribbon bookmark sway while pages flip
  const ribbonSway = useTransform(progress, [0.25, 0.55, 0.85], [-4, 7, -3]);

  return (
    <motion.div
      aria-hidden="true"
      style={{
        x: enterX,
        y: enterY,
        opacity: enterOpacity,
        rotate: bookTiltZ,
        perspective: 1200,
      }}
      className="pointer-events-none select-none absolute -top-16 sm:-top-20 -right-1 sm:-right-6 lg:-right-10 z-30 will-change-transform"
    >
      {/* 3D Book Stage (richer proportion positioned cleanly at outer right corner) */}
      <div
        className="relative w-[124px] h-[156px] sm:w-[142px] sm:h-[180px]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Soft grounded shadow beneath the floating foreground book */}
        <div className="absolute -bottom-3 left-2 right-1 h-5 rounded-full bg-[#451A03]/18 blur-md" />

        {/* Back Cover & Right Page Block (Base Layer) */}
        <div className="absolute inset-0 rounded-r-2xl rounded-l-[4px] bg-gradient-to-br from-[#FBF6EB] via-[#F7EFE0] to-[#EFE2C8] border border-[#B45309]/30 shadow-[0_18px_36px_-14px_rgba(120,53,15,0.34)] overflow-hidden">
          {/* Spine shadow gradient */}
          <div className="absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-[#78350F]/18 to-transparent" />
          {/* Final right page content */}
          <div className="p-3.5 pl-5 space-y-2">
            <div className="text-[8px] font-semibold uppercase tracking-widest text-[#B45309]/70">
              Ch. 07 · Notes
            </div>
            <div className="space-y-1.5 pt-0.5">
              <div className="h-[2.5px] w-[88%] rounded-full bg-[#78350F]/22" />
              <div className="h-[2.5px] w-[74%] rounded-full bg-[#78350F]/18" />
              <div className="h-[2.5px] w-[82%] rounded-full bg-[#78350F]/18" />
              <div className="h-[2.5px] w-[62%] rounded-full bg-[#78350F]/16" />
            </div>
            <div className="mt-3 p-2 rounded-lg bg-[#FEF3C7]/85 border border-[#D97706]/20">
              <div className="h-[2.5px] w-[78%] rounded-full bg-[#B45309]/45" />
              <div className="h-[2.5px] w-[54%] rounded-full bg-[#B45309]/30 mt-1" />
            </div>
          </div>
          {/* Hanging Silk Bookmark Ribbon */}
          <motion.div
            style={{ rotate: ribbonSway, transformOrigin: 'top center' }}
            className="absolute top-0 right-4 w-3.5 h-16 bg-gradient-to-b from-[#F43F5E] to-[#BE123C] ribbon-swallowtail shadow-xs"
          />
        </div>

        {/* Flipping Page Leaf 3 */}
        <motion.div
          style={{
            rotateY: page3RotateY,
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d',
          }}
          className="absolute inset-[2px] left-0 rounded-r-xl rounded-l-[3px] will-change-transform"
        >
          <div
            className="absolute inset-0 rounded-r-xl bg-[#FDF9F0] border border-[#D97706]/20 p-3.5 pl-5"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/[0.08] to-transparent" />
            <div className="text-[8px] font-semibold uppercase tracking-widest text-[#006948]/75">
              Ch. 06 · Flow
            </div>
            <div className="space-y-1.5 mt-2">
              <div className="h-[2.5px] w-[90%] rounded-full bg-[#1E293B]/20" />
              <div className="h-[2.5px] w-[78%] rounded-full bg-[#1E293B]/18" />
              <div className="h-[2.5px] w-[85%] rounded-full bg-[#006948]/30" />
              <div className="h-[2.5px] w-[66%] rounded-full bg-[#1E293B]/16" />
              <div className="h-[2.5px] w-[80%] rounded-full bg-[#1E293B]/16" />
            </div>
          </div>
          <div
            className="absolute inset-0 rounded-l-xl bg-[#F6EFE1] border border-[#D97706]/20 p-3.5"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="space-y-1.5 mt-4">
              <div className="h-[2.5px] w-[80%] rounded-full bg-[#78350F]/18" />
              <div className="h-[2.5px] w-[68%] rounded-full bg-[#78350F]/15" />
              <div className="h-[2.5px] w-[75%] rounded-full bg-[#78350F]/15" />
            </div>
          </div>
        </motion.div>

        {/* Flipping Page Leaf 2 */}
        <motion.div
          style={{
            rotateY: page2RotateY,
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d',
          }}
          className="absolute inset-[1.5px] left-0 rounded-r-xl rounded-l-[3px] will-change-transform"
        >
          <div
            className="absolute inset-0 rounded-r-xl bg-[#FFFDF7] border border-[#D97706]/22 p-3.5 pl-5"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/[0.08] to-transparent" />
            <div className="text-[8px] font-semibold uppercase tracking-widest text-[#B45309]/80">
              Ch. 05 · Highlight
            </div>
            <div className="mt-2 h-8 rounded-lg bg-[#FCE7F3]/80 border border-[#F472B6]/25 flex items-center justify-center">
              <div className="h-[2.5px] w-[65%] rounded-full bg-[#BE185D]/40" />
            </div>
            <div className="space-y-1.5 mt-2.5">
              <div className="h-[2.5px] w-[84%] rounded-full bg-[#1E293B]/20" />
              <div className="h-[2.5px] w-[72%] rounded-full bg-[#1E293B]/16" />
              <div className="h-[2.5px] w-[78%] rounded-full bg-[#1E293B]/16" />
            </div>
          </div>
          <div
            className="absolute inset-0 rounded-l-xl bg-[#F8F1E4] border border-[#D97706]/20 p-3.5"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="space-y-1.5 mt-3">
              <div className="h-[2.5px] w-[82%] rounded-full bg-[#78350F]/18" />
              <div className="h-[2.5px] w-[60%] rounded-full bg-[#78350F]/15" />
            </div>
          </div>
        </motion.div>

        {/* Flipping Page Leaf 1 */}
        <motion.div
          style={{
            rotateY: page1RotateY,
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d',
          }}
          className="absolute inset-[1px] left-0 rounded-r-xl rounded-l-[3px] will-change-transform"
        >
          <div
            className="absolute inset-0 rounded-r-xl bg-[#FFFEFA] border border-[#D97706]/24 p-3.5 pl-5"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/[0.09] to-transparent" />
            <div className="text-[8px] font-semibold uppercase tracking-widest text-[#006948]">
              Ch. 04 · Focus
            </div>
            <div className="space-y-1.5 mt-2">
              <div className="h-[2.5px] w-[88%] rounded-full bg-[#1E293B]/22" />
              <div className="h-[2.5px] w-[80%] rounded-full bg-[#1E293B]/18" />
              <div className="h-[2.5px] w-[92%] rounded-full bg-[#D97706]/32" />
              <div className="h-[2.5px] w-[70%] rounded-full bg-[#1E293B]/16" />
              <div className="h-[2.5px] w-[82%] rounded-full bg-[#1E293B]/16" />
            </div>
          </div>
          <div
            className="absolute inset-0 rounded-l-xl bg-[#FAF4E8] border border-[#D97706]/22 p-3.5"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="text-[8px] text-[#B45309]/70 font-medium">FocusX Reader</div>
            <div className="space-y-1.5 mt-2.5">
              <div className="h-[2.5px] w-[76%] rounded-full bg-[#78350F]/18" />
              <div className="h-[2.5px] w-[62%] rounded-full bg-[#78350F]/14" />
            </div>
          </div>
        </motion.div>

        {/* Front Hardcover (opens first as scroll enters) */}
        <motion.div
          style={{
            rotateY: coverRotateY,
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d',
          }}
          className="absolute inset-0 rounded-r-2xl rounded-l-[4px] will-change-transform"
        >
          {/* Outer Hardcover Face */}
          <div
            className="absolute inset-0 rounded-r-2xl rounded-l-[4px] bg-gradient-to-br from-[#006948] via-[#04543B] to-[#023827] border border-[#6EE7B7]/30 shadow-[0_14px_30px_-10px_rgba(0,105,72,0.5)] p-3.5 pl-5 flex flex-col justify-between overflow-hidden"
            style={{ backfaceVisibility: 'hidden' }}
          >
            {/* Spine crease highlight */}
            <div className="absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/30 via-white/15 to-transparent" />
            <div className="flex items-center justify-between">
              <span className="w-5 h-1 rounded-full bg-[#FDE68A]/75" />
              <span className="text-[7px] fx-lemon text-[#A7F3D0]/85 tracking-widest">FX</span>
            </div>
            <div>
              <div className="fx-luxury-heading text-[15px] font-semibold text-[#FFFBEB] leading-tight">
                Deep Work
              </div>
              <div className="text-[8.5px] text-[#A7F3D0]/80 mt-0.5">FocusX Edition</div>
            </div>
            <div className="h-[1px] w-full bg-[#FDE68A]/30" />
          </div>

          {/* Inner Hardcover Endpaper */}
          <div
            className="absolute inset-0 rounded-l-2xl rounded-r-[4px] bg-gradient-to-br from-[#F4EBD9] to-[#E9DCC3] border border-[#B45309]/25 p-3.5 flex flex-col justify-between"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <div className="text-[8px] font-medium uppercase tracking-widest text-[#92400E]/70">
              Ex Libris
            </div>
            <div className="fx-luxury-heading italic text-xs text-[#78350F]/85">
              FocusX Library
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

/* ============================================================================
 * SCROLL-DRIVEN FOREGROUND LAYER 2:
 * LIVE TICKING & COMPLETING TO-DO LIST AS USER SCROLLS
 * ============================================================================ */
const ScrollTodoRow: React.FC<{
  label: string;
  time: string;
  progress: MotionValue<number>;
  start: number;
  end: number;
}> = ({ label, time, progress, start, end }) => {
  const fillOpacity = useTransform(progress, [start, start + 0.05], [0, 1]);
  const checkPath = useTransform(progress, [start + 0.02, end], [0, 1]);
  const strikeScale = useTransform(progress, [start + 0.04, end], [0, 1]);
  const rowOpacity = useTransform(progress, [start + 0.05, end], [1, 0.56]);
  const dustX = useTransform(progress, [start + 0.04, end + 0.04], [0, 18]);
  const dustOpacity = useTransform(progress, [start + 0.03, start + 0.08, end + 0.05], [0, 0.9, 0]);

  return (
    <motion.div
      style={{ opacity: rowOpacity }}
      className="relative flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-white/95 border border-[#006948]/10"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative w-4 h-4 rounded-[5px] border border-[#006948]/40 bg-white shrink-0 overflow-hidden flex items-center justify-center">
          <motion.div
            style={{ opacity: fillOpacity }}
            className="absolute inset-0 bg-[#006948]"
          />
          <svg viewBox="0 0 14 14" className="relative z-10 w-3 h-3 text-white" fill="none">
            <motion.path
              d="M3 7.2L5.8 10L11 4.4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ pathLength: checkPath }}
            />
          </svg>
        </div>
        <div className="relative min-w-0">
          <span className="block text-[10.5px] font-medium text-[#141218] truncate">{label}</span>
          <motion.span
            style={{ scaleX: strikeScale, transformOrigin: 'left' }}
            className="absolute left-0 right-0 top-1/2 h-[1.3px] bg-[#006948]/75 rounded-full"
          />
        </div>
      </div>
      <span className="text-[9px] fx-lemon text-[#6B7280] tabular-nums shrink-0">{time}</span>

      {/* Fine monochrome completion dust puff */}
      <motion.div
        style={{ x: dustX, opacity: dustOpacity }}
        className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1"
      >
        <span className="w-1 h-1 rounded-full bg-[#006948]/75" />
        <span className="w-0.5 h-0.5 rounded-full bg-[#006948]/55 -translate-y-1" />
        <span className="w-1 h-1 rounded-full bg-[#006948]/45 translate-y-1" />
      </motion.div>
    </motion.div>
  );
};

const ScrollTodoLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const enterX = useTransform(progress, [0.04, 0.28, 0.88, 1], [-120, 0, 6, -22]);
  const enterY = useTransform(progress, [0.04, 0.88], [26, -18]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const tilt = useTransform(progress, [0.04, 0.5, 0.9], [-5, -1, 1.8]);
  const progressBarScale = useTransform(progress, [0.22, 0.78], [0.08, 1]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity, rotate: tilt }}
      className="pointer-events-none select-none absolute -bottom-16 sm:-bottom-16 -left-1 sm:-left-6 lg:-left-9 z-30 w-[194px] sm:w-[214px] rounded-2xl bg-white/92 backdrop-blur-md border border-[#006948]/20 shadow-[0_20px_40px_-14px_rgba(0,105,72,0.28)] p-3 space-y-1.5 will-change-transform"
    >
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[9.5px] font-semibold text-[#006948]">Scroll Checklist</span>
        <span className="text-[8.5px] fx-lemon text-[#6B7280] tabular-nums">Auto-Tick</span>
      </div>
      <div className="h-1 rounded-full bg-[#006948]/12 overflow-hidden">
        <motion.div
          style={{ scaleX: progressBarScale, transformOrigin: 'left' }}
          className="h-full w-full rounded-full bg-gradient-to-r from-[#006948] to-[#34D399]"
        />
      </div>
      <div className="space-y-1">
        <ScrollTodoRow label="Lecture slides" time="09:00" progress={progress} start={0.22} end={0.34} />
        <ScrollTodoRow label="Calculus set #4" time="10:30" progress={progress} start={0.36} end={0.48} />
        <ScrollTodoRow label="Ch. 5 summary" time="01:15" progress={progress} start={0.5} end={0.62} />
      </div>
    </motion.div>
  );
};

/* ============================================================================
 * SCROLL-DRIVEN FOREGROUND LAYER 3:
 * COMPACT GRAPHICAL ANALYTICAL ANIMATION LAYER (PERCHED CLEANLY AT TOP-RIGHT RIM)
 * ============================================================================ */
const ScrollAnalyticsLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const enterX = useTransform(progress, [0.04, 0.26, 0.88, 1], [140, 0, -6, 26]);
  const enterY = useTransform(progress, [0.04, 0.88], [22, -20]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const tilt = useTransform(progress, [0.04, 0.5, 0.9], [5, 1.2, -1.6]);

  const splineLength = useTransform(progress, [0.18, 0.72], [0.04, 1]);
  const areaScaleX = useTransform(progress, [0.18, 0.72], [0.04, 1]);
  const donutOffset = useTransform(progress, [0.2, 0.75], [107, 10]);

  const bar0 = useTransform(progress, [0.2, 0.44], [0.15, 0.45]);
  const bar1 = useTransform(progress, [0.24, 0.5], [0.15, 0.72]);
  const bar2 = useTransform(progress, [0.28, 0.56], [0.15, 0.58]);
  const bar3 = useTransform(progress, [0.32, 0.62], [0.15, 0.95]);
  const bar4 = useTransform(progress, [0.36, 0.68], [0.15, 0.82]);
  const bar5 = useTransform(progress, [0.4, 0.74], [0.15, 1]);
  const barScales = [bar0, bar1, bar2, bar3, bar4, bar5];

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity, rotate: tilt }}
      className="pointer-events-none select-none absolute -top-20 sm:-top-20 -right-1 sm:-right-6 lg:-right-9 z-30 w-[194px] sm:w-[214px] rounded-2xl bg-white/92 backdrop-blur-md border border-[#4F46E5]/20 shadow-[0_20px_42px_-14px_rgba(79,70,229,0.28)] p-3 space-y-2 will-change-transform"
    >
      {/* Top row: Header + Scroll-Sweeping Donut Gauge */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[9px] font-semibold text-[#4F46E5]">Focus Velocity</div>
          <div className="fx-lemon text-[11px] text-[#141218] tabular-nums">+28.4% Peak</div>
        </div>
        <div className="relative w-8 h-8 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90">
            <circle cx="21" cy="21" r="17" stroke="#E0E7FF" strokeWidth="4.5" fill="none" />
            <motion.circle
              cx="21"
              cy="21"
              r="17"
              stroke="#006948"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={107}
              style={{ strokeDashoffset: donutOffset }}
            />
          </svg>
          <span className="absolute text-[7.5px] fx-lemon text-[#006948] tabular-nums">92%</span>
        </div>
      </div>

      {/* Live Scroll-Drawn Analytical Spline Graph */}
      <div className="relative h-10 rounded-xl bg-[#F8FAFF] border border-[#4F46E5]/10 px-1.5 py-1 overflow-hidden">
        <svg viewBox="0 0 200 54" className="w-full h-full overflow-visible" fill="none">
          <defs>
            <linearGradient id="fx-ana-area" x1="0" y1="0" x2="0" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
            </linearGradient>
          </defs>
          <motion.path
            d="M4 44 C 32 42, 46 28, 72 30 C 98 32, 114 14, 142 18 C 166 21, 180 7, 196 5 L 196 52 L 4 52 Z"
            fill="url(#fx-ana-area)"
            style={{ scaleX: areaScaleX, transformOrigin: 'left' }}
          />
          <motion.path
            d="M4 44 C 32 42, 46 28, 72 30 C 98 32, 114 14, 142 18 C 166 21, 180 7, 196 5"
            stroke="#4F46E5"
            strokeWidth="2.6"
            strokeLinecap="round"
            style={{ pathLength: splineLength }}
          />
          <circle cx="196" cy="5" r="3" fill="#006948" />
        </svg>
      </div>

      {/* Scroll-Rising Mini Histogram Bars */}
      <div className="grid grid-cols-6 gap-1 items-end h-6">
        {barScales.map((scaleY, idx) => (
          <div key={idx} className="h-full flex items-end">
            <motion.div
              style={{ scaleY, transformOrigin: 'bottom' }}
              className={`w-full h-full rounded-sm ${
                idx === 5
                  ? 'bg-gradient-to-t from-[#006948] to-[#34D399]'
                  : 'bg-gradient-to-t from-[#6366F1] to-[#A5B4FC]'
              }`}
            />
          </div>
        ))}
      </div>
    </motion.div>
  );
};

/* ============================================================================
 * SCROLL-DRIVEN FOREGROUND LAYERS FOR REMAINING SECTIONS
 * (Varied compact dimensions positioned cleanly along outer corners)
 * ============================================================================ */
const ScrollFocusLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const enterX = useTransform(progress, [0.04, 0.26, 0.9], [140, 0, -10]);
  const enterY = useTransform(progress, [0.04, 0.9], [28, -24]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const sweepOffset = useTransform(progress, [0.16, 0.78], [176, 18]);
  const handRotate = useTransform(progress, [0.16, 0.82], [0, 300]);
  const waveScale = useTransform(progress, [0.15, 0.55, 0.9], [0.75, 1.08, 0.9]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity }}
      className="pointer-events-none select-none absolute -top-16 sm:-top-16 -right-1 sm:-right-6 lg:-right-8 z-30 w-[152px] sm:w-[172px] rounded-2xl bg-white/92 backdrop-blur-md border border-[#E11D6C]/22 shadow-[0_20px_40px_-14px_rgba(225,29,108,0.28)] p-3 flex items-center gap-3 will-change-transform"
    >
      <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90">
          <circle cx="34" cy="34" r="28" stroke="#FCE7F3" strokeWidth="5.5" fill="none" />
          <motion.circle
            cx="34"
            cy="34"
            r="28"
            stroke="#E11D6C"
            strokeWidth="5.5"
            strokeLinecap="round"
            fill="none"
            strokeDasharray={176}
            style={{ strokeDashoffset: sweepOffset }}
          />
        </svg>
        <motion.div
          style={{ rotate: handRotate }}
          className="absolute w-0.5 h-4 bg-[#006948] rounded-full origin-bottom -translate-y-2"
        />
        <span className="absolute w-1.5 h-1.5 rounded-full bg-[#141218]" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="text-[9px] font-semibold text-[#E11D6C] uppercase tracking-wider">Deep Flow</div>
        <div className="text-xs fx-lemon text-[#141218] tabular-nums">25:00</div>
        <motion.div style={{ scaleY: waveScale, transformOrigin: 'bottom' }} className="flex items-end gap-1 h-4 pt-0.5">
          {[0, 120, 240, 80, 200].map((d, idx) => (
            <span
              key={idx}
              className="w-1 h-full rounded-full bg-gradient-to-t from-[#E11D6C] to-[#F9A8D4] fx-eq-bar"
              style={{ animationDelay: `${d}ms` }}
            />
          ))}
        </motion.div>
      </div>
    </motion.div>
  );
};

const NOTE_TYPING_LINES = [
  '• Active recall boosts retention 2.4x',
  '• Key formulas tagged for exam review',
  '• Export directly to Handwriting Studio',
];

const ScrollNotesLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const reduced = prefersReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(reduced ? 999 : 0);
  const startedRef = useRef(reduced);

  const enterX = useTransform(progress, [0.04, 0.26, 0.9], [140, 0, -10]);
  const enterY = useTransform(progress, [0.04, 0.9], [28, -22]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const fanLeft = useTransform(progress, [0.18, 0.72], [-2, -9]);
  const fanRight = useTransform(progress, [0.18, 0.72], [2, 8]);

  const fullText = NOTE_TYPING_LINES.join('\n');

  useEffect(() => {
    if (reduced) return;
    const el = containerRef.current;
    if (!el) return;

    let timerId: number | undefined;

    const runLoop = (charIdx: number) => {
      setVisibleCount(charIdx);
      if (charIdx < fullText.length) {
        const ch = fullText[charIdx];
        const delay = ch === '\n' ? 280 : 34;
        timerId = window.setTimeout(() => runLoop(charIdx + 1), delay);
      } else {
        timerId = window.setTimeout(() => runLoop(0), 2200);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !startedRef.current) {
          startedRef.current = true;
          observer.disconnect();
          timerId = window.setTimeout(() => runLoop(1), 220);
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (timerId) window.clearTimeout(timerId);
    };
  }, [fullText, reduced]);

  const currentSlice = fullText.slice(0, visibleCount);
  const renderedLines = currentSlice.split('\n');

  return (
    <motion.div
      ref={containerRef}
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity }}
      className="pointer-events-none select-none absolute -top-20 sm:-top-20 -right-1 sm:-right-6 lg:-right-10 z-30 w-[216px] sm:w-[244px] h-[112px] sm:h-[118px] will-change-transform"
    >
      <motion.div
        style={{ rotate: fanLeft, transformOrigin: 'bottom center' }}
        className="absolute inset-1 rounded-2xl bg-gradient-to-br from-[#EDE9FE] to-[#FCE7F3] border border-[#7C3AED]/25 shadow-sm"
      />
      <motion.div
        style={{ rotate: fanRight, transformOrigin: 'bottom center' }}
        className="absolute inset-1 rounded-2xl bg-gradient-to-br from-[#ECFDF5] to-[#E0F2FE] border border-[#006948]/22 shadow-sm"
      />
      <div className="absolute inset-1 rounded-2xl bg-white/96 backdrop-blur-md border border-[#7C3AED]/24 shadow-[0_18px_36px_-12px_rgba(124,58,237,0.28)] p-3 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#7C3AED]/10 pb-1.5">
          <span className="text-[9.5px] font-semibold text-[#7C3AED] tracking-wide">Live Note Typing</span>
          <span className="inline-flex items-center gap-1 text-[8px] font-medium text-[#006948]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#006948] animate-pulse" />
            Synced
          </span>
        </div>
        <div className="space-y-1 pt-1 min-h-[58px] text-[10px] leading-[1.35] text-[#2D2436] font-medium">
          {renderedLines.map((line, idx) => (
            <div key={idx} className="truncate">
              <span>{line}</span>
              {idx === renderedLines.length - 1 && (
                <span className="inline-block w-[2px] h-[10px] ml-0.5 align-[-1.5px] rounded-full bg-[#7C3AED] fx-typing-caret" />
              )}
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

const ScrollHandwritingLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const enterX = useTransform(progress, [0.04, 0.26, 0.9], [-145, 0, 10]);
  const enterY = useTransform(progress, [0.04, 0.9], [28, -24]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const inkPath = useTransform(progress, [0.2, 0.78], [0.04, 1]);
  const nibX = useTransform(progress, [0.2, 0.78], [8, 162]);
  const nibY = useTransform(progress, [0.2, 0.4, 0.6, 0.78], [4, -7, 6, -4]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity }}
      className="pointer-events-none select-none absolute -bottom-14 -left-1 sm:-left-6 lg:-left-9 z-30 w-[204px] sm:w-[228px] rounded-2xl paper-ruled border border-[#4338CA]/24 shadow-[0_20px_40px_-14px_rgba(67,56,202,0.28)] p-3 overflow-visible will-change-transform"
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[9.5px] font-semibold text-[#4338CA]">Live Ink Stroke</span>
        <span className="text-[8.5px] font-medium text-[#DB2777]">Royal Blue</span>
      </div>
      <div className="relative h-12">
        <svg viewBox="0 0 185 48" className="w-full h-full overflow-visible" fill="none">
          <motion.path
            d="M8 32 C 22 8, 38 8, 36 30 C 35 42, 54 16, 70 28 C 86 40, 104 12, 124 28 C 142 40, 160 12, 178 24"
            stroke="#4338CA"
            strokeWidth="2.8"
            strokeLinecap="round"
            style={{ pathLength: inkPath }}
          />
        </svg>
        <motion.div
          style={{ x: nibX, y: nibY }}
          className="absolute -top-2 left-0 w-7 h-7 flex items-center justify-center will-change-transform"
        >
          <svg viewBox="0 0 28 28" className="w-6 h-6 text-[#1E1B4B] drop-shadow-xs" fill="none">
            <path d="M5 23L9 13L19 3L25 9L15 19L5 23Z" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
            <path d="M16 6L22 12" stroke="#EC4899" strokeWidth="2.2" />
            <circle cx="12.5" cy="15.5" r="1.6" fill="#4338CA" />
          </svg>
        </motion.div>
      </div>
    </motion.div>
  );
};

/* ============================================================================
 * COMPACT MATH BLITZ FOREGROUND LAYER (Scroll-Solving Equation Challenge)
 * Perched cleanly above the top-right edge so the back Math card stays clear
 * ============================================================================ */
const ScrollGamesLayer: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const enterX = useTransform(progress, [0.04, 0.26, 0.9], [135, 0, -8]);
  const enterY = useTransform(progress, [0.04, 0.9], [20, -18]);
  const enterOpacity = useTransform(progress, [0.03, 0.16, 0.9, 1], [0, 1, 1, 0.3]);
  const tilt = useTransform(progress, [0.05, 0.5, 0.92], [4.5, 1, -1.5]);
  const answerScale = useTransform(progress, [0.26, 0.5, 0.72], [0.9, 1.15, 1.03]);
  const checkOpacity = useTransform(progress, [0.34, 0.52], [0, 1]);
  const speedBar = useTransform(progress, [0.18, 0.8], [0.2, 0.96]);

  return (
    <motion.div
      aria-hidden="true"
      style={{ x: enterX, y: enterY, opacity: enterOpacity, rotate: tilt }}
      className="pointer-events-none select-none absolute -top-16 sm:-top-[76px] -right-1 sm:-right-5 lg:-right-8 z-30 w-[174px] sm:w-[196px] rounded-2xl bg-gradient-to-br from-white/96 via-[#F0FDFA]/96 to-[#EEF2FF]/96 backdrop-blur-md border border-[#0F766E]/26 shadow-[0_18px_38px_-14px_rgba(15,118,110,0.28)] p-2.5 space-y-2 will-change-transform"
    >
      {/* Header: Math Sprint + Bonus Points */}
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[9px] font-semibold uppercase tracking-wider text-[#0F766E]">
          Math Blitz
        </span>
        <span className="text-[8.5px] fx-lemon text-[#006948] bg-[#ECFDF5] border border-[#10B981]/25 px-1.5 py-0.5 rounded-md tabular-nums">
          +250 PTS
        </span>
      </div>

      {/* Equation Prompt */}
      <div className="rounded-xl bg-white/92 border border-[#0F766E]/15 px-2.5 py-1.5 text-center">
        <div className="text-[8px] font-medium text-[#6B7280] uppercase tracking-wider">
          Solve Fast
        </div>
        <div className="fx-lemon text-sm font-bold text-[#141218] tabular-nums mt-0.5">
          √144 + 7² = ?
        </div>
      </div>

      {/* 3 Answer Choices (61 pops & locks in with checkmark on scroll) */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="h-6 rounded-lg bg-[#F1F5F9] border border-black/[0.06] flex items-center justify-center text-[10px] fx-lemon text-[#64748B] tabular-nums">
          58
        </div>
        <motion.div
          style={{ scale: answerScale }}
          className="h-6 rounded-lg bg-gradient-to-r from-[#006948] to-[#14B8A6] text-white shadow-xs flex items-center justify-center gap-0.5 text-[10px] fx-lemon tabular-nums"
        >
          <span>61</span>
          <motion.svg
            style={{ opacity: checkOpacity }}
            viewBox="0 0 12 12"
            className="w-2.5 h-2.5 text-white shrink-0"
            fill="none"
          >
            <path
              d="M2.5 6.3L4.9 8.6L9.5 3.6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </motion.svg>
        </motion.div>
        <div className="h-6 rounded-lg bg-[#F1F5F9] border border-black/[0.06] flex items-center justify-center text-[10px] fx-lemon text-[#64748B] tabular-nums">
          64
        </div>
      </div>

      {/* Solve Speed Bar */}
      <div className="h-1 rounded-full bg-[#0F766E]/12 overflow-hidden">
        <motion.div
          style={{ scaleX: speedBar, transformOrigin: 'left' }}
          className="h-full w-full rounded-full bg-gradient-to-r from-[#006948] via-[#14B8A6] to-[#6366F1]"
        />
      </div>
    </motion.div>
  );
};

/**
 * Dispatcher for topic-matched interactive scroll-driven FOREGROUND layer
 */
export const SectionForegroundAccents: React.FC<{
  featureId: LandingFeatureId;
  progress: MotionValue<number>;
}> = ({ featureId, progress }) => {
  switch (featureId) {
    case 'reading':
      return <ScrollBookCornerLayer progress={progress} />;
    case 'tasks':
      return <ScrollTodoLayer progress={progress} />;
    case 'analytics':
      return <ScrollAnalyticsLayer progress={progress} />;
    case 'focus':
      return <ScrollFocusLayer progress={progress} />;
    case 'notes':
      return <ScrollNotesLayer progress={progress} />;
    case 'handwriting':
      return <ScrollHandwritingLayer progress={progress} />;
    case 'games':
      return <ScrollGamesLayer progress={progress} />;
  }
};

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionValue, useScroll, useSpring, useTransform } from 'motion/react';
import { ArrowDown, ArrowRight, Menu, RotateCcw, X } from 'lucide-react';
import { SectionId } from '../types';
import { FLOW_EASE, HoverRollText, SOFT_SPRING } from './MotionPrimitives';
import { prefersReducedMotion } from '../utils/gsapMotion';
import { lenisScrollTo, refreshLenis } from '../utils/lenisScroll';
import { LandingParticleCanvas, ParticleShapeId } from './LandingParticleCanvas';
import { CuteFeatureLogo } from './LandingFeatureLogos';
import {
  LandingFeatureId,
  ScrollTypewriterText,
  SectionBackgroundLayer,
  SectionForegroundAccents,
} from './LandingSectionLayers';
import { NoteAccessRequest } from '../utils/socialService';
import { NotificationCenter } from './NotificationCenter';

interface LandingPageProps {
  onEnterWorkspace: (targetSection?: SectionId) => void;
  studentName?: string;
  user?: {
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
  } | null;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onOpenProfileSection?: () => void;
  incomingRequests?: NoteAccessRequest[];
  outgoingRequests?: NoteAccessRequest[];
  onRespondAccessRequest?: (
    request: NoteAccessRequest,
    decision: 'approved' | 'declined'
  ) => Promise<void>;
  onMarkNotificationsRead?: () => void;
  onOpenApprovedUpload?: (uploadId: string) => void;
}

interface LandingFeatureItem {
  id: LandingFeatureId;
  number: string;
  name: string;
  meta: string[];
  headline: string;
  description: string;
  ctaLabel: string;
  accentHex: string;
  softTint: string;
  cardBorder: string;
}

const TYPED_DESCRIPTION =
  'A calm, all-in-one study workspace for deep focus, smart reading, handwritten notes, and daily clarity.';

const BRAND_LETTERS = ['F', 'o', 'c', 'u', 's', 'X'];

const LANDING_FEATURES: LandingFeatureItem[] = [
  {
    id: 'focus',
    number: '01',
    name: 'Focus Mode',
    meta: ['Pomodoro Timer', 'Ambient Soundscapes', 'Session Logs'],
    headline: 'Timed deep-work blocks with calming acoustic ambience.',
    description:
      'Run crisp Pomodoro or custom intervals paired with built-in rain, brown noise, and 40Hz focus hum so distractions stay out of sight while every completed block logs itself automatically.',
    ctaLabel: 'Open Focus Mode',
    accentHex: '#E11D6C',
    softTint: 'from-[#FFD6EA]/90 via-[#FFF0F7]/92 to-[#FFE3CC]/90',
    cardBorder: 'border-[#F472B6]/32',
  },
  {
    id: 'tasks',
    number: '02',
    name: 'Task Manager',
    meta: ['Analog Clock Picker', 'Dust-Dissolve Complete', 'Grouped Progress'],
    headline: 'Schedule tasks by clock face and dissolve finished work into dust.',
    description:
      'Pick exact study times on an interactive analog clock, separate remaining assignments from finished wins, and enjoy a fine-grain dust disintegration animation every time you check a task off.',
    ctaLabel: 'Open Task Manager',
    accentHex: '#006948',
    softTint: 'from-[#C8F7E2]/90 via-[#ECFDF5]/92 to-[#CFF4FC]/90',
    cardBorder: 'border-[#10B981]/32',
  },
  {
    id: 'reading',
    number: '03',
    name: 'Reading Studio',
    meta: ['3D Page Turns', 'Silk Bookmarks', 'Resizable Stickers'],
    headline: 'Upload books and read with tactile pages, highlights, and stickers.',
    description:
      'Drop in PDF, TXT, or Markdown books to read inside a serene 3D spread complete with silk ribbon bookmarks, drag-and-resize study stickers, and clean reading streak tracking.',
    ctaLabel: 'Open Reading Studio',
    accentHex: '#B45309',
    softTint: 'from-[#FDE68A]/85 via-[#FFF7ED]/92 to-[#FED7AA]/88',
    cardBorder: 'border-[#F59E0B]/34',
  },
  {
    id: 'analytics',
    number: '04',
    name: 'Study Analytics',
    meta: ['Weekly Cadence', 'Subject Breakdown', 'Streak Calendar'],
    headline: 'See where every focused hour goes without cluttered telemetry.',
    description:
      'Review clean weekly bar rhythms, subject time distribution, and your monthly study streak calendar so you can spot your sharpest study hours and stay consistent through exams.',
    ctaLabel: 'Open Study Analytics',
    accentHex: '#4F46E5',
    softTint: 'from-[#D7DFFF]/90 via-[#EEF2FF]/92 to-[#CCE8FF]/90',
    cardBorder: 'border-[#6366F1]/32',
  },
  {
    id: 'notes',
    number: '05',
    name: 'Notes Explorer',
    meta: ['Shareable Links', 'Instant Filter', 'One-Click Handwriting'],
    headline: 'Organize structured study notes and share them with a single link.',
    description:
      'Browse, filter, upvote, and bookmark clean lecture summaries across subjects, then send any note directly into the Handwriting Studio or copy a shareable link for classmates.',
    ctaLabel: 'Open Notes Explorer',
    accentHex: '#7C3AED',
    softTint: 'from-[#E5DBFF]/90 via-[#F5F3FF]/92 to-[#FFDDF4]/88',
    cardBorder: 'border-[#8B5CF6]/32',
  },
  {
    id: 'handwriting',
    number: '06',
    name: 'Text to Handwriting',
    meta: ['8 Natural Scripts', '7 Paper Styles', 'PDF Export'],
    headline: 'Turn typed study outlines into realistic handwritten sheets.',
    description:
      'Choose from eight expressive pen scripts, ink tones, and ruled, grid, Cornell, or parchment paper backgrounds—add freestyle sketches and print or export crisp sheets in seconds.',
    ctaLabel: 'Open Handwriting Studio',
    accentHex: '#DB2777',
    softTint: 'from-[#FFD9EE]/90 via-[#FDF2F8]/92 to-[#DCE4FF]/90',
    cardBorder: 'border-[#EC4899]/32',
  },
  {
    id: 'games',
    number: '07',
    name: 'Mind & Logic Games',
    meta: ['Math Sprint', 'Memory Matrix', 'Quick Mental Reset'],
    headline: 'Short cognitive warm-ups designed for study breaks.',
    description:
      'Refresh your attention between heavy study blocks with quick mental math sprints, memory sequences, and spatial challenges that track your high scores without pulling you down a rabbit hole.',
    ctaLabel: 'Open Mind Games',
    accentHex: '#0F766E',
    softTint: 'from-[#B8F6EC]/90 via-[#E0F7FA]/92 to-[#E9DDFF]/90',
    cardBorder: 'border-[#14B8A6]/34',
  },
];

/**
 * Scroll-reactive interactive preview card per feature (responds continuously as user scrolls)
 */
const FeatureMotionPreview: React.FC<{
  featureId: LandingFeatureId;
  scrollProgress: MotionValue<number>;
}> = ({ featureId, scrollProgress }) => {
  const ringOffset = useTransform(scrollProgress, [0.12, 0.72], [220, 52]);
  const bookRotate = useTransform(scrollProgress, [0.1, 0.85], [-10, 8]);
  const readBarScale = useTransform(scrollProgress, [0.15, 0.75], [0.18, 0.78]);
  // One-by-one 3D note card flips driven continuously by scrolling
  const noteCard1FlipX = useTransform(scrollProgress, [0.22, 0.44], [0, -118]);
  const noteCard1Y = useTransform(scrollProgress, [0.22, 0.44], [0, -28]);
  const noteCard1Opacity = useTransform(scrollProgress, [0.36, 0.46], [1, 0]);

  const noteCard2FlipX = useTransform(scrollProgress, [0.46, 0.68], [0, -118]);
  const noteCard2Y = useTransform(scrollProgress, [0.22, 0.44, 0.68], [10, 0, -28]);
  const noteCard2Scale = useTransform(scrollProgress, [0.22, 0.44], [0.95, 1]);
  const noteCard2Opacity = useTransform(scrollProgress, [0.6, 0.7], [1, 0]);

  const noteCard3Y = useTransform(scrollProgress, [0.46, 0.68], [16, 0]);
  const noteCard3Scale = useTransform(scrollProgress, [0.46, 0.68], [0.91, 1]);

  const inkPath = useTransform(scrollProgress, [0.16, 0.72], [0.05, 1]);
  const barWave = useTransform(scrollProgress, [0.12, 0.7], [0.22, 1]);

  switch (featureId) {
    case 'focus':
      return (
        <div className="flex items-center justify-between gap-6">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r="42" stroke="#FCE7F3" strokeWidth="7" fill="none" />
              <motion.circle
                cx="50"
                cy="50"
                r="42"
                stroke="#E11D6C"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={264}
                style={{ strokeDashoffset: ringOffset }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="fx-lemon text-lg text-[#141218] tabular-nums">25:00</span>
              <span className="text-[11px] text-[#716472]">Deep Block</span>
            </div>
          </div>
          <div className="flex-1 space-y-3 min-w-0">
            <div className="text-xs font-medium text-[#716472]">Ambient Soundscape</div>
            <div className="text-sm font-semibold text-[#141218]">Library Rain · 40Hz Hum</div>
            <div className="flex items-end gap-1.5 h-7 pt-1" aria-hidden="true">
              {[0, 140, 280, 90, 220, 340, 160].map((delay, i) => (
                <span
                  key={i}
                  className="w-1.5 h-full rounded-full bg-gradient-to-t from-[#006948] to-[#F472B6] fx-eq-bar"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        </div>
      );

    case 'tasks':
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[#6B7280] pb-1 border-b border-black/[0.06]">
            <span>Today&apos;s Schedule</span>
            <span className="fx-lemon text-[#006948] tabular-nums">09:30 AM</span>
          </div>
          {[
            { title: 'Organic Chemistry lab notes', time: '09:30 AM', done: false },
            { title: 'Calculus II problem set #4', time: '11:15 AM', done: true },
            { title: 'Cognitive Psych reading summary', time: '03:00 PM', done: false },
          ].map((row, idx) => (
            <motion.div
              key={row.title}
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: row.done ? 0.55 : 1, x: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.6, delay: idx * 0.1, ease: FLOW_EASE }}
              className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-white/95 border border-black/[0.06]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                    row.done
                      ? 'bg-[#006948] border-[#006948] text-white'
                      : 'border-[#CBD5E1] bg-white'
                  }`}
                >
                  {row.done && (
                    <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none" aria-hidden="true">
                      <path
                        d="M2.5 6.2L5 8.6L9.5 3.6"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
                <span
                  className={`text-xs font-medium truncate ${
                    row.done ? 'line-through text-[#8A7177]' : 'text-[#141218]'
                  }`}
                >
                  {row.title}
                </span>
              </div>
              <span className="text-[11px] fx-lemon text-[#6B7280] tabular-nums shrink-0">
                {row.time}
              </span>
            </motion.div>
          ))}
        </div>
      );

    case 'reading':
      return (
        <div className="flex items-center gap-5">
          <motion.div
            style={{ rotateY: bookRotate }}
            whileHover={{ scale: 1.04 }}
            transition={{ duration: 0.4, ease: FLOW_EASE }}
            className="relative w-24 h-32 rounded-r-xl rounded-l-sm bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]/35 border border-[#D97706]/25 shadow-sm shrink-0 p-3 flex flex-col justify-between will-change-transform"
          >
            <div className="absolute top-0 right-3 w-3 h-10 bg-[#E11D6C] ribbon-swallowtail shadow-xs" />
            <div className="w-6 h-1 rounded-full bg-[#92400E]/35" />
            <div>
              <div className="fx-luxury-heading text-sm font-semibold text-[#451A03] leading-tight">
                Deep Work
              </div>
              <div className="text-[10px] text-[#78350F] mt-0.5">Ch. 4 · 184 / 248p</div>
            </div>
          </motion.div>
          <div className="flex-1 space-y-2.5 min-w-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#141218]">Reading Progress</span>
              <span className="fx-lemon text-[#B45309] tabular-nums">74%</span>
            </div>
            <div className="h-2 rounded-full bg-[#FEF3C7] overflow-hidden">
              <motion.div
                style={{ scaleX: readBarScale, transformOrigin: 'left' }}
                className="h-full w-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#006948]"
              />
            </div>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              Silk bookmark saved at p. 184 · 2 stickers pinned
            </p>
          </div>
        </div>
      );

    case 'analytics': {
      const bars = [
        { day: 'M', pct: 0.46 },
        { day: 'T', pct: 0.68 },
        { day: 'W', pct: 0.54 },
        { day: 'T', pct: 0.94, today: true },
        { day: 'F', pct: 0.76 },
        { day: 'S', pct: 0.62 },
        { day: 'S', pct: 0.82 },
      ];
      return (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[#6B7280]">Weekly Focus Cadence</span>
            <span className="fx-lemon text-sm text-[#4F46E5] tabular-nums">24.6 hrs</span>
          </div>
          <motion.div
            style={{ scaleY: barWave, transformOrigin: 'bottom' }}
            className="grid grid-cols-7 gap-2 items-end h-24 pt-2 will-change-transform"
          >
            {bars.map((b, i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full h-full flex items-end">
                  <div
                    style={{ height: `${Math.round(b.pct * 100)}%` }}
                    className={`w-full rounded-lg ${
                      b.today
                        ? 'bg-gradient-to-t from-[#006948] to-[#34D399]'
                        : 'bg-gradient-to-t from-[#818CF8]/75 to-[#C7D2FE]'
                    }`}
                  />
                </div>
                <span className="text-[10px] fx-lemon text-[#6B7280]">{b.day}</span>
              </div>
            ))}
          </motion.div>
        </div>
      );
    }

    case 'notes':
      return (
        <div
          className="relative h-36 flex items-center justify-center"
          style={{ perspective: 1100 }}
        >
          {/* Card 3 (Bottom — rises smoothly into focus after Card 2 flips) */}
          <motion.div
            style={{ y: noteCard3Y, scale: noteCard3Scale }}
            className="absolute w-[90%] px-4 py-3.5 rounded-2xl bg-gradient-to-r from-white via-[#FAF5FF] to-[#ECFDF5] border border-[#006948]/20 shadow-sm z-[1] will-change-transform"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141218]">Organic Mechanisms</div>
              <span className="text-[10px] font-semibold text-[#006948]">03 / 03</span>
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Chemistry · 6 min read</div>
          </motion.div>

          {/* Card 2 (Middle — rises after Card 1 flips, then flips in 3D to reveal Card 3) */}
          <motion.div
            style={{
              rotateX: noteCard2FlipX,
              y: noteCard2Y,
              scale: noteCard2Scale,
              opacity: noteCard2Opacity,
              transformOrigin: 'top center',
              backfaceVisibility: 'hidden',
            }}
            className="absolute w-[90%] px-4 py-3.5 rounded-2xl bg-gradient-to-r from-white via-[#EEF2FF] to-[#F5F3FF] border border-[#6366F1]/22 shadow-md z-[2] will-change-transform"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141218]">Graph Algorithms</div>
              <span className="text-[10px] font-semibold text-[#4F46E5]">02 / 03</span>
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Computer Science · Shared</div>
          </motion.div>

          {/* Card 1 (Top — flips upward first in 3D as user scrolls) */}
          <motion.div
            style={{
              rotateX: noteCard1FlipX,
              y: noteCard1Y,
              opacity: noteCard1Opacity,
              transformOrigin: 'top center',
              backfaceVisibility: 'hidden',
            }}
            className="absolute w-[90%] px-4 py-3.5 rounded-2xl bg-gradient-to-r from-white via-[#FDF4FF] to-[#F5F3FF] border border-[#7C3AED]/26 shadow-md z-[3] will-change-transform"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141218]">Memory Consolidation</div>
              <span className="text-[10px] font-semibold text-[#7C3AED]">01 / 03</span>
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Psychology · Saved</div>
          </motion.div>
        </div>
      );

    case 'handwriting':
      return (
        <div className="rounded-xl paper-ruled border border-black/[0.08] p-4 space-y-2 overflow-hidden">
          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Caveat Script · Royal Ink</span>
            <span>Ruled Sheet</span>
          </div>
          <svg viewBox="0 0 320 68" className="w-full h-16" fill="none" aria-hidden="true">
            <motion.path
              d="M14 44 C26 16, 44 16, 42 42 C41 52, 58 26, 72 38 C82 46, 94 24, 108 38 C122 50, 140 20, 156 38 C170 52, 186 24, 204 38 C220 50, 238 22, 256 36 C272 48, 290 28, 306 34"
              stroke="#4338CA"
              strokeWidth="2.8"
              strokeLinecap="round"
              style={{ pathLength: inkPath }}
            />
          </svg>
          <div
            className="text-xl text-[#312E81] leading-none"
            style={{ fontFamily: 'var(--font-hand-caveat)' }}
          >
            FocusX Study Sheet — Chapter 04 Summary
          </div>
        </div>
      );

    case 'games': {
      const options = [
        { val: '95', correct: false },
        { val: '99', correct: true },
        { val: '103', correct: false },
      ];
      return (
        <div className="space-y-3.5 pt-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F766E]">Mental Math Sprint · Q08</span>
            <span className="fx-lemon text-[#006948] tabular-nums">Streak · 12 Solved</span>
          </div>

          <div className="rounded-2xl bg-white/92 border border-[#0F766E]/18 px-4 py-3.5 flex items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
                Quick Equation
              </div>
              <div className="fx-lemon text-xl sm:text-2xl text-[#141218] tabular-nums mt-0.5">
                (18 × 4) + 27 = ?
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] text-[#6B7280]">Best Score</div>
              <div className="fx-lemon text-xs text-[#0F766E] tabular-nums">1,420 pts</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {options.map((opt, idx) => (
              <motion.div
                key={opt.val}
                initial={{ scale: 0.92, opacity: 0.7 }}
                whileInView={{
                  scale: opt.correct ? [0.96, 1.05, 1] : 1,
                  opacity: 1,
                }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.65, delay: idx * 0.08, ease: FLOW_EASE }}
                className={`py-2 px-3 rounded-xl border text-center fx-lemon text-sm tabular-nums flex items-center justify-center gap-1.5 ${
                  opt.correct
                    ? 'bg-gradient-to-r from-[#006948] to-[#14B8A6] text-white border-[#006948]/40 shadow-sm'
                    : 'bg-white/90 text-[#475569] border-black/[0.07]'
                }`}
              >
                <span>{opt.val}</span>
                {opt.correct && (
                  <svg viewBox="0 0 12 12" className="w-3.5 h-3.5 text-white shrink-0" fill="none" aria-hidden="true">
                    <path
                      d="M2.5 6.2L5 8.6L9.5 3.6"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      );
    }
  }
};

/**
 * Multi-layered Parallax Feature Chapter with:
 *  - Background topic layer (slow scroll drift)
 *  - Midground copy with ONE-TIME scroll typing description + cute logo
 *  - Scroll-reactive preview panel with gentle horizontal & scale movement
 *  - Foreground topic accents (fast parallax floating layer)
 */
const LayeredFeatureSection: React.FC<{
  feature: LandingFeatureItem;
  index: number;
  registerRef: (id: string, el: HTMLElement | null) => void;
  onEnterFeature: (id: SectionId) => void;
}> = ({ feature, index, registerRef, onEnterFeature }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const isReversed = index % 2 === 1;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 92,
    damping: 26,
    mass: 0.52,
  });

  // Smooth opposing lateral & vertical section flow while scrolling
  const copyX = useTransform(smoothProgress, [0, 0.5, 1], isReversed ? [24, 0, -14] : [-24, 0, 14]);
  const cardX = useTransform(smoothProgress, [0, 0.5, 1], isReversed ? [-26, 0, 16] : [26, 0, -16]);
  const cardY = useTransform(smoothProgress, [0, 0.5, 1], [34, 0, -28]);
  const cardScale = useTransform(smoothProgress, [0, 0.48, 1], [0.95, 1, 0.98]);

  return (
    <article
      id={`landing-${feature.id}`}
      ref={(el) => {
        sectionRef.current = el;
        registerRef(feature.id, el);
      }}
      data-particle-shape={feature.id}
      className="relative py-24 sm:py-32 scroll-mt-20 overflow-visible"
    >
      {/* Layer A: Topic-specific Background Depth Layer */}
      <SectionBackgroundLayer featureId={feature.id} progress={smoothProgress} />

      {/* Layer B: Midground Content & Interactive Preview */}
      <div
        className={`relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center ${
          isReversed ? 'lg:[&>*:first-child]:order-2' : ''
        }`}
      >
        {/* Copy + Cute Character Logo + One-Time Scroll Typewriter */}
        <motion.div
          style={{ x: copyX }}
          className="lg:col-span-6 space-y-5 will-change-transform"
        >
          <div className="flex items-center gap-4">
            <motion.div
              initial={{ scale: 0.82, opacity: 0, rotate: -6 }}
              whileInView={{ scale: 1, opacity: 1, rotate: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.68, delay: 0.06, ease: FLOW_EASE }}
              className="shrink-0"
            >
              <CuteFeatureLogo
                featureId={feature.id}
                className="w-16 h-16 sm:w-[72px] sm:h-[72px]"
              />
            </motion.div>
            <div>
              <div className="flex items-baseline gap-2.5">
                <span
                  className="fx-lemon text-lg sm:text-xl font-bold tabular-nums"
                  style={{ color: feature.accentHex }}
                >
                  {feature.number}.
                </span>
                <span className="font-bold text-[#141218] text-xl sm:text-2xl tracking-[-0.02em]">
                  {feature.name}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6373] mt-1">
                {feature.meta.map((m, i) => (
                  <React.Fragment key={m}>
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <span>{m}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>

          <h3 className="fx-luxury-heading text-[40px] sm:text-[52px] lg:text-[62px] font-semibold text-[#141218] leading-[1.03] tracking-[-0.022em]">
            {feature.headline}
          </h3>

          {/* One-Time Scroll Typing Description */}
          <ScrollTypewriterText
            text={feature.description}
            className="text-[15px] sm:text-base text-[#4D4555] leading-[1.7] max-w-xl"
          />

          <div className="pt-1">
            <button
              type="button"
              onClick={() => onEnterFeature(feature.id)}
              className="group inline-flex items-center gap-2 text-sm font-semibold text-[#141218] hover:text-[#006948] transition-colors cursor-pointer"
            >
              <HoverRollText text={feature.ctaLabel} />
              <ArrowRight className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
            </button>
          </div>
        </motion.div>

        {/* Scroll-Reactive Preview Card + Layer C: Foreground Floating Accents (offset cleanly to outer corners) */}
        <motion.div
          style={{ x: cardX, y: cardY, scale: cardScale }}
          className="lg:col-span-6 relative pt-10 pb-10 sm:px-2 will-change-transform"
        >
          <SectionForegroundAccents featureId={feature.id} progress={smoothProgress} />
          <div
            className={`relative z-10 rounded-3xl bg-gradient-to-br ${feature.softTint} backdrop-blur-md border ${feature.cardBorder} p-6 sm:p-8 shadow-[0_24px_56px_-26px_rgba(20,18,24,0.18)]`}
          >
            <FeatureMotionPreview featureId={feature.id} scrollProgress={smoothProgress} />
          </div>
        </motion.div>
      </div>
    </article>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterWorkspace,
  studentName,
  user,
  onOpenAuthModal,
  onOpenProfileSection,
  incomingRequests = [],
  outgoingRequests = [],
  onRespondAccessRequest,
  onMarkNotificationsRead,
  onOpenApprovedUpload,
}) => {
  const reduced = prefersReducedMotion();
  const [typedText, setTypedText] = useState(reduced ? TYPED_DESCRIPTION : '');
  const [typingDone, setTypingDone] = useState(reduced);
  const [introSettled] = useState(true);
  const [replaySeed, setReplaySeed] = useState(0);
  const [activeShape, setActiveShape] = useState<ParticleShapeId>('hero');
  const [disintegratePulse, setDisintegratePulse] = useState(0);
  const [hoveredLetterIdx, setHoveredLetterIdx] = useState<number | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const spotParallaxRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [mobileNavOpen]);

  // Continuous page scroll progress for top hairline loader & interactive chapter rail
  const { scrollYProgress } = useScroll();
  const smoothPageProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 28,
    mass: 0.4,
  });

  // Gentle scroll fade only after scrolling well past the hero (never shifts FocusX up behind navbar)
  const heroScrollOpacity = useTransform(smoothPageProgress, [0, 0.16], [1, 0.45]);
  // Liquid level inside the navbar "X" glyph (rises smoothly from bottom meniscus to 100% full on scroll)
  const xLiquidY = useTransform(smoothPageProgress, [0, 1], [19.4, 2.2]);

  // Dynamic scroll-driven trajectories for the colorful background gradient spots on white
  const spotAX = useTransform(smoothPageProgress, [0, 0.35, 0.7, 1], ['0vw', '34vw', '14vw', '46vw']);
  const spotAY = useTransform(smoothPageProgress, [0, 0.5, 1], ['0vh', '38vh', '16vh']);
  const spotAScale = useTransform(smoothPageProgress, [0, 0.5, 1], [1, 1.18, 0.96]);

  const spotBX = useTransform(smoothPageProgress, [0, 0.4, 0.8, 1], ['0vw', '-36vw', '-12vw', '-42vw']);
  const spotBY = useTransform(smoothPageProgress, [0, 0.5, 1], ['0vh', '42vh', '22vh']);
  const spotBScale = useTransform(smoothPageProgress, [0, 0.5, 1], [1, 0.92, 1.16]);

  const spotCX = useTransform(smoothPageProgress, [0, 0.45, 1], ['0vw', '38vw', '8vw']);
  const spotCY = useTransform(smoothPageProgress, [0, 0.5, 1], ['0vh', '-42vh', '-18vh']);

  const spotDX = useTransform(smoothPageProgress, [0, 0.5, 1], ['0vw', '-38vw', '-14vw']);
  const spotDY = useTransform(smoothPageProgress, [0, 0.5, 1], ['0vh', '-34vh', '-54vh']);

  // Ensure Lenis immediately knows the full document height on mount
  useEffect(() => {
    refreshLenis();
    const t1 = window.setTimeout(refreshLenis, 140);
    const t2 = window.setTimeout(refreshLenis, 520);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  // Hero subtitle typing animation (non-blocking — page & navbar are immediately ready with no loader)
  useEffect(() => {
    if (reduced) {
      setTypedText(TYPED_DESCRIPTION);
      setTypingDone(true);
      return;
    }

    setTypedText('');
    setTypingDone(false);

    let index = 0;
    let typeTimer: number | undefined;

    const startTimer = window.setTimeout(() => {
      const stepType = () => {
        index += 1;
        setTypedText(TYPED_DESCRIPTION.slice(0, index));
        if (index < TYPED_DESCRIPTION.length) {
          const ch = TYPED_DESCRIPTION[index - 1];
          const pause = ch === ',' || ch === '.' ? 72 : 18 + (index % 3) * 5;
          typeTimer = window.setTimeout(stepType, pause);
        } else {
          setTypingDone(true);
        }
      };
      stepType();
    }, 320);

    return () => {
      window.clearTimeout(startTimer);
      if (typeTimer) window.clearTimeout(typeTimer);
    };
  }, [reduced, replaySeed]);

  // Smooth GPU parallax on the white pastel gradient spots following cursor
  useEffect(() => {
    if (reduced) return;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetX = nx * 36;
      targetY = ny * 28;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.045;
      curY += (targetY - curY) * 0.045;
      if (spotParallaxRef.current) {
        spotParallaxRef.current.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [reduced]);

  // Morph single-color particles smoothly into each topic silhouette as user scrolls
  useEffect(() => {
    if (!introSettled) {
      setActiveShape('hero');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let bestEntry: IntersectionObserverEntry | null = null;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio) {
              bestEntry = entry;
            }
          }
        }
        if (bestEntry) {
          const shape = bestEntry.target.getAttribute('data-particle-shape') as ParticleShapeId | null;
          if (shape) setActiveShape(shape);
        }
      },
      { threshold: [0.25, 0.5, 0.72], rootMargin: '-14% 0px -18% 0px' }
    );

    Object.values(sectionRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [introSettled]);

  const handleJumpToFeature = (id: string) => {
    setMobileNavOpen(false);
    lenisScrollTo(`#landing-${id}`, { duration: 1.05, offset: -76 });
  };

  const handleReplayIntro = () => {
    lenisScrollTo(0, { duration: 0.85 });
    setActiveShape('hero');
    window.setTimeout(() => {
      setReplaySeed((s) => s + 1);
    }, 320);
  };

  const registerSectionRef = (id: string, el: HTMLElement | null) => {
    sectionRefs.current[id] = el;
  };

  return (
    <div className="relative min-h-screen bg-white text-[#141218] overflow-x-clip selection:bg-[#006948]/15 selection:text-[#006948]">
      {/* Layer 0: Pure White Canvas with Scroll-Moving & Smoothly Drifting Pastel Gradient Spots */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-white pointer-events-none overflow-hidden"
      >
        <div ref={spotParallaxRef} className="absolute -inset-12 will-change-transform">
          <motion.div
            style={{ x: spotAX, y: spotAY, scale: spotAScale }}
            className="absolute -top-[8%] -left-[6%] will-change-transform"
          >
            <div
              className="fx-spot-a w-[46vw] h-[46vw] min-w-[340px] min-h-[340px] max-w-[680px] max-h-[680px] rounded-full blur-[76px] opacity-85"
              style={{
                background:
                  'radial-gradient(circle at 40% 40%, rgba(255, 165, 244, 0.68) 0%, rgba(251, 207, 232, 0.38) 48%, rgba(255, 255, 255, 0) 74%)',
              }}
            />
          </motion.div>
          <motion.div
            style={{ x: spotBX, y: spotBY, scale: spotBScale }}
            className="absolute top-[6%] -right-[8%] will-change-transform"
          >
            <div
              className="fx-spot-b w-[44vw] h-[44vw] min-w-[320px] min-h-[320px] max-w-[660px] max-h-[660px] rounded-full blur-[80px] opacity-85"
              style={{
                background:
                  'radial-gradient(circle at 55% 42%, rgba(92, 228, 178, 0.62) 0%, rgba(167, 243, 208, 0.34) 48%, rgba(255, 255, 255, 0) 74%)',
              }}
            />
          </motion.div>
          <motion.div
            style={{ x: spotCX, y: spotCY }}
            className="absolute bottom-[-10%] left-[12%] will-change-transform"
          >
            <div
              className="fx-spot-c w-[42vw] h-[42vw] min-w-[300px] min-h-[300px] max-w-[620px] max-h-[620px] rounded-full blur-[84px] opacity-80"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(182, 165, 255, 0.6) 0%, rgba(186, 230, 253, 0.38) 50%, rgba(255, 255, 255, 0) 75%)',
              }}
            />
          </motion.div>
          <motion.div
            style={{ x: spotDX, y: spotDY }}
            className="absolute bottom-[4%] right-[4%] will-change-transform"
          >
            <div
              className="fx-spot-d w-[38vw] h-[38vw] min-w-[280px] min-h-[280px] max-w-[560px] max-h-[560px] rounded-full blur-[80px] opacity-80"
              style={{
                background:
                  'radial-gradient(circle at 48% 52%, rgba(253, 224, 120, 0.64) 0%, rgba(254, 198, 208, 0.38) 48%, rgba(255, 255, 255, 0) 74%)',
              }}
            />
          </motion.div>
        </div>
      </div>

      {/* Layer 1: High-Density Fine Single-Color Cursor-Reactive Topic Particle Canvas */}
      <LandingParticleCanvas
        activeShape={activeShape}
        disintegratePulse={disintegratePulse}
      />

      {/* Floating Glassy Liquid Capsule Navbar (single-pass smooth bending + light frost, zero edge seams) */}
      <header
        style={
          typeof navigator !== 'undefined' &&
          /Chrome|Chromium|Edg|OPR|Brave/i.test(navigator.userAgent) &&
          !/Firefox/i.test(navigator.userAgent)
            ? {
                WebkitBackdropFilter:
                  'url(#fx-liquid-refraction) blur(3.5px) saturate(210%) brightness(1.06) contrast(1.04)',
                backdropFilter:
                  'url(#fx-liquid-refraction) blur(3.5px) saturate(210%) brightness(1.06) contrast(1.04)',
              }
            : undefined
        }
        className={`fixed top-2.5 sm:top-3 left-2.5 right-2.5 sm:left-5 sm:right-5 lg:left-6 lg:right-6 z-40 h-[56px] sm:h-[60px] lg:h-[62px] max-w-[1160px] mx-auto rounded-full overflow-hidden fx-liquid-glass-frame ${
          introSettled ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Subtle gliding sheen clipped cleanly inside the capsule */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full overflow-hidden fx-liquid-sheen-layer pointer-events-none"
        />

        <div className="fx-liquid-nav-content relative z-10 h-full px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6 xl:gap-8">
          {/* Zone 1: Interactive hover-wave wordmark with liquid scroll-filling "X" */}
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              lenisScrollTo(0, { duration: 0.9 });
            }}
            aria-label="FocusX — back to top"
            className="group fx-lemon text-[16px] sm:text-[18px] lg:text-[19px] font-bold tracking-wide text-[#141218] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948] rounded-md inline-flex items-baseline"
          >
            {BRAND_LETTERS.map((ch, idx) =>
              ch === 'X' ? (
                <motion.span
                  key={`nav-${ch}-${idx}`}
                  whileHover={{ y: -3, rotate: 6 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                  className="inline-flex items-baseline align-baseline ml-[0.02em]"
                >
                  <svg
                    viewBox="0 0 22 24"
                    className="inline-block w-[0.92em] h-[1.08em] translate-y-[0.14em] overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      <clipPath id="fx-nav-x-liquid-clip">
                        <text
                          x="11"
                          y="21"
                          textAnchor="middle"
                          fontSize="22"
                          fontWeight="700"
                          style={{ fontFamily: 'var(--font-lemon), "LEMON MILK", "Lexend", sans-serif' }}
                        >
                          X
                        </text>
                      </clipPath>
                      <linearGradient id="fx-nav-x-liquid-front" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#14B8A6" />
                        <stop offset="48%" stopColor="#059669" />
                        <stop offset="100%" stopColor="#006948" />
                      </linearGradient>
                      <linearGradient id="fx-nav-x-liquid-back" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#5EEAD4" stopOpacity="0.72" />
                        <stop offset="60%" stopColor="#34D399" stopOpacity="0.62" />
                        <stop offset="100%" stopColor="#F472B6" stopOpacity="0.48" />
                      </linearGradient>
                    </defs>

                    {/* Empty translucent emerald glass vessel of "X" */}
                    <text
                      x="11"
                      y="21"
                      textAnchor="middle"
                      fontSize="22"
                      fontWeight="700"
                      fill="rgba(0, 105, 72, 0.13)"
                      stroke="rgba(0, 105, 72, 0.45)"
                      strokeWidth="0.95"
                      style={{ fontFamily: 'var(--font-lemon), "LEMON MILK", "Lexend", sans-serif' }}
                    >
                      X
                    </text>

                    {/* Clipped animated liquid wave rising smoothly with scroll progress */}
                    <g clipPath="url(#fx-nav-x-liquid-clip)">
                      <motion.g style={{ y: xLiquidY }}>
                        <path
                          className="fx-x-wave-back"
                          fill="url(#fx-nav-x-liquid-back)"
                          d="M0,2.2 Q5.5,4.2 11,2.2 T22,2.2 T33,2.2 T44,2.2 T55,2.2 T66,2.2 L66,28 L0,28 Z"
                        />
                        <path
                          className="fx-x-wave-front"
                          fill="url(#fx-nav-x-liquid-front)"
                          d="M0,1.4 Q5.5,-0.9 11,1.4 T22,1.4 T33,1.4 T44,1.4 T55,1.4 T66,1.4 L66,28 L0,28 Z"
                        />
                        <path
                          className="fx-x-wave-front"
                          fill="none"
                          stroke="rgba(255, 255, 255, 0.72)"
                          strokeWidth="0.75"
                          d="M0,1.4 Q5.5,-0.9 11,1.4 T22,1.4 T33,1.4 T44,1.4 T55,1.4 T66,1.4"
                        />
                      </motion.g>
                    </g>

                    {/* Crisp hairline contour so "X" edges stay razor-sharp while filling */}
                    <text
                      x="11"
                      y="21"
                      textAnchor="middle"
                      fontSize="22"
                      fontWeight="700"
                      fill="none"
                      stroke="rgba(0, 105, 72, 0.3)"
                      strokeWidth="0.55"
                      style={{ fontFamily: 'var(--font-lemon), "LEMON MILK", "Lexend", sans-serif' }}
                    >
                      X
                    </text>
                  </svg>
                  <span className="sr-only">X</span>
                </motion.span>
              ) : (
                <motion.span
                  key={`nav-${ch}-${idx}`}
                  whileHover={{ y: -3, rotate: idx % 2 === 0 ? -6 : 6 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                  className="inline-block"
                >
                  {ch}
                </motion.span>
              )
            )}
          </button>

          {/* Zone 2: Clean single-line text links (shown inline from lg: 1024px+ so tablet & mobile never clip) */}
          <nav
            aria-label="Landing sections"
            className="hidden lg:flex items-center lg:gap-4 xl:gap-7 text-[13px] xl:text-sm font-semibold text-[#1E1A24] min-w-0"
          >
            <button
              type="button"
              onClick={() => handleJumpToFeature('focus')}
              className="group hover:text-[#006948] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HoverRollText text="Focus" />
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('tasks')}
              className="group hover:text-[#006948] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HoverRollText text="Tasks" />
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('reading')}
              className="group hover:text-[#006948] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HoverRollText text="Reading" />
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('handwriting')}
              className="group hover:text-[#006948] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HoverRollText text="Handwriting" />
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('games')}
              className="group hover:text-[#006948] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HoverRollText text="Games" />
            </button>
          </nav>

          {/* Zone 3: Log In + Open Workspace + Profile Icon + Mobile/Tablet Menu Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!user && onOpenAuthModal && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenAuthModal('login');
                }}
                className="hidden sm:inline-flex items-center px-2.5 lg:px-3 py-1.5 lg:py-2 rounded-xl text-xs font-semibold text-[#1E1A24] hover:text-[#006948] hover:bg-white/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <HoverRollText text="Log In" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                onEnterWorkspace('overview');
              }}
              className="group inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full sm:rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-[11px] sm:text-xs font-semibold transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948]"
            >
              <span className="sm:hidden">Workspace</span>
              <span className="hidden sm:inline">
                <HoverRollText text="Open Workspace" />
              </span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 shrink-0" />
            </button>

            {user &&
              onRespondAccessRequest &&
              onMarkNotificationsRead &&
              onOpenApprovedUpload && (
                <NotificationCenter
                  incoming={incomingRequests}
                  outgoing={outgoingRequests}
                  onRespond={onRespondAccessRequest}
                  onMarkAllRead={onMarkNotificationsRead}
                  onOpenApprovedNote={onOpenApprovedUpload}
                  forceLight
                />
              )}

            {user && onOpenProfileSection && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onOpenProfileSection();
                }}
                aria-label="Open your FocusX profile"
                title={`Profile (${studentName || user.displayName || user.email || 'Account'})`}
                className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/90 hover:bg-white border border-black/12 hover:border-[#006948]/50 text-[#141218] hover:text-[#006948] shadow-xs transition-all cursor-pointer shrink-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={studentName || user.displayName || 'Profile avatar'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-[#006948] text-white text-xs font-bold flex items-center justify-center">
                    {(studentName || user.displayName || user.email || 'F')
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
              </button>
            )}

            {/* Mobile & Tablet Navigation Menu Button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="inline-flex lg:hidden items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/80 hover:bg-white border border-black/10 text-[#141218] hover:text-[#006948] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948]"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Mobile & Tablet Floating Navigation Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              key="landing-nav-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-30 bg-black/15 backdrop-blur-[2px] lg:hidden"
            />
            <motion.nav
              key="landing-nav-drawer"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: FLOW_EASE }}
              className="fixed top-[68px] sm:top-[76px] left-2.5 right-2.5 sm:left-5 sm:right-5 max-w-[540px] mx-auto z-40 lg:hidden rounded-3xl bg-white/92 backdrop-blur-xl border border-white/90 shadow-[0_24px_60px_-20px_rgba(20,18,24,0.22)] p-3"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { id: 'focus', label: 'Focus' },
                  { id: 'tasks', label: 'Tasks' },
                  { id: 'reading', label: 'Reading' },
                  { id: 'handwriting', label: 'Handwriting' },
                  { id: 'games', label: 'Games' },
                  { id: 'notes', label: 'Notes' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleJumpToFeature(item.id)}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-2xl text-left text-sm font-semibold text-[#1E1A24] hover:text-[#006948] hover:bg-[#006948]/[0.07] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {!user && onOpenAuthModal && (
                <div className="sm:hidden mt-2.5 pt-2.5 border-t border-black/[0.07] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onOpenAuthModal('login');
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl bg-[#F4F1F7] hover:bg-[#EAE5F0] text-[#141218] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      onOpenAuthModal('signup');
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-2xl bg-[#006948] hover:bg-[#00553A] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Sign Up
                  </button>
                </div>
              )}
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      {/* Interactive Right-Edge Chapter Scroll Rail (Desktop, after intro settles) */}
      {introSettled && (
        <nav
          aria-label="Feature chapter progress"
          className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5"
        >
          {LANDING_FEATURES.map((f) => {
            const isActive = activeShape === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => handleJumpToFeature(f.id)}
                title={`${f.number}. ${f.name}`}
                className="group flex items-center gap-2.5 py-0.5 cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={`text-[11px] font-medium transition-all duration-300 ${
                    isActive
                      ? 'opacity-100 translate-x-0 text-[#006948]'
                      : 'opacity-0 translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 text-[#6B6373]'
                  }`}
                >
                  {f.name}
                </span>
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    isActive
                      ? 'w-6 h-1.5 bg-[#006948]'
                      : 'w-2 h-1.5 bg-[#141218]/20 group-hover:w-4 group-hover:bg-[#006948]/60'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      )}

      {/* Main Content Layer */}
      <div className="relative z-10">
        {/* ACT 1: Interactive Hoverable Big Brand Title + Typing Description + Smooth Upward Glide */}
        <section
          ref={(el) => registerSectionRef('hero', el)}
          data-particle-shape="hero"
          className="min-h-[100svh] max-w-[1160px] mx-auto px-5 sm:px-8 pt-24 sm:pt-28 pb-16 flex flex-col items-center justify-center relative"
        >
          <motion.div
            key={replaySeed}
            style={introSettled ? { opacity: heroScrollOpacity } : undefined}
            className="w-full flex flex-col items-center text-center will-change-transform"
          >
            <motion.div
              initial={false}
              animate={{
                y: introSettled ? 0 : 28,
                scale: introSettled ? 0.96 : 1,
              }}
              transition={{ duration: 1.05, ease: FLOW_EASE }}
              className="w-full flex flex-col items-center text-center will-change-transform"
            >
              {/* Big Font FocusX Brand Display with Individual Interactive Letter Movement on Hover */}
              <h1
                aria-label="FocusX"
                onMouseLeave={() => setHoveredLetterIdx(null)}
                className="flex items-baseline justify-center select-none leading-[0.94] tracking-[-0.03em] cursor-default"
              >
                {BRAND_LETTERS.map((letter, idx) => {
                  const isX = letter === 'X';
                  const distance =
                    hoveredLetterIdx === null ? 99 : Math.abs(hoveredLetterIdx - idx);
                  const hoverLift =
                    distance === 0 ? -16 : distance === 1 ? -6 : 0;
                  const hoverTilt =
                    distance === 0
                      ? idx % 2 === 0
                        ? -7
                        : 7
                      : distance === 1
                        ? hoveredLetterIdx! < idx
                          ? 3.5
                          : -3.5
                        : 0;
                  const hoverScale = distance === 0 ? 1.1 : distance === 1 ? 1.03 : 1;

                  return (
                    <span
                      key={`${letter}-${idx}`}
                      className="inline-block overflow-visible px-[0.015em] pb-2 pt-3"
                      onMouseEnter={() => {
                        setHoveredLetterIdx(idx);
                        setDisintegratePulse((p) => p + 1);
                      }}
                    >
                      <motion.span
                        initial={
                          reduced
                            ? { y: 0, opacity: 1 }
                            : { y: '105%', opacity: 0, rotateX: -26 }
                        }
                        animate={{
                          y: hoverLift,
                          opacity: 1,
                          rotateX: 0,
                          rotate: hoverTilt,
                          scale: hoverScale,
                        }}
                        transition={
                          hoveredLetterIdx !== null
                            ? { type: 'spring', stiffness: 360, damping: 18, mass: 0.65 }
                            : {
                                duration: 0.88,
                                delay: 0.08 + idx * 0.07,
                                ease: FLOW_EASE,
                              }
                        }
                        className={`fx-lemon inline-block text-[clamp(3.8rem,11.5vw,8.6rem)] font-bold will-change-transform ${
                          isX
                            ? 'text-transparent bg-clip-text bg-gradient-to-br from-[#006948] via-[#0D9488] to-[#EC4899]'
                            : 'text-[#141218]'
                        }`}
                      >
                        {letter}
                      </motion.span>
                    </span>
                  );
                })}
              </h1>

              {/* Typing Effect Description */}
              <div className="mt-5 sm:mt-6 min-h-[3.6rem] sm:min-h-[4rem] max-w-2xl px-2 flex items-start justify-center">
                <p className="text-base sm:text-xl md:text-[21px] text-[#3E3744] font-normal leading-relaxed tracking-[-0.01em]">
                  <span>{typedText}</span>
                  {!typingDone && (
                    <span
                      aria-hidden="true"
                      className="inline-block w-[2.5px] h-[1.08em] ml-1 align-[-0.14em] rounded-full bg-[#006948] fx-typing-caret"
                    />
                  )}
                </p>
              </div>

              {/* Action & Scroll Cue Immediately Ready (no startup loading screen) */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.15, ease: FLOW_EASE }}
                className="mt-7 sm:mt-8 flex flex-col items-center gap-6 pointer-events-auto"
              >
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2, scale: 1.015 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SOFT_SPRING}
                    onClick={() => onEnterWorkspace('overview')}
                    className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#141218] hover:bg-[#006948] text-white text-sm font-semibold shadow-[0_14px_34px_-12px_rgba(0,105,72,0.42)] transition-colors duration-300 cursor-pointer whitespace-nowrap"
                  >
                    <HoverRollText text="Enter FocusX Workspace" />
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => handleJumpToFeature('focus')}
                    className="group inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium text-[#3E3744] hover:text-[#141218] bg-white/75 hover:bg-white border border-[#141218]/10 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <HoverRollText text="Explore Features" />
                    <ArrowDown className="w-4 h-4 transition-transform duration-300 group-hover:translate-y-0.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5 text-xs text-[#6B6373]">
                  <span>Hover letters or move cursor to scatter particles</span>
                  <span aria-hidden="true">·</span>
                  <span>Scroll to morph each tool</span>
                </div>
              </motion.div>
            </motion.div>
          </motion.div>
        </section>

        {/* ACT 2: Multi-Layered Sequential Feature Showcase — One by One */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: introSettled ? 1 : 0 }}
          transition={{ duration: 0.75, ease: FLOW_EASE }}
          className={introSettled ? 'block' : 'hidden'}
        >
          <div className="max-w-[1120px] mx-auto px-5 sm:px-8 pb-12">
            {/* Editorial Chapter Intro */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.72, ease: FLOW_EASE }}
              className="py-12 sm:py-16 border-t border-[#141218]/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.14em] text-[#006948] uppercase">
                  Inside FocusX
                </p>
                <h2 className="fx-luxury-heading text-[42px] sm:text-[56px] lg:text-[68px] font-semibold text-[#141218] mt-2 leading-[1.02]">
                  Seven study tools, designed to work as one.
                </h2>
              </div>
              <p className="text-sm text-[#5C5464] max-w-sm leading-relaxed">
                Scroll gently through each workspace as background particles reshape into the tool in view.
              </p>
            </motion.div>

            {/* Layered Parallax Feature Sections */}
            <div className="divide-y divide-[#141218]/[0.08]">
              {LANDING_FEATURES.map((feature, index) => (
                <LayeredFeatureSection
                  key={feature.id}
                  feature={feature}
                  index={index}
                  registerRef={registerSectionRef}
                  onEnterFeature={(sec) => onEnterWorkspace(sec)}
                />
              ))}
            </div>
          </div>

          {/* ACT 3: Closing CTA & Quiet Footer */}
          <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 pb-20">
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.8, ease: FLOW_EASE }}
              className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#C8F7E2]/90 via-[#FCE7F3]/90 to-[#DCE4FF]/92 backdrop-blur-md border border-[#10B981]/28 px-6 py-14 sm:px-12 sm:py-16 text-center shadow-[0_28px_70px_-28px_rgba(0,105,72,0.28)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#FDE68A]/45 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#6EE7B7]/40 blur-3xl"
              />
              <div className="relative z-10">
                <h2 className="fx-luxury-heading text-[42px] sm:text-[56px] lg:text-[64px] font-semibold text-[#141218] max-w-3xl mx-auto leading-[1.03]">
                  Start your next calm study session in FocusX.
                </h2>
                <p className="text-sm sm:text-base text-[#4B4454] max-w-lg mx-auto mt-4 leading-relaxed">
                  All seven tools run locally in your browser with automatic saving and instant switching.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2, scale: 1.015 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SOFT_SPRING}
                    onClick={() => onEnterWorkspace('overview')}
                    className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#006948] hover:bg-[#00553A] text-white text-sm font-semibold shadow-[0_14px_34px_-12px_rgba(0,105,72,0.5)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <HoverRollText text="Enter FocusX Workspace" />
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </motion.button>
                  <button
                    type="button"
                    onClick={handleReplayIntro}
                    className="group inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium text-[#4D4555] hover:text-[#141218] border border-[#141218]/12 bg-white/85 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5 transition-transform duration-300 group-hover:-rotate-45" />
                    <HoverRollText text="Replay Intro" />
                  </button>
                </div>
              </div>
            </motion.div>
          </section>

          <footer className="max-w-[1120px] mx-auto px-5 sm:px-8 py-8 border-t border-[#141218]/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B6373]">
            <div className="flex items-center gap-3">
              <span className="fx-lemon text-sm font-bold text-[#141218]">
                Focus<span className="text-[#006948]">X</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Student Productivity &amp; Learning Companion</span>
            </div>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={handleReplayIntro}
                className="hover:text-[#141218] transition-colors cursor-pointer"
              >
                Replay Intro
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace('overview')}
                className="hover:text-[#141218] transition-colors cursor-pointer"
              >
                Workspace
              </button>
            </div>
          </footer>
        </motion.div>
      </div>
    </div>
  );
};

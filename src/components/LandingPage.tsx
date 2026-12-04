import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowRight, RotateCcw } from 'lucide-react';
import { SectionId } from '../types';
import { FLOW_EASE, SOFT_SPRING } from './MotionPrimitives';
import { prefersReducedMotion } from '../utils/gsapMotion';
import { lenisScrollTo } from '../utils/lenisScroll';
import { LandingParticleCanvas, ParticleShapeId } from './LandingParticleCanvas';
import { CuteFeatureLogo } from './LandingFeatureLogos';

interface LandingPageProps {
  onEnterWorkspace: (targetSection?: SectionId) => void;
}

interface LandingFeatureItem {
  id: Exclude<SectionId, 'overview' | 'profile'>;
  number: string;
  name: string;
  meta: string[];
  headline: string;
  description: string;
  ctaLabel: string;
  accentHex: string;
  softTint: string;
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
    softTint: 'from-[#FFF1F7]/85 via-white/90 to-[#FDF2F8]/85',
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
    softTint: 'from-[#ECFDF5]/85 via-white/90 to-[#F0FDF9]/85',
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
    softTint: 'from-[#FFFBEB]/85 via-white/90 to-[#FEF3C7]/70',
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
    softTint: 'from-[#EEF2FF]/85 via-white/90 to-[#F0F9FF]/85',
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
    softTint: 'from-[#F5F3FF]/85 via-white/90 to-[#FAF5FF]/85',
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
    softTint: 'from-[#FDF2F8]/85 via-white/90 to-[#EEF2FF]/80',
  },
  {
    id: 'games',
    number: '07',
    name: 'Mind & Logic Games',
    meta: ['Memory Matrix', 'Pattern Drills', 'Quick Mental Reset'],
    headline: 'Short cognitive warm-ups designed for study breaks.',
    description:
      'Refresh your attention between heavy study blocks with quick memory, sequence, and spatial reasoning challenges that track your personal high scores without pulling you down a rabbit hole.',
    ctaLabel: 'Open Mind Games',
    accentHex: '#0F766E',
    softTint: 'from-[#F0FDFA]/85 via-white/90 to-[#FDF2F8]/80',
  },
];

/**
 * Distinct animated mini-preview card for each feature chapter
 */
const FeatureMotionPreview: React.FC<{ featureId: LandingFeatureItem['id'] }> = ({ featureId }) => {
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
                initial={{ strokeDashoffset: 210 }}
                whileInView={{ strokeDashoffset: 68 }}
                viewport={{ once: false, amount: 0.4 }}
                transition={{ duration: 1.5, ease: FLOW_EASE }}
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
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: row.done ? 0.52 : 1, x: 0 }}
              viewport={{ once: false, amount: 0.3 }}
              transition={{ duration: 0.55, delay: idx * 0.12, ease: FLOW_EASE }}
              className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-white/90 border border-black/[0.06]"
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
            whileHover={{ rotateY: -12, scale: 1.03 }}
            transition={{ duration: 0.45, ease: FLOW_EASE }}
            className="relative w-24 h-32 rounded-r-xl rounded-l-sm bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]/35 border border-[#D97706]/25 shadow-sm shrink-0 p-3 flex flex-col justify-between"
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
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 0.74 }}
                viewport={{ once: false, amount: 0.4 }}
                transition={{ duration: 1.1, ease: FLOW_EASE }}
                style={{ transformOrigin: 'left' }}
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
        { day: 'M', pct: 46 },
        { day: 'T', pct: 68 },
        { day: 'W', pct: 54 },
        { day: 'T', pct: 92, today: true },
        { day: 'F', pct: 76 },
        { day: 'S', pct: 62 },
        { day: 'S', pct: 80 },
      ];
      return (
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[#6B7280]">Weekly Focus Cadence</span>
            <span className="fx-lemon text-sm text-[#4F46E5] tabular-nums">24.6 hrs</span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
            {bars.map((b, i) => (
              <div key={i} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full h-full flex items-end">
                  <motion.div
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: b.pct / 100 }}
                    viewport={{ once: false, amount: 0.3 }}
                    transition={{ duration: 0.75, delay: i * 0.06, ease: FLOW_EASE }}
                    style={{ transformOrigin: 'bottom' }}
                    className={`w-full h-full rounded-lg ${
                      b.today
                        ? 'bg-gradient-to-t from-[#006948] to-[#34D399]'
                        : 'bg-gradient-to-t from-[#818CF8]/75 to-[#C7D2FE]'
                    }`}
                  />
                </div>
                <span className="text-[10px] fx-lemon text-[#6B7280]">{b.day}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'notes':
      return (
        <div className="relative h-32 flex items-center justify-center">
          {[
            { title: 'Organic Mechanisms', sub: 'Chemistry · 6 min read', rot: -4, y: 6, z: 1 },
            { title: 'Graph Algorithms', sub: 'Computer Science · Shared', rot: 2.5, y: -2, z: 2 },
            { title: 'Memory Consolidation', sub: 'Psychology · Saved', rot: -0.5, y: -10, z: 3 },
          ].map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 18, rotate: 0 }}
              whileInView={{ opacity: 1, y: card.y, rotate: card.rot }}
              viewport={{ once: false, amount: 0.35 }}
              transition={{ duration: 0.65, delay: i * 0.12, ease: FLOW_EASE }}
              style={{ zIndex: card.z }}
              className="absolute w-[84%] px-4 py-3 rounded-xl bg-white border border-[#7C3AED]/15 shadow-sm"
            >
              <div className="text-xs font-semibold text-[#141218]">{card.title}</div>
              <div className="text-[11px] text-[#6B7280] mt-0.5">{card.sub}</div>
            </motion.div>
          ))}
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
              initial={{ pathLength: 0, opacity: 0.3 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: false, amount: 0.4 }}
              transition={{ duration: 1.65, ease: FLOW_EASE }}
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
      const litIndices = [0, 4, 2, 7, 5];
      return (
        <div className="flex items-center justify-between gap-6">
          <div className="grid grid-cols-3 gap-2 w-28 shrink-0">
            {Array.from({ length: 9 }).map((_, idx) => {
              const order = litIndices.indexOf(idx);
              const isLit = order !== -1;
              return (
                <motion.div
                  key={idx}
                  initial={{ scale: 0.88, opacity: 0.45 }}
                  whileInView={{
                    scale: isLit ? [0.95, 1.06, 0.98] : 1,
                    opacity: isLit ? 1 : 0.45,
                  }}
                  viewport={{ once: false, amount: 0.4 }}
                  transition={{
                    duration: 0.85,
                    delay: isLit ? order * 0.14 : 0,
                    ease: FLOW_EASE,
                  }}
                  className={`aspect-square rounded-lg border ${
                    isLit
                      ? 'bg-gradient-to-br from-[#14B8A6] to-[#006948] border-[#006948]/40 shadow-xs'
                      : 'bg-white/90 border-black/[0.08]'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="text-xs font-medium text-[#6B7280]">Memory Matrix</div>
            <div className="text-sm font-semibold text-[#141218]">5-tile sequence active</div>
            <div className="text-xs text-[#0F766E] fx-lemon tabular-nums">Best Score · 1,420 pts</div>
          </div>
        </div>
      );
    }
  }
};

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterWorkspace }) => {
  const reduced = prefersReducedMotion();
  const [typedText, setTypedText] = useState(reduced ? TYPED_DESCRIPTION : '');
  const [typingDone, setTypingDone] = useState(reduced);
  const [introSettled, setIntroSettled] = useState(reduced);
  const [replaySeed, setReplaySeed] = useState(0);
  const [activeShape, setActiveShape] = useState<ParticleShapeId>('hero');
  const [disintegratePulse, setDisintegratePulse] = useState(0);

  // Smooth pointer parallax for the pastel gradient spots on white
  const spotParallaxRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  // Act 1 Choreography: Brand letters -> Typing effect -> Smooth upward glide
  useEffect(() => {
    if (reduced) {
      setTypedText(TYPED_DESCRIPTION);
      setTypingDone(true);
      setIntroSettled(true);
      return;
    }

    setTypedText('');
    setTypingDone(false);
    setIntroSettled(false);

    let index = 0;
    let typeTimer: number | undefined;
    let settleTimer: number | undefined;

    const startTimer = window.setTimeout(() => {
      const stepType = () => {
        index += 1;
        setTypedText(TYPED_DESCRIPTION.slice(0, index));
        if (index < TYPED_DESCRIPTION.length) {
          const ch = TYPED_DESCRIPTION[index - 1];
          const pause = ch === ',' || ch === '.' ? 82 : 21 + (index % 3) * 6;
          typeTimer = window.setTimeout(stepType, pause);
        } else {
          setTypingDone(true);
          settleTimer = window.setTimeout(() => {
            setIntroSettled(true);
            setDisintegratePulse((p) => p + 1);
          }, 420);
        }
      };
      stepType();
    }, 620);

    return () => {
      window.clearTimeout(startTimer);
      if (typeTimer) window.clearTimeout(typeTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [reduced, replaySeed]);

  // Subtle GPU parallax on the white pastel gradient spots following cursor smoothly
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
      targetX = nx * 34;
      targetY = ny * 26;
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

  // Morph background particles smoothly as each feature enters view one by one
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
      { threshold: [0.3, 0.55], rootMargin: '-12% 0px -18% 0px' }
    );

    Object.values(sectionRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [introSettled]);

  const handleJumpToFeature = (id: string) => {
    if (!introSettled) {
      setTypedText(TYPED_DESCRIPTION);
      setTypingDone(true);
      setIntroSettled(true);
      window.setTimeout(() => {
        lenisScrollTo(`#landing-${id}`, { duration: 1.05, offset: -76 });
      }, 120);
      return;
    }
    lenisScrollTo(`#landing-${id}`, { duration: 1.05, offset: -76 });
  };

  const handleReplayIntro = () => {
    lenisScrollTo(0, { duration: 0.85 });
    setActiveShape('hero');
    window.setTimeout(() => {
      setReplaySeed((s) => s + 1);
    }, 320);
  };

  return (
    <div className="relative min-h-screen bg-white text-[#141218] overflow-x-clip selection:bg-[#006948]/15 selection:text-[#006948]">
      {/* Layer 0: Pure White Canvas with Smoothly Drifting Pastel Gradient Color Spots */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-white pointer-events-none overflow-hidden"
      >
        <div ref={spotParallaxRef} className="absolute -inset-12 will-change-transform">
          {/* Spot 1: Soft Rose-Blush */}
          <div
            className="fx-spot-a absolute -top-[8%] -left-[6%] w-[46vw] h-[46vw] min-w-[340px] min-h-[340px] max-w-[680px] max-h-[680px] rounded-full blur-[78px] opacity-75"
            style={{
              background:
                'radial-gradient(circle at 40% 40%, rgba(255, 185, 249, 0.62) 0%, rgba(251, 207, 232, 0.34) 48%, rgba(255, 255, 255, 0) 74%)',
            }}
          />
          {/* Spot 2: Fresh Mint-Emerald */}
          <div
            className="fx-spot-b absolute top-[6%] -right-[8%] w-[44vw] h-[44vw] min-w-[320px] min-h-[320px] max-w-[660px] max-h-[660px] rounded-full blur-[82px] opacity-75"
            style={{
              background:
                'radial-gradient(circle at 55% 42%, rgba(110, 231, 183, 0.56) 0%, rgba(167, 243, 208, 0.3) 48%, rgba(255, 255, 255, 0) 74%)',
            }}
          />
          {/* Spot 3: Airy Sky-Lavender */}
          <div
            className="fx-spot-c absolute bottom-[-10%] left-[12%] w-[42vw] h-[42vw] min-w-[300px] min-h-[300px] max-w-[620px] max-h-[620px] rounded-full blur-[86px] opacity-70"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(196, 181, 253, 0.52) 0%, rgba(186, 230, 253, 0.32) 50%, rgba(255, 255, 255, 0) 75%)',
            }}
          />
          {/* Spot 4: Warm Apricot-Gold */}
          <div
            className="fx-spot-d absolute bottom-[4%] right-[4%] w-[38vw] h-[38vw] min-w-[280px] min-h-[280px] max-w-[560px] max-h-[560px] rounded-full blur-[84px] opacity-70"
            style={{
              background:
                'radial-gradient(circle at 48% 52%, rgba(253, 230, 138, 0.56) 0%, rgba(254, 205, 211, 0.34) 48%, rgba(255, 255, 255, 0) 74%)',
            }}
          />
        </div>
      </div>

      {/* Layer 1: Cursor-Reactive Particle Morphism & Disintegration Canvas */}
      <LandingParticleCanvas
        activeShape={activeShape}
        disintegratePulse={disintegratePulse}
      />

      {/* Top Navigation Bar (Strict 3-Zone Top Bar Contract, appears smoothly after intro lifts) */}
      <motion.header
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: introSettled ? 1 : 0, y: introSettled ? 0 : -16 }}
        transition={{ duration: 0.65, ease: FLOW_EASE }}
        className={`fixed top-0 left-0 right-0 z-30 h-16 bg-white/75 backdrop-blur-xl border-b border-[#141218]/[0.06] transform-gpu ${
          introSettled ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="max-w-[1200px] mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean wordmark */}
          <button
            type="button"
            onClick={() => lenisScrollTo(0, { duration: 0.9 })}
            className="fx-lemon text-lg font-bold tracking-wide text-[#141218] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948] rounded-md"
          >
            Focus<span className="text-[#006948]">X</span>
          </button>

          {/* Zone 2: 4 clean single-line text links */}
          <nav
            aria-label="Landing sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#524B57]"
          >
            <button
              type="button"
              onClick={() => handleJumpToFeature('focus')}
              className="hover:text-[#141218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Focus
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('tasks')}
              className="hover:text-[#141218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tasks
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('reading')}
              className="hover:text-[#141218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reading
            </button>
            <button
              type="button"
              onClick={() => handleJumpToFeature('handwriting')}
              className="hover:text-[#141218] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Handwriting
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={() => onEnterWorkspace('overview')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-xs font-semibold transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006948]"
          >
            <span>Open Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.header>

      {/* Main Content Layer */}
      <div className="relative z-10">
        {/* ACT 1: Monumental Brand Title + Typing Description + Smooth Upward Glide */}
        <section
          ref={(el) => {
            sectionRefs.current['hero'] = el;
          }}
          data-particle-shape="hero"
          className="min-h-[100svh] max-w-[1160px] mx-auto px-5 sm:px-8 flex flex-col items-center justify-center relative"
        >
          <motion.div
            key={replaySeed}
            initial={false}
            animate={{
              y: introSettled ? -56 : 0,
              scale: introSettled ? 0.94 : 1,
            }}
            transition={{ duration: 1.08, ease: FLOW_EASE }}
            className="w-full flex flex-col items-center text-center will-change-transform"
          >
            {/* Big Font FocusX Brand Display */}
            <h1
              aria-label="FocusX"
              className="flex items-baseline justify-center select-none leading-[0.94] tracking-[-0.03em]"
            >
              {BRAND_LETTERS.map((letter, idx) => {
                const isX = letter === 'X';
                return (
                  <span
                    key={`${letter}-${idx}`}
                    className="inline-block overflow-hidden pb-2 pt-1"
                  >
                    <motion.span
                      initial={reduced ? { y: 0, opacity: 1 } : { y: '115%', opacity: 0, rotateX: -28 }}
                      animate={{ y: '0%', opacity: 1, rotateX: 0 }}
                      transition={{
                        duration: 0.88,
                        delay: 0.08 + idx * 0.07,
                        ease: FLOW_EASE,
                      }}
                      className={`fx-lemon inline-block text-[clamp(4.2rem,12.5vw,9.25rem)] font-bold will-change-transform ${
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
            <div className="mt-5 sm:mt-7 min-h-[3.8rem] sm:min-h-[4.2rem] max-w-2xl px-2 flex items-start justify-center">
              <p className="text-base sm:text-xl md:text-[22px] text-[#3E3744] font-normal leading-relaxed tracking-[-0.01em]">
                <span>{typedText}</span>
                {!introSettled && (
                  <span
                    aria-hidden="true"
                    className={`inline-block w-[2.5px] h-[1.08em] ml-1 align-[-0.14em] rounded-full bg-[#006948] ${
                      typingDone ? 'fx-typing-caret' : ''
                    }`}
                  />
                )}
              </p>
            </div>

            {/* Action & Scroll Cue Unveiled Right After Smooth Upward Move */}
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              animate={{
                opacity: introSettled ? 1 : 0,
                y: introSettled ? 0 : 26,
              }}
              transition={{ duration: 0.85, delay: introSettled ? 0.22 : 0, ease: FLOW_EASE }}
              className={`mt-7 sm:mt-9 flex flex-col items-center gap-6 ${
                introSettled ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-4">
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SOFT_SPRING}
                  onClick={() => onEnterWorkspace('overview')}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#141218] hover:bg-[#006948] text-white text-sm font-semibold shadow-[0_14px_34px_-12px_rgba(0,105,72,0.42)] transition-colors duration-300 cursor-pointer whitespace-nowrap"
                >
                  <span>Enter FocusX Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>

                <button
                  type="button"
                  onClick={() => handleJumpToFeature('focus')}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium text-[#3E3744] hover:text-[#141218] bg-white/75 hover:bg-white border border-[#141218]/10 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Explore Features</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>

              {/* Clean unboxed editorial cue */}
              <div className="flex items-center gap-2.5 text-xs text-[#6B6373]">
                <span>Move cursor to scatter particles</span>
                <span aria-hidden="true">·</span>
                <span>Scroll to reveal all 7 tools</span>
              </div>
            </motion.div>
          </motion.div>

          {/* Subtle Skip link while typing intro plays */}
          {!introSettled && (
            <button
              type="button"
              onClick={() => {
                setTypedText(TYPED_DESCRIPTION);
                setTypingDone(true);
                setIntroSettled(true);
                setDisintegratePulse((p) => p + 1);
              }}
              className="absolute bottom-8 text-xs font-medium text-[#8A7E92] hover:text-[#141218] transition-colors cursor-pointer"
            >
              Skip intro
            </button>
          )}
        </section>

        {/* ACT 2: Sequential Feature Showcase — One by One with Cute Logos & Distinct Animations */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: introSettled ? 1 : 0 }}
          transition={{ duration: 0.75, ease: FLOW_EASE }}
          className={introSettled ? 'block' : 'hidden'}
        >
          <div className="max-w-[1120px] mx-auto px-5 sm:px-8 pb-12">
            {/* Clean Editorial Chapter Intro */}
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
                <h2 className="fx-luxury-heading text-3xl sm:text-5xl font-semibold text-[#141218] mt-2 leading-tight">
                  Seven study tools, designed to work as one.
                </h2>
              </div>
              <p className="text-sm text-[#5C5464] max-w-sm leading-relaxed">
                Each module keeps its own quiet workspace while sharing your live timer, tasks, and reading progress.
              </p>
            </motion.div>

            {/* Features Described One by One */}
            <div className="divide-y divide-[#141218]/[0.08]">
              {LANDING_FEATURES.map((feature, index) => {
                const isReversed = index % 2 === 1;
                return (
                  <article
                    key={feature.id}
                    id={`landing-${feature.id}`}
                    ref={(el) => {
                      sectionRefs.current[feature.id] = el;
                    }}
                    data-particle-shape={feature.id}
                    className="py-16 sm:py-24 scroll-mt-20"
                  >
                    <div
                      className={`grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center ${
                        isReversed ? 'lg:[&>*:first-child]:order-2' : ''
                      }`}
                    >
                      {/* Copy + Cute Character Logo */}
                      <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.28 }}
                        transition={{ duration: 0.78, ease: FLOW_EASE }}
                        className="lg:col-span-6 space-y-5"
                      >
                        <div className="flex items-center gap-4">
                          <motion.div
                            initial={{ scale: 0.82, opacity: 0, rotate: -6 }}
                            whileInView={{ scale: 1, opacity: 1, rotate: 0 }}
                            viewport={{ once: true, amount: 0.4 }}
                            transition={{ duration: 0.68, delay: 0.08, ease: FLOW_EASE }}
                            className="shrink-0"
                          >
                            <CuteFeatureLogo featureId={feature.id} className="w-16 h-16 sm:w-[72px] sm:h-[72px]" />
                          </motion.div>
                          <div>
                            <div className="flex items-center gap-2 text-xs text-[#6B6373]">
                              <span
                                className="fx-lemon font-bold tabular-nums"
                                style={{ color: feature.accentHex }}
                              >
                                {feature.number}.
                              </span>
                              <span className="font-semibold text-[#141218] text-sm">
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

                        <h3 className="fx-luxury-heading text-3xl sm:text-[38px] font-semibold text-[#141218] leading-[1.12] tracking-[-0.01em]">
                          {feature.headline}
                        </h3>

                        <p className="text-[15px] sm:text-base text-[#4D4555] leading-[1.7] max-w-xl">
                          {feature.description}
                        </p>

                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => onEnterWorkspace(feature.id)}
                            className="group inline-flex items-center gap-2 text-sm font-semibold text-[#141218] hover:text-[#006948] transition-colors cursor-pointer"
                          >
                            <span>{feature.ctaLabel}</span>
                            <ArrowRight className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                          </button>
                        </div>
                      </motion.div>

                      {/* Animated Interactive Preview Panel */}
                      <motion.div
                        initial={{ opacity: 0, y: 34, scale: 0.97 }}
                        whileInView={{ opacity: 1, y: 0, scale: 1 }}
                        viewport={{ once: true, amount: 0.25 }}
                        transition={{ duration: 0.85, delay: 0.1, ease: FLOW_EASE }}
                        className="lg:col-span-6"
                      >
                        <div
                          className={`rounded-3xl bg-gradient-to-br ${feature.softTint} backdrop-blur-md border border-[#141218]/[0.08] p-6 sm:p-8 shadow-[0_20px_50px_-28px_rgba(20,18,24,0.16)]`}
                        >
                          <FeatureMotionPreview featureId={feature.id} />
                        </div>
                      </motion.div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* ACT 3: Clean Closing Conversion Band & Quiet Footer */}
          <section className="max-w-[1120px] mx-auto px-5 sm:px-8 pt-10 pb-20">
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.8, ease: FLOW_EASE }}
              className="rounded-3xl bg-white/80 backdrop-blur-md border border-[#141218]/[0.08] px-6 py-14 sm:px-12 sm:py-16 text-center shadow-[0_24px_60px_-32px_rgba(0,105,72,0.18)]"
            >
              <h2 className="fx-luxury-heading text-3xl sm:text-5xl font-semibold text-[#141218] max-w-2xl mx-auto leading-tight">
                Start your next calm study session in FocusX.
              </h2>
              <p className="text-sm sm:text-base text-[#5C5464] max-w-lg mx-auto mt-4 leading-relaxed">
                All seven tools run locally in your browser with automatic saving and instant switching.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  transition={SOFT_SPRING}
                  onClick={() => onEnterWorkspace('overview')}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#006948] hover:bg-[#00553A] text-white text-sm font-semibold shadow-[0_14px_34px_-12px_rgba(0,105,72,0.5)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Enter FocusX Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <button
                  type="button"
                  onClick={handleReplayIntro}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-medium text-[#4D4555] hover:text-[#141218] border border-[#141218]/10 bg-white/85 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay Intro</span>
                </button>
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

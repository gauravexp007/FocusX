import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import lottie, { AnimationItem } from 'lottie-web';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import { SectionId } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  targetSection?: SectionId | null;
  onClose: () => void;
  onAuthSuccess: () => void;
  onContinueAsGuest: () => void;
}

const SECTION_LABELS: Record<SectionId, string> = {
  overview: 'FocusX Workspace',
  focus: 'Focus Mode',
  tasks: 'Task Manager',
  reading: 'Reading Studio',
  analytics: 'Study Analytics',
  notes: 'Notes Explorer',
  handwriting: 'Handwriting Studio',
  games: 'Mind & Logic Games',
  profile: 'Profile & Settings',
};

interface ShowcaseSlide {
  id: 'goals' | 'study';
  lottiePath: string;
  tag: string;
  title: string;
  subtitle: string;
  accentHex: string;
  // Theme-synced moving background color shades matched directly to each Lottie's dominant colors
  baseBg: string;
  orbA: string;
  orbB: string;
  orbC: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'goals',
    lottiePath: '/lottie/goals.json?v=2',
    tag: 'Goals & Analytics',
    title: 'Turn Focus Hours into Measurable Goals',
    subtitle:
      'Track daily milestones, visualize study velocity, and keep your academic targets on pace.',
    accentHex: '#425FEC',
    baseBg: 'linear-gradient(135deg, #EEF2FF 0%, #F5ECFF 52%, #FFF1ED 100%)',
    orbA: 'radial-gradient(circle at 42% 42%, rgba(66, 95, 236, 0.56) 0%, rgba(113, 9, 181, 0.34) 48%, rgba(255, 255, 255, 0) 74%)',
    orbB: 'radial-gradient(circle at 52% 48%, rgba(252, 114, 26, 0.42) 0%, rgba(248, 163, 162, 0.44) 46%, rgba(255, 255, 255, 0) 74%)',
    orbC: 'radial-gradient(circle at 50% 50%, rgba(62, 54, 199, 0.36) 0%, rgba(207, 224, 250, 0.58) 50%, rgba(255, 255, 255, 0) 76%)',
  },
  {
    id: 'study',
    lottiePath: '/lottie/study.json',
    tag: 'Deep Study Mode',
    title: 'Calm, Distraction-Free Study Flow',
    subtitle:
      'Pair timed Pomodoro sprints with organized notes, reading sessions, and steady streaks.',
    accentHex: '#006948',
    baseBg: 'linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 48%, #F3EEFF 100%)',
    orbA: 'radial-gradient(circle at 44% 44%, rgba(111, 246, 133, 0.62) 0%, rgba(16, 185, 129, 0.34) 48%, rgba(255, 255, 255, 0) 74%)',
    orbB: 'radial-gradient(circle at 50% 50%, rgba(115, 72, 224, 0.44) 0%, rgba(196, 181, 253, 0.42) 48%, rgba(255, 255, 255, 0) 74%)',
    orbC: 'radial-gradient(circle at 50% 50%, rgba(45, 212, 191, 0.40) 0%, rgba(167, 243, 208, 0.52) 50%, rgba(255, 255, 255, 0) 76%)',
  },
];

const SLIDE_DURATION_MS = 6500;
const SMOOTH_EASE_IN_OUT: [number, number, number, number] = [0.42, 0, 0.2, 1];

// In-memory JSON cache so switching between Lottie animations is completely instant with zero flicker
const lottieJsonCache = new Map<string, Record<string, unknown>>();

interface LottieStageProps {
  path: string;
}

const LottieStage: React.FC<LottieStageProps> = ({ path }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let anim: AnimationItem | null = null;

    const mount = (animationData: Record<string, unknown>) => {
      if (cancelled || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      anim = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        animationData: structuredClone(animationData),
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
        },
      });
    };

    const cached = lottieJsonCache.get(path);
    if (cached) {
      mount(cached);
    } else {
      fetch(path)
        .then((res) => res.json())
        .then((data: Record<string, unknown>) => {
          lottieJsonCache.set(path, data);
          mount(data);
        })
        .catch(() => {
          // Graceful fallback if offline
        });
    }

    return () => {
      cancelled = true;
      if (anim) {
        anim.destroy();
      }
    };
  }, [path]);

  return <div ref={containerRef} className="w-full h-full" aria-hidden="true" />;
};

const GoogleIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75z"
    />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  targetSection,
  onClose,
  onAuthSuccess,
  onContinueAsGuest,
}) => {
  const {
    signingIn,
    authError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    clearAuthError,
  } = useFirebaseAuth();

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // Preload both Lottie JSONs once modal opens so slide transitions are instantaneous
  useEffect(() => {
    if (!open) return;
    SHOWCASE_SLIDES.forEach((slide) => {
      if (!lottieJsonCache.has(slide.lottiePath)) {
        fetch(slide.lottiePath)
          .then((r) => r.json())
          .then((data: Record<string, unknown>) => lottieJsonCache.set(slide.lottiePath, data))
          .catch(() => {});
      }
    });
  }, [open]);

  // Smooth one-by-one auto-advance between the two Lottie animations
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [open, activeSlideIdx]);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      clearAuthError();
    }
  }, [open, initialMode, clearAuthError]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleGoogleClick = async () => {
    const signedInUser = await signInWithGoogle();
    if (signedInUser) {
      onAuthSuccess();
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    const result =
      mode === 'signup'
        ? await signUpWithEmail(name, email, password)
        : await signInWithEmail(email, password);
    if (result) {
      onAuthSuccess();
    }
  };

  const destinationName = useMemo(
    () => (targetSection ? SECTION_LABELS[targetSection] : 'FocusX Workspace'),
    [targetSection]
  );

  const activeSlide = SHOWCASE_SLIDES[activeSlideIdx];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: SMOOTH_EASE_IN_OUT }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-white/80 backdrop-blur-[10px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focusx-auth-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.38, ease: SMOOTH_EASE_IN_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1020px] rounded-[32px] overflow-hidden border border-black/[0.07] dark:border-white/15 shadow-[0_32px_90px_-24px_rgba(30,24,54,0.22),0_10px_28px_-10px_rgba(30,24,54,0.10)] grid grid-cols-1 lg:grid-cols-12 my-auto"
          >
            {/* FULL-MODAL CONTINUOUSLY MOVING THEME-SYNCED COLOR SHADE BACKGROUND */}
            <div aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
              {/* Smoothly cross-fading base gradient wash synced to active Lottie animation */}
              {SHOWCASE_SLIDES.map((slide, idx) => (
                <motion.div
                  key={`base-${slide.id}`}
                  initial={false}
                  animate={{ opacity: activeSlideIdx === idx ? 1 : 0 }}
                  transition={{ duration: 1.25, ease: SMOOTH_EASE_IN_OUT }}
                  className="absolute inset-0"
                  style={{ background: slide.baseBg }}
                />
              ))}

              {/* Dark-mode atmospheric tint overlay so dark theme stays serene */}
              <div className="hidden dark:block absolute inset-0 bg-[#120F1C]/68" />

              {/* Continuously drifting color-shade orbs morphing smoothly with active animation theme */}
              {SHOWCASE_SLIDES.map((slide, idx) => (
                <motion.div
                  key={`orbs-${slide.id}`}
                  initial={false}
                  animate={{ opacity: activeSlideIdx === idx ? 1 : 0 }}
                  transition={{ duration: 1.3, ease: SMOOTH_EASE_IN_OUT }}
                  className="absolute inset-0"
                >
                  <div
                    className="fx-auth-orb-a absolute -top-[22%] -left-[12%] w-[64%] h-[78%] rounded-full blur-[68px]"
                    style={{ background: slide.orbA }}
                  />
                  <div
                    className="fx-auth-orb-b absolute -bottom-[24%] right-[-10%] w-[62%] h-[76%] rounded-full blur-[72px]"
                    style={{ background: slide.orbB }}
                  />
                  <div
                    className="fx-auth-orb-c absolute top-[18%] left-[32%] w-[48%] h-[62%] rounded-full blur-[64px]"
                    style={{ background: slide.orbC }}
                  />
                </motion.div>
              ))}
            </div>

            {/* LEFT SIDE: One-by-One Lottie Animation Stage with Smooth Ease-In-Out Build Transitions */}
            <div className="relative z-10 lg:col-span-6 min-h-[360px] lg:min-h-[610px] flex flex-col justify-between p-6 sm:p-8 select-none">
              {/* Top FocusX Brand Emblem */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-[#1A1624]/80 border border-white/75 dark:border-white/15 shadow-xs">
                  <FocusXMark className="w-5 h-5" />
                  <span className="fx-lemon text-xs font-bold tracking-wide text-[#141218] dark:text-[#F5EFF3]">
                    Focus<span className="text-[#006948] dark:text-[#6EE7B7]">X</span>
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.span
                    key={activeSlide.tag}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.45, ease: SMOOTH_EASE_IN_OUT }}
                    className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white/75 dark:bg-[#1A1624]/75 border border-white/70 dark:border-white/15 text-[11px] font-semibold text-[#2E2738] dark:text-[#E5DCE9]"
                  >
                    {activeSlide.tag}
                  </motion.span>
                </AnimatePresence>
              </div>

              {/* Center One-by-One Lottie Animation Stage with Smooth Ease-In-Out Entrance & Exit */}
              <div className="flex-1 flex flex-col items-center justify-center my-4">
                <div className="relative w-full max-w-[360px] h-[240px] sm:h-[290px] flex items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeSlide.id}
                      initial={{ opacity: 0, y: 20, scale: 0.92, filter: 'blur(5px)' }}
                      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -16, scale: 0.94, filter: 'blur(4px)' }}
                      transition={{ duration: 0.65, ease: SMOOTH_EASE_IN_OUT }}
                      className="w-full h-full flex items-center justify-center"
                    >
                      <LottieStage path={activeSlide.lottiePath} />
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Matching Animated Caption */}
                <div className="w-full max-w-[390px] text-center mt-2 min-h-[78px] flex flex-col items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`caption-${activeSlide.id}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.55, ease: SMOOTH_EASE_IN_OUT }}
                      className="space-y-1.5"
                    >
                      <h3 className="fx-lemon text-lg sm:text-xl font-bold text-[#15121E] dark:text-[#F8F4FA] leading-snug">
                        {activeSlide.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-[#3E374B] dark:text-[#CEC5D6] leading-relaxed">
                        {activeSlide.subtitle}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Bottom Slide Progress Bars (visual rhythm + optional click to switch) */}
              <div className="flex items-center justify-center gap-2.5">
                {SHOWCASE_SLIDES.map((slide, idx) => {
                  const isActive = idx === activeSlideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveSlideIdx(idx)}
                      aria-label={`Show ${slide.tag} animation`}
                      className="group relative h-2 rounded-full overflow-hidden bg-black/12 dark:bg-white/18 transition-all duration-300 cursor-pointer"
                      style={{ width: isActive ? 48 : 16 }}
                    >
                      {isActive && (
                        <motion.span
                          key={`progress-${slide.id}-${activeSlideIdx}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: SLIDE_DURATION_MS / 1000, ease: 'linear' }}
                          style={{
                            transformOrigin: 'left center',
                            backgroundColor: slide.accentHex,
                          }}
                          className="absolute inset-0 rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT SIDE: Inset Curved Liquid Glass Login Card (with visible breathing space at top, right, and bottom) */}
            <div className="relative z-10 lg:col-span-6 p-4 pt-0 sm:p-5 sm:pt-0 lg:py-5 lg:pr-5 lg:pl-2 flex flex-col justify-center">
              <div className="fx-auth-liquid-glass relative w-full h-full rounded-[26px] sm:rounded-[28px] p-6 sm:p-7 lg:p-8 flex flex-col justify-center overflow-hidden">
                {/* Close Button tucked cleanly inside top-right of the curved glass card */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close sign in window"
                  className="absolute top-4 right-4 z-20 w-8 h-8 rounded-xl bg-white/70 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 border border-white/60 dark:border-white/15 text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="relative z-10">
                  <div className="mb-5 pr-8">
                    <div
                      className="text-xs font-semibold mb-1.5 transition-colors duration-700"
                      style={{ color: activeSlide.accentHex }}
                    >
                      {destinationName}
                    </div>
                    <h2
                      id="focusx-auth-title"
                      className="fx-lemon text-2xl sm:text-[26px] font-bold text-[#141218] dark:text-[#F5EFF3] leading-tight"
                    >
                      {mode === 'login' ? 'Welcome back' : 'Create your account'}
                    </h2>
                    <p className="text-sm text-[#4F4759] dark:text-[#C4B7C9] mt-1.5">
                      {mode === 'login'
                        ? 'Sign in with Firebase to sync your focus sessions, tasks, and preferences.'
                        : 'Join FocusX to save your study streak, tasks, and notes to your account.'}
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div className="grid grid-cols-2 p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] mb-5">
                    {(['login', 'signup'] as const).map((tab) => {
                      const active = mode === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => {
                            setMode(tab);
                            clearAuthError();
                          }}
                          className={`relative py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            active
                              ? 'text-[#141218] dark:text-[#F5EFF3]'
                              : 'text-[#5C5366] dark:text-[#B5A8BE] hover:text-[#141218] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="focusx-auth-mode-bg"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 bg-white/95 dark:bg-[#2B2438] rounded-lg shadow-xs"
                            />
                          )}
                          <span className="relative z-10">
                            {tab === 'login' ? 'Log In' : 'Sign Up'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Primary Google Sign-In Button */}
                  <motion.button
                    type="button"
                    disabled={signingIn}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleGoogleClick}
                    className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-white/90 hover:bg-white dark:bg-[#231D30]/90 dark:hover:bg-[#2C253B] border border-white/80 dark:border-white/15 text-[#141218] dark:text-[#F5EFF3] text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
                  </motion.button>

                  {/* Divider */}
                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-black/10 dark:bg-white/14" />
                    <span className="text-[11px] font-medium text-[#6B6275] dark:text-[#ACA0B5]">
                      or with email
                    </span>
                    <div className="flex-1 h-px bg-black/10 dark:bg-white/14" />
                  </div>

                  {/* Email / Password Form */}
                  <form onSubmit={handleEmailSubmit} className="space-y-3">
                    <AnimatePresence initial={false}>
                      {mode === 'signup' && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.24, ease: FLOW_EASE }}
                          className="overflow-hidden"
                        >
                          <label className="block text-xs font-semibold text-[#3C3545] dark:text-[#D1C6DA] mb-1">
                            Full Name
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="Gaurav Kumar"
                              required={mode === 'signup'}
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/82 dark:bg-[#1B1726]/80 border border-black/10 dark:border-white/14 text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#8E8499] outline-none focus:bg-white dark:focus:bg-[#221D30] focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div>
                      <label className="block text-xs font-semibold text-[#3C3545] dark:text-[#D1C6DA] mb-1">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@university.edu"
                          required
                          autoComplete="email"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/82 dark:bg-[#1B1726]/80 border border-black/10 dark:border-white/14 text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#8E8499] outline-none focus:bg-white dark:focus:bg-[#221D30] focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#3C3545] dark:text-[#D1C6DA] mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={
                            mode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                          }
                          required
                          minLength={6}
                          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white/82 dark:bg-[#1B1726]/80 border border-black/10 dark:border-white/14 text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#8E8499] outline-none focus:bg-white dark:focus:bg-[#221D30] focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C7286] hover:text-[#141218] dark:hover:text-white cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {authError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#FFF1F2]/95 dark:bg-[#3A1922]/95 border border-[#FECDD3] dark:border-[#7F1D1D] px-3.5 py-2.5 text-xs text-[#9F1239] dark:text-[#FDA4AF] leading-relaxed"
                      >
                        {authError}
                      </div>
                    )}

                    <motion.button
                      type="submit"
                      disabled={signingIn}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      className="group w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#141218] hover:bg-[#006948] dark:bg-[#006948] dark:hover:bg-[#059669] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
                    >
                      <HoverRollText
                        text={
                          signingIn
                            ? 'Please wait...'
                            : mode === 'login'
                              ? 'Log In to FocusX'
                              : 'Create FocusX Account'
                        }
                      />
                      <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                    </motion.button>
                  </form>

                  <div className="mt-4 pt-3.5 border-t border-black/10 dark:border-white/12 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#5C5366] dark:text-[#B5A8BE]">
                      Just exploring right now?
                    </span>
                    <button
                      type="button"
                      onClick={onContinueAsGuest}
                      className="font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                    >
                      Continue as guest
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

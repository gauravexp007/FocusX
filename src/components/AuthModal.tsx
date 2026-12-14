import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import lottie, { AnimationItem } from 'lottie-web';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { SectionId } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
  UsernameAvailability,
} from '../utils/firebaseSync';
import {
  fetchUsernameFastFromRTDB,
  getCachedUsernameForUid,
  setCachedUsernameForUid,
} from '../utils/realtimeDbSync';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  targetSection?: SectionId | null;
  onClose: () => void;
  onAuthSuccess: () => void;
  onUsernameClaimed?: (username: string, fullName?: string) => Promise<boolean>;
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
  haloGlow: string;
  // Bright white-theme moving background color shades matched to each Lottie animation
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
    haloGlow:
      'radial-gradient(circle, rgba(66, 95, 236, 0.22) 0%, rgba(248, 163, 162, 0.14) 52%, rgba(255, 255, 255, 0) 74%)',
    baseBg: 'linear-gradient(135deg, #FFFFFF 0%, #F5F7FF 52%, #FFF7F5 100%)',
    orbA: 'radial-gradient(circle at 42% 42%, rgba(66, 95, 236, 0.44) 0%, rgba(113, 9, 181, 0.24) 48%, rgba(255, 255, 255, 0) 74%)',
    orbB: 'radial-gradient(circle at 52% 48%, rgba(252, 114, 26, 0.34) 0%, rgba(248, 163, 162, 0.38) 46%, rgba(255, 255, 255, 0) 74%)',
    orbC: 'radial-gradient(circle at 50% 50%, rgba(62, 54, 199, 0.28) 0%, rgba(207, 224, 250, 0.56) 50%, rgba(255, 255, 255, 0) 76%)',
  },
  {
    id: 'study',
    lottiePath: '/lottie/study.json',
    tag: 'Deep Study Mode',
    title: 'Calm, Distraction-Free Study Flow',
    subtitle:
      'Pair timed Pomodoro sprints with organized notes, reading sessions, and steady streaks.',
    accentHex: '#006948',
    haloGlow:
      'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(115, 72, 224, 0.14) 52%, rgba(255, 255, 255, 0) 74%)',
    baseBg: 'linear-gradient(135deg, #FFFFFF 0%, #F2FDF7 48%, #F8F5FF 100%)',
    orbA: 'radial-gradient(circle at 44% 44%, rgba(111, 246, 133, 0.50) 0%, rgba(16, 185, 129, 0.26) 48%, rgba(255, 255, 255, 0) 74%)',
    orbB: 'radial-gradient(circle at 50% 50%, rgba(115, 72, 224, 0.34) 0%, rgba(196, 181, 253, 0.38) 48%, rgba(255, 255, 255, 0) 74%)',
    orbC: 'radial-gradient(circle at 50% 50%, rgba(45, 212, 191, 0.32) 0%, rgba(167, 243, 208, 0.46) 50%, rgba(255, 255, 255, 0) 76%)',
  },
];

const SLIDE_DURATION_MS = 6800;
const BUILDUP_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SMOOTH_EASE_IN_OUT: [number, number, number, number] = [0.42, 0, 0.2, 1];

// In-memory JSON cache so switching between Lottie animations is instantaneous with zero flicker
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
  onUsernameClaimed,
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
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');
  const [needsUsernameStep, setNeedsUsernameStep] = useState(false);
  const [claimingUsername, setClaimingUsername] = useState(false);
  const [resolvingProfile, setResolvingProfile] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingGoogleUid, setPendingGoogleUid] = useState<string | null>(null);
  const [pendingGoogleName, setPendingGoogleName] = useState<string>('');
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
      setNeedsUsernameStep(false);
      setResolvingProfile(false);
      setLocalError(null);
      setPendingGoogleUid(null);
      clearAuthError();
    }
  }, [open, initialMode, clearAuthError]);

  // Live debounced uniqueness validation for mandatory @username during Sign Up or Google onboarding
  useEffect(() => {
    if (!open || (mode !== 'signup' && !needsUsernameStep)) return;
    const raw = username.trim();
    const cleaned = normalizeUsername(raw);
    if (!raw) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsernameFormat(cleaned)) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(cleaned, pendingGoogleUid);
      if (!cancelled) {
        setUsernameStatus(result === 'idle' ? 'available' : result);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, mode, needsUsernameStep, open, pendingGoogleUid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !needsUsernameStep) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, needsUsernameStep]);

  const checkExistingUsernameForUid = async (uid: string): Promise<string> => {
    // 0ms fast path: returning user already cached on this browser
    const cached = getCachedUsernameForUid(uid);
    if (cached) return cached;

    // Parallel race: tiny 20-byte RTDB username node vs Firestore user doc (IndexedDB-cached)
    const firestoreRead = (async (): Promise<string> => {
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (!snap.exists()) return '';
        const existing = normalizeUsername(String((snap.data() as { username?: string }).username || ''));
        return isValidUsernameFormat(existing) ? existing : '';
      } catch {
        return '';
      }
    })();

    const rtdbRead = fetchUsernameFastFromRTDB(uid).catch(() => '');

    // Resolve immediately as soon as either source finds a valid username (with 2.2s safety cap)
    const found = await new Promise<string>((resolve) => {
      let settled = false;
      let pending = 2;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve('');
        }
      }, 2200);

      const handleCandidate = (val: string) => {
        if (settled) return;
        if (val && isValidUsernameFormat(val)) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
          return;
        }
        pending -= 1;
        if (pending === 0) {
          settled = true;
          window.clearTimeout(timer);
          resolve('');
        }
      };

      firestoreRead.then(handleCandidate);
      rtdbRead.then(handleCandidate);
    });

    if (found) {
      setCachedUsernameForUid(uid, found);
    }
    return found;
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    const signedInUser = await signInWithGoogle();
    if (!signedInUser) return;

    // Instant 0ms entry for returning users on this device
    if (getCachedUsernameForUid(signedInUser.uid)) {
      onAuthSuccess();
      return;
    }

    setResolvingProfile(true);
    try {
      const existingUsername = await checkExistingUsernameForUid(signedInUser.uid);
      if (existingUsername) {
        onAuthSuccess();
        return;
      }

      // First-time Google user (or no username yet): require choosing a unique @username
      const seed = normalizeUsername(
        (signedInUser.email?.split('@')[0] || signedInUser.displayName || 'scholar').replace(/\./g, '_')
      );
      setPendingGoogleUid(signedInUser.uid);
      setPendingGoogleName(signedInUser.displayName || '');
      setUsername(seed.length >= 3 ? seed : '');
      setNeedsUsernameStep(true);
    } finally {
      setResolvingProfile(false);
    }
  };

  const handleClaimGoogleUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleaned = normalizeUsername(username);
    if (!isValidUsernameFormat(cleaned)) {
      setLocalError('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    if (usernameStatus === 'taken') {
      setLocalError(`@${cleaned} is already taken. Please pick another unique username.`);
      return;
    }
    setClaimingUsername(true);
    try {
      const availability = await checkUsernameAvailability(cleaned, pendingGoogleUid);
      if (availability === 'taken') {
        setUsernameStatus('taken');
        setLocalError(`@${cleaned} is already taken. Please pick another unique username.`);
        return;
      }
      if (onUsernameClaimed) {
        const ok = await onUsernameClaimed(cleaned, pendingGoogleName || undefined);
        if (!ok) {
          setUsernameStatus('taken');
          setLocalError(`@${cleaned} was just claimed. Please choose another username.`);
          return;
        }
      }
      if (pendingGoogleUid) {
        setCachedUsernameForUid(pendingGoogleUid, cleaned);
      }
      setNeedsUsernameStep(false);
      onAuthSuccess();
    } finally {
      setClaimingUsername(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password) return;

    if (mode === 'signup') {
      const cleaned = normalizeUsername(username);
      if (!isValidUsernameFormat(cleaned)) {
        setLocalError('Please choose a valid unique username (3–24 lowercase letters, numbers, or _).');
        return;
      }
      if (usernameStatus === 'taken') {
        setLocalError(`@${cleaned} is already taken. Please try another username.`);
        return;
      }
      const result = await signUpWithEmail(name, email, password, cleaned);
      if (result) {
        if (onUsernameClaimed) {
          await onUsernameClaimed(cleaned, name.trim() || undefined);
        }
        onAuthSuccess();
      }
      return;
    }

    const result = await signInWithEmail(email, password);
    if (result) {
      const existingUsername = await checkExistingUsernameForUid(result.uid);
      if (!existingUsername) {
        setPendingGoogleUid(result.uid);
        setPendingGoogleName(result.displayName || '');
        const seed = normalizeUsername((result.email?.split('@')[0] || 'scholar').replace(/\./g, '_'));
        setUsername(seed.length >= 3 ? seed : '');
        setNeedsUsernameStep(true);
        return;
      }
      onAuthSuccess();
    }
  };

  const destinationName = useMemo(
    () => (targetSection ? SECTION_LABELS[targetSection] : 'FocusX Workspace'),
    [targetSection]
  );

  const activeSlide = SHOWCASE_SLIDES[activeSlideIdx];

  const authModal = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: SMOOTH_EASE_IN_OUT }}
          onClick={onClose}
          data-lenis-prevent
          className="fixed inset-0 z-[94] flex items-center justify-center p-3 sm:p-5 bg-white/86 backdrop-blur-[12px] overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focusx-auth-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.32, ease: BUILDUP_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[920px] max-h-[88dvh] rounded-[28px] overflow-y-auto overflow-x-hidden bg-white border border-black/[0.07] shadow-[0_32px_90px_-24px_rgba(30,24,54,0.20),0_10px_28px_-10px_rgba(30,24,54,0.08)] grid grid-cols-1 lg:grid-cols-12 text-[#141218]"
          >
            {/* FULL-MODAL CONTINUOUSLY MOVING THEME-SYNCED COLOR SHADE BACKGROUND (PURE WHITE THEME) */}
            <div aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
              {/* Smoothly cross-fading light base gradient wash synced to active Lottie animation */}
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

            {/* LEFT SIDE: Enlarged One-by-One Lottie Animation Stage with Staged Build-Up Transitions */}
            <div className="relative z-10 lg:col-span-6 min-h-[400px] lg:min-h-[630px] flex flex-col justify-between p-5 sm:p-7 select-none">
              {/* Top FocusX Brand Emblem & Animated Slide Tag */}
              <div className="flex items-center justify-between gap-2">
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: BUILDUP_EASE }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/85 border border-white/90 shadow-xs"
                >
                  <FocusXMark className="w-5 h-5" />
                  <span className="fx-lemon text-xs font-bold tracking-wide text-[#141218]">
                    Focus<span className="text-[#006948]">X</span>
                  </span>
                </motion.div>

                <AnimatePresence mode="wait">
                  <motion.span
                    key={activeSlide.tag}
                    initial={{ opacity: 0, y: 10, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.94 }}
                    transition={{ duration: 0.5, delay: 0.08, ease: BUILDUP_EASE }}
                    className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white/82 border border-white/90 text-[11px] font-semibold text-[#2E2738] shadow-xs"
                  >
                    {activeSlide.tag}
                  </motion.span>
                </AnimatePresence>
              </div>

              {/* Center One-by-One Enlarged Lottie Animation Stage with Multi-Stage Build-Up */}
              <div
                className="flex-1 flex flex-col items-center justify-center my-2"
                style={{ perspective: '1100px' }}
              >
                <div className="relative w-full max-w-[440px] h-[285px] sm:h-[350px] flex items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeSlide.id}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      className="relative w-full h-full flex items-center justify-center"
                    >
                      {/* Stage 1 Build-Up: Soft ambient halo bloom behind the Lottie */}
                      <motion.div
                        aria-hidden="true"
                        variants={{
                          hidden: { opacity: 0, scale: 0.62 },
                          visible: {
                            opacity: 1,
                            scale: 1,
                            transition: { duration: 0.72, ease: BUILDUP_EASE },
                          },
                          exit: {
                            opacity: 0,
                            scale: 0.75,
                            transition: { duration: 0.36, ease: SMOOTH_EASE_IN_OUT },
                          },
                        }}
                        className="absolute inset-4 rounded-full pointer-events-none"
                        style={{ background: activeSlide.haloGlow }}
                      />

                      {/* Stage 2 Build-Up: Lottie animation rises, scales, tilts smoothly into focus */}
                      <motion.div
                        variants={{
                          hidden: {
                            opacity: 0,
                            y: 36,
                            scale: 0.80,
                            rotateX: 12,
                            filter: 'blur(8px)',
                          },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            rotateX: 0,
                            filter: 'blur(0px)',
                            transition: {
                              duration: 0.82,
                              delay: 0.08,
                              ease: BUILDUP_EASE,
                            },
                          },
                          exit: {
                            opacity: 0,
                            y: -26,
                            scale: 0.88,
                            rotateX: -8,
                            filter: 'blur(6px)',
                            transition: {
                              duration: 0.44,
                              ease: SMOOTH_EASE_IN_OUT,
                            },
                          },
                        }}
                        className="relative z-10 w-full h-full flex items-center justify-center"
                        style={{ transformOrigin: 'center bottom', willChange: 'transform, opacity, filter' }}
                      >
                        <LottieStage path={activeSlide.lottiePath} />
                      </motion.div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Stage 3 Build-Up: Staggered Title & Subtitle Glide */}
                <div className="w-full max-w-[400px] text-center mt-1 min-h-[76px] flex flex-col items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`caption-${activeSlide.id}`}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      className="space-y-1.5"
                    >
                      <motion.h3
                        variants={{
                          hidden: { opacity: 0, y: 18, filter: 'blur(4px)' },
                          visible: {
                            opacity: 1,
                            y: 0,
                            filter: 'blur(0px)',
                            transition: { duration: 0.62, delay: 0.2, ease: BUILDUP_EASE },
                          },
                          exit: {
                            opacity: 0,
                            y: -12,
                            filter: 'blur(3px)',
                            transition: { duration: 0.34, ease: SMOOTH_EASE_IN_OUT },
                          },
                        }}
                        className="fx-lemon text-lg sm:text-xl font-bold text-[#15121E] leading-snug"
                      >
                        {activeSlide.title}
                      </motion.h3>
                      <motion.p
                        variants={{
                          hidden: { opacity: 0, y: 14 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            transition: { duration: 0.62, delay: 0.32, ease: BUILDUP_EASE },
                          },
                          exit: {
                            opacity: 0,
                            y: -8,
                            transition: { duration: 0.3, ease: SMOOTH_EASE_IN_OUT },
                          },
                        }}
                        className="text-xs sm:text-[13px] text-[#453D52] leading-relaxed"
                      >
                        {activeSlide.subtitle}
                      </motion.p>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Bottom Slide Progress Bars */}
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {SHOWCASE_SLIDES.map((slide, idx) => {
                  const isActive = idx === activeSlideIdx;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveSlideIdx(idx)}
                      aria-label={`Show ${slide.tag} animation`}
                      className="group relative h-2 rounded-full overflow-hidden bg-black/10 transition-all duration-300 cursor-pointer"
                      style={{ width: isActive ? 50 : 16 }}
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

            {/* RIGHT SIDE: Inset Curved White Liquid Glass Login Card (with visible space at top, right, and bottom) */}
            <div className="relative z-10 lg:col-span-6 p-4 pt-0 sm:p-5 sm:pt-0 lg:py-5 lg:pr-5 lg:pl-2 flex flex-col justify-center">
              <div className="fx-auth-liquid-glass relative w-full h-full rounded-[26px] sm:rounded-[28px] p-6 sm:p-7 lg:p-8 flex flex-col justify-center overflow-hidden text-[#141218]">
                {/* Close Button tucked cleanly inside top-right of the curved glass card */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close sign in window"
                  className="absolute top-4 right-4 z-20 w-8 h-8 rounded-xl bg-white/80 hover:bg-white border border-black/[0.08] text-[#1F1A1E] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="relative z-10">
                  {needsUsernameStep ? (
                    <form onSubmit={handleClaimGoogleUsername} className="space-y-4">
                      <div className="pr-8">
                        <div
                          className="text-xs font-semibold mb-1.5"
                          style={{ color: activeSlide.accentHex }}
                        >
                          One Last Step
                        </div>
                        <h2
                          id="focusx-auth-title"
                          className="fx-lemon text-2xl sm:text-[26px] font-bold text-[#141218] leading-tight"
                        >
                          Choose your @username
                        </h2>
                        <p className="text-sm text-[#4F4759] mt-1.5">
                          Pick a unique FocusX username so classmates and friends can find and follow your profile.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                          Unique Username <span className="text-[#E11D6C]">*</span>
                        </label>
                        <div className="relative">
                          <AtSign className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            required
                            autoFocus
                            maxLength={24}
                            value={username}
                            onChange={(e) => {
                              setLocalError(null);
                              setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                            }}
                            placeholder="gaurav_focus"
                            className={`w-full pl-10 pr-9 py-2.5 rounded-xl bg-white/90 border text-sm text-[#141218] placeholder:text-[#8E8499] outline-none focus:bg-white transition-colors ${
                              usernameStatus === 'taken' || usernameStatus === 'invalid'
                                ? 'border-[#E11D6C] focus:border-[#E11D6C]'
                                : usernameStatus === 'available' || usernameStatus === 'owned'
                                  ? 'border-[#10B981] focus:border-[#006948]'
                                  : 'border-black/[0.10] focus:border-[#006948]'
                            }`}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2">
                            {usernameStatus === 'checking' && (
                              <Loader2 className="w-4 h-4 text-[#7C7286] animate-spin" />
                            )}
                            {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                              <CheckCircle2 className="w-4 h-4 text-[#006948]" />
                            )}
                            {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                              <AlertCircle className="w-4 h-4 text-[#E11D6C]" />
                            )}
                          </span>
                        </div>
                        <div className="mt-1.5 min-h-[16px] text-[11px]">
                          {usernameStatus === 'checking' && (
                            <span className="text-[#6E6678]">Checking availability...</span>
                          )}
                          {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                            <span className="text-[#006948] font-medium">
                              @{username} is available
                            </span>
                          )}
                          {usernameStatus === 'taken' && (
                            <span className="text-[#E11D6C] font-medium">
                              @{username} is already taken — try another
                            </span>
                          )}
                          {usernameStatus === 'invalid' && (
                            <span className="text-[#B45309]">
                              Use 3–24 lowercase letters, numbers, or underscores
                            </span>
                          )}
                          {usernameStatus === 'idle' && (
                            <span className="text-[#7C7286]">
                              3–24 lowercase letters, numbers, or underscores
                            </span>
                          )}
                        </div>
                      </div>

                      {(localError || authError) && (
                        <div
                          role="alert"
                          className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs text-[#9F1239] leading-relaxed"
                        >
                          {localError || authError}
                        </div>
                      )}

                      <motion.button
                        type="submit"
                        disabled={
                          claimingUsername ||
                          usernameStatus === 'checking' ||
                          usernameStatus === 'taken' ||
                          !isValidUsernameFormat(username)
                        }
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        className="group w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-55 shadow-sm"
                      >
                        <span>
                          {claimingUsername ? 'Claiming username...' : 'Claim Username & Continue'}
                        </span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                      </motion.button>
                    </form>
                  ) : (
                    <>
                      <div className="mb-5 pr-8">
                        <div
                          className="text-xs font-semibold mb-1.5 transition-colors duration-700"
                          style={{ color: activeSlide.accentHex }}
                        >
                          {destinationName}
                        </div>
                        <h2
                          id="focusx-auth-title"
                          className="fx-lemon text-2xl sm:text-[26px] font-bold text-[#141218] leading-tight"
                        >
                          {mode === 'login' ? 'Welcome back' : 'Create your account'}
                        </h2>
                        <p className="text-sm text-[#4F4759] mt-1.5">
                          {mode === 'login'
                            ? 'Sign in to sync your focus sessions, tasks, notes, and profile.'
                            : 'Claim your unique @username and join FocusX.'}
                        </p>
                      </div>

                      {/* Mode Switcher */}
                      <div className="grid grid-cols-2 p-1 rounded-xl bg-black/[0.05] mb-4">
                        {(['login', 'signup'] as const).map((tab) => {
                          const active = mode === tab;
                          return (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => {
                                setMode(tab);
                                setLocalError(null);
                                clearAuthError();
                              }}
                              className={`relative py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                active
                                  ? 'text-[#141218]'
                                  : 'text-[#5C5366] hover:text-[#141218]'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="focusx-auth-mode-bg"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  className="absolute inset-0 bg-white rounded-lg shadow-xs"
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
                        disabled={signingIn || resolvingProfile}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleGoogleClick}
                        className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white hover:bg-[#FAFAFC] border border-black/[0.10] text-[#141218] text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {signingIn || resolvingProfile ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#006948]" />
                        ) : (
                          <GoogleIcon />
                        )}
                        <span>
                          {resolvingProfile
                            ? 'Opening workspace...'
                            : signingIn
                              ? 'Connecting...'
                              : 'Continue with Google'}
                        </span>
                      </motion.button>

                      {/* Divider */}
                      <div className="flex items-center gap-3 my-4">
                        <div className="flex-1 h-px bg-black/[0.09]" />
                        <span className="text-[11px] font-medium text-[#6B6275]">
                          or with email
                        </span>
                        <div className="flex-1 h-px bg-black/[0.09]" />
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
                              className="overflow-hidden space-y-3"
                            >
                              <div>
                                <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                                  Full Name <span className="text-[#E11D6C]">*</span>
                                </label>
                                <div className="relative">
                                  <UserIcon className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Gaurav Kumar"
                                    required={mode === 'signup'}
                                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/90 border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#8E8499] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                                  Unique Username <span className="text-[#E11D6C]">*</span>
                                </label>
                                <div className="relative">
                                  <AtSign className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    maxLength={24}
                                    value={username}
                                    onChange={(e) => {
                                      setLocalError(null);
                                      setUsername(
                                        e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')
                                      );
                                    }}
                                    placeholder="gaurav_focus"
                                    required={mode === 'signup'}
                                    className={`w-full pl-10 pr-9 py-2.5 rounded-xl bg-white/90 border text-sm text-[#141218] placeholder:text-[#8E8499] outline-none focus:bg-white transition-colors ${
                                      usernameStatus === 'taken' || usernameStatus === 'invalid'
                                        ? 'border-[#E11D6C] focus:border-[#E11D6C]'
                                        : usernameStatus === 'available' || usernameStatus === 'owned'
                                          ? 'border-[#10B981] focus:border-[#006948]'
                                          : 'border-black/[0.10] focus:border-[#006948]'
                                    }`}
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                                    {usernameStatus === 'checking' && (
                                      <Loader2 className="w-4 h-4 text-[#7C7286] animate-spin" />
                                    )}
                                    {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                                      <CheckCircle2 className="w-4 h-4 text-[#006948]" />
                                    )}
                                    {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                                      <AlertCircle className="w-4 h-4 text-[#E11D6C]" />
                                    )}
                                  </span>
                                </div>
                                <div className="mt-1 min-h-[15px] text-[11px]">
                                  {usernameStatus === 'checking' && (
                                    <span className="text-[#6E6678]">Checking availability...</span>
                                  )}
                                  {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                                    <span className="text-[#006948] font-medium">
                                      @{username} is available
                                    </span>
                                  )}
                                  {usernameStatus === 'taken' && (
                                    <span className="text-[#E11D6C] font-medium">
                                      Username taken — choose another
                                    </span>
                                  )}
                                  {usernameStatus === 'invalid' && (
                                    <span className="text-[#B45309]">
                                      3–24 lowercase letters, numbers, or _
                                    </span>
                                  )}
                                  {usernameStatus === 'idle' && (
                                    <span className="text-[#7C7286]">
                                      Mandatory unique handle (e.g. alex_studies)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <div>
                          <label className="block text-xs font-semibold text-[#3C3545] mb-1">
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
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/90 border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#8E8499] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#3C3545] mb-1">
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
                              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white/90 border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#8E8499] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((s) => !s)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7C7286] hover:text-[#141218] cursor-pointer"
                            >
                              {showPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {(localError || authError) && (
                          <div
                            role="alert"
                            className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs text-[#9F1239] leading-relaxed"
                          >
                            {localError || authError}
                          </div>
                        )}

                        <motion.button
                          type="submit"
                          disabled={
                            signingIn ||
                            (mode === 'signup' &&
                              (usernameStatus === 'checking' ||
                                usernameStatus === 'taken' ||
                                !isValidUsernameFormat(username)))
                          }
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          className="group w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-55 shadow-sm mt-1"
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
                    </>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(authModal, document.body);
};

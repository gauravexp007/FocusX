import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Brain,
  Check,
  CheckSquare,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Mail,
  RotateCcw,
  Sparkles,
  User as UserIcon,
  Wind,
  X,
} from 'lucide-react';
import { SectionId } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';
import {
  SHADER_GRADIENT_PALETTES,
  ShaderGradientCanvas,
  ShaderGradientPalette,
} from './ShaderGradientCanvas';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  targetSection?: SectionId | null;
  onClose: () => void;
  onAuthSuccess: () => void;
  onContinueAsGuest: () => void;
}

type PlaygroundTab = 'math' | 'breath' | 'tasks';

interface MathChallenge {
  prompt: string;
  answer: number;
  options: number[];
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

const MINI_TASKS = [
  { id: 'mt-1', label: 'Complete 25m deep focus sprint', tag: 'Focus' },
  { id: 'mt-2', label: 'Review Organic Chem notes', tag: 'Notes' },
  { id: 'mt-3', label: 'Read 15 pages in Reading Studio', tag: 'Reading' },
];

function generateMathChallenge(level: number): MathChallenge {
  const max = Math.min(28, 10 + level * 2);
  const a = Math.floor(Math.random() * max) + 4;
  const b = Math.floor(Math.random() * max) + 3;
  const useSub = level > 1 && Math.random() > 0.62;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  const answer = useSub ? hi - lo : a + b;
  const prompt = useSub ? `${hi} - ${lo}` : `${a} + ${b}`;

  const distractors = new Set<number>([answer]);
  while (distractors.size < 3) {
    const delta = (Math.floor(Math.random() * 7) + 1) * (Math.random() > 0.5 ? 1 : -1);
    const candidate = Math.max(1, answer + delta);
    if (candidate !== answer) distractors.add(candidate);
  }
  const options = Array.from(distractors).sort(() => Math.random() - 0.5);
  return { prompt, answer, options };
}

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

  // Interactive ShaderGradient & FocusX Playground state
  const [palette, setPalette] = useState<ShaderGradientPalette>(SHADER_GRADIENT_PALETTES[0]);
  const [pulseSignal, setPulseSignal] = useState(0);
  const [pulseOrigin, setPulseOrigin] = useState({ x: 0.5, y: 0.5 });
  const [activeTab, setActiveTab] = useState<PlaygroundTab>('math');

  // Mini-game 1: Math Spark
  const [mathStreak, setMathStreak] = useState(0);
  const [mathBest, setMathBest] = useState(0);
  const [mathChallenge, setMathChallenge] = useState<MathChallenge>(() => generateMathChallenge(0));
  const [mathFeedback, setMathFeedback] = useState<'hit' | 'miss' | null>(null);

  // Mini-game 2: Focus Breath & Ripple Orb
  const [rippleCount, setRippleCount] = useState(0);
  const [orbPressed, setOrbPressed] = useState(false);

  // Mini-game 3: Dust-Dissolve Checklist
  const [doneTaskIds, setDoneTaskIds] = useState<string[]>([]);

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

  const fireWave = useCallback((x = 0.5, y = 0.5) => {
    setPulseOrigin({ x, y });
    setPulseSignal((s) => s + 1);
  }, []);

  const handleSelectPalette = (next: ShaderGradientPalette) => {
    setPalette(next);
    fireWave(0.5, 0.5);
  };

  const handleMathPick = (choice: number) => {
    if (choice === mathChallenge.answer) {
      const nextStreak = mathStreak + 1;
      setMathStreak(nextStreak);
      setMathBest((b) => Math.max(b, nextStreak));
      setMathFeedback('hit');
      fireWave(0.5, 0.45);
      window.setTimeout(() => {
        setMathChallenge(generateMathChallenge(nextStreak));
        setMathFeedback(null);
      }, 240);
    } else {
      setMathStreak(0);
      setMathFeedback('miss');
      window.setTimeout(() => setMathFeedback(null), 320);
    }
  };

  const handlePulseOrb = () => {
    setRippleCount((c) => c + 1);
    setOrbPressed(true);
    fireWave(0.5, 0.52);
    window.setTimeout(() => setOrbPressed(false), 380);
  };

  const handleToggleMiniTask = (id: string) => {
    setDoneTaskIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      fireWave(0.5, 0.6);
      return [...prev, id];
    });
  };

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

  const breathPhase =
    rippleCount % 3 === 0 ? 'Tap to inhale' : rippleCount % 3 === 1 ? 'Hold calm' : 'Release & ripple';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: FLOW_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#141218]/65 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focusx-auth-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.34, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[980px] rounded-[28px] overflow-hidden bg-white dark:bg-[#16131D] border border-black/10 dark:border-white/12 shadow-[0_32px_90px_-20px_rgba(12,10,18,0.55)] grid grid-cols-1 lg:grid-cols-12 my-auto"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in window"
              className="absolute top-4 right-4 z-30 w-9 h-9 rounded-xl bg-[#F4EFF3] hover:bg-[#E7DDE4] dark:bg-[#252030] dark:hover:bg-[#312A3F] text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* LEFT PANE: Interactive FocusX Showcase over Live 3D WebGL ShaderGradient Background (gradient is ONLY in background, never over text) */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const rx = (e.clientX - rect.left) / Math.max(rect.width, 1);
                const ry = (e.clientY - rect.top) / Math.max(rect.height, 1);
                fireWave(rx, ry);
              }}
              className="relative lg:col-span-6 min-h-[380px] lg:min-h-[600px] overflow-hidden flex flex-col justify-between p-5 sm:p-6 select-none cursor-crosshair"
            >
              {/* Isolated Three.js ShaderGradient Background Layer */}
              <div className="absolute inset-0 z-0 pointer-events-none">
                <ShaderGradientCanvas
                  palette={palette}
                  pulseSignal={pulseSignal}
                  pulseOrigin={pulseOrigin}
                  speed={orbPressed ? 1.4 : 0.78}
                />
              </div>

              {/* Top Bar inside Showcase: Solid high-contrast pill-free cards so text NEVER sits directly over raw gradient */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 flex items-center justify-between gap-2 cursor-default"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white text-[#141218] shadow-sm border border-black/5">
                  <FocusXMark className="w-5 h-5" />
                  <span className="fx-lemon text-xs font-bold tracking-wide">
                    Focus<span className="text-[#006948]">X</span> Playground
                  </span>
                </div>

                {/* ShaderGradient Mood Switcher */}
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white shadow-sm border border-black/5"
                  aria-label="Shader gradient mood selector"
                >
                  {SHADER_GRADIENT_PALETTES.map((p) => {
                    const active = p.id === palette.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPalette(p)}
                        title={`Shader mood: ${p.label}`}
                        aria-label={`Switch background gradient to ${p.label}`}
                        className={`w-5 h-5 rounded-md transition-transform cursor-pointer ${
                          active
                            ? 'ring-2 ring-[#141218] ring-offset-1 scale-110'
                            : 'opacity-80 hover:opacity-100 hover:scale-105'
                        }`}
                        style={{ background: p.swatch }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Center Interactive FocusX Mini-Playground Card (Crisp opaque white card — NO backdrop-blur over WebGL, NO gradient over text) */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 my-5 bg-white text-[#141218] rounded-2xl p-4 sm:p-5 shadow-[0_20px_50px_-14px_rgba(12,10,18,0.34)] border border-black/8 cursor-default"
              >
                {/* Interactive Playground Mode Tabs */}
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F4F2F6] mb-4">
                  {[
                    { id: 'math' as const, label: 'Math Spark', icon: Brain },
                    { id: 'breath' as const, label: 'Calm Wave', icon: Wind },
                    { id: 'tasks' as const, label: 'Mini Tasks', icon: CheckSquare },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id);
                          fireWave(0.5, 0.5);
                        }}
                        className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#141218] shadow-xs'
                            : 'text-[#665E6E] hover:text-[#141218]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Playground Content */}
                <AnimatePresence mode="wait" initial={false}>
                  {activeTab === 'math' && (
                    <motion.div
                      key="pg-math"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: FLOW_EASE }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6678]">
                            Quick Focus Warm-Up
                          </div>
                          <div className="text-xs text-[#6E6678] mt-0.5">
                            Solve to ripple the 3D shader behind you
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#006948]">
                            <Flame className="w-3.5 h-3.5" />
                            {mathStreak}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-[#F5F3F7] text-[#4E4656]">
                            Best {mathBest}
                          </span>
                        </div>
                      </div>

                      <motion.div
                        key={mathChallenge.prompt}
                        initial={{ scale: 0.96, opacity: 0.5 }}
                        animate={{
                          scale: mathFeedback === 'hit' ? 1.04 : 1,
                          x: mathFeedback === 'miss' ? [0, -6, 6, -4, 0] : 0,
                          opacity: 1,
                        }}
                        transition={{ duration: 0.25 }}
                        className={`rounded-xl py-4 px-4 text-center border transition-colors ${
                          mathFeedback === 'hit'
                            ? 'bg-[#ECFDF5] border-[#10B981]/50'
                            : mathFeedback === 'miss'
                              ? 'bg-[#FFF1F2] border-[#F43F5E]/40'
                              : 'bg-[#FAF8FB] border-black/6'
                        }`}
                      >
                        <div className="fx-lemon text-2xl sm:text-3xl font-bold text-[#141218] tabular-nums">
                          {mathChallenge.prompt} = ?
                        </div>
                      </motion.div>

                      <div className="grid grid-cols-3 gap-2">
                        {mathChallenge.options.map((opt) => (
                          <motion.button
                            key={opt}
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => handleMathPick(opt)}
                            className="py-2.5 rounded-xl bg-[#141218] hover:bg-[#006948] text-white font-bold text-sm tabular-nums transition-colors cursor-pointer"
                          >
                            {opt}
                          </motion.button>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'breath' && (
                    <motion.div
                      key="pg-breath"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: FLOW_EASE }}
                      className="flex flex-col items-center text-center py-2 gap-3"
                    >
                      <div className="text-xs font-medium text-[#6E6678]">
                        Tap the FocusX orb to send waves into the 3D shader
                      </div>

                      <motion.button
                        type="button"
                        onClick={handlePulseOrb}
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.92 }}
                        animate={{
                          scale: orbPressed ? 1.1 : 1,
                        }}
                        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                        className="relative w-28 h-28 rounded-full flex items-center justify-center text-white font-bold shadow-lg cursor-pointer"
                        style={{ background: palette.swatch }}
                      >
                        <span className="w-20 h-20 rounded-full bg-white text-[#141218] flex flex-col items-center justify-center shadow-inner">
                          <Sparkles className="w-5 h-5 text-[#006948] mb-0.5" />
                          <span className="fx-lemon text-xs tabular-nums">{rippleCount}</span>
                        </span>
                      </motion.button>

                      <div className="flex items-center gap-3 text-xs font-semibold text-[#141218]">
                        <span>{breathPhase}</span>
                        <span className="text-[#9E95A6]">·</span>
                        <span className="text-[#006948] tabular-nums">{rippleCount} waves sent</span>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'tasks' && (
                    <motion.div
                      key="pg-tasks"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: FLOW_EASE }}
                      className="space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#6E6678]">
                          Check off study sprints ({doneTaskIds.length}/{MINI_TASKS.length})
                        </span>
                        {doneTaskIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDoneTaskIds([])}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006948] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        {MINI_TASKS.map((t) => {
                          const done = doneTaskIds.includes(t.id);
                          return (
                            <motion.button
                              key={t.id}
                              type="button"
                              whileTap={{ scale: 0.98 }}
                              onClick={() => handleToggleMiniTask(t.id)}
                              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                done
                                  ? 'bg-[#ECFDF5] border-[#10B981]/40 opacity-75'
                                  : 'bg-[#FAF8FB] hover:bg-[#F3EFF6] border-black/6'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    done
                                      ? 'bg-[#006948] border-[#006948] text-white'
                                      : 'bg-white border-[#CBD5E1]'
                                  }`}
                                >
                                  {done && <Check className="w-3 h-3" />}
                                </span>
                                <span
                                  className={`text-xs font-semibold truncate ${
                                    done ? 'line-through text-[#6E6678]' : 'text-[#141218]'
                                  }`}
                                >
                                  {t.label}
                                </span>
                              </span>
                              <span className="text-[11px] font-medium text-[#6E6678] shrink-0">
                                {t.tag}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Bottom Caption Card (Clean solid surface — never text directly over gradient) */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative z-10 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white text-[#141218] shadow-sm border border-black/5 cursor-default"
              >
                <div className="text-xs font-medium text-[#4E4656]">
                  Click anywhere on the gradient background to ripple ·{' '}
                  <span className="font-semibold text-[#141218]">{palette.label}</span>
                </div>
                <span className="text-[11px] font-semibold text-[#006948] shrink-0">
                  Interactive
                </span>
              </div>
            </div>

            {/* RIGHT PANE: Clean High-Contrast Login & Sign Up Form (Zero gradient over text) */}
            <div className="lg:col-span-6 p-6 sm:p-8 lg:p-9 bg-white dark:bg-[#16131D] flex flex-col justify-center">
              <div className="mb-6 pr-8">
                <div className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] mb-1.5">
                  {destinationName}
                </div>
                <h2
                  id="focusx-auth-title"
                  className="fx-lemon text-2xl sm:text-[26px] font-bold text-[#141218] dark:text-[#F5EFF3] leading-tight"
                >
                  {mode === 'login' ? 'Welcome back' : 'Create your account'}
                </h2>
                <p className="text-sm text-[#635969] dark:text-[#B5A8B2] mt-1.5">
                  {mode === 'login'
                    ? 'Sign in with Firebase to sync your focus sessions, tasks, and preferences.'
                    : 'Join FocusX to save your study streak, tasks, and notes to your account.'}
                </p>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4EFF3] dark:bg-[#221D2B] mb-5">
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
                          : 'text-[#6E6473] dark:text-[#9D8F99] hover:text-[#141218] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="focusx-auth-mode-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 bg-white dark:bg-[#2E283A] rounded-lg shadow-xs"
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
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-white hover:bg-[#FAF7F9] dark:bg-[#211C2A] dark:hover:bg-[#2A2436] border border-[#E2D7DF] dark:border-[#362F43] text-[#141218] dark:text-[#F5EFF3] text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                <GoogleIcon />
                <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
              </motion.button>

              {/* Divider */}
              <div className="flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-[#EAE0E6] dark:bg-[#2D2737]" />
                <span className="text-[11px] font-medium text-[#8A7D8C] dark:text-[#968A9C]">
                  or with email
                </span>
                <div className="flex-1 h-px bg-[#EAE0E6] dark:bg-[#2D2737]" />
              </div>

              {/* Email / Password Form */}
              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                <AnimatePresence initial={false}>
                  {mode === 'signup' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22, ease: FLOW_EASE }}
                      className="overflow-hidden"
                    >
                      <label className="block text-xs font-semibold text-[#4B414E] dark:text-[#C4B7C1] mb-1">
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-[#8A7D8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Gaurav Kumar"
                          required={mode === 'signup'}
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF7F9] dark:bg-[#211C2A] border border-[#E5DBE2] dark:border-[#342D40] text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#9C909E] outline-none focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label className="block text-xs font-semibold text-[#4B414E] dark:text-[#C4B7C1] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8A7D8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@university.edu"
                      required
                      autoComplete="email"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF7F9] dark:bg-[#211C2A] border border-[#E5DBE2] dark:border-[#342D40] text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#9C909E] outline-none focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B414E] dark:text-[#C4B7C1] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8A7D8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#FAF7F9] dark:bg-[#211C2A] border border-[#E5DBE2] dark:border-[#342D40] text-sm text-[#141218] dark:text-[#F5EFF3] placeholder:text-[#9C909E] outline-none focus:border-[#006948] dark:focus:border-[#6EE7B7] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A7D8C] hover:text-[#141218] dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FFF1F2] dark:bg-[#3A1922] border border-[#FECDD3] dark:border-[#7F1D1D] px-3.5 py-2.5 text-xs text-[#9F1239] dark:text-[#FDA4AF] leading-relaxed"
                  >
                    {authError}
                  </div>
                )}

                <motion.button
                  type="submit"
                  disabled={signingIn}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  className="group w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#141218] hover:bg-[#006948] dark:bg-[#006948] dark:hover:bg-[#059669] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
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

              <div className="mt-5 pt-4 border-t border-[#EFE7EC] dark:border-[#2A2434] flex items-center justify-between gap-2 text-xs">
                <span className="text-[#786D7D] dark:text-[#9D8F99]">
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

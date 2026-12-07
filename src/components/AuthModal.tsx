import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  Lock,
  Mail,
  TrendingUp,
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

const WEEKLY_FOCUS_DATA = [
  { day: 'Mon', hours: 3.2, pct: 56, score: 88, topic: 'Linear Algebra' },
  { day: 'Tue', hours: 4.1, pct: 72, score: 91, topic: 'Organic Chem' },
  { day: 'Wed', hours: 3.6, pct: 64, score: 89, topic: 'Cognitive Psych' },
  { day: 'Thu', hours: 5.2, pct: 92, score: 96, topic: 'Deep Focus Peak' },
  { day: 'Fri', hours: 4.4, pct: 78, score: 93, topic: 'Calculus II' },
  { day: 'Sat', hours: 2.9, pct: 50, score: 86, topic: 'Reading Sprint' },
  { day: 'Sun', hours: 4.0, pct: 70, score: 92, topic: 'Weekly Review' },
];

const EQ_HEIGHTS = [42, 74, 58, 92, 66, 82, 48];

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

  // Hover-only state for the Focus Mode & Study Analysis showcase
  const [focusCardHovered, setFocusCardHovered] = useState(false);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number>(3);
  const [analyticsHovered, setAnalyticsHovered] = useState(false);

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

  const activeDay = WEEKLY_FOCUS_DATA[hoveredDayIdx] ?? WEEKLY_FOCUS_DATA[3];
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = focusCardHovered ? ringCircumference * 0.16 : ringCircumference * 0.34;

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

            {/* LEFT PANE: Calm Hover-Reactive Focus Mode & Study Analysis Preview */}
            <div className="relative lg:col-span-6 min-h-[380px] lg:min-h-[600px] overflow-hidden flex flex-col justify-between p-5 sm:p-6 select-none bg-[#F8F3F6] dark:bg-[#1C1825] border-b lg:border-b-0 lg:border-r border-[#EAE0E6] dark:border-[#2B2436]">
              {/* Subtle static architectural dot grid (no animated gradient) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 z-0 pointer-events-none opacity-45 dark:opacity-25"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(163, 38, 91, 0.16) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              />

              {/* Top Brand Header Card (Solid white surface — never gradient over text) */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white text-[#141218] shadow-sm border border-black/6">
                  <FocusXMark className="w-5 h-5" />
                  <span className="fx-lemon text-xs font-bold tracking-wide">
                    Focus<span className="text-[#006948]">X</span>
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#4E4656] text-[11px] font-semibold shadow-sm border border-black/6">
                  <TrendingUp className="w-3.5 h-3.5 text-[#006948]" />
                  <span>Focus &amp; Analysis</span>
                </div>
              </div>

              {/* Center Stack: Hover-Reactive Focus Mode Card + Study Analysis Card */}
              <div className="relative z-10 my-5 flex flex-col gap-3.5">
                {/* 1. Focus Mode Preview Card (hover-only animation) */}
                <motion.div
                  onMouseEnter={() => setFocusCardHovered(true)}
                  onMouseLeave={() => setFocusCardHovered(false)}
                  animate={{
                    y: focusCardHovered ? -4 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  className="bg-white text-[#141218] rounded-2xl p-4 sm:p-5 shadow-[0_18px_42px_-16px_rgba(12,10,18,0.34)] border border-black/8"
                >
                  <div className="flex items-center justify-between gap-4">
                    {/* Animated SVG Focus Progress Ring */}
                    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                      <svg
                        viewBox="0 0 92 92"
                        className="w-full h-full -rotate-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx="46"
                          cy="46"
                          r="38"
                          stroke="#EEF2F0"
                          strokeWidth="6.5"
                          fill="none"
                        />
                        <motion.circle
                          cx="46"
                          cy="46"
                          r="38"
                          stroke={focusCardHovered ? '#006948' : '#E11D6C'}
                          strokeWidth="6.5"
                          strokeLinecap="round"
                          fill="none"
                          strokeDasharray={ringCircumference}
                          animate={{
                            strokeDashoffset: ringOffset,
                          }}
                          transition={{ duration: 0.7, ease: FLOW_EASE }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="fx-lemon text-base font-bold text-[#141218] tabular-nums">
                          {focusCardHovered ? '20:45' : '25:00'}
                        </span>
                        <span className="text-[10px] font-medium text-[#6E6678]">
                          {focusCardHovered ? 'In Flow' : 'Deep Block'}
                        </span>
                      </div>
                    </div>

                    {/* Focus Session Details & Hover-Responsive Acoustic Bars */}
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#006948]">
                          <Clock className="w-3.5 h-3.5" />
                          Focus Mode
                        </span>
                        <span className="text-[11px] font-medium text-[#6E6678] tabular-nums">
                          Block 3 / 4
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-bold text-[#141218] truncate">
                          Organic Chemistry · Deep Session
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-xs text-[#6E6678] mt-0.5">
                          <Headphones className="w-3.5 h-3.5 text-[#A3265B]" />
                          <span>Library Rain · 40Hz Focus Hum</span>
                        </div>
                      </div>

                      {/* Subtle Acoustic Wave Bars that smoothly expand on hover */}
                      <div className="flex items-end gap-1.5 h-6 pt-1" aria-hidden="true">
                        {EQ_HEIGHTS.map((h, i) => (
                          <motion.span
                            key={i}
                            animate={{
                              height: focusCardHovered
                                ? `${Math.min(100, h + ((i % 3) * 14 + 10))}%`
                                : `${Math.max(26, Math.round(h * 0.55))}%`,
                            }}
                            transition={{
                              duration: 0.45,
                              delay: i * 0.035,
                              ease: FLOW_EASE,
                            }}
                            className="w-1.5 rounded-full bg-gradient-to-t from-[#006948] to-[#2DD4BF]"
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* 2. Study Analysis Card (hover over any bar to inspect day cadence) */}
                <motion.div
                  onMouseEnter={() => setAnalyticsHovered(true)}
                  onMouseLeave={() => setAnalyticsHovered(false)}
                  animate={{
                    y: analyticsHovered ? -4 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  className="bg-white text-[#141218] rounded-2xl p-4 sm:p-5 shadow-[0_18px_42px_-16px_rgba(12,10,18,0.34)] border border-black/8 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-[#006948]" />
                      <span className="text-xs font-bold text-[#141218]">
                        Weekly Focus Analysis
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#006948] tabular-nums">
                      {activeDay.day} · {activeDay.hours.toFixed(1)}h · {activeDay.score}% Flow
                    </div>
                  </div>

                  {/* Interactive Hover-Only Weekly Cadence Bars */}
                  <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2 px-1">
                    {WEEKLY_FOCUS_DATA.map((item, idx) => {
                      const isSelected = idx === hoveredDayIdx;
                      return (
                        <div
                          key={item.day}
                          onMouseEnter={() => setHoveredDayIdx(idx)}
                          className="h-full flex flex-col items-center justify-end gap-1.5 cursor-default"
                        >
                          <div className="w-full flex-1 flex items-end justify-center">
                            <motion.div
                              animate={{
                                height: `${isSelected ? Math.min(100, item.pct + 10) : item.pct}%`,
                                scaleX: isSelected ? 1.08 : 1,
                              }}
                              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                              className={`w-full max-w-[26px] rounded-t-lg transition-colors duration-200 ${
                                isSelected
                                  ? 'bg-[#006948]'
                                  : 'bg-[#E6ECE9] hover:bg-[#99DFC5]'
                              }`}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-semibold transition-colors ${
                              isSelected ? 'text-[#006948]' : 'text-[#7C7286]'
                            }`}
                          >
                            {item.day}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Compact Focus Metrics Strip with Hover Micro-Lift */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-black/6">
                    {[
                      { label: 'Weekly Deep Work', value: '27.4 hrs', accent: 'text-[#006948]' },
                      { label: 'Focus Efficiency', value: `${activeDay.score}%`, accent: 'text-[#A3265B]' },
                      { label: 'Active Streak', value: '14 days', accent: 'text-[#EA580C]' },
                    ].map((metric) => (
                      <motion.div
                        key={metric.label}
                        whileHover={{ y: -2 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                        className="rounded-xl bg-[#F8F6FA] border border-black/5 px-2.5 py-2"
                      >
                        <div className={`fx-lemon text-xs font-bold tabular-nums ${metric.accent}`}>
                          {metric.value}
                        </div>
                        <div className="text-[10px] text-[#6E6678] mt-0.5 truncate">
                          {metric.label}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              </div>

              {/* Bottom Calm Summary Strip (Solid white surface) */}
              <div className="relative z-10 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white text-[#141218] shadow-sm border border-black/6">
                <div className="text-xs font-medium text-[#4E4656] truncate">
                  {activeDay.topic} — calm deep focus with clear daily analytics
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006948] shrink-0">
                  <Flame className="w-3.5 h-3.5" />
                  14d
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

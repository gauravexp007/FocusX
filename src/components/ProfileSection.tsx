import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  Save,
  Sun,
} from 'lucide-react';
import { UserPreferences } from '../types';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
  UsernameAvailability,
} from '../utils/firebaseSync';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_SPRING, flowItem, staggerContainer } from './MotionPrimitives';

interface ProfileSectionProps {
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSavePreferences?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  totalNotes: number;
  totalHours: number;
  streakDays: number;
  totalPulse: number;
  onResetAllData: () => void;
  onNotify: (msg: string) => void;
  firebaseUser?: {
    uid?: string;
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
    emailVerified: boolean;
  } | null;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onSignOut?: () => void;
  onResendVerification?: () => void;
}

const NEU_INPUT_CLASS =
  'fx-neu-inset w-full rounded-xl px-3.5 py-2.5 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] dark:placeholder:text-[#7D7182] outline-none focus:ring-2 focus:ring-[#A3265B]/35 dark:focus:ring-[#FFB1C6]/35 transition-shadow';

export const ProfileSection: React.FC<ProfileSectionProps> = ({
  preferences,
  onUpdatePreferences,
  onSavePreferences,
  isDark,
  onToggleTheme,
  totalNotes,
  totalHours,
  streakDays,
  totalPulse,
  onResetAllData,
  onNotify,
  firebaseUser,
  onOpenAuthModal,
  onSignOut,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');

  useEffect(() => {
    const raw = (preferences.username || '').trim();
    const normalized = normalizeUsername(raw);
    if (!raw) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsernameFormat(normalized)) {
      setUsernameStatus('invalid');
      return;
    }
    if (!firebaseUser) {
      setUsernameStatus('available');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(normalized, firebaseUser.uid);
      if (!cancelled) setUsernameStatus(result);
    }, 360);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [preferences.username, firebaseUser]);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6 max-w-5xl"
    >
      {/* Top Identity Dossier */}
      <motion.section
        variants={flowItem}
        data-no-wobble="true"
        className="relative overflow-hidden fx-surface-tinted rounded-3xl p-6 lg:p-8 flex flex-col gap-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            <div className="fx-neu-raised p-1.5 rounded-2xl shrink-0">
              {firebaseUser?.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={preferences.studentName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover"
                />
              ) : (
                <ScholarAvatar name={preferences.studentName} size="lg" tone="rose" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="fx-lemon text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                {preferences.studentName}
              </h1>
              <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-0.5 truncate">
                <span className="font-semibold text-[#A3265B] dark:text-[#FFB1C6]">
                  {preferences.handle}
                </span>
                {' · '}
                {preferences.institution}
                {' · '}
                {preferences.major}
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={onToggleTheme}
            className="fx-neu-raised inline-flex items-center gap-2 self-start sm:self-center px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#A3265B]" />}
            {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </motion.button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-5 border-t border-[#DED6E3]/80 dark:border-white/[0.06]">
          {[
            { label: 'Focus Logged', value: `${totalHours.toFixed(0)}h` },
            { label: 'Study Notes', value: `${totalNotes}` },
            { label: 'Cognitive Score', value: `${totalPulse.toLocaleString()}` },
            { label: 'Active Streak', value: `${streakDays} days` },
          ].map((stat) => (
            <motion.div
              key={stat.label}
              whileHover={{ y: -2 }}
              transition={FLOW_SPRING}
              className="fx-neu-inset rounded-2xl p-4"
            >
              <div className="font-display text-xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                {stat.value}
              </div>
              <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* Settings Grid */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          data-no-wobble="true"
          className="fx-card rounded-3xl p-6 flex flex-col gap-5"
        >
          <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            FocusX Academic Profile
          </h2>

          <div className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Display Name</span>
              <input
                type="text"
                value={preferences.studentName}
                onChange={(e) => onUpdatePreferences({ studentName: e.target.value })}
                className={NEU_INPUT_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                Unique Username
              </span>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#8A7177] dark:text-[#9D8F99] pointer-events-none">
                  @
                </span>
                <input
                  type="text"
                  maxLength={24}
                  value={preferences.username || ''}
                  onChange={(e) => {
                    const cleaned = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
                    onUpdatePreferences({
                      username: cleaned,
                      handle: cleaned ? `@${cleaned}` : preferences.handle,
                    });
                  }}
                  placeholder="your_unique_username"
                  className={`${NEU_INPUT_CLASS} pl-8 pr-9`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  {usernameStatus === 'checking' && (
                    <Loader2 className="w-4 h-4 text-[#8A7177] animate-spin" />
                  )}
                  {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                    <CheckCircle2 className="w-4 h-4 text-[#006948] dark:text-[#6EE7B7]" />
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                    <AlertCircle className="w-4 h-4 text-[#E11D6C]" />
                  )}
                </span>
              </div>
              {usernameStatus === 'taken' && (
                <span className="text-[11px] text-[#E11D6C] font-medium">
                  Username already taken — try another.
                </span>
              )}
              {usernameStatus === 'invalid' && (
                <span className="text-[11px] text-[#B45309] dark:text-[#FBBF24]">
                  Use 3–24 lowercase letters, numbers, or underscores.
                </span>
              )}
              {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                <span className="text-[11px] text-[#006948] dark:text-[#6EE7B7]">
                  {usernameStatus === 'owned' ? 'Your reserved unique username' : 'Username is available'}
                </span>
              )}
            </label>

            <div className="flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                  Phone Number
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({ showPhonePublicly: !preferences.showPhonePublicly })
                  }
                  className={`fx-neu-raised inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    preferences.showPhonePublicly
                      ? 'text-[#006948] dark:text-[#6EE7B7]'
                      : 'text-[#574146] dark:text-[#B5A8B2]'
                  }`}
                >
                  {preferences.showPhonePublicly ? (
                    <>
                      <Eye className="w-3 h-3" />
                      Shown to others
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3" />
                      Hidden from others
                    </>
                  )}
                </button>
              </div>
              <input
                type="tel"
                maxLength={24}
                value={preferences.phoneNumber || ''}
                onChange={(e) => onUpdatePreferences({ phoneNumber: e.target.value })}
                placeholder="+91 98765 43210"
                className={NEU_INPUT_CLASS}
              />
            </div>

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Bio</span>
              <textarea
                rows={2}
                maxLength={260}
                value={preferences.bio || ''}
                onChange={(e) => onUpdatePreferences({ bio: e.target.value })}
                placeholder="Share your study focus, goals, or interests..."
                className={`${NEU_INPUT_CLASS} resize-none`}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                  Major / Program
                </span>
                <input
                  type="text"
                  value={preferences.major}
                  onChange={(e) => onUpdatePreferences({ major: e.target.value })}
                  className={NEU_INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Institution</span>
                <input
                  type="text"
                  value={preferences.institution}
                  onChange={(e) => onUpdatePreferences({ institution: e.target.value })}
                  className={NEU_INPUT_CLASS}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Location</span>
                <input
                  type="text"
                  maxLength={80}
                  value={preferences.location || ''}
                  onChange={(e) => onUpdatePreferences({ location: e.target.value })}
                  placeholder="City, Country"
                  className={NEU_INPUT_CLASS}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Website</span>
                <input
                  type="text"
                  maxLength={200}
                  value={preferences.website || ''}
                  onChange={(e) => onUpdatePreferences({ website: e.target.value })}
                  placeholder="https://yoursite.com"
                  className={NEU_INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        </section>

        <section
          data-no-wobble="true"
          className="fx-card rounded-3xl p-6 flex flex-col gap-5"
        >
          <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            Study Rhythm Targets
          </h2>

          <div className="flex flex-col gap-3.5">
            <div className="fx-neu-inset flex items-center justify-between px-4 py-3 rounded-2xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Daily Focus Goal</span>
              <select
                value={preferences.dailyGoalHours}
                onChange={(e) => onUpdatePreferences({ dailyGoalHours: Number(e.target.value) })}
                className="fx-neu-raised rounded-xl px-3 py-1.5 font-mono font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {[3, 4, 5, 6, 8].map((h) => (
                  <option key={h} value={h} className="bg-[#f4f1f7] dark:bg-[#1e1a28]">
                    {h}.0 hrs
                  </option>
                ))}
              </select>
            </div>

            <div className="fx-neu-inset flex items-center justify-between px-4 py-3 rounded-2xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Default Pomodoro Block</span>
              <select
                value={preferences.defaultFocusMinutes}
                onChange={(e) => onUpdatePreferences({ defaultFocusMinutes: Number(e.target.value) })}
                className="fx-neu-raised rounded-xl px-3 py-1.5 font-mono font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {[15, 25, 45, 50].map((m) => (
                  <option key={m} value={m} className="bg-[#f4f1f7] dark:bg-[#1e1a28]">
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div className="fx-neu-inset flex items-center justify-between px-4 py-3 rounded-2xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Annual Reading Goal</span>
              <select
                value={preferences.readingGoalBooks}
                onChange={(e) => onUpdatePreferences({ readingGoalBooks: Number(e.target.value) })}
                className="fx-neu-raised rounded-xl px-3 py-1.5 font-mono font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {[12, 18, 24, 36, 50].map((n) => (
                  <option key={n} value={n} className="bg-[#f4f1f7] dark:bg-[#1e1a28]">
                    {n} books
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-3 pt-1 text-xs">
              <button
                type="button"
                role="switch"
                aria-checked={preferences.autoSyncOcr}
                onClick={() => onUpdatePreferences({ autoSyncOcr: !preferences.autoSyncOcr })}
                className="fx-neu-inset flex items-center justify-between px-4 py-3.5 rounded-2xl cursor-pointer text-left"
              >
                <span className="text-[#1F1A1E] dark:text-[#F5EFF3] font-medium">
                  Auto-save Handwriting Studio drafts
                </span>
                <span
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    preferences.autoSyncOcr
                      ? 'bg-[#006948] dark:bg-[#58CD9B]'
                      : 'fx-neu-inset'
                  }`}
                >
                  <span
                    className={`fx-neu-raised absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-200 ${
                      preferences.autoSyncOcr ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={preferences.weeklyDigest}
                onClick={() => onUpdatePreferences({ weeklyDigest: !preferences.weeklyDigest })}
                className="fx-neu-inset flex items-center justify-between px-4 py-3.5 rounded-2xl cursor-pointer text-left"
              >
                <span className="text-[#1F1A1E] dark:text-[#F5EFF3] font-medium">
                  Weekly study summary digest
                </span>
                <span
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    preferences.weeklyDigest
                      ? 'bg-[#006948] dark:bg-[#58CD9B]'
                      : 'fx-neu-inset'
                  }`}
                >
                  <span
                    className={`fx-neu-raised absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-200 ${
                      preferences.weeklyDigest ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        </section>
      </motion.div>

      {/* Neumorphic Footer Actions & Sign Out */}
      <motion.div
        variants={flowItem}
        data-no-wobble="true"
        className="fx-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5">
          {!confirmReset ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setConfirmReset(true)}
              className="fx-neu-raised inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#93000A] dark:text-[#FCA5A5] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Workspace Data
            </motion.button>
          ) : (
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#BA1A1A] text-white cursor-pointer whitespace-nowrap shadow-sm"
              >
                Confirm Reset
              </motion.button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="fx-neu-raised px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              if (onSavePreferences) {
                onSavePreferences();
              } else {
                onNotify('FocusX academic profile & study targets saved.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00573B] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer shadow-sm whitespace-nowrap transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </motion.button>

          {firebaseUser ? (
            onSignOut && (
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={onSignOut}
                className="fx-neu-raised inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:text-[#E11D6C] dark:hover:text-[#FF7AA9] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </motion.button>
            )
          ) : (
            onOpenAuthModal && (
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onOpenAuthModal('login')}
                className="fx-neu-raised inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                Log In / Sign Up
              </motion.button>
            )
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

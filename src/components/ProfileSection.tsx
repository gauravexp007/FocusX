import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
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
  onResendVerification,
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
    if (!firebaseUser || !firebaseUser.emailVerified) {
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
        className="relative overflow-hidden fx-surface-tinted rounded-3xl p-6 lg:p-8 flex flex-col gap-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            {firebaseUser?.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={preferences.studentName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover shadow-sm border border-[#EAE0E5] dark:border-[#342D3E]"
              />
            ) : (
              <ScholarAvatar name={preferences.studentName} size="lg" tone="rose" />
            )}
            <div>
              <h1 className="fx-lemon text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                {preferences.studentName}
              </h1>
              <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-0.5">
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
            className="inline-flex items-center gap-2 self-start sm:self-center px-4 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#25202D] border border-[#EAE0E5] dark:border-[#342D3E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer shadow-xs"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#A3265B]" />}
            {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </motion.button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#EAE0E5] dark:border-[#2E2837]">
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
              className="bg-white/95 dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#322C3C] rounded-xl p-3.5"
            >
              <div className="font-display text-xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                {stat.value}
              </div>
              <div className="text-xs text-[#8A7177] dark:text-[#9D8F99] mt-0.5">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* FocusX Firebase Account & Cloud Sync */}
      <motion.section
        variants={flowItem}
        className="fx-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-[#0D3326] text-[#006948] dark:text-[#6EE7B7] flex items-center justify-center shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              FocusX Cloud Account
            </h2>
            {firebaseUser ? (
              <div className="text-xs text-[#574146] dark:text-[#B5A8B2] mt-0.5 space-y-1">
                <p>
                  Signed in as{' '}
                  <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    {firebaseUser.email || firebaseUser.displayName}
                  </span>
                </p>
                {!firebaseUser.emailVerified ? (
                  <p className="text-[#B45309] dark:text-[#FBBF24]">
                    Please verify your email to enable Firestore cloud sync.{' '}
                    {onResendVerification && (
                      <button
                        type="button"
                        onClick={onResendVerification}
                        className="inline-flex items-center gap-1 font-semibold underline cursor-pointer ml-1"
                      >
                        <MailCheck className="w-3.5 h-3.5" />
                        Resend verification email
                      </button>
                    )}
                  </p>
                ) : (
                  <p className="text-[#006948] dark:text-[#6EE7B7] font-medium">
                    Profile, tasks, and focus sessions sync with your Firebase account.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#574146] dark:text-[#B5A8B2] mt-0.5">
                Sign in with Google or Email to back up your FocusX workspace to the cloud.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {firebaseUser ? (
            onSignOut && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F3E7EE] hover:bg-[#E7D5E0] dark:bg-[#26212E] dark:hover:bg-[#322B3D] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer transition-colors"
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#141218] hover:bg-[#006948] dark:bg-[#006948] dark:hover:bg-[#059669] text-white cursor-pointer transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Log In / Sign Up
              </motion.button>
            )
          )}
        </div>
      </motion.section>

      {/* Settings Grid */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="fx-card rounded-2xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            FocusX Academic Profile
          </h2>

          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Display Name</span>
              <input
                type="text"
                value={preferences.studentName}
                onChange={(e) => onUpdatePreferences({ studentName: e.target.value })}
                className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                Unique Username
              </span>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#8A7177] dark:text-[#9D8F99]">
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
                  className="w-full bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl pl-8 pr-9 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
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
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                  Phone Number
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({ showPhonePublicly: !preferences.showPhonePublicly })
                  }
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    preferences.showPhonePublicly
                      ? 'bg-[#ECFDF5] text-[#006948] dark:bg-[#0D3326] dark:text-[#6EE7B7]'
                      : 'bg-[#F3E7EE] text-[#574146] dark:bg-[#26212E] dark:text-[#B5A8B2]'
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
                className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
              />
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Bio</span>
              <textarea
                rows={2}
                maxLength={260}
                value={preferences.bio || ''}
                onChange={(e) => onUpdatePreferences({ bio: e.target.value })}
                placeholder="Share your study focus, goals, or interests..."
                className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B] resize-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                  Major / Program
                </span>
                <input
                  type="text"
                  value={preferences.major}
                  onChange={(e) => onUpdatePreferences({ major: e.target.value })}
                  className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Institution</span>
                <input
                  type="text"
                  value={preferences.institution}
                  onChange={(e) => onUpdatePreferences({ institution: e.target.value })}
                  className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Location</span>
                <input
                  type="text"
                  maxLength={80}
                  value={preferences.location || ''}
                  onChange={(e) => onUpdatePreferences({ location: e.target.value })}
                  placeholder="City, Country"
                  className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Website</span>
                <input
                  type="text"
                  maxLength={200}
                  value={preferences.website || ''}
                  onChange={(e) => onUpdatePreferences({ website: e.target.value })}
                  placeholder="https://yoursite.com"
                  className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
                />
              </label>
            </div>
          </div>
        </section>

        <section className="fx-card rounded-2xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            Study Rhythm Targets
          </h2>

          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between bg-[#FCF1F6] dark:bg-[#231E2B] px-4 py-2.5 rounded-xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Daily Focus Goal</span>
              <select
                value={preferences.dailyGoalHours}
                onChange={(e) => onUpdatePreferences({ dailyGoalHours: Number(e.target.value) })}
                className="bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2.5 py-1 font-mono font-semibold outline-none cursor-pointer"
              >
                {[3, 4, 5, 6, 8].map((h) => (
                  <option key={h} value={h}>
                    {h}.0 hrs
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between bg-[#FCF1F6] dark:bg-[#231E2B] px-4 py-2.5 rounded-xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Default Pomodoro Block</span>
              <select
                value={preferences.defaultFocusMinutes}
                onChange={(e) => onUpdatePreferences({ defaultFocusMinutes: Number(e.target.value) })}
                className="bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2.5 py-1 font-mono font-semibold outline-none cursor-pointer"
              >
                {[15, 25, 45, 50].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between bg-[#FCF1F6] dark:bg-[#231E2B] px-4 py-2.5 rounded-xl text-xs">
              <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">Annual Reading Goal</span>
              <select
                value={preferences.readingGoalBooks}
                onChange={(e) => onUpdatePreferences({ readingGoalBooks: Number(e.target.value) })}
                className="bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2.5 py-1 font-mono font-semibold outline-none cursor-pointer"
              >
                {[12, 18, 24, 36, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} books
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2.5 pt-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#1F1A1E] dark:text-[#F5EFF3] font-medium">
                  Auto-save Handwriting Studio drafts
                </span>
                <input
                  type="checkbox"
                  checked={preferences.autoSyncOcr}
                  onChange={(e) => onUpdatePreferences({ autoSyncOcr: e.target.checked })}
                  className="accent-[#006948] w-4 h-4 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#1F1A1E] dark:text-[#F5EFF3] font-medium">
                  Weekly study summary digest
                </span>
                <input
                  type="checkbox"
                  checked={preferences.weeklyDigest}
                  onChange={(e) => onUpdatePreferences({ weeklyDigest: e.target.checked })}
                  className="accent-[#006948] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </section>
      </motion.div>

      {/* Footer Actions */}
      <motion.div variants={flowItem} className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#FFDAD6]/70 hover:bg-[#FFDAD6] text-[#93000A] dark:bg-[#4A1C22] dark:text-[#FCA5A5] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Sample Workspace Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#BA1A1A] text-white cursor-pointer"
              >
                Confirm Reset
              </motion.button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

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
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00573B] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer shadow-xs"
        >
          <Save className="w-4 h-4" />
          {firebaseUser?.emailVerified ? 'Save & Sync to Cloud' : 'Save Preferences'}
        </motion.button>
      </motion.div>
    </motion.div>
  );
};

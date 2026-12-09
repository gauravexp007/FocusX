import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { UserPreferences } from '../types';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
  SaveProfileResult,
  UsernameAvailability,
} from '../utils/firebaseSync';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface SiteProfileModalProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onSaveProfile: (nextPrefs: UserPreferences) => Promise<SaveProfileResult>;
  onOpenAuthModal: (mode?: 'login' | 'signup') => void;
  onOpenWorkspace: () => void;
  onSignOut: () => void;
  firebaseUser: {
    uid: string;
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
    emailVerified: boolean;
  } | null;
}

function safeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeDraft(prefs: UserPreferences, fallbackName?: string | null): UserPreferences {
  return {
    ...prefs,
    studentName: prefs.studentName ?? fallbackName ?? '',
    username: prefs.username ?? '',
    handle: prefs.handle ?? '@focusx_user',
    phoneNumber: prefs.phoneNumber ?? '',
    showPhonePublicly: Boolean(prefs.showPhonePublicly),
    bio: prefs.bio ?? '',
    institution: prefs.institution ?? '',
    major: prefs.major ?? '',
    location: prefs.location ?? '',
    website: prefs.website ?? '',
    studyInterests: prefs.studyInterests ?? '',
    publicDossier: prefs.publicDossier !== false,
  };
}

export const SiteProfileModal: React.FC<SiteProfileModalProps> = ({
  open,
  onClose,
  preferences,
  onSaveProfile,
  onOpenAuthModal,
  onOpenWorkspace,
  onSignOut,
  firebaseUser,
}) => {
  const [draft, setDraft] = useState<UserPreferences>(() =>
    normalizeDraft(preferences, firebaseUser?.displayName)
  );
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Sync draft when modal opens
  useEffect(() => {
    if (open) {
      setDraft(normalizeDraft(preferences, firebaseUser?.displayName));
      setFormError(null);
      setSavedBanner(false);
    }
  }, [open, preferences, firebaseUser?.displayName]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Debounced live Firestore uniqueness check for username
  useEffect(() => {
    if (!open) return;
    const raw = (draft.username || '').trim();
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
      // Format is valid; cloud reservation runs once signed in
      setUsernameStatus('available');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(normalized, firebaseUser.uid);
      if (!cancelled) {
        setUsernameStatus(result);
      }
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.username, firebaseUser, open]);

  const interestList = useMemo(
    () =>
      (draft.studyInterests || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6),
    [draft.studyInterests]
  );

  const validWebsiteHref = useMemo(() => safeExternalUrl(draft.website || ''), [draft.website]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedBanner(false);

    if (!(draft.studentName || '').trim()) {
      setFormError('Please enter your name.');
      return;
    }

    const rawUsername = (draft.username || '').trim();
    const cleanedUsername = normalizeUsername(rawUsername);
    if (rawUsername && !isValidUsernameFormat(cleanedUsername)) {
      setFormError('Username must be 3–24 characters using lowercase letters, numbers, or underscores.');
      return;
    }

    if (usernameStatus === 'taken') {
      setFormError('That username is already taken. Please pick another unique username.');
      return;
    }

    setSaving(true);
    try {
      const nextPrefs: UserPreferences = {
        ...draft,
        studentName: (draft.studentName || '').trim(),
        username: cleanedUsername,
        handle: cleanedUsername ? `@${cleanedUsername}` : draft.handle || '@focusx_user',
        phoneNumber: (draft.phoneNumber || '').trim(),
        bio: (draft.bio || '').trim(),
        institution: (draft.institution || '').trim() || 'FocusX Workspace',
        major: (draft.major || '').trim() || 'Independent Study',
        location: (draft.location || '').trim(),
        website: (draft.website || '').trim(),
        studyInterests: (draft.studyInterests || '').trim(),
      };
      const result = await onSaveProfile(nextPrefs);
      if (!result.ok) {
        if (result.reason === 'username-taken') {
          setUsernameStatus('taken');
          setFormError('That username was just claimed by someone else. Please choose another.');
        } else if (result.reason === 'invalid-username') {
          setUsernameStatus('invalid');
          setFormError('Username must be 3–24 lowercase letters, numbers, or underscores.');
        } else {
          setFormError('Could not save profile to the cloud right now. Please try again.');
        }
        return;
      }
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 3200);
    } finally {
      setSaving(false);
    }
  };

  const displayHandle = draft.username ? `@${normalizeUsername(draft.username)}` : draft.handle || '@focusx_user';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-site-profile-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: FLOW_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-white/86 backdrop-blur-[12px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focusx-site-profile-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.34, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1040px] max-h-[92vh] rounded-[30px] overflow-hidden bg-white border border-black/[0.08] shadow-[0_32px_90px_-24px_rgba(30,24,54,0.20),0_10px_28px_-10px_rgba(30,24,54,0.08)] grid grid-cols-1 lg:grid-cols-12 my-auto text-[#141218]"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile window"
              className="absolute top-4 right-4 z-30 w-9 h-9 rounded-xl bg-[#F5F2F7] hover:bg-[#EAE3EE] text-[#141218] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* LEFT COLUMN: Live Public Profile Card Preview */}
            <div className="lg:col-span-5 bg-gradient-to-br from-[#F7FAF8] via-[#FFFFFF] to-[#FDF4F8] border-b lg:border-b-0 lg:border-r border-[#EDE7EE] p-6 sm:p-7 flex flex-col justify-between gap-5 overflow-y-auto">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-black/[0.07] shadow-xs">
                    <FocusXMark className="w-5 h-5" />
                    <span className="fx-lemon text-xs font-bold tracking-wide">
                      Focus<span className="text-[#006948]">X</span> Profile
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#006948] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg">
                    Live Preview
                  </span>
                </div>

                {/* Public Profile Card Preview */}
                <div className="rounded-2xl bg-white border border-black/[0.08] shadow-[0_14px_38px_-16px_rgba(20,18,24,0.16)] p-5 space-y-4">
                  <div className="flex items-center gap-4">
                    {firebaseUser?.photoURL ? (
                      <img
                        src={firebaseUser.photoURL}
                        alt={draft.studentName || 'Profile avatar'}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl object-cover border border-black/[0.08] shrink-0"
                      />
                    ) : (
                      <ScholarAvatar name={draft.studentName || 'FocusX'} size="lg" tone="rose" />
                    )}

                    <div className="min-w-0">
                      <h3 className="fx-lemon text-lg font-bold text-[#141218] truncate">
                        {draft.studentName.trim() || 'Your Name'}
                      </h3>
                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#006948] mt-0.5 truncate max-w-full">
                        <span className="truncate">{displayHandle}</span>
                        {(usernameStatus === 'available' || usernameStatus === 'owned') && (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#6E6678] mt-0.5">
                        {draft.publicDossier ? 'Public FocusX profile' : 'Private profile'}
                      </div>
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="text-xs sm:text-[13px] text-[#3F3748] leading-relaxed">
                    {draft.bio.trim() ||
                      'Add a short bio about your study goals, exam prep, or favorite subjects.'}
                  </p>

                  {/* Details List */}
                  <div className="space-y-2 pt-2 border-t border-black/[0.06] text-xs text-[#4F4759]">
                    {(draft.institution || draft.major) && (
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-3.5 h-3.5 text-[#006948] shrink-0" />
                        <span className="truncate">
                          {[draft.major, draft.institution].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                    )}

                    {draft.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#A3265B] shrink-0" />
                        <span className="truncate">{draft.location}</span>
                      </div>
                    )}

                    {validWebsiteHref && (
                      <div className="flex items-center gap-2">
                        <Globe className="w-3.5 h-3.5 text-[#425FEC] shrink-0" />
                        <a
                          href={validWebsiteHref}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate text-[#425FEC] hover:underline"
                        >
                          {draft.website.replace(/^https?:\/\//i, '')}
                        </a>
                      </div>
                    )}

                    {/* Live Phone Privacy Preview */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <Phone className="w-3.5 h-3.5 text-[#6E6678] shrink-0" />
                        {draft.phoneNumber.trim() ? (
                          draft.showPhonePublicly ? (
                            <span className="font-medium text-[#141218] truncate">
                              {draft.phoneNumber}
                            </span>
                          ) : (
                            <span className="text-[#8B8196] italic truncate">
                              Hidden from others
                            </span>
                          )
                        ) : (
                          <span className="text-[#8B8196] truncate">No phone added</span>
                        )}
                      </div>
                      {draft.phoneNumber.trim() && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                            draft.showPhonePublicly
                              ? 'bg-[#ECFDF5] text-[#006948]'
                              : 'bg-[#F5F2F7] text-[#6E6678]'
                          }`}
                        >
                          {draft.showPhonePublicly ? (
                            <>
                              <Eye className="w-3 h-3" />
                              Visible
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              Private
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Study Interest Tags */}
                  {interestList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-black/[0.06]">
                      {interestList.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F7F4F9] border border-black/[0.05] text-[11px] font-medium text-[#3F3748]"
                        >
                          <Sparkles className="w-2.5 h-2.5 text-[#006948]" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Account Status & Quick Navigation */}
              <div className="space-y-2.5 pt-2">
                {firebaseUser ? (
                  <>
                    <div className="flex items-center gap-2 text-xs text-[#4F4759] px-1">
                      <ShieldCheck className="w-4 h-4 text-[#006948] shrink-0" />
                      <span className="truncate">
                        Signed in as <strong className="text-[#141218]">{firebaseUser.email}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenWorkspace();
                        }}
                        className="group flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <HoverRollText text="Open Workspace" />
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSignOut();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-white hover:bg-[#F7F2F6] border border-black/[0.10] text-xs font-semibold text-[#3F3748] transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl bg-white border border-black/[0.08] p-3.5 space-y-2.5">
                    <p className="text-xs text-[#4F4759] leading-relaxed">
                      Sign in with your FocusX Firebase account to reserve your unique{' '}
                      <strong className="text-[#141218]">@username</strong> and sync your profile.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal('login');
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Log In / Sign Up to Sync
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Profile Creation & Editor Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 p-6 sm:p-7 lg:p-8 flex flex-col justify-between gap-5 overflow-y-auto max-h-[82vh] lg:max-h-[92vh]"
            >
              <div className="space-y-4">
                <div className="pr-10">
                  <div className="text-xs font-semibold text-[#006948] mb-1">
                    Personalize Your Identity
                  </div>
                  <h2
                    id="focusx-site-profile-title"
                    className="fx-lemon text-2xl font-bold text-[#141218]"
                  >
                    Create Your FocusX Profile
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5C5366] mt-1">
                    Set your name, claim a unique username, control phone visibility, and share your
                    study focus.
                  </p>
                </div>

                {/* Row 1: Name & Unique Username */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Full Name <span className="text-[#E11D6C]">*</span>
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={draft.studentName}
                        onChange={(e) => setDraft((d) => ({ ...d, studentName: e.target.value }))}
                        placeholder="Gaurav Kumar"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Unique Username
                    </label>
                    <div className="relative">
                      <AtSign className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={24}
                        value={draft.username}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''),
                          }))
                        }
                        placeholder="gaurav_focus"
                        className={`w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#FAF8FB] border text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white transition-colors ${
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
                    <div className="mt-1 min-h-[16px] text-[11px]">
                      {usernameStatus === 'checking' && (
                        <span className="text-[#6E6678]">Checking availability...</span>
                      )}
                      {usernameStatus === 'available' && (
                        <span className="text-[#006948] font-medium">
                          @{draft.username} is available
                        </span>
                      )}
                      {usernameStatus === 'owned' && (
                        <span className="text-[#006948] font-medium">Your current unique username</span>
                      )}
                      {usernameStatus === 'taken' && (
                        <span className="text-[#E11D6C] font-medium">
                          Already taken — try another username
                        </span>
                      )}
                      {usernameStatus === 'invalid' && (
                        <span className="text-[#B45309]">
                          Use 3–24 lowercase letters, numbers, or _
                        </span>
                      )}
                      {usernameStatus === 'idle' && (
                        <span className="text-[#7C7286]">
                          Letters, numbers &amp; underscores (3–24 chars)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Row 2: Phone Number + Display to Others Toggle */}
                <div className="rounded-2xl bg-[#FAF8FB] border border-black/[0.08] p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                        Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          maxLength={24}
                          value={draft.phoneNumber}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, phoneNumber: e.target.value }))
                          }
                          placeholder="+91 98765 43210"
                          className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-white border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:border-[#006948] transition-colors"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-5 flex items-center justify-between sm:justify-end gap-3 pt-1 sm:pt-5">
                      <div className="text-left sm:text-right">
                        <div className="text-xs font-semibold text-[#141218]">
                          Show to others
                        </div>
                        <div className="text-[11px] text-[#6E6678]">
                          {draft.showPhonePublicly ? 'Visible on profile' : 'Hidden (private)'}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.showPhonePublicly}
                        aria-label="Display phone number to others"
                        onClick={() =>
                          setDraft((d) => ({ ...d, showPhonePublicly: !d.showPhonePublicly }))
                        }
                        className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                          draft.showPhonePublicly ? 'bg-[#006948]' : 'bg-[#D5CEDB]'
                        }`}
                      >
                        <span
                          className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                            draft.showPhonePublicly ? 'translate-x-[22px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Row 3: Bio */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-[#3C3545]">Bio</label>
                    <span className="text-[11px] text-[#7C7286] tabular-nums">
                      {draft.bio.length} / 260
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={260}
                    value={draft.bio}
                    onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                    placeholder="Tell others what you're studying, your goals, or your favorite deep-work routine..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors resize-none"
                  />
                </div>

                {/* Row 4: Institution & Major */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Institution / School
                    </label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={100}
                        value={draft.institution}
                        onChange={(e) => setDraft((d) => ({ ...d, institution: e.target.value }))}
                        placeholder="University or College"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Major / Field of Study
                    </label>
                    <div className="relative">
                      <BookOpen className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.major}
                        onChange={(e) => setDraft((d) => ({ ...d, major: e.target.value }))}
                        placeholder="Computer Science, Medicine..."
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 5: Location & Website */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.location}
                        onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                        placeholder="City, Country"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Website / Portfolio
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={200}
                        value={draft.website}
                        onChange={(e) => setDraft((d) => ({ ...d, website: e.target.value }))}
                        placeholder="https://yoursite.com"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 6: Study Interests + Public Profile Toggle */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
                  <div className="sm:col-span-8">
                    <label className="block text-xs font-semibold text-[#3C3545] mb-1">
                      Study Interests (comma separated)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={draft.studyInterests}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, studyInterests: e.target.value }))
                      }
                      placeholder="Deep Work, Organic Chem, Reading, Math"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                    />
                  </div>

                  <div className="sm:col-span-4 flex items-center justify-between sm:justify-end gap-2.5 pt-1 sm:pt-5">
                    <span className="text-xs font-semibold text-[#3C3545]">Public profile</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.publicDossier}
                      aria-label="Make profile visible to others"
                      onClick={() =>
                        setDraft((d) => ({ ...d, publicDossier: !d.publicDossier }))
                      }
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                        draft.publicDossier ? 'bg-[#006948]' : 'bg-[#D5CEDB]'
                      }`}
                    >
                      <span
                        className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                          draft.publicDossier ? 'translate-x-[22px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs text-[#9F1239]"
                  >
                    {formError}
                  </div>
                )}

                {savedBanner && (
                  <div
                    role="status"
                    className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs text-[#065F46] font-medium flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {firebaseUser?.emailVerified
                        ? 'Profile saved and synced to your FocusX cloud account.'
                        : 'Profile saved locally. Sign in with a verified account to reserve your username in the cloud.'}
                    </span>
                  </div>
                )}
              </div>

              {/* Footer Submit Row */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EFEAF2]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F5F2F7] hover:bg-[#EAE3EE] text-[#3C3545] transition-colors cursor-pointer"
                >
                  Close
                </button>
                <motion.button
                  type="submit"
                  disabled={saving || usernameStatus === 'checking' || usernameStatus === 'taken'}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? 'Saving...'
                      : firebaseUser?.emailVerified
                        ? 'Save Profile'
                        : 'Save Profile Draft'}
                  </span>
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

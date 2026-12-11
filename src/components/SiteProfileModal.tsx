import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Globe,
  GraduationCap,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  Phone,
  Save,
  Search,
  User as UserIcon,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { UserPreferences } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
  SaveProfileResult,
  UsernameAvailability,
} from '../utils/firebaseSync';
import {
  fetchPublicProfileByUid,
  fetchSocialGraphForUser,
  followUserAccount,
  FollowUserSummary,
  PublicUserProfile,
  searchUsersByUsername,
  unfollowUserAccount,
  UserSocialGraph,
} from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { FollowListModal } from './FollowListModal';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface SiteProfileModalProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onSaveProfile: (nextPrefs: UserPreferences) => Promise<SaveProfileResult>;
  onOpenAuthModal: (mode?: 'login' | 'signup') => void;
  onOpenWorkspace: () => void;
  onSignOut: () => void;
  totalNotes?: number;
  totalHours?: number;
  streakDays?: number;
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
  totalNotes = 0,
  totalHours = 0,
  streakDays = 14,
  firebaseUser,
}) => {
  const { user: authUser } = useFirebaseAuth();
  const [viewMode, setViewMode] = useState<'profile' | 'edit'>('profile');
  const [draft, setDraft] = useState<UserPreferences>(() =>
    normalizeDraft(preferences, firebaseUser?.displayName)
  );
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Username discovery search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Viewed user profile & social graphs
  const [viewedProfile, setViewedProfile] = useState<PublicUserProfile | null>(null);
  const [loadingViewed, setLoadingViewed] = useState(false);
  const [mySocialGraph, setMySocialGraph] = useState<UserSocialGraph>({
    followers: [],
    following: [],
  });
  const [viewedSocialGraph, setViewedSocialGraph] = useState<UserSocialGraph>({
    followers: [],
    following: [],
  });
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
  const [followModalOpen, setFollowModalOpen] = useState(false);
  const [followModalTab, setFollowModalTab] = useState<'followers' | 'following'>('followers');

  const myUid = authUser?.uid || firebaseUser?.uid || null;

  const myFollowingIds = useMemo(
    () => new Set(mySocialGraph.following.map((u) => u.uid)),
    [mySocialGraph.following]
  );

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setDraft(normalizeDraft(preferences, firebaseUser?.displayName));
      setViewMode('profile');
      setViewedProfile(null);
      setSearchQuery('');
      setSearchFocused(false);
      setFormError(null);
      setSavedBanner(false);
    }
  }, [open, preferences, firebaseUser?.displayName]);

  // Load own social graph when modal opens
  useEffect(() => {
    if (!open || !myUid) return;
    let cancelled = false;
    (async () => {
      const graph = await fetchSocialGraphForUser(myUid);
      if (!cancelled) setMySocialGraph(graph);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, myUid]);

  // Load viewed user's social graph
  useEffect(() => {
    if (!open || !viewedProfile) return;
    let cancelled = false;
    (async () => {
      const graph = await fetchSocialGraphForUser(viewedProfile.uid);
      if (!cancelled) setViewedSocialGraph(graph);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, viewedProfile]);

  // Close on Escape (only if nested follow list modal is closed)
  useEffect(() => {
    if (!open || followModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, followModalOpen, onClose]);

  // Outside click closes search dropdown
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Debounced username search
  useEffect(() => {
    if (!open || (!searchFocused && !searchQuery.trim())) return;
    let cancelled = false;
    setSearchingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const list = await searchUsersByUsername(searchQuery, myUid);
        if (!cancelled) setSearchResults(list);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, searchFocused, searchQuery, myUid]);

  // Debounced live uniqueness check in Edit mode
  useEffect(() => {
    if (!open || viewMode !== 'edit') return;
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

    if (!myUid) {
      setUsernameStatus('available');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(normalized, myUid);
      if (!cancelled) setUsernameStatus(result);
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.username, myUid, open, viewMode]);

  const handleOpenUserByUid = useCallback(
    async (uid: string) => {
      setSearchFocused(false);
      setViewMode('profile');
      if (myUid && uid === myUid) {
        setViewedProfile(null);
        return;
      }
      setLoadingViewed(true);
      try {
        const fetched = await fetchPublicProfileByUid(uid);
        if (fetched) setViewedProfile(fetched);
      } finally {
        setLoadingViewed(false);
      }
    },
    [myUid]
  );

  const handleToggleFollow = useCallback(
    async (target: FollowUserSummary) => {
      if (!authUser) {
        onClose();
        onOpenAuthModal('login');
        return;
      }
      if (target.uid === authUser.uid) return;

      const currentlyFollowing = myFollowingIds.has(target.uid);
      setFollowBusyUid(target.uid);
      try {
        if (currentlyFollowing) {
          const ok = await unfollowUserAccount(authUser, target.uid);
          if (ok) {
            setMySocialGraph((prev) => ({
              ...prev,
              following: prev.following.filter((u) => u.uid !== target.uid),
            }));
            if (viewedProfile && viewedProfile.uid === target.uid) {
              setViewedSocialGraph((prev) => ({
                ...prev,
                followers: prev.followers.filter((u) => u.uid !== authUser.uid),
              }));
            }
          }
        } else {
          const ok = await followUserAccount(authUser, preferences, target);
          if (ok) {
            setMySocialGraph((prev) => ({
              ...prev,
              following: prev.following.some((u) => u.uid === target.uid)
                ? prev.following
                : [target, ...prev.following],
            }));
            if (viewedProfile && viewedProfile.uid === target.uid) {
              const meSummary: FollowUserSummary = {
                uid: authUser.uid,
                username: normalizeUsername(preferences.username || ''),
                displayName: preferences.studentName || authUser.displayName || 'FocusX Scholar',
                photoURL: authUser.photoURL || '',
              };
              setViewedSocialGraph((prev) => ({
                ...prev,
                followers: prev.followers.some((u) => u.uid === authUser.uid)
                  ? prev.followers
                  : [meSummary, ...prev.followers],
              }));
            }
          }
        }
      } finally {
        setFollowBusyUid(null);
      }
    },
    [authUser, myFollowingIds, onClose, onOpenAuthModal, preferences, viewedProfile]
  );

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
    if (!cleanedUsername || !isValidUsernameFormat(cleanedUsername)) {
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
        handle: `@${cleanedUsername}`,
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
      setViewMode('profile');
      window.setTimeout(() => setSavedBanner(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  // Active display identity
  const isViewingOther = Boolean(viewedProfile);
  const activeUsername = isViewingOther
    ? viewedProfile!.username || 'focusx_scholar'
    : normalizeUsername(preferences.username || '') ||
      (preferences.handle || '@focusx_user').replace(/^@/, '');
  const activeDisplayName = isViewingOther
    ? viewedProfile!.displayName
    : preferences.studentName || firebaseUser?.displayName || 'FocusX Scholar';
  const activePhoto = isViewingOther ? viewedProfile!.photoURL : firebaseUser?.photoURL || '';
  const activeBio = isViewingOther ? viewedProfile!.bio : preferences.bio || '';
  const activeMajor = isViewingOther ? viewedProfile!.major : preferences.major || '';
  const activeInstitution = isViewingOther
    ? viewedProfile!.institution
    : preferences.institution || '';
  const activeLocation = isViewingOther ? viewedProfile!.location : preferences.location || '';
  const activeWebsite = isViewingOther ? viewedProfile!.website : preferences.website || '';
  const activeWebsiteHref = safeExternalUrl(activeWebsite);
  const activePhone = isViewingOther
    ? viewedProfile!.publicPhone
    : preferences.phoneNumber?.trim() || '';
  const activeInterests = useMemo(() => {
    const raw = isViewingOther
      ? viewedProfile?.studyInterests || ''
      : preferences.studyInterests || '';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
  }, [isViewingOther, preferences.studyInterests, viewedProfile?.studyInterests]);

  const activeNotesCount = isViewingOther ? viewedProfile!.notesCount : totalNotes;
  const activeHours = isViewingOther ? viewedProfile!.focusHours : totalHours;
  const activeStreak = isViewingOther ? viewedProfile!.streakDays : streakDays;
  const activeGraph = isViewingOther ? viewedSocialGraph : mySocialGraph;
  const isFollowingViewed = isViewingOther && myFollowingIds.has(viewedProfile!.uid);

  return (
    <>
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
              className="relative w-full max-w-[760px] max-h-[92vh] rounded-[30px] overflow-hidden bg-[#F4F1F7] border border-black/[0.08] shadow-[0_32px_90px_-24px_rgba(30,24,54,0.22),0_10px_28px_-10px_rgba(30,24,54,0.08)] flex flex-col my-auto text-[#141218]"
            >
              {/* Top Bar with Brand + @username Search + Close */}
              <div className="px-5 sm:px-6 py-4 bg-white/90 border-b border-black/[0.06] flex items-center gap-3">
                <div className="inline-flex items-center gap-2 shrink-0">
                  <FocusXMark className="w-5 h-5" />
                  <span
                    id="focusx-site-profile-title"
                    className="fx-lemon text-xs sm:text-sm font-bold tracking-wide hidden sm:inline"
                  >
                    Focus<span className="text-[#006948]">X</span>
                  </span>
                </div>

                {/* Instagram-style Username Search */}
                <div ref={searchBoxRef} className="relative flex-1">
                  <Search className="w-4 h-4 text-[#7C7286] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder="Search users by @username..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F4F1F7] border border-black/[0.07] text-xs sm:text-sm text-[#141218] placeholder:text-[#8B8196] outline-none focus:bg-white focus:border-[#006948] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C7286] hover:text-[#141218] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Search Dropdown */}
                  <AnimatePresence>
                    {searchFocused && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.18, ease: FLOW_EASE }}
                        className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-black/[0.08] shadow-xl p-2.5 max-h-64 overflow-y-auto z-40"
                      >
                        <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-[#EFEAF2]">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7C7286]">
                            {searchQuery.trim() ? 'Matching Users' : 'Discover Scholars'}
                          </span>
                          {searchingUsers && (
                            <Loader2 className="w-3.5 h-3.5 text-[#006948] animate-spin" />
                          )}
                        </div>

                        {!searchingUsers && searchResults.length === 0 ? (
                          <div className="py-5 text-center text-xs text-[#7C7286]">
                            {searchQuery.trim()
                              ? `No users found for "@${searchQuery.replace(/^@/, '')}".`
                              : 'No other public users found yet.'}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {searchResults.map((person) => {
                              const isFollowing = myFollowingIds.has(person.uid);
                              const isBusy = followBusyUid === person.uid;
                              return (
                                <div
                                  key={person.uid}
                                  onClick={() => {
                                    setViewedProfile(person);
                                    setViewMode('profile');
                                    setSearchFocused(false);
                                    setSearchQuery('');
                                  }}
                                  className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-[#FAF8FB] cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {person.photoURL ? (
                                      <img
                                        src={person.photoURL}
                                        alt={person.displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-9 h-9 rounded-full object-cover border border-black/[0.08] shrink-0"
                                      />
                                    ) : (
                                      <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shrink-0">
                                        <ScholarAvatar
                                          name={person.displayName}
                                          size="sm"
                                          tone="rose"
                                        />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-[#141218] truncate">
                                        @{person.username || 'scholar'}
                                      </div>
                                      <div className="text-[11px] text-[#6E6678] truncate">
                                        {person.displayName}
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleFollow({
                                        uid: person.uid,
                                        username: person.username,
                                        displayName: person.displayName,
                                        photoURL: person.photoURL,
                                      });
                                    }}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                                      isFollowing
                                        ? 'bg-[#F4F1F7] text-[#141218]'
                                        : 'bg-[#006948] hover:bg-[#00553A] text-white'
                                    }`}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : isFollowing ? (
                                      'Following'
                                    ) : (
                                      'Follow'
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close profile window"
                  className="w-9 h-9 rounded-xl bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-7">
                {loadingViewed ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-6 h-6 text-[#006948] animate-spin" />
                    <span className="text-xs text-[#6E6678]">Loading profile...</span>
                  </div>
                ) : viewMode === 'profile' ? (
                  <div className="space-y-5">
                    {isViewingOther && (
                      <button
                        type="button"
                        onClick={() => setViewedProfile(null)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#141218] hover:bg-[#FAF8FB] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to My Profile
                      </button>
                    )}

                    {savedBanner && (
                      <div
                        role="status"
                        className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs text-[#065F46] font-medium flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Profile updated and synced to your FocusX cloud account.</span>
                      </div>
                    )}

                    {/* Instagram-Style Profile Header Card */}
                    <div className="rounded-3xl bg-white border border-black/[0.07] shadow-[0_12px_36px_-18px_rgba(20,18,24,0.14)] p-6 sm:p-7">
                      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                        {/* Circular Avatar */}
                        <div className="p-1.5 rounded-full bg-[#F4F1F7] shadow-[6px_6px_14px_rgba(166,154,180,0.28),-6px_-6px_14px_rgba(255,255,255,0.95)] shrink-0">
                          {activePhoto ? (
                            <img
                              src={activePhoto}
                              alt={activeDisplayName}
                              referrerPolicy="no-referrer"
                              className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover"
                            />
                          ) : (
                            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden flex items-center justify-center bg-[#F6EEF4]">
                              <ScholarAvatar name={activeDisplayName} size="lg" tone="rose" />
                            </div>
                          )}
                        </div>

                        {/* Handle + Action + Stats + Bio */}
                        <div className="flex-1 min-w-0 w-full text-center sm:text-left space-y-3.5">
                          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h2 className="font-display text-xl font-bold text-[#141218] truncate">
                                @{activeUsername}
                              </h2>
                              {!isViewingOther && firebaseUser?.emailVerified && (
                                <CheckCircle2 className="w-4 h-4 text-[#006948] shrink-0" />
                              )}
                            </div>

                            {isViewingOther ? (
                              <button
                                type="button"
                                disabled={followBusyUid === viewedProfile!.uid}
                                onClick={() =>
                                  void handleToggleFollow({
                                    uid: viewedProfile!.uid,
                                    username: viewedProfile!.username,
                                    displayName: viewedProfile!.displayName,
                                    photoURL: viewedProfile!.photoURL,
                                  })
                                }
                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                                  isFollowingViewed
                                    ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                                    : 'bg-[#006948] hover:bg-[#00553A] text-white'
                                }`}
                              >
                                {followBusyUid === viewedProfile!.uid ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isFollowingViewed ? (
                                  <UserCheck className="w-3.5 h-3.5" />
                                ) : (
                                  <UserPlus className="w-3.5 h-3.5" />
                                )}
                                {isFollowingViewed ? 'Following' : 'Follow'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setDraft(normalizeDraft(preferences, firebaseUser?.displayName));
                                  setFormError(null);
                                  setViewMode('edit');
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#006948]" />
                                Edit Profile
                              </button>
                            )}
                          </div>

                          {/* Instagram Stats Row */}
                          <div className="flex items-center justify-center sm:justify-start gap-6">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-display text-base font-bold tabular-nums">
                                {activeNotesCount}
                              </span>
                              <span className="text-xs text-[#6E6678]">notes</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setFollowModalTab('followers');
                                setFollowModalOpen(true);
                              }}
                              className="flex items-baseline gap-1.5 cursor-pointer group"
                            >
                              <span className="font-display text-base font-bold group-hover:text-[#006948] transition-colors tabular-nums">
                                {activeGraph.followers.length}
                              </span>
                              <span className="text-xs text-[#6E6678] group-hover:text-[#141218] transition-colors">
                                followers
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setFollowModalTab('following');
                                setFollowModalOpen(true);
                              }}
                              className="flex items-baseline gap-1.5 cursor-pointer group"
                            >
                              <span className="font-display text-base font-bold group-hover:text-[#006948] transition-colors tabular-nums">
                                {activeGraph.following.length}
                              </span>
                              <span className="text-xs text-[#6E6678] group-hover:text-[#141218] transition-colors">
                                following
                              </span>
                            </button>
                          </div>

                          {/* Name, Academic Subtitle & Bio */}
                          <div className="space-y-1.5">
                            <div className="text-sm font-bold text-[#141218]">
                              {activeDisplayName}
                            </div>

                            {(activeMajor || activeInstitution) && (
                              <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs text-[#6E6678]">
                                <GraduationCap className="w-3.5 h-3.5 text-[#006948] shrink-0" />
                                <span>
                                  {[activeMajor, activeInstitution].filter(Boolean).join(' · ')}
                                </span>
                              </div>
                            )}

                            {activeBio ? (
                              <p className="text-xs sm:text-[13px] text-[#3F3748] leading-relaxed whitespace-pre-line">
                                {activeBio}
                              </p>
                            ) : (
                              !isViewingOther && (
                                <button
                                  type="button"
                                  onClick={() => setViewMode('edit')}
                                  className="text-xs text-[#7C7286] hover:text-[#006948] cursor-pointer"
                                >
                                  + Add a bio to personalize your profile
                                </button>
                              )
                            )}

                            {(activeLocation || activeWebsiteHref || activePhone) && (
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 pt-1 text-xs text-[#5C5366]">
                                {activeLocation && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-[#A3265B]" />
                                    {activeLocation}
                                  </span>
                                )}
                                {activeWebsiteHref && (
                                  <a
                                    href={activeWebsiteHref}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#006948] hover:underline font-medium"
                                  >
                                    <Globe className="w-3.5 h-3.5" />
                                    {activeWebsite.replace(/^https?:\/\//i, '')}
                                  </a>
                                )}
                                {activePhone && (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5 text-[#7C7286]" />
                                    <span>{activePhone}</span>
                                    {!isViewingOther && (
                                      <span className="text-[10px] text-[#7C7286]">
                                        ({preferences.showPhonePublicly ? 'Public' : 'Private'})
                                      </span>
                                    )}
                                  </span>
                                )}
                              </div>
                            )}

                            {activeInterests.length > 0 && (
                              <div className="pt-1 text-xs text-[#7C7286]">
                                {activeInterests.join('  ·  ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 3-Column Instagram-Style Highlights Strip */}
                      <div className="grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-[#EFEAF2]">
                        <div className="rounded-2xl bg-[#F7F4F9] p-3.5 text-center">
                          <Clock className="w-4 h-4 text-[#006948] mx-auto mb-1" />
                          <div className="font-display text-lg font-bold tabular-nums">
                            {Math.round(activeHours)}h
                          </div>
                          <div className="text-[11px] text-[#6E6678]">Focus Logged</div>
                        </div>
                        <div className="rounded-2xl bg-[#F7F4F9] p-3.5 text-center">
                          <FileText className="w-4 h-4 text-[#425FEC] mx-auto mb-1" />
                          <div className="font-display text-lg font-bold tabular-nums">
                            {activeNotesCount}
                          </div>
                          <div className="text-[11px] text-[#6E6678]">Study Notes</div>
                        </div>
                        <div className="rounded-2xl bg-[#F7F4F9] p-3.5 text-center">
                          <Flame className="w-4 h-4 text-[#E11D6C] mx-auto mb-1" />
                          <div className="font-display text-lg font-bold tabular-nums">
                            {activeStreak}d
                          </div>
                          <div className="text-[11px] text-[#6E6678]">Study Streak</div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    {!isViewingOther && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        {firebaseUser ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenWorkspace();
                              }}
                              className="group flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-5 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-xs font-semibold transition-colors cursor-pointer"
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
                              className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-xl bg-white hover:bg-[#F7F2F6] border border-black/[0.08] text-xs font-semibold text-[#A3265B] transition-colors cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Sign Out
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenAuthModal('login');
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-5 rounded-xl bg-[#141218] hover:bg-[#006948] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Log In / Sign Up to Sync &amp; Follow
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* DEDICATED EDIT PROFILE FORM */
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center justify-between gap-3 pb-2 border-b border-black/[0.07]">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setViewMode('profile')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#141218] hover:bg-[#FAF8FB] cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Back
                        </button>
                        <h3 className="font-display text-lg font-bold text-[#141218]">
                          Edit Profile
                        </h3>
                      </div>
                    </div>

                    <div className="rounded-3xl bg-white border border-black/[0.07] p-5 sm:p-6 space-y-4">
                      {/* Row 1: Full Name & Unique Username */}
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
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, studentName: e.target.value }))
                              }
                              placeholder="Your Name"
                              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8FB] border border-black/[0.10] text-sm text-[#141218] placeholder:text-[#968CA0] outline-none focus:bg-white focus:border-[#006948] transition-colors"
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
                              required
                              maxLength={24}
                              value={draft.username}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''),
                                }))
                              }
                              placeholder="your_username"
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
                              <span className="text-[#006948] font-medium">
                                Your current unique username
                              </span>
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
                          </div>
                        </div>
                      </div>

                      {/* Row 2: Phone + Visibility Toggle */}
                      <div className="rounded-2xl bg-[#FAF8FB] border border-black/[0.08] p-3.5">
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

                          <div className="sm:col-span-5 flex items-center justify-between sm:justify-end gap-2.5 pt-1 sm:pt-5">
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((d) => ({
                                  ...d,
                                  showPhonePublicly: !d.showPhonePublicly,
                                }))
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                                draft.showPhonePublicly
                                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#006948]'
                                  : 'bg-white border-black/[0.10] text-[#5C5366]'
                              }`}
                            >
                              {draft.showPhonePublicly ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  Shown to others
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  Hidden from others
                                </>
                              )}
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
                          placeholder="Tell others what you're studying, your goals, or your deep-work routine..."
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
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, institution: e.target.value }))
                              }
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
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, location: e.target.value }))
                              }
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

                      {/* Row 6: Study Interests + Discoverable Toggle */}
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
                          <span className="text-xs font-semibold text-[#3C3545]">Searchable</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={draft.publicDossier}
                            aria-label="Allow others to search your username"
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
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setViewMode('profile')}
                        className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#EAE3EE] border border-black/[0.08] text-[#3C3545] transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <motion.button
                        type="submit"
                        disabled={
                          saving ||
                          usernameStatus === 'checking' ||
                          usernameStatus === 'taken' ||
                          usernameStatus === 'invalid'
                        }
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                      </motion.button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <FollowListModal
        open={followModalOpen}
        onClose={() => setFollowModalOpen(false)}
        initialTab={followModalTab}
        profileUsername={activeUsername}
        followers={activeGraph.followers}
        following={activeGraph.following}
        currentUserId={myUid}
        myFollowingIds={myFollowingIds}
        onToggleFollow={handleToggleFollow}
        onSelectUser={(uid) => void handleOpenUserByUid(uid)}
        forceLight
      />
    </>
  );
};

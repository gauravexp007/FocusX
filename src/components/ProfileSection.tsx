import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Globe,
  GraduationCap,
  Grid3X3,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Sun,
  Target,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { HandwritingArtifact, StudyNote, UserPreferences } from '../types';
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
import { FLOW_EASE, FLOW_SPRING, flowItem, staggerContainer } from './MotionPrimitives';

interface ProfileSectionProps {
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSavePreferences?: (overridePrefs?: UserPreferences) => Promise<SaveProfileResult> | void;
  isDark: boolean;
  onToggleTheme: () => void;
  totalNotes: number;
  totalHours: number;
  streakDays: number;
  totalPulse: number;
  notes?: StudyNote[];
  artifacts?: HandwritingArtifact[];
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
  notes = [],
  artifacts = [],
  onResetAllData,
  onNotify,
  firebaseUser,
  onOpenAuthModal,
  onSignOut,
}) => {
  const { user: authUser } = useFirebaseAuth();

  // Instagram-style mode: 'profile' (default view) vs 'edit' (Edit Profile panel)
  const [viewMode, setViewMode] = useState<'profile' | 'edit'>('profile');
  const [profileTab, setProfileTab] = useState<'highlights' | 'notes'>('highlights');
  const [confirmReset, setConfirmReset] = useState(false);

  // Username search state (Instagram-style discovery)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Viewed profile (null = own profile; non-null = viewing another scholar's profile)
  const [viewedProfile, setViewedProfile] = useState<PublicUserProfile | null>(null);
  const [loadingViewedProfile, setLoadingViewedProfile] = useState(false);

  // Social graphs (own graph + currently viewed user's graph)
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

  // Edit Profile form validation state
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');
  const [savingProfile, setSavingProfile] = useState(false);

  const myUid = authUser?.uid || firebaseUser?.uid || null;

  const myFollowingIds = useMemo(
    () => new Set(mySocialGraph.following.map((u) => u.uid)),
    [mySocialGraph.following]
  );

  // Load own social graph
  const refreshMySocialGraph = useCallback(async () => {
    if (!myUid) {
      setMySocialGraph({ followers: [], following: [] });
      return;
    }
    const graph = await fetchSocialGraphForUser(myUid);
    setMySocialGraph(graph);
  }, [myUid]);

  useEffect(() => {
    void refreshMySocialGraph();
  }, [refreshMySocialGraph]);

  // Load viewed user's social graph when viewing someone else
  useEffect(() => {
    if (!viewedProfile) return;
    let cancelled = false;
    (async () => {
      const graph = await fetchSocialGraphForUser(viewedProfile.uid);
      if (!cancelled) setViewedSocialGraph(graph);
    })();
    return () => {
      cancelled = true;
    };
  }, [viewedProfile]);

  // Close search dropdown on outside click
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
    if (!searchFocused && !searchQuery.trim()) return;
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
  }, [searchQuery, searchFocused, myUid]);

  // Live username uniqueness check while editing
  useEffect(() => {
    if (viewMode !== 'edit') return;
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
  }, [preferences.username, myUid, viewMode]);

  const handleOpenUserProfileByUid = useCallback(
    async (uid: string) => {
      setSearchFocused(false);
      setViewMode('profile');
      if (myUid && uid === myUid) {
        setViewedProfile(null);
        return;
      }
      setLoadingViewedProfile(true);
      try {
        const fetched = await fetchPublicProfileByUid(uid);
        if (fetched) {
          setViewedProfile(fetched);
          setProfileTab('highlights');
        } else {
          onNotify('That FocusX profile could not be loaded.');
        }
      } finally {
        setLoadingViewedProfile(false);
      }
    },
    [myUid, onNotify]
  );

  const handleSelectSearchUser = (profile: PublicUserProfile) => {
    setSearchFocused(false);
    setSearchQuery('');
    setViewMode('profile');
    setProfileTab('highlights');
    setViewedProfile(profile);
  };

  const handleToggleFollow = useCallback(
    async (target: FollowUserSummary) => {
      if (!authUser) {
        onNotify('Please sign in to follow FocusX scholars.');
        onOpenAuthModal?.('login');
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
            onNotify(`Unfollowed @${target.username || target.displayName}.`);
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
            onNotify(`Following @${target.username || target.displayName}.`);
          }
        }
      } finally {
        setFollowBusyUid(null);
      }
    },
    [authUser, myFollowingIds, onNotify, onOpenAuthModal, preferences, viewedProfile]
  );

  const handleSaveEditProfile = async () => {
    const rawUsername = (preferences.username || '').trim();
    const cleaned = normalizeUsername(rawUsername);
    if (!cleaned || !isValidUsernameFormat(cleaned)) {
      setUsernameStatus('invalid');
      onNotify('Please enter a valid unique username (3–24 lowercase letters, numbers, or _).');
      return;
    }
    if (usernameStatus === 'taken') {
      onNotify('That username is already taken. Please pick another.');
      return;
    }

    setSavingProfile(true);
    try {
      if (onSavePreferences) {
        const res = await onSavePreferences();
        if (res && !res.ok) {
          if (res.reason === 'username-taken') setUsernameStatus('taken');
          return;
        }
      } else {
        onNotify('FocusX profile updated.');
      }
      setViewMode('profile');
    } finally {
      setSavingProfile(false);
    }
  };

  // Active display identity (either own profile or viewed scholar)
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

  const highlightTiles = useMemo(
    () => [
      {
        label: 'Focus Logged',
        value: `${Math.round(activeHours)}h`,
        detail: isViewingOther ? 'Verified deep work' : `Goal ${preferences.dailyGoalHours}h/day`,
        icon: Clock,
        accent: 'text-[#006948] dark:text-[#58CD9B]',
      },
      {
        label: 'Study Notes',
        value: `${activeNotesCount}`,
        detail: isViewingOther ? 'Shared & studio sheets' : `${notes.length} notes · ${artifacts.length} sheets`,
        icon: FileText,
        accent: 'text-[#425FEC] dark:text-[#93B4FF]',
      },
      {
        label: 'Active Streak',
        value: `${activeStreak}d`,
        detail: 'Consistent daily blocks',
        icon: Flame,
        accent: 'text-[#E11D6C] dark:text-[#FF85B3]',
      },
      ...(!isViewingOther
        ? [
            {
              label: 'Cognitive Score',
              value: totalPulse.toLocaleString(),
              detail: 'Mind & Logic Games',
              icon: Sparkles,
              accent: 'text-[#7C3AED] dark:text-[#C4B5FD]',
            },
            {
              label: 'Focus Block',
              value: `${preferences.defaultFocusMinutes}m`,
              detail: 'Default Pomodoro',
              icon: Target,
              accent: 'text-[#A3265B] dark:text-[#FFB1C6]',
            },
            {
              label: 'Reading Goal',
              value: `${preferences.readingGoalBooks}`,
              detail: 'Books per year',
              icon: BookOpen,
              accent: 'text-[#0D9488] dark:text-[#5EEAD4]',
            },
          ]
        : []),
    ],
    [
      activeHours,
      activeNotesCount,
      activeStreak,
      artifacts.length,
      isViewingOther,
      notes.length,
      preferences.dailyGoalHours,
      preferences.defaultFocusMinutes,
      preferences.readingGoalBooks,
      totalPulse,
    ]
  );

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6 max-w-4xl mx-auto"
    >
      {/* Top Instagram-Style @username Discovery Search Bar */}
      <motion.div variants={flowItem} ref={searchBoxRef} className="relative z-30">
        <div className="fx-card rounded-2xl p-2.5 flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A7177] dark:text-[#9D8F99] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search FocusX users by @username..."
              aria-label="Search FocusX users by username"
              className="fx-neu-inset w-full pl-10 pr-9 py-2.5 rounded-xl text-sm text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] dark:placeholder:text-[#7D7182] outline-none focus:ring-2 focus:ring-[#006948]/30 dark:focus:ring-[#58CD9B]/30 transition-shadow"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear username search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {isViewingOther && (
            <button
              type="button"
              onClick={() => {
                setViewedProfile(null);
                setViewMode('profile');
              }}
              className="fx-neu-raised inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              My Profile
            </button>
          )}
        </div>

        {/* Search Results Dropdown */}
        <AnimatePresence>
          {searchFocused && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.99 }}
              transition={{ duration: 0.2, ease: FLOW_EASE }}
              className="absolute left-0 right-0 mt-2 fx-card rounded-2xl p-3 shadow-2xl max-h-80 overflow-y-auto z-40"
            >
              <div className="flex items-center justify-between px-2 pb-2 mb-1 border-b border-[#DED6E3]/80 dark:border-white/[0.06]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                  {searchQuery.trim() ? 'Matching Scholars' : 'Discover FocusX Users'}
                </span>
                {searchingUsers && (
                  <Loader2 className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B] animate-spin" />
                )}
              </div>

              {!searchingUsers && searchResults.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  {searchQuery.trim()
                    ? `No FocusX users found matching "@${searchQuery.replace(/^@/, '')}".`
                    : 'No other public profiles discovered yet. Invite friends to join FocusX!'}
                </div>
              ) : (
                <div className="space-y-1">
                  {searchResults.map((person) => {
                    const isFollowing = myFollowingIds.has(person.uid);
                    const isBusy = followBusyUid === person.uid;
                    return (
                      <div
                        key={person.uid}
                        onClick={() => handleSelectSearchUser(person)}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="fx-neu-raised rounded-full p-0.5 shrink-0">
                            {person.photoURL ? (
                              <img
                                src={person.photoURL}
                                alt={person.displayName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-full object-cover"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center">
                                <ScholarAvatar name={person.displayName} size="sm" tone="rose" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                              @{person.username || 'scholar'}
                            </div>
                            <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                              {person.displayName}
                              {person.institution ? ` · ${person.institution}` : ''}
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
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                            isFollowing
                              ? 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                              : 'bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116]'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isFollowing ? (
                            <UserCheck className="w-3 h-3" />
                          ) : (
                            <UserPlus className="w-3 h-3" />
                          )}
                          {isFollowing ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {loadingViewedProfile ? (
        <div className="fx-surface-tinted rounded-3xl p-14 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 text-[#006948] dark:text-[#58CD9B] animate-spin" />
          <span className="text-xs font-medium text-[#8A7177] dark:text-[#9D8F99]">
            Loading scholar profile...
          </span>
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {viewMode === 'profile' ? (
            <motion.div
              key={isViewingOther ? `other-${viewedProfile!.uid}` : 'my-ig-profile'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: FLOW_EASE }}
              className="flex flex-col gap-6"
            >
              {/* Instagram-Style Neumorphic Profile Header */}
              <section
                data-no-wobble="true"
                className="fx-surface-tinted rounded-3xl p-6 sm:p-8 flex flex-col gap-6"
              >
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 sm:gap-9">
                  {/* Circular Avatar inside Sculpted Neumorphic Ring */}
                  <div className="fx-neu-raised p-2 rounded-full shrink-0">
                    {activePhoto ? (
                      <img
                        src={activePhoto}
                        alt={activeDisplayName}
                        referrerPolicy="no-referrer"
                        className="w-24 h-24 sm:w-32 sm:h-32 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#F4E6EE] to-[#E2D9EC] dark:from-[#2C2338] dark:to-[#1E1A28]">
                        <ScholarAvatar name={activeDisplayName} size="lg" tone="rose" />
                      </div>
                    )}
                  </div>

                  {/* Right Column: Handle + Action Buttons + Stats + Bio */}
                  <div className="flex-1 min-w-0 w-full flex flex-col gap-4 text-center sm:text-left">
                    {/* Row 1: @username + Primary Action Buttons */}
                    <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                          @{activeUsername}
                        </h1>
                        {!isViewingOther && firebaseUser?.emailVerified && (
                          <CheckCircle2
                            className="w-4 h-4 text-[#006948] dark:text-[#58CD9B] shrink-0"
                            aria-label="Verified FocusX account"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {isViewingOther ? (
                          <motion.button
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.96 }}
                            disabled={followBusyUid === viewedProfile!.uid}
                            onClick={() =>
                              void handleToggleFollow({
                                uid: viewedProfile!.uid,
                                username: viewedProfile!.username,
                                displayName: viewedProfile!.displayName,
                                photoURL: viewedProfile!.photoURL,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 ${
                              isFollowingViewed
                                ? 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                                : 'bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] shadow-sm'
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
                          </motion.button>
                        ) : (
                          <>
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() => setViewMode('edit')}
                              className="fx-neu-raised inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                              Edit Profile
                            </motion.button>

                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={onToggleTheme}
                              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                              className="fx-neu-raised inline-flex items-center justify-center w-9 h-9 rounded-xl text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer shrink-0"
                            >
                              {isDark ? (
                                <Sun className="w-4 h-4 text-amber-400" />
                              ) : (
                                <Moon className="w-4 h-4 text-[#A3265B]" />
                              )}
                            </motion.button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Instagram Stats Bar (Notes · Followers · Following) */}
                    <div className="flex items-center justify-center sm:justify-start gap-6 sm:gap-9 py-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display text-base sm:text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                          {activeNotesCount}
                        </span>
                        <span className="text-xs sm:text-sm text-[#574146] dark:text-[#B5A8B2]">
                          notes
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setFollowModalTab('followers');
                          setFollowModalOpen(true);
                        }}
                        className="flex items-baseline gap-1.5 cursor-pointer group"
                      >
                        <span className="font-display text-base sm:text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors tabular-nums">
                          {activeGraph.followers.length}
                        </span>
                        <span className="text-xs sm:text-sm text-[#574146] dark:text-[#B5A8B2] group-hover:text-[#1F1A1E] dark:group-hover:text-[#F5EFF3] transition-colors">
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
                        <span className="font-display text-base sm:text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors tabular-nums">
                          {activeGraph.following.length}
                        </span>
                        <span className="text-xs sm:text-sm text-[#574146] dark:text-[#B5A8B2] group-hover:text-[#1F1A1E] dark:group-hover:text-[#F5EFF3] transition-colors">
                          following
                        </span>
                      </button>
                    </div>

                    {/* Row 3: Display Name, Academic Subtitle, Bio & Contact Details */}
                    <div className="space-y-1.5">
                      <div className="font-bold text-sm sm:text-base text-[#1F1A1E] dark:text-[#F5EFF3]">
                        {activeDisplayName}
                      </div>

                      {(activeMajor || activeInstitution) && (
                        <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                          <GraduationCap className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B] shrink-0" />
                          <span>{[activeMajor, activeInstitution].filter(Boolean).join(' · ')}</span>
                        </div>
                      )}

                      {activeBio ? (
                        <p className="text-xs sm:text-sm text-[#3F3138] dark:text-[#D5C9D2] leading-relaxed max-w-xl whitespace-pre-line">
                          {activeBio}
                        </p>
                      ) : (
                        !isViewingOther && (
                          <button
                            type="button"
                            onClick={() => setViewMode('edit')}
                            className="text-xs text-[#8A7177] dark:text-[#9D8F99] hover:text-[#006948] dark:hover:text-[#58CD9B] cursor-pointer"
                          >
                            + Add a bio about your study focus and goals
                          </button>
                        )
                      )}

                      {/* Metadata details row */}
                      {(activeLocation || activeWebsiteHref || activePhone) && (
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 pt-1 text-xs text-[#574146] dark:text-[#B5A8B2]">
                          {activeLocation && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                              {activeLocation}
                            </span>
                          )}
                          {activeWebsiteHref && (
                            <a
                              href={activeWebsiteHref}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#006948] dark:text-[#58CD9B] hover:underline font-medium"
                            >
                              <Globe className="w-3.5 h-3.5" />
                              {activeWebsite.replace(/^https?:\/\//i, '')}
                            </a>
                          )}
                          {activePhone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5 text-[#8A7177]" />
                              <span>{activePhone}</span>
                              {!isViewingOther && (
                                <span className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                                  ({preferences.showPhonePublicly ? 'Public' : 'Private'})
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      )}

                      {activeInterests.length > 0 && (
                        <div className="pt-1 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                          {activeInterests.join('  ·  ')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Instagram-Style Content Tabs & 3-Column Grid */}
              <section data-no-wobble="true" className="fx-card rounded-3xl overflow-hidden">
                <div className="flex items-center justify-center gap-10 border-b border-[#DED6E3]/80 dark:border-white/[0.06] px-6">
                  <button
                    type="button"
                    onClick={() => setProfileTab('highlights')}
                    className={`relative py-3.5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                      profileTab === 'highlights'
                        ? 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                        : 'text-[#8A7177] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                    }`}
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                    Highlights
                    {profileTab === 'highlights' && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#1F1A1E] dark:bg-[#F5EFF3]" />
                    )}
                  </button>

                  {!isViewingOther && (
                    <button
                      type="button"
                      onClick={() => setProfileTab('notes')}
                      className={`relative py-3.5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                        profileTab === 'notes'
                          ? 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                          : 'text-[#8A7177] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Study Notes ({notes.length + artifacts.length})
                      {profileTab === 'notes' && (
                        <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#1F1A1E] dark:bg-[#F5EFF3]" />
                      )}
                    </button>
                  )}
                </div>

                <div className="p-5 sm:p-6">
                  {profileTab === 'highlights' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
                      {highlightTiles.map((tile) => {
                        const Icon = tile.icon;
                        return (
                          <motion.div
                            key={tile.label}
                            whileHover={{ y: -2 }}
                            transition={FLOW_SPRING}
                            className="fx-neu-inset rounded-2xl p-5 flex flex-col justify-between min-h-[128px]"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                                {tile.label}
                              </span>
                              <Icon className={`w-4 h-4 ${tile.accent}`} />
                            </div>
                            <div className="mt-4">
                              <div className="font-display text-2xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums">
                                {tile.value}
                              </div>
                              <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5 truncate">
                                {tile.detail}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {notes.length === 0 && artifacts.length === 0 ? (
                        <div className="col-span-full py-10 text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                          No study notes or handwriting sheets yet.
                        </div>
                      ) : (
                        <>
                          {notes.slice(0, 6).map((note) => (
                            <div
                              key={note.id}
                              className="fx-neu-inset rounded-2xl p-4 flex flex-col justify-between gap-3 min-h-[144px]"
                            >
                              <div>
                                <div className="text-[11px] font-semibold text-[#006948] dark:text-[#58CD9B] truncate">
                                  {note.field}
                                </div>
                                <h3 className="font-display text-sm font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-1 line-clamp-2">
                                  {note.title}
                                </h3>
                                <p className="text-xs text-[#6D5B63] dark:text-[#9D8F99] mt-1.5 line-clamp-2 leading-relaxed">
                                  {note.subtitle}
                                </p>
                              </div>
                              <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] tabular-nums">
                                {note.pages} pages · {note.upvotes} upvotes
                              </div>
                            </div>
                          ))}
                          {artifacts.slice(0, 3).map((art) => (
                            <div
                              key={art.id}
                              className="fx-neu-inset rounded-2xl p-4 flex flex-col justify-between gap-3 min-h-[144px]"
                            >
                              <div>
                                <div className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] truncate">
                                  Handwriting Sheet · {art.subject}
                                </div>
                                <h3 className="font-display text-sm font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-1 line-clamp-2">
                                  {art.title}
                                </h3>
                                <p className="text-xs text-[#6D5B63] dark:text-[#9D8F99] mt-1.5 line-clamp-2 leading-relaxed">
                                  {art.text}
                                </p>
                              </div>
                              <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                                {art.pages} pages · {art.updatedAt}
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Bottom Neumorphic Footer (Reset + Sign Out at the end of Profile section) */}
              {!isViewingOther && (
                <div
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
              )}
            </motion.div>
          ) : (
            /* DEDICATED EDIT PROFILE SECTION */
            <motion.div
              key="edit-profile-panel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: FLOW_EASE }}
              className="flex flex-col gap-6"
            >
              {/* Edit Profile Header */}
              <div className="fx-surface-tinted rounded-3xl px-5 py-4 sm:px-6 sm:py-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setViewMode('profile')}
                    className="fx-neu-raised inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Profile
                  </button>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                      Edit Profile
                    </h2>
                    <p className="text-xs text-[#8A7177] dark:text-[#9D8F99]">
                      Update your FocusX identity, privacy settings, and study rhythm
                    </p>
                  </div>
                </div>
              </div>

              {/* Editor Form Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section
                  data-no-wobble="true"
                  className="fx-card rounded-3xl p-6 flex flex-col gap-4"
                >
                  <h3 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    Profile Details
                  </h3>

                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                      Display Name
                    </span>
                    <input
                      type="text"
                      maxLength={80}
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
                        {usernameStatus === 'owned'
                          ? 'Your reserved unique username'
                          : 'Username is available'}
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
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">Bio</span>
                      <span className="text-[11px] text-[#8A7177] tabular-nums">
                        {(preferences.bio || '').length} / 260
                      </span>
                    </div>
                    <textarea
                      rows={3}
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
                        maxLength={80}
                        value={preferences.major}
                        onChange={(e) => onUpdatePreferences({ major: e.target.value })}
                        className={NEU_INPUT_CLASS}
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                        Institution
                      </span>
                      <input
                        type="text"
                        maxLength={100}
                        value={preferences.institution}
                        onChange={(e) => onUpdatePreferences({ institution: e.target.value })}
                        className={NEU_INPUT_CLASS}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="flex flex-col gap-1.5 text-xs">
                      <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                        Location
                      </span>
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
                      <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                        Website
                      </span>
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

                  <label className="flex flex-col gap-1.5 text-xs">
                    <span className="font-semibold text-[#574146] dark:text-[#C4B7C1]">
                      Study Interests (comma separated)
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      value={preferences.studyInterests || ''}
                      onChange={(e) => onUpdatePreferences({ studyInterests: e.target.value })}
                      placeholder="Deep Work, Organic Chem, Algorithms"
                      className={NEU_INPUT_CLASS}
                    />
                  </label>
                </section>

                <section
                  data-no-wobble="true"
                  className="fx-card rounded-3xl p-6 flex flex-col gap-4"
                >
                  <h3 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    Privacy &amp; Study Rhythm
                  </h3>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.publicDossier !== false}
                    onClick={() =>
                      onUpdatePreferences({ publicDossier: !(preferences.publicDossier !== false) })
                    }
                    className="fx-neu-inset flex items-center justify-between px-4 py-3.5 rounded-2xl cursor-pointer text-left text-xs"
                  >
                    <div>
                      <div className="text-[#1F1A1E] dark:text-[#F5EFF3] font-semibold">
                        Discoverable by @username
                      </div>
                      <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                        Allow other FocusX users to find and follow you
                      </div>
                    </div>
                    <span
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                        preferences.publicDossier !== false
                          ? 'bg-[#006948] dark:bg-[#58CD9B]'
                          : 'fx-neu-inset'
                      }`}
                    >
                      <span
                        className={`fx-neu-raised absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform duration-200 ${
                          preferences.publicDossier !== false ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>

                  <div className="fx-neu-inset flex items-center justify-between px-4 py-3 rounded-2xl text-xs">
                    <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                      Daily Focus Goal
                    </span>
                    <select
                      value={preferences.dailyGoalHours}
                      onChange={(e) =>
                        onUpdatePreferences({ dailyGoalHours: Number(e.target.value) })
                      }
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
                    <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                      Default Pomodoro Block
                    </span>
                    <select
                      value={preferences.defaultFocusMinutes}
                      onChange={(e) =>
                        onUpdatePreferences({ defaultFocusMinutes: Number(e.target.value) })
                      }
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
                    <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                      Annual Reading Goal
                    </span>
                    <select
                      value={preferences.readingGoalBooks}
                      onChange={(e) =>
                        onUpdatePreferences({ readingGoalBooks: Number(e.target.value) })
                      }
                      className="fx-neu-raised rounded-xl px-3 py-1.5 font-mono font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                    >
                      {[12, 18, 24, 36, 50].map((n) => (
                        <option key={n} value={n} className="bg-[#f4f1f7] dark:bg-[#1e1a28]">
                          {n} books
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.autoSyncOcr}
                    onClick={() => onUpdatePreferences({ autoSyncOcr: !preferences.autoSyncOcr })}
                    className="fx-neu-inset flex items-center justify-between px-4 py-3.5 rounded-2xl cursor-pointer text-left text-xs"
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
                    className="fx-neu-inset flex items-center justify-between px-4 py-3.5 rounded-2xl cursor-pointer text-left text-xs"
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
                </section>
              </div>

              {/* Save / Cancel Footer */}
              <div className="fx-card rounded-3xl p-4 sm:p-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setViewMode('profile')}
                  className="fx-neu-raised px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <motion.button
                  type="button"
                  disabled={
                    savingProfile ||
                    usernameStatus === 'checking' ||
                    usernameStatus === 'taken' ||
                    usernameStatus === 'invalid'
                  }
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleSaveEditProfile()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00573B] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer shadow-sm whitespace-nowrap transition-colors disabled:opacity-60"
                >
                  {savingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Followers / Following Interactive Modal */}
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
        onSelectUser={(uid) => void handleOpenUserProfileByUid(uid)}
      />
    </motion.div>
  );
};

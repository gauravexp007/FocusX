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
  File,
  FileText,
  Flame,
  FolderOpen,
  Globe,
  GraduationCap,
  Grid3X3,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  Pencil,
  PenTool,
  Phone,
  RotateCcw,
  Save,
  Search,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { HandwritingArtifact, NoteVisibility, StudyNote, UserPreferences } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
  SaveProfileResult,
  UsernameAvailability,
} from '../utils/firebaseSync';
import {
  deletePublicUpload,
  fetchPublicProfileByUid,
  fetchSocialGraphForUser,
  fetchUserUploads,
  followUserAccount,
  FollowUserSummary,
  formatFileSize,
  PublicUploadItem,
  PublicUserProfile,
  searchCommunityUploads,
  searchUsersByUsername,
  unfollowUserAccount,
  UserSocialGraph,
} from '../utils/socialService';
import {
  computeUserStorageSummary,
  formatStorageBytes,
  validateFileUploadQuota,
} from '../utils/documentBlobStore';
import { DMPartner, subscribeToDMThreads } from '../utils/dmService';
import { ScholarAvatar } from './BookCoverArt';
import { DirectMessagesModal } from './DirectMessagesModal';
import { FollowListModal } from './FollowListModal';
import { StorageQuotaCard } from './StorageQuotaCard';
import { UploadDetailModal } from './UploadDetailModal';
import { AnimatedModal, FLOW_EASE, FLOW_SPRING, flowItem, staggerContainer } from './MotionPrimitives';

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
  initialViewUserId?: string | null;
  onClearInitialViewUser?: () => void;
  initialOpenEdit?: boolean;
  onClearInitialOpenEdit?: () => void;
  onQuickUploadFile?: (
    file: File,
    options?: { visibility: NoteVisibility; allowDownload?: boolean }
  ) => Promise<PublicUploadItem | null>;
  onSaveUploadToMyNotes?: (item: PublicUploadItem) => void;
  onDeleteUpload?: (uploadId: string) => void | Promise<void>;
  onUpdateUpload?: (updated: PublicUploadItem) => void;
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
  approvedUploadIds?: Set<string>;
  onGoBack?: () => void;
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

function getUploadKindMeta(kind: PublicUploadItem['kind']) {
  switch (kind) {
    case 'document':
      return { label: 'Document', Icon: BookOpen, color: 'text-[#425FEC] dark:text-[#93B4FF]' };
    case 'file':
      return { label: 'File', Icon: File, color: 'text-[#A3265B] dark:text-[#FFB1C6]' };
    case 'handwriting':
      return { label: 'Handwriting', Icon: PenTool, color: 'text-[#7C3AED] dark:text-[#C4B5FD]' };
    default:
      return { label: 'Note', Icon: FileText, color: 'text-[#006948] dark:text-[#58CD9B]' };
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
  initialViewUserId,
  onClearInitialViewUser,
  initialOpenEdit,
  onClearInitialOpenEdit,
  onQuickUploadFile,
  onSaveUploadToMyNotes,
  onDeleteUpload,
  onUpdateUpload,
  onResetAllData,
  onNotify,
  firebaseUser,
  onOpenAuthModal,
  onSignOut,
  approvedUploadIds,
  onGoBack,
}) => {
  const { user: authUser } = useFirebaseAuth();

  // Instagram-style mode: 'profile' (default view) vs 'edit' (Edit Profile panel)
  const [viewMode, setViewMode] = useState<'profile' | 'edit'>('profile');
  const [profileTab, setProfileTab] = useState<'uploads' | 'highlights'>('uploads');
  const [uploadsFilter, setUploadsFilter] = useState<'all' | 'notes' | 'files'>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  // Unified search state (users + uploaded files, documents & notes)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'users' | 'uploads'>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [userResults, setUserResults] = useState<PublicUserProfile[]>([]);
  const [uploadResults, setUploadResults] = useState<PublicUploadItem[]>([]);
  const [searching, setSearching] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const quickUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingQuickFile, setUploadingQuickFile] = useState(false);
  const [pendingQuickFile, setPendingQuickFile] = useState<File | null>(null);
  const [quickVisibility, setQuickVisibility] = useState<NoteVisibility>('public');
  const [quickAllowDownload, setQuickAllowDownload] = useState<boolean>(true);

  // Viewed profile (null = own profile; non-null = viewing another scholar's profile)
  const [viewedProfile, setViewedProfile] = useState<PublicUserProfile | null>(null);
  const [loadingViewedProfile, setLoadingViewedProfile] = useState(false);

  // Uploads list for currently active profile (own or viewed user's Profile > Uploads)
  const [myCloudUploads, setMyCloudUploads] = useState<PublicUploadItem[]>([]);
  const [viewedUploads, setViewedUploads] = useState<PublicUploadItem[]>([]);
  const [loadingUploads, setLoadingUploads] = useState(false);
  const [activeUploadDetail, setActiveUploadDetail] = useState<PublicUploadItem | null>(null);

  // Social graphs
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
  const [dmModalOpen, setDmModalOpen] = useState(false);
  const [dmInitialPartner, setDmInitialPartner] = useState<DMPartner | null>(null);
  const [unreadDMCount, setUnreadDMCount] = useState(0);

  // Edit Profile form validation state
  const [usernameStatus, setUsernameStatus] = useState<UsernameAvailability>('idle');
  const [savingProfile, setSavingProfile] = useState(false);

  const myUid = authUser?.uid || firebaseUser?.uid || null;

  const myFollowingIds = useMemo(
    () => new Set(mySocialGraph.following.map((u) => u.uid)),
    [mySocialGraph.following]
  );

  // Load own social graph & own cloud uploads
  const refreshMySocialData = useCallback(async () => {
    if (!myUid) {
      setMySocialGraph({ followers: [], following: [] });
      setMyCloudUploads([]);
      return;
    }
    const [graph, uploads] = await Promise.all([
      fetchSocialGraphForUser(myUid),
      fetchUserUploads(myUid),
    ]);
    setMySocialGraph(graph);
    setMyCloudUploads(uploads);
  }, [myUid]);

  useEffect(() => {
    void refreshMySocialData();
  }, [refreshMySocialData]);

  // Live unread direct message count badge for Messages button
  useEffect(() => {
    if (!myUid) {
      setUnreadDMCount(0);
      return;
    }
    const unsub = subscribeToDMThreads(myUid, (threads) => {
      setUnreadDMCount(threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0));
    });
    return () => unsub();
  }, [myUid]);

  const handleOpenDM = useCallback(
    (partner: DMPartner | null = null) => {
      if (!authUser) {
        onNotify('Please sign in to send direct messages.');
        onOpenAuthModal?.('login');
        return;
      }
      setDmInitialPartner(partner);
      setDmModalOpen(true);
    },
    [authUser, onNotify, onOpenAuthModal]
  );

  // Open another user's profile directly on Profile > Uploads
  const handleOpenUserProfileByUid = useCallback(
    async (uid: string) => {
      setSearchFocused(false);
      setViewMode('profile');
      if (myUid && uid === myUid) {
        setViewedProfile(null);
        setProfileTab('uploads');
        return;
      }
      setLoadingViewedProfile(true);
      try {
        const fetched = await fetchPublicProfileByUid(uid);
        if (fetched) {
          setViewedProfile(fetched);
          setProfileTab('uploads');
          setUploadsFilter('all');
        } else {
          onNotify('That FocusX profile could not be loaded.');
        }
      } finally {
        setLoadingViewedProfile(false);
      }
    },
    [myUid, onNotify]
  );

  // Respond to external navigation into another user's profile (e.g., from TopBar or Notes Explorer)
  useEffect(() => {
    if (!initialViewUserId) return;
    void handleOpenUserProfileByUid(initialViewUserId);
    onClearInitialViewUser?.();
  }, [initialViewUserId, handleOpenUserProfileByUid, onClearInitialViewUser]);

  // Respond to direct "Edit Profile" navigation from the Main Page
  useEffect(() => {
    if (!initialOpenEdit || !myUid) return;
    setViewedProfile(null);
    setViewMode('edit');
    onClearInitialOpenEdit?.();
  }, [initialOpenEdit, myUid, onClearInitialOpenEdit]);

  // Load viewed user's social graph & uploads
  useEffect(() => {
    if (!viewedProfile) return;
    let cancelled = false;
    setLoadingUploads(true);
    (async () => {
      try {
        const [graph, uploads] = await Promise.all([
          fetchSocialGraphForUser(viewedProfile.uid),
          fetchUserUploads(viewedProfile.uid),
        ]);
        if (!cancelled) {
          setViewedSocialGraph(graph);
          setViewedUploads(uploads);
        }
      } finally {
        if (!cancelled) setLoadingUploads(false);
      }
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

  // Debounced unified search across Users + Community Files, Documents & Notes
  useEffect(() => {
    if (!searchFocused && !searchQuery.trim()) return;
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const [users, uploads] = await Promise.all([
          searchUsersByUsername(searchQuery, myUid),
          searchCommunityUploads(searchQuery),
        ]);
        if (!cancelled) {
          setUserResults(users);
          setUploadResults(uploads);
        }
      } finally {
        if (!cancelled) setSearching(false);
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

  const handleSelectSearchUser = (profile: PublicUserProfile) => {
    setSearchFocused(false);
    setSearchQuery('');
    setViewMode('profile');
    setProfileTab('uploads');
    setUploadsFilter('all');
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

  const handleQuickFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onQuickUploadFile) return;
    const quotaCheck = validateFileUploadQuota(file, myStorageSummary.usedBytes);
    if (!quotaCheck.ok) {
      onNotify(quotaCheck.message || 'This file exceeds your upload or storage limit.');
      return;
    }
    setPendingQuickFile(file);
    setQuickVisibility('public');
    setQuickAllowDownload(true);
  };

  const handleConfirmQuickUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingQuickFile || !onQuickUploadFile) return;

    setUploadingQuickFile(true);
    try {
      const published = await onQuickUploadFile(pendingQuickFile, {
        visibility: quickVisibility,
        allowDownload: quickAllowDownload,
      });
      if (published) {
        setMyCloudUploads((prev) => [published, ...prev.filter((x) => x.id !== published.id)]);
        setPendingQuickFile(null);
      }
    } finally {
      setUploadingQuickFile(false);
    }
  };

  const handleDeleteMyUpload = async (uploadId: string) => {
    if (!authUser) return;
    if (onDeleteUpload) {
      await onDeleteUpload(uploadId);
      setMyCloudUploads((prev) => prev.filter((item) => item.id !== uploadId));
      setActiveUploadDetail((curr) => (curr?.id === uploadId ? null : curr));
      return;
    }
    const ok = await deletePublicUpload(authUser, uploadId);
    if (ok) {
      setMyCloudUploads((prev) => prev.filter((item) => item.id !== uploadId));
      setActiveUploadDetail((curr) => (curr?.id === uploadId ? null : curr));
      onNotify('Removed upload from your Profile > Uploads.');
    }
  };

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

  // Combine own cloud uploads with local authored notes/artifacts (deduped by id) for own Profile > Uploads
  const ownCombinedUploads = useMemo<PublicUploadItem[]>(() => {
    const map = new Map<string, PublicUploadItem>();
    myCloudUploads.forEach((item) => map.set(item.id, item));

    const uname = normalizeUsername(preferences.username || '');
    const dname = preferences.studentName || firebaseUser?.displayName || 'FocusX Scholar';
    const photo = firebaseUser?.photoURL || '';
    const uid = myUid || 'local';

    notes.forEach((n) => {
      if (n.collection === 'My Uploads' && !map.has(n.id)) {
        map.set(n.id, {
          id: n.id,
          ownerId: uid,
          ownerUsername: uname,
          ownerName: dname,
          ownerPhoto: photo,
          kind: 'note',
          title: n.title,
          subtitle: n.subtitle,
          subject: n.field,
          fileName: '',
          mimeType: 'text/markdown',
          sizeBytes: n.content.length,
          pages: n.pages,
          content: n.content,
          downloadURL: '',
          isPublic: true,
          visibility: n.visibility || 'public',
          requiresCode: n.visibility === 'private',
          allowDownload: n.allowDownload !== false,
          createdAtMs: Date.now(),
        });
      }
    });

    artifacts.forEach((art) => {
      if (!map.has(art.id)) {
        map.set(art.id, {
          id: art.id,
          ownerId: uid,
          ownerUsername: uname,
          ownerName: dname,
          ownerPhoto: photo,
          kind: 'handwriting',
          title: art.title,
          subtitle: `${art.pages} handwritten pages`,
          subject: art.subject,
          fileName: '',
          mimeType: 'text/plain',
          sizeBytes: art.text.length,
          pages: art.pages,
          content: art.text,
          downloadURL: '',
          isPublic: true,
          visibility: 'public',
          requiresCode: false,
          allowDownload: true,
          createdAtMs: Date.now() - 1000,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [
    artifacts,
    firebaseUser?.displayName,
    firebaseUser?.photoURL,
    myCloudUploads,
    myUid,
    notes,
    preferences.studentName,
    preferences.username,
  ]);

  const myStorageSummary = useMemo(
    () => computeUserStorageSummary(ownCombinedUploads, notes, myUid),
    [myUid, notes, ownCombinedUploads]
  );

  const activeUploads = isViewingOther ? viewedUploads : ownCombinedUploads;

  const filteredProfileUploads = useMemo(() => {
    if (uploadsFilter === 'notes') {
      return activeUploads.filter((u) => u.kind === 'note' || u.kind === 'handwriting');
    }
    if (uploadsFilter === 'files') {
      return activeUploads.filter((u) => u.kind === 'document' || u.kind === 'file');
    }
    return activeUploads;
  }, [activeUploads, uploadsFilter]);

  const activeUploadsCount = isViewingOther
    ? Math.max(viewedUploads.length, viewedProfile!.notesCount)
    : Math.max(ownCombinedUploads.length, totalNotes);
  const activeHours = isViewingOther ? viewedProfile!.focusHours : totalHours;
  const activeStreak = isViewingOther ? viewedProfile!.streakDays : streakDays;
  const activeGraph = isViewingOther ? viewedSocialGraph : mySocialGraph;
  const isFollowingViewed = isViewingOther && myFollowingIds.has(viewedProfile!.uid);

  const highlightTiles = useMemo(
    () => [
      {
        label: 'Focus Logged',
        value: `${Math.round(activeHours)}h`,
        detail: isViewingOther ? 'Deep work logged' : `Goal ${preferences.dailyGoalHours}h/day`,
        icon: Clock,
        accent: 'text-[#006948] dark:text-[#58CD9B]',
      },
      {
        label: 'Shared Uploads',
        value: `${activeUploadsCount}`,
        detail: isViewingOther ? 'Notes, docs & files' : `${ownCombinedUploads.length} published uploads`,
        icon: FolderOpen,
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
      activeStreak,
      activeUploadsCount,
      isViewingOther,
      ownCombinedUploads.length,
      preferences.dailyGoalHours,
      preferences.defaultFocusMinutes,
      preferences.readingGoalBooks,
      totalPulse,
    ]
  );

  const showUsersInDropdown = searchFilter === 'all' || searchFilter === 'users';
  const showUploadsInDropdown = searchFilter === 'all' || searchFilter === 'uploads';

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6 max-w-4xl mx-auto"
    >
      {/* Unified Search Bar: Back + Users (@username) + Uploaded Files, Documents & Notes */}
      <motion.div variants={flowItem} ref={searchBoxRef} className="relative z-30">
        <div className="fx-card rounded-2xl p-2.5 flex items-center gap-2.5">
          {(searchFocused || viewMode === 'edit' || isViewingOther || onGoBack) && (
            <button
              type="button"
              onClick={() => {
                if (searchFocused) {
                  setSearchFocused(false);
                  setSearchQuery('');
                } else if (viewMode === 'edit') {
                  setViewMode('profile');
                } else if (isViewingOther) {
                  setViewedProfile(null);
                  setViewMode('profile');
                } else {
                  onGoBack?.();
                }
              }}
              aria-label="Go back"
              className="fx-neu-raised inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {searchFocused
                  ? 'Back'
                  : viewMode === 'edit'
                    ? 'Back to Profile'
                    : isViewingOther
                      ? 'Back'
                      : 'Back'}
              </span>
            </button>
          )}

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#8A7177] dark:text-[#9D8F99] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search users (@username), files, documents, or notes..."
              aria-label="Search users, files, documents, or notes"
              className="fx-neu-inset w-full pl-10 pr-9 py-2.5 rounded-xl text-sm text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] dark:placeholder:text-[#7D7182] outline-none focus:ring-2 focus:ring-[#006948]/30 dark:focus:ring-[#58CD9B]/30 transition-shadow"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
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
              className="fx-neu-raised hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap shrink-0"
            >
              My Profile
            </button>
          )}
        </div>

        {/* Unified Discovery Dropdown */}
        <AnimatePresence>
          {searchFocused && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.99 }}
              transition={{ duration: 0.2, ease: FLOW_EASE }}
              className="absolute left-0 right-0 mt-2 fx-card rounded-2xl p-3.5 shadow-2xl max-h-[420px] overflow-y-auto z-40 space-y-3"
            >
              {/* Filter Tabs */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DED6E3]/80 dark:border-white/[0.06]">
                <div className="flex items-center gap-1">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'users', label: `Users (${userResults.length})` },
                    { id: 'uploads', label: `Files & Notes (${uploadResults.length})` },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSearchFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        searchFilter === tab.id
                          ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                          : 'text-[#6D5B63] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {searching && (
                    <Loader2 className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B] animate-spin shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#6D5B63] hover:text-[#1F1A1E] hover:bg-black/[0.04] dark:text-[#9D8F99] dark:hover:text-[#F5EFF3] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    Back
                  </button>
                </div>
              </div>

              {/* Section 1: Matching Users */}
              {showUsersInDropdown && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
                    {searchQuery.trim() ? 'Users' : 'Suggested Users'}
                  </div>

                  {!searching && userResults.length === 0 ? (
                    <div className="py-3 px-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                      {searchQuery.trim()
                        ? `No users found matching "${searchQuery}".`
                        : 'No other public users found yet.'}
                    </div>
                  ) : (
                    userResults.slice(0, searchFilter === 'users' ? 12 : 4).map((person) => {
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
                                  className="w-9 h-9 rounded-full object-cover"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center">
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
                    })
                  )}
                </div>
              )}

              {/* Section 2: Uploaded Files, Documents & Notes with Uploader Mention */}
              {showUploadsInDropdown && (
                <div className="space-y-1 pt-1">
                  <div className="px-2 text-[11px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
                    {searchQuery.trim()
                      ? 'Uploaded Notes, Documents & Files'
                      : 'Recent Community Uploads'}
                  </div>

                  {!searching && uploadResults.length === 0 ? (
                    <div className="py-3 px-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                      {searchQuery.trim()
                        ? `No uploaded notes or files found matching "${searchQuery}".`
                        : 'No shared notes or files uploaded yet.'}
                    </div>
                  ) : (
                    uploadResults.slice(0, searchFilter === 'uploads' ? 14 : 6).map((item) => {
                      const meta = getUploadKindMeta(item.kind);
                      const KindIcon = meta.Icon;
                      const isLockedPrivate =
                        item.requiresCode &&
                        item.ownerId !== myUid &&
                        !approvedUploadIds?.has(item.id);
                      const isApprovedPrivate =
                        item.requiresCode &&
                        item.ownerId !== myUid &&
                        Boolean(approvedUploadIds?.has(item.id));
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setSearchFocused(false);
                            setActiveUploadDetail(item);
                          }}
                          className="flex items-start justify-between gap-3 p-2.5 rounded-xl hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="fx-neu-inset w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
                              <KindIcon className={`w-4 h-4 ${meta.color}`} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                                  {item.title}
                                </span>
                                {isApprovedPrivate ? (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#006948] dark:text-[#58CD9B] shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    Approved
                                  </span>
                                ) : item.requiresCode ? (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                                    <Lock className="w-2.5 h-2.5" />
                                    Private
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                                {meta.label}
                                {item.subject ? ` · ${item.subject}` : ''}
                                {item.fileName ? ` · ${item.fileName}` : ''}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleOpenUserProfileByUid(item.ownerId);
                                }}
                                className="mt-1 text-[11px] font-medium text-[#574146] dark:text-[#C4B7C1] hover:text-[#006948] dark:hover:text-[#58CD9B] cursor-pointer transition-colors"
                              >
                                Uploaded by{' '}
                                <span className="font-semibold text-[#006948] dark:text-[#58CD9B]">
                                  @{item.ownerUsername || item.ownerName.toLowerCase().replace(/\s+/g, '_')}
                                </span>
                              </button>
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-[#006948] dark:text-[#58CD9B] shrink-0 pt-1">
                            {isLockedPrivate ? 'Unlock' : 'Open'}
                          </span>
                        </div>
                      );
                    })
                  )}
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

                      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 shrink-0">
                        {isViewingOther ? (
                          <>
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
                              className={`inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 ${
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

                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() =>
                                handleOpenDM({
                                  uid: viewedProfile!.uid,
                                  username: viewedProfile!.username,
                                  displayName: viewedProfile!.displayName,
                                  photoURL: viewedProfile!.photoURL,
                                })
                              }
                              className="fx-neu-raised inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] hover:text-[#006948] dark:hover:text-[#58CD9B] cursor-pointer whitespace-nowrap transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                              Message
                            </motion.button>
                          </>
                        ) : (
                          <>
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.96 }}
                              onClick={() => handleOpenDM(null)}
                              className="fx-neu-raised relative inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                              Messages
                              {unreadDMCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D6C] text-white text-[10px] font-bold tabular-nums">
                                  {unreadDMCount > 9 ? '9+' : unreadDMCount}
                                </span>
                              )}
                            </motion.button>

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

                            {firebaseUser && onSignOut && (
                              <motion.button
                                type="button"
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.96 }}
                                onClick={onSignOut}
                                className="fx-neu-raised inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:text-[#E11D6C] dark:hover:text-[#FF7AA9] cursor-pointer whitespace-nowrap"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                Sign Out
                              </motion.button>
                            )}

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

                    {/* Row 2: Instagram Stats Bar (Uploads · Followers · Following) */}
                    <div className="flex items-center justify-center sm:justify-start gap-6 sm:gap-9 py-1">
                      <button
                        type="button"
                        onClick={() => setProfileTab('uploads')}
                        className="flex items-baseline gap-1.5 cursor-pointer group"
                      >
                        <span className="font-display text-base sm:text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors tabular-nums">
                          {activeUploads.length}
                        </span>
                        <span className="text-xs sm:text-sm text-[#574146] dark:text-[#B5A8B2]">
                          uploads
                        </span>
                      </button>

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

                {/* Graphical Cloud Database Storage Usage & Available Space */}
                {!isViewingOther && firebaseUser && (
                  <StorageQuotaCard summary={myStorageSummary} />
                )}
              </section>

              {/* Profile > Uploads & Highlights Tabs */}
              <section data-no-wobble="true" className="fx-card rounded-3xl overflow-hidden">
                <div className="flex items-center justify-center gap-10 border-b border-[#DED6E3]/80 dark:border-white/[0.06] px-6">
                  <button
                    type="button"
                    onClick={() => setProfileTab('uploads')}
                    className={`relative py-3.5 inline-flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      profileTab === 'uploads'
                        ? 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                        : 'text-[#8A7177] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Uploads ({activeUploads.length})
                    {profileTab === 'uploads' && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#1F1A1E] dark:bg-[#F5EFF3]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setProfileTab('highlights')}
                    className={`relative py-3.5 inline-flex items-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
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
                </div>

                <div className="p-5 sm:p-6">
                  {profileTab === 'uploads' ? (
                    <div className="space-y-4">
                      {/* Uploads Toolbar: Filter + Quick File Upload (on own profile) */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          {([
                            { id: 'all', label: 'All Uploads' },
                            { id: 'notes', label: 'Notes' },
                            { id: 'files', label: 'Documents & Files' },
                          ] as const).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setUploadsFilter(tab.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                                uploadsFilter === tab.id
                                  ? 'fx-neu-inset text-[#006948] dark:text-[#58CD9B]'
                                  : 'text-[#6D5B63] dark:text-[#9D8F99] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        {!isViewingOther && onQuickUploadFile && (
                          <>
                            <input
                              ref={quickUploadInputRef}
                              type="file"
                              accept=".pdf,.txt,.md,.markdown,.doc,.docx,.ppt,.pptx,.csv,.png,.jpg,.jpeg"
                              onChange={handleQuickFileChange}
                              className="hidden"
                            />
                            <motion.button
                              type="button"
                              whileHover={{ y: -1 }}
                              whileTap={{ scale: 0.96 }}
                              disabled={uploadingQuickFile}
                              onClick={() => quickUploadInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60"
                            >
                              {uploadingQuickFile ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              {uploadingQuickFile ? 'Uploading...' : 'Upload File / Note'}
                            </motion.button>
                          </>
                        )}
                      </div>

                      {/* 3-Column Instagram-Style Uploads Grid */}
                      {loadingUploads ? (
                        <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                          <Loader2 className="w-4 h-4 animate-spin text-[#006948] dark:text-[#58CD9B]" />
                          Loading uploads...
                        </div>
                      ) : filteredProfileUploads.length === 0 ? (
                        <div className="fx-neu-inset rounded-2xl py-12 px-6 text-center space-y-2">
                          <FolderOpen className="w-7 h-7 text-[#8A7177] dark:text-[#9D8F99] mx-auto" />
                          <div className="text-sm font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                            {isViewingOther
                              ? `@${activeUsername} hasn't uploaded any study files yet`
                              : 'No uploads here yet'}
                          </div>
                          <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] max-w-sm mx-auto">
                            {isViewingOther
                              ? 'Notes, PDFs, and study documents they publish will appear here.'
                              : 'Upload a PDF, document, or note above—or publish notes from Notes Explorer—so others can discover them.'}
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {filteredProfileUploads.map((item) => {
                            const meta = getUploadKindMeta(item.kind);
                            const KindIcon = meta.Icon;
                            const isApprovedForMe =
                              item.requiresCode &&
                              isViewingOther &&
                              Boolean(approvedUploadIds?.has(item.id));
                            const isLockedForMe =
                              item.requiresCode && isViewingOther && !isApprovedForMe;
                            return (
                              <motion.button
                                key={item.id}
                                type="button"
                                whileHover={{ y: -2 }}
                                transition={FLOW_SPRING}
                                onClick={() => setActiveUploadDetail(item)}
                                className="fx-neu-inset rounded-xl p-3 flex flex-col justify-between gap-2 min-h-[116px] text-left cursor-pointer group"
                              >
                                <div className="w-full">
                                  <div className="flex items-center justify-between gap-1.5 text-[10px]">
                                    <span className={`inline-flex items-center gap-1 font-semibold ${meta.color}`}>
                                      <KindIcon className="w-3 h-3 shrink-0" />
                                      {meta.label}
                                    </span>
                                    {isApprovedForMe ? (
                                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#006948] dark:text-[#58CD9B] shrink-0">
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        Approved
                                      </span>
                                    ) : item.requiresCode ? (
                                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                                        <Lock className="w-2.5 h-2.5" />
                                        Private
                                      </span>
                                    ) : (
                                      <span className="text-[#8A7177] dark:text-[#9D8F99] truncate">
                                        {item.subject}
                                      </span>
                                    )}
                                  </div>
                                  <h3 className="font-display text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors mt-1 line-clamp-1 leading-snug">
                                    {item.title}
                                  </h3>
                                  {isLockedForMe ? (
                                    <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5 line-clamp-1 leading-snug">
                                      Private · Request access from owner
                                    </p>
                                  ) : (
                                    (item.subtitle || item.content || item.fileName) && (
                                      <p className="text-[11px] text-[#6D5B63] dark:text-[#9D8F99] mt-0.5 line-clamp-1 leading-snug">
                                        {item.subtitle || item.content || item.fileName}
                                      </p>
                                    )
                                  )}
                                  {item.allowDownload === false && (
                                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300 mt-1">
                                      <ShieldBan className="w-2.5 h-2.5" />
                                      View Only
                                    </span>
                                  )}
                                </div>

                                <div className="w-full flex items-center justify-between gap-2 text-[10px] text-[#8A7177] dark:text-[#9D8F99] pt-1.5 border-t border-[#DED6E3]/60 dark:border-white/[0.05]">
                                  <span className="truncate">
                                    @{item.ownerUsername || activeUsername}
                                  </span>
                                  <span className="tabular-nums shrink-0">
                                    {item.sizeBytes > 0
                                      ? formatFileSize(item.sizeBytes)
                                      : `${item.pages}p`}
                                  </span>
                                </div>
                              </motion.button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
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
                              <span className="text-[11px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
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
                            handle: cleaned ? `@${cleaned}` : '',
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

      {/* Quick Upload Security Mode Modal */}
      <AnimatedModal
        open={Boolean(pendingQuickFile)}
        onClose={() => {
          if (!uploadingQuickFile) setPendingQuickFile(null);
        }}
        maxWidthClass="max-w-md"
      >
        {pendingQuickFile && (
          <form onSubmit={(e) => void handleConfirmQuickUpload(e)} className="p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006948] dark:text-[#58CD9B]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Choose Upload Security Mode
                </span>
                <h3 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-0.5 truncate">
                  {pendingQuickFile.name}
                </h3>
                <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5 tabular-nums">
                  {formatFileSize(pendingQuickFile.size)} · Max 10 MB per file ·{' '}
                  {formatStorageBytes(myStorageSummary.availableBytes)} available
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingQuickFile}
                onClick={() => setPendingQuickFile(null)}
                className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setQuickVisibility('public')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  quickVisibility === 'public'
                    ? 'bg-white dark:bg-[#2A2434] border-[#006948] dark:border-[#58CD9B] shadow-xs'
                    : 'bg-transparent border-[#EAE0E5] dark:border-[#342D3E] opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  <Globe className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                  Public
                </div>
                <p className="text-[11px] text-[#574146] dark:text-[#B5A8B2] mt-1 leading-snug">
                  Anyone can search, open, and share freely.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setQuickVisibility('private')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  quickVisibility === 'private'
                    ? 'bg-white dark:bg-[#2A2434] border-[#A3265B] dark:border-[#F56498] shadow-xs'
                    : 'bg-transparent border-[#EAE0E5] dark:border-[#342D3E] opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  <Lock className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                  Private
                </div>
                <p className="text-[11px] text-[#574146] dark:text-[#B5A8B2] mt-1 leading-snug">
                  Others must request access; opens once you approve.
                </p>
              </button>
            </div>

            <div className="fx-neu-inset rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  Allow other users to download
                </div>
                <p className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5">
                  {quickAllowDownload
                    ? 'Viewers can download this file or note.'
                    : 'View only — downloads disabled for other users.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={quickAllowDownload}
                onClick={() => setQuickAllowDownload((prev) => !prev)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                  quickAllowDownload
                    ? 'bg-[#006948] dark:bg-[#58CD9B]'
                    : 'bg-[#D6CBD4] dark:bg-[#3A3346]'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                    quickAllowDownload ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={uploadingQuickFile}
                onClick={() => setPendingQuickFile(null)}
                className="fx-neu-raised px-4 py-2 rounded-xl text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingQuickFile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {uploadingQuickFile ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : quickVisibility === 'private' ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploadingQuickFile
                  ? 'Uploading...'
                  : quickVisibility === 'private'
                  ? 'Upload Private File'
                  : 'Upload Public File'}
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* Uploaded File / Document / Note Detail Viewer Modal */}
      <UploadDetailModal
        item={activeUploadDetail}
        onClose={() => setActiveUploadDetail(null)}
        currentUserId={myUid}
        currentUserPrefs={preferences}
        knownApproved={Boolean(activeUploadDetail && approvedUploadIds?.has(activeUploadDetail.id))}
        onRequireAuth={() => onOpenAuthModal?.('login')}
        onNotify={onNotify}
        onViewUploaderProfile={(uid) => void handleOpenUserProfileByUid(uid)}
        onMessageUploader={(partner) => {
          setActiveUploadDetail(null);
          handleOpenDM(partner);
        }}
        onSaveToMyNotes={onSaveUploadToMyNotes}
        onUpdateUpload={(updated) => {
          setActiveUploadDetail(updated);
          setMyCloudUploads((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          onUpdateUpload?.(updated);
        }}
        onDeleteUpload={handleDeleteMyUpload}
      />

      {/* Direct Messages Inbox & Live Chat Modal */}
      <DirectMessagesModal
        open={dmModalOpen}
        onClose={() => setDmModalOpen(false)}
        initialPartner={dmInitialPartner}
        currentUserPrefs={preferences}
        onViewProfile={(uid) => void handleOpenUserProfileByUid(uid)}
        onNotify={onNotify}
      />
    </motion.div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  File,
  FileText,
  Flame,
  FolderOpen,
  Globe,
  GraduationCap,
  Grid3X3,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  PenTool,
  Phone,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { UserPreferences } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { normalizeUsername } from '../utils/firebaseSync';
import {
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
import { computeUserStorageSummary } from '../utils/documentBlobStore';
import { DMPartner, subscribeToDMThreads } from '../utils/dmService';
import { ScholarAvatar } from './BookCoverArt';
import { DirectMessagesModal } from './DirectMessagesModal';
import { FollowListModal } from './FollowListModal';
import { StorageQuotaCard } from './StorageQuotaCard';
import { UploadDetailModal } from './UploadDetailModal';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface SiteProfileModalProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onOpenAuthModal: (mode?: 'login' | 'signup') => void;
  onOpenWorkspace: () => void;
  onSignOut: () => void;
  onSaveUploadToMyNotes?: (item: PublicUploadItem) => void;
  onDeleteUpload?: (uploadId: string) => void | Promise<void>;
  onUpdateUpload?: (updated: PublicUploadItem) => void;
  approvedUploadIds?: Set<string>;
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

function getKindMeta(kind: PublicUploadItem['kind']) {
  switch (kind) {
    case 'document':
      return { label: 'Document', Icon: BookOpen, color: 'text-[#425FEC]' };
    case 'file':
      return { label: 'File', Icon: File, color: 'text-[#A3265B]' };
    case 'handwriting':
      return { label: 'Handwriting', Icon: PenTool, color: 'text-[#7C3AED]' };
    default:
      return { label: 'Note', Icon: FileText, color: 'text-[#006948]' };
  }
}

export const SiteProfileModal: React.FC<SiteProfileModalProps> = ({
  open,
  onClose,
  preferences,
  onOpenAuthModal,
  onOpenWorkspace,
  onSignOut,
  onSaveUploadToMyNotes,
  onDeleteUpload,
  onUpdateUpload,
  approvedUploadIds,
  totalNotes = 0,
  totalHours = 0,
  streakDays = 0,
  firebaseUser,
}) => {
  const { user: authUser } = useFirebaseAuth();
  const [profileTab, setProfileTab] = useState<'uploads' | 'highlights'>('uploads');

  // Unified search (users + uploaded files, documents, notes)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'users' | 'uploads'>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [userResults, setUserResults] = useState<PublicUserProfile[]>([]);
  const [uploadResults, setUploadResults] = useState<PublicUploadItem[]>([]);
  const [searching, setSearching] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Viewed user profile, uploads & social graphs
  const [viewedProfile, setViewedProfile] = useState<PublicUserProfile | null>(null);
  const [loadingViewed, setLoadingViewed] = useState(false);
  const [myUploads, setMyUploads] = useState<PublicUploadItem[]>([]);
  const [viewedUploads, setViewedUploads] = useState<PublicUploadItem[]>([]);
  const [loadingUploads, setLoadingUploads] = useState(false);
  const [activeUploadDetail, setActiveUploadDetail] = useState<PublicUploadItem | null>(null);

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

  const myUid = authUser?.uid || firebaseUser?.uid || null;

  const myFollowingIds = useMemo(
    () => new Set(mySocialGraph.following.map((u) => u.uid)),
    [mySocialGraph.following]
  );

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setProfileTab('uploads');
      setViewedProfile(null);
      setSearchQuery('');
      setSearchFocused(false);
    }
  }, [open]);

  // Load own social graph & own uploads when modal opens
  useEffect(() => {
    if (!open || !myUid) return;
    let cancelled = false;
    (async () => {
      const [graph, uploads] = await Promise.all([
        fetchSocialGraphForUser(myUid),
        fetchUserUploads(myUid),
      ]);
      if (!cancelled) {
        setMySocialGraph(graph);
        setMyUploads(uploads);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, myUid]);

  // Live unread direct message count while modal is open
  useEffect(() => {
    if (!open || !myUid) {
      setUnreadDMCount(0);
      return;
    }
    const unsub = subscribeToDMThreads(myUid, (threads) => {
      setUnreadDMCount(threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0));
    });
    return () => unsub();
  }, [open, myUid]);

  // Load viewed user's social graph & uploads
  useEffect(() => {
    if (!open || !viewedProfile) return;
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
  }, [open, viewedProfile]);

  // Close on Escape (only if nested modals are closed)
  useEffect(() => {
    if (!open || followModalOpen || activeUploadDetail || dmModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, followModalOpen, activeUploadDetail, dmModalOpen, onClose]);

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

  // Debounced unified search
  useEffect(() => {
    if (!open || (!searchFocused && !searchQuery.trim())) return;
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
  }, [open, searchFocused, searchQuery, myUid]);

  const handleOpenUserByUid = useCallback(
    async (uid: string) => {
      setSearchFocused(false);
      if (myUid && uid === myUid) {
        setViewedProfile(null);
        setProfileTab('uploads');
        return;
      }
      setLoadingViewed(true);
      try {
        const fetched = await fetchPublicProfileByUid(uid);
        if (fetched) {
          setViewedProfile(fetched);
          setProfileTab('uploads');
        }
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

  const myStorageSummary = useMemo(
    () => computeUserStorageSummary(myUploads, [], myUid),
    [myUid, myUploads]
  );

  const activeUploads = isViewingOther ? viewedUploads : myUploads;
  const activeNotesCount = isViewingOther ? viewedProfile!.notesCount : totalNotes;
  const activeHours = isViewingOther ? viewedProfile!.focusHours : totalHours;
  const activeStreak = isViewingOther ? viewedProfile!.streakDays : streakDays;
  const activeGraph = isViewingOther ? viewedSocialGraph : mySocialGraph;
  const isFollowingViewed = isViewingOther && myFollowingIds.has(viewedProfile!.uid);

  const showUsersInDropdown = searchFilter === 'all' || searchFilter === 'users';
  const showUploadsInDropdown = searchFilter === 'all' || searchFilter === 'uploads';

  const modalTree = (
    <>
      <AnimatePresence>
        {open && firebaseUser && (
          <motion.div
            key="focusx-site-profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: FLOW_EASE }}
            onClick={onClose}
            data-lenis-prevent
            className="fixed inset-0 z-[88] flex items-center justify-center p-3 sm:p-5 bg-white/86 backdrop-blur-[12px] overflow-y-auto overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-labelledby="focusx-site-profile-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.28, ease: FLOW_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[700px] max-h-[86dvh] rounded-[24px] overflow-hidden bg-[#F4F1F7] border border-black/[0.08] shadow-[0_32px_90px_-24px_rgba(30,24,54,0.22),0_10px_28px_-10px_rgba(30,24,54,0.08)] flex flex-col text-[#141218]"
            >
              {/* Top Bar with Back + Brand + Unified Search (Users + Files/Notes) + Close */}
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white/90 border-b border-black/[0.06] flex items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (searchFocused) {
                      setSearchFocused(false);
                      setSearchQuery('');
                    } else if (isViewingOther) {
                      setViewedProfile(null);
                    } else {
                      onClose();
                    }
                  }}
                  aria-label="Go back"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F1F7] hover:bg-[#EAE3F0] border border-black/[0.07] text-xs font-semibold text-[#141218] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>

                <div className="inline-flex items-center gap-2 shrink-0">
                  <FocusXMark className="w-5 h-5" />
                  <span
                    id="focusx-site-profile-title"
                    className="fx-lemon text-xs sm:text-sm font-bold tracking-wide hidden sm:inline"
                  >
                    Focus<span className="text-[#006948]">X</span>
                  </span>
                </div>

                {/* Unified Search */}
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
                    placeholder="Search users (@username), files, documents, or notes..."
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
                        className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-black/[0.08] shadow-xl p-3 max-h-80 overflow-y-auto z-40 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFEAF2]">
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
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                                  searchFilter === tab.id
                                    ? 'bg-[#006948] text-white'
                                    : 'text-[#6E6678] hover:text-[#141218]'
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>
                          {searching && (
                            <Loader2 className="w-3.5 h-3.5 text-[#006948] animate-spin shrink-0" />
                          )}
                        </div>

                        {showUsersInDropdown && (
                          <div className="space-y-1">
                            <div className="px-1.5 text-[10px] font-semibold text-[#7C7286]">
                              Users
                            </div>
                            {!searching && userResults.length === 0 ? (
                              <div className="py-2 px-1.5 text-xs text-[#7C7286]">
                                No matching users found.
                              </div>
                            ) : (
                              userResults.slice(0, searchFilter === 'users' ? 8 : 3).map((person) => {
                                const isFollowing = myFollowingIds.has(person.uid);
                                const isBusy = followBusyUid === person.uid;
                                return (
                                  <div
                                    key={person.uid}
                                    onClick={() => {
                                      setViewedProfile(person);
                                      setProfileTab('uploads');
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
                                          className="w-8 h-8 rounded-full object-cover border border-black/[0.08] shrink-0"
                                        />
                                      ) : (
                                        <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shrink-0">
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
                              })
                            )}
                          </div>
                        )}

                        {showUploadsInDropdown && (
                          <div className="space-y-1">
                            <div className="px-1.5 text-[10px] font-semibold text-[#7C7286]">
                              Uploaded Files, Documents &amp; Notes
                            </div>
                            {!searching && uploadResults.length === 0 ? (
                              <div className="py-2 px-1.5 text-xs text-[#7C7286]">
                                No matching uploads found.
                              </div>
                            ) : (
                              uploadResults
                                .slice(0, searchFilter === 'uploads' ? 10 : 5)
                                .map((item) => {
                                  const meta = getKindMeta(item.kind);
                                  const KindIcon = meta.Icon;
                                  const isApproved =
                                    item.requiresCode &&
                                    item.ownerId !== myUid &&
                                    Boolean(approvedUploadIds?.has(item.id));
                                  const isLocked =
                                    item.requiresCode && item.ownerId !== myUid && !isApproved;
                                  return (
                                    <div
                                      key={item.id}
                                      onClick={() => {
                                        setSearchFocused(false);
                                        setActiveUploadDetail(item);
                                      }}
                                      className="flex items-start justify-between gap-2.5 p-2 rounded-xl hover:bg-[#FAF8FB] cursor-pointer transition-colors"
                                    >
                                      <div className="flex items-start gap-2.5 min-w-0">
                                        <div className="w-8 h-8 rounded-lg bg-[#F4F1F7] flex items-center justify-center shrink-0 mt-0.5">
                                          <KindIcon className={`w-4 h-4 ${meta.color}`} />
                                        </div>
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-[#141218] truncate">
                                              {item.title}
                                            </span>
                                            {isApproved ? (
                                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#006948] shrink-0">
                                                <CheckCircle2 className="w-2.5 h-2.5" />
                                                Approved
                                              </span>
                                            ) : item.requiresCode ? (
                                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#A3265B] shrink-0">
                                                <Lock className="w-2.5 h-2.5" />
                                                Private
                                              </span>
                                            ) : null}
                                          </div>
                                          <div className="text-[11px] text-[#6E6678] truncate">
                                            {meta.label}
                                            {item.subject ? ` · ${item.subject}` : ''}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              void handleOpenUserByUid(item.ownerId);
                                            }}
                                            className="mt-0.5 text-[11px] text-[#5C5366] hover:text-[#006948] cursor-pointer"
                                          >
                                            Uploaded by{' '}
                                            <span className="font-semibold text-[#006948]">
                                              @{item.ownerUsername || item.ownerName.toLowerCase().replace(/\s+/g, '_')}
                                            </span>
                                          </button>
                                        </div>
                                      </div>
                                      <span className="text-[11px] font-semibold text-[#006948] shrink-0 pt-0.5">
                                        {isLocked ? 'Unlock' : 'Open'}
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
                ) : (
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

                    {/* Instagram-Style Profile Header Card */}
                    <div className="rounded-3xl bg-white border border-black/[0.07] shadow-[0_12px_36px_-18px_rgba(20,18,24,0.14)] p-6 sm:p-7">
                      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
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
                              <div className="flex items-center gap-2 shrink-0">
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
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDmInitialPartner({
                                      uid: viewedProfile!.uid,
                                      username: viewedProfile!.username,
                                      displayName: viewedProfile!.displayName,
                                      photoURL: viewedProfile!.photoURL,
                                    });
                                    setDmModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F1F7] hover:bg-[#EAE3EE] border border-black/[0.06] text-xs font-semibold text-[#141218] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-[#006948]" />
                                  Message
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDmInitialPartner(null);
                                    setDmModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F1F7] hover:bg-[#EAE3EE] border border-black/[0.06] text-xs font-semibold text-[#141218] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 text-[#006948]" />
                                  Messages
                                  {unreadDMCount > 0 && (
                                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D6C] text-white text-[10px] font-bold tabular-nums">
                                      {unreadDMCount > 9 ? '9+' : unreadDMCount}
                                    </span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSignOut();
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FDF2F7] hover:bg-[#FCE4EF] border border-[#A3265B]/15 text-xs font-semibold text-[#A3265B] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <LogOut className="w-3.5 h-3.5" />
                                  Sign Out
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Instagram Stats Row */}
                          <div className="flex items-center justify-center sm:justify-start gap-6">
                            <button
                              type="button"
                              onClick={() => setProfileTab('uploads')}
                              className="flex items-baseline gap-1.5 cursor-pointer group"
                            >
                              <span className="font-display text-base font-bold group-hover:text-[#006948] transition-colors tabular-nums">
                                {activeUploads.length}
                              </span>
                              <span className="text-xs text-[#6E6678]">uploads</span>
                            </button>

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

                            {activeBio && (
                              <p className="text-xs sm:text-[13px] text-[#3F3748] leading-relaxed whitespace-pre-line">
                                {activeBio}
                              </p>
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

                      {/* Compact Graphical Storage Space Indicator */}
                      {!isViewingOther && firebaseUser && (
                        <div className="mt-5">
                          <StorageQuotaCard summary={myStorageSummary} compact lightSurface />
                        </div>
                      )}

                      {/* Profile > Uploads & Highlights Tabs */}
                      <div className="mt-6 border-t border-[#EFEAF2]">
                        <div className="flex items-center justify-center gap-8 border-b border-[#EFEAF2]">
                          <button
                            type="button"
                            onClick={() => setProfileTab('uploads')}
                            className={`relative py-3 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                              profileTab === 'uploads'
                                ? 'text-[#141218]'
                                : 'text-[#7C7286] hover:text-[#141218]'
                            }`}
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            Uploads ({activeUploads.length})
                            {profileTab === 'uploads' && (
                              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#141218]" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setProfileTab('highlights')}
                            className={`relative py-3 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                              profileTab === 'highlights'
                                ? 'text-[#141218]'
                                : 'text-[#7C7286] hover:text-[#141218]'
                            }`}
                          >
                            <Grid3X3 className="w-3.5 h-3.5" />
                            Highlights
                            {profileTab === 'highlights' && (
                              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#141218]" />
                            )}
                          </button>
                        </div>

                        {profileTab === 'uploads' ? (
                          <div className="pt-4">
                            {loadingUploads ? (
                              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#6E6678]">
                                <Loader2 className="w-4 h-4 animate-spin text-[#006948]" />
                                Loading uploads...
                              </div>
                            ) : activeUploads.length === 0 ? (
                              <div className="rounded-2xl bg-[#F7F4F9] py-8 px-4 text-center space-y-1.5">
                                <FolderOpen className="w-6 h-6 text-[#8B8196] mx-auto" />
                                <div className="text-xs font-bold text-[#141218]">
                                  No uploads yet
                                </div>
                                <p className="text-[11px] text-[#6E6678]">
                                  {isViewingOther
                                    ? `Notes and documents shared by @${activeUsername} will appear here.`
                                    : 'Upload files or notes inside your workspace to share them here.'}
                                </p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {activeUploads.map((item) => {
                                  const meta = getKindMeta(item.kind);
                                  const KindIcon = meta.Icon;
                                  const isApproved =
                                    item.requiresCode &&
                                    isViewingOther &&
                                    Boolean(approvedUploadIds?.has(item.id));
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => setActiveUploadDetail(item)}
                                      className="rounded-xl bg-[#F7F4F9] hover:bg-[#EFEBF4] p-2.5 text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <div>
                                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                                          <span className={`inline-flex items-center gap-1 font-semibold ${meta.color}`}>
                                            <KindIcon className="w-3 h-3" />
                                            {meta.label}
                                          </span>
                                          {isApproved ? (
                                            <span className="inline-flex items-center gap-0.5 font-semibold text-[#006948] shrink-0">
                                              <CheckCircle2 className="w-2.5 h-2.5" />
                                              Approved
                                            </span>
                                          ) : item.requiresCode ? (
                                            <span className="inline-flex items-center gap-0.5 font-semibold text-[#A3265B] shrink-0">
                                              <Lock className="w-2.5 h-2.5" />
                                              Private
                                            </span>
                                          ) : (
                                            <span className="text-[#7C7286] truncate">
                                              {item.subject}
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11.5px] font-bold text-[#141218] mt-1 line-clamp-1 leading-snug">
                                          {item.title}
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between text-[11px] text-[#6E6678]">
                                        <span className="truncate">
                                          @{item.ownerUsername || activeUsername}
                                        </span>
                                        <span className="tabular-nums">
                                          {item.sizeBytes > 0
                                            ? formatFileSize(item.sizeBytes)
                                            : `${item.pages}p`}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-3 pt-4">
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
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    {!isViewingOther && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
                      </div>
                    )}
                  </div>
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

      <UploadDetailModal
        item={activeUploadDetail}
        onClose={() => setActiveUploadDetail(null)}
        currentUserId={myUid}
        currentUserPrefs={preferences}
        knownApproved={Boolean(activeUploadDetail && approvedUploadIds?.has(activeUploadDetail.id))}
        onRequireAuth={() => {
          setActiveUploadDetail(null);
          onClose();
          onOpenAuthModal('login');
        }}
        onViewUploaderProfile={(uid) => void handleOpenUserByUid(uid)}
        onMessageUploader={(partner) => {
          setActiveUploadDetail(null);
          setDmInitialPartner(partner);
          setDmModalOpen(true);
        }}
        onSaveToMyNotes={onSaveUploadToMyNotes}
        onUpdateUpload={(updated) => {
          setActiveUploadDetail(updated);
          setMyUploads((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          onUpdateUpload?.(updated);
        }}
        onDeleteUpload={
          onDeleteUpload
            ? async (uploadId) => {
                await onDeleteUpload(uploadId);
                setMyUploads((prev) => prev.filter((u) => u.id !== uploadId));
                setActiveUploadDetail((curr) => (curr?.id === uploadId ? null : curr));
              }
            : undefined
        }
        forceLight
      />

      <DirectMessagesModal
        open={dmModalOpen}
        onClose={() => setDmModalOpen(false)}
        initialPartner={dmInitialPartner}
        currentUserPrefs={preferences}
        onViewProfile={(uid) => void handleOpenUserByUid(uid)}
        forceLight
      />
    </>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalTree, document.body);
};

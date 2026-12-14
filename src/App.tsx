/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';
import {
  DEFAULT_HANDWRITING_TEXT,
  INITIAL_ARTIFACTS,
  INITIAL_BOOKS,
  INITIAL_FOCUS_LOGS,
  INITIAL_GAME_SCORES,
  INITIAL_HIGHLIGHTS,
  INITIAL_NOTES,
  INITIAL_PREFERENCES,
  INITIAL_TASKS,
  isUntouchedLegacyDemoGameScores,
  LEGACY_DEMO_ARTIFACT_IDS,
  LEGACY_DEMO_BOOK_IDS,
  LEGACY_DEMO_FOCUS_LOG_IDS,
  LEGACY_DEMO_HIGHLIGHT_IDS,
  LEGACY_DEMO_NOTE_IDS,
  LEGACY_DEMO_TASK_IDS,
  sanitizeLegacyDemoPreferences,
} from './data/initialData';
import {
  AcademicTask,
  BookHighlight,
  BookItem,
  BookShelf,
  FocusSessionLog,
  FreestyleStroke,
  GameScores,
  HandwritingArtifact,
  HandwritingFontId,
  InkColorId,
  NoteVisibility,
  PaperStyleId,
  RibbonColorId,
  SectionId,
  SoundscapeId,
  StudyNote,
  TaskStatus,
  UserPreferences,
} from './types';
import { ambientAudio } from './utils/ambientAudio';
import { lenisScrollTo, useLenisSmoothScroll } from './utils/lenisScroll';
import { clearSharedNoteQueryParam, parseSharedNoteFromUrl } from './utils/noteSharing';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { StreakModal } from './components/StreakModal';
import { FLOW_EASE } from './components/MotionPrimitives';
import { OverviewSection } from './components/OverviewSection';
import { FocusModeSection } from './components/FocusModeSection';
import { AnalyticsSection } from './components/AnalyticsSection';
import { TaskManagerSection } from './components/TaskManagerSection';
import { ReadingTrackerSection } from './components/ReadingTrackerSection';
import { NotesExplorerSection } from './components/NotesExplorerSection';
import { HandwritingStudioSection } from './components/HandwritingStudioSection';
import { BrainGamesSection } from './components/BrainGamesSection';
import { ProfileSection } from './components/ProfileSection';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { SiteProfileModal } from './components/SiteProfileModal';
import { UploadDetailModal } from './components/UploadDetailModal';
import { DirectMessagesModal } from './components/DirectMessagesModal';
import { DMPartner } from './utils/dmService';
import { useFirebaseAuth } from './contexts/FirebaseAuthContext';
import {
  createCloudFocusLog,
  createCloudTask,
  deleteCloudTask,
  ensureAndLoadUserProfile,
  loadCloudFocusLogs,
  loadCloudTasks,
  normalizeUsername,
  SaveProfileResult,
  saveUserProfileToCloud,
  updateCloudTaskBlocks,
  updateCloudTaskStatus,
} from './utils/firebaseSync';
import {
  deleteArtifactFromRTDB,
  deleteBookFromRTDB,
  deleteHighlightFromRTDB,
  deleteNoteFromRTDB,
  deleteTaskFromRTDB,
  loadUserWorkspaceFromRTDB,
  markItemDeletedInRTDB,
  saveArtifactToRTDB,
  saveBookToRTDB,
  saveFocusLogToRTDB,
  saveGameScoresToRTDB,
  saveHighlightToRTDB,
  saveNoteToRTDB,
  saveProfileToRTDB,
  saveTaskToRTDB,
  setCachedUsernameForUid,
  uploadUserFileToFirebase,
} from './utils/realtimeDbSync';
import {
  deletePublicUpload,
  fetchApprovedUploadIdsForUser,
  fetchUploadById,
  fetchUserUploads,
  markAccessRequestsRead,
  NoteAccessRequest,
  publishPublicUpload,
  PublicUploadItem,
  readCachedApprovedUploadIds,
  respondToAccessRequest,
  subscribeToAccessRequests,
  syncCachedApprovedUploadIds,
  syncPublicProfileToCloud,
  updateUploadDownloadPermission,
} from './utils/socialService';
import {
  fetchUserDatabaseStorageUsedBytes,
  generateUploadPreviewMeta,
  saveDocumentBlobToDatabase,
  validateFileUploadQuota,
} from './utils/documentBlobStore';

function stripHeavyLocalPayloads<T>(value: T): T {
  if (!Array.isArray(value)) return value;
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const obj = { ...(entry as Record<string, unknown>) };
    if (typeof obj.previewThumb === 'string' && obj.previewThumb.length > 24000) {
      delete obj.previewThumb;
    }
    if (typeof obj.coverImageUrl === 'string' && obj.coverImageUrl.length > 24000) {
      delete obj.coverImageUrl;
    }
    return obj;
  }) as unknown as T;
}

function usePersistentState<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (!saved) return initialValue;
      const parsed = JSON.parse(saved) as T;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        initialValue &&
        typeof initialValue === 'object' &&
        !Array.isArray(initialValue)
      ) {
        return { ...initialValue, ...parsed };
      }
      return parsed;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Retry without heavy inline thumbnails so saved records are never dropped on quota pressure
      try {
        window.localStorage.setItem(key, JSON.stringify(stripHeavyLocalPayloads(state)));
      } catch {
        // ignore if storage is completely unavailable
      }
    }
  }, [key, state]);

  return [state, setState];
}

const WEEKDAY_SHORTS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveFocusLogDateKey(log: FocusSessionLog): string | null {
  if (log.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(log.isoDate)) {
    return log.isoDate;
  }
  const tsMatch = /^f-(\d{12,})$/.exec(log.id);
  if (tsMatch) {
    const dt = new Date(Number(tsMatch[1]));
    if (!Number.isNaN(dt.getTime())) {
      return toLocalDateKey(dt);
    }
  }
  return null;
}

function mergeByIdPreservingSaved<T extends { id: string }>(
  localItems: T[],
  cloudItems: T[],
  legacyDemoIds: Set<string>,
  deletedIds: Set<string>
): T[] {
  const byId = new Map<string, T>();
  for (const item of cloudItems) {
    if (!item?.id || legacyDemoIds.has(item.id) || deletedIds.has(item.id)) continue;
    byId.set(item.id, item);
  }
  for (const item of localItems) {
    if (!item?.id || legacyDemoIds.has(item.id) || deletedIds.has(item.id)) continue;
    const existing = byId.get(item.id);
    byId.set(item.id, existing ? { ...existing, ...item } : item);
  }
  return Array.from(byId.values());
}

function uploadItemToStudyNote(item: PublicUploadItem, currentUid?: string | null): StudyNote {
  const uploaderLabel = item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName;
  const isOwnUpload = Boolean(currentUid && item.ownerId === currentUid);
  const field: StudyNote['field'] =
    item.subject === 'STEM' ||
    item.subject === 'Medicine & Bio' ||
    item.subject === 'Computer Science' ||
    item.subject === 'Economics' ||
    item.subject === 'Humanities'
      ? item.subject
      : 'STEM';
  return {
    id: item.id,
    title: item.title,
    subtitle: item.subtitle || (item.fileName ? `Uploaded file · ${item.fileName}` : 'Study note'),
    field,
    format: item.kind === 'document' ? 'Lecture Synthesis' : 'Cornell Format',
    pages: item.pages || 1,
    author: uploaderLabel || 'FocusX User',
    institution: 'FocusX',
    rating: 5.0,
    ratingCount: 1,
    downloads: 0,
    upvotes: 0,
    saved: isOwnUpload,
    collection: isOwnUpload ? 'My Uploads' : undefined,
    updatedAt: 'Saved',
    previewVariant: 'algo',
    visibility: item.visibility,
    allowDownload: item.allowDownload !== false,
    ownerId: item.ownerId,
    sourceUploadId: item.id,
    fileName: item.fileName || undefined,
    mimeType: item.mimeType || undefined,
    sizeBytes: item.sizeBytes || undefined,
    downloadURL: item.downloadURL || undefined,
    previewThumb: item.previewThumb || undefined,
    hasBlob: Boolean(item.hasBlob),
    content: item.content || '',
  };
}

function formatShortClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const { user, authReady, signOutAccount, resendVerificationEmail } = useFirebaseAuth();
  const [showLanding, setShowLanding] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [navHistory, setNavHistory] = useState<SectionId[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [siteProfileOpen, setSiteProfileOpen] = useState(false);
  const [profileTargetUserId, setProfileTargetUserId] = useState<string | null>(null);
  const [profileOpenInEdit, setProfileOpenInEdit] = useState(false);
  const [globalUploadDetail, setGlobalUploadDetail] = useState<PublicUploadItem | null>(null);
  const [globalDMOpen, setGlobalDMOpen] = useState(false);
  const [globalDMPartner, setGlobalDMPartner] = useState<DMPartner | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<NoteAccessRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<NoteAccessRequest[]>([]);
  const [approvedUploadIds, setApprovedUploadIds] = useState<Set<string>>(() => new Set());
  const [pendingTargetSection, setPendingTargetSection] = useState<SectionId | null>(null);
  const [pendingSharedNote, setPendingSharedNote] = useState<StudyNote | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isDark, setIsDark] = usePersistentState<boolean>('focusx_theme_dark', false);
  const syncedUidRef = useRef<string | null>(null);
  const rtdbSyncedUidRef = useRef<string | null>(null);

  // Persisted FocusX Workspace State
  const [preferences, setPreferences] = usePersistentState<UserPreferences>('focusx_prefs', INITIAL_PREFERENCES);
  const [tasks, setTasks] = usePersistentState<AcademicTask[]>('focusx_tasks', INITIAL_TASKS);
  const [books, setBooks] = usePersistentState<BookItem[]>('focusx_books', INITIAL_BOOKS);
  const [highlights, setHighlights] = usePersistentState<BookHighlight[]>('focusx_highlights', INITIAL_HIGHLIGHTS);
  const [notes, setNotes] = usePersistentState<StudyNote[]>('focusx_notes', INITIAL_NOTES);
  const [focusLogs, setFocusLogs] = usePersistentState<FocusSessionLog[]>('focusx_focus_logs', INITIAL_FOCUS_LOGS);
  const [artifacts, setArtifacts] = usePersistentState<HandwritingArtifact[]>('focusx_artifacts', INITIAL_ARTIFACTS);
  const [gameScores, setGameScores] = usePersistentState<GameScores>('focusx_game_scores', INITIAL_GAME_SCORES);
  const [deletedIds, setDeletedIds] = usePersistentState<string[]>('focusx_deleted_ids', []);

  const deletedIdSet = useMemo(() => new Set(deletedIds), [deletedIds]);
  const deletedIdSetRef = useRef<Set<string>>(deletedIdSet);
  deletedIdSetRef.current = deletedIdSet;

  const recordDeletedIds = useCallback(
    (ids: string[]) => {
      const clean = ids.filter(Boolean);
      if (clean.length === 0) return;
      setDeletedIds((prev) => {
        const nextSet = new Set(prev);
        let changed = false;
        for (const id of clean) {
          if (!nextSet.has(id)) {
            nextSet.add(id);
            changed = true;
          }
        }
        return changed ? Array.from(nextSet) : prev;
      });
    },
    [setDeletedIds]
  );

  // Handwriting Studio live state
  const [hwText, setHwText] = useState<string>(DEFAULT_HANDWRITING_TEXT);
  const [hwFont, setHwFont] = useState<HandwritingFontId>('caveat');
  const [hwPaper, setHwPaper] = useState<PaperStyleId>('ruled');
  const [hwInk, setHwInk] = useState<InkColorId>('royal');
  const [hwFreestyleStrokes, setHwFreestyleStrokes] = useState<FreestyleStroke[]>([]);

  // Shared Global Focus Timer State
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [timerTotalSeconds, setTimerTotalSeconds] = useState(preferences.defaultFocusMinutes * 60);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(preferences.defaultFocusMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSubject, setTimerSubject] = useState('Deep Focus');
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(null);
  const [soundscape, setSoundscape] = useState<SoundscapeId>('muted');
  const [audioVolume, setAudioVolume] = useState(0.35);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // One-time scrub of all legacy preloaded demo records from existing browsers (never touches user-saved data)
  useEffect(() => {
    setPreferences((prev) => {
      const cleaned = sanitizeLegacyDemoPreferences(prev);
      return JSON.stringify(cleaned) === JSON.stringify(prev) ? prev : cleaned;
    });
    setTasks((prev) => {
      const filtered = prev.filter((t) => !LEGACY_DEMO_TASK_IDS.has(t.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setBooks((prev) => {
      const filtered = prev.filter((b) => !LEGACY_DEMO_BOOK_IDS.has(b.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setHighlights((prev) => {
      const filtered = prev.filter((h) => !LEGACY_DEMO_HIGHLIGHT_IDS.has(h.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setNotes((prev) => {
      const filtered = prev.filter((n) => !LEGACY_DEMO_NOTE_IDS.has(n.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setFocusLogs((prev) => {
      const filtered = prev.filter((l) => !LEGACY_DEMO_FOCUS_LOG_IDS.has(l.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setArtifacts((prev) => {
      const filtered = prev.filter((a) => !LEGACY_DEMO_ARTIFACT_IDS.has(a.id));
      return filtered.length === prev.length ? prev : filtered;
    });
    setGameScores((prev) =>
      isUntouchedLegacyDemoGameScores(prev) ? INITIAL_GAME_SCORES : prev
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Open shared FocusX study note link automatically on arrival
  useEffect(() => {
    const parsed = parseSharedNoteFromUrl();
    if (!parsed) return;
    if (parsed.sharedNote) {
      const incoming = parsed.sharedNote;
      setNotes((prev) => {
        const exists = prev.some(
          (n) => n.title === incoming.title && n.content === incoming.content
        );
        return exists ? prev : [incoming, ...prev];
      });
      setPendingSharedNote(incoming);
      setShowLanding(false);
      setActiveSection('notes');
      showToast(`Opened shared study note: "${incoming.title}"`);
      clearSharedNoteQueryParam();
    } else if (parsed.noteId) {
      const found = notes.find((n) => n.id === parsed.noteId);
      if (found) {
        setPendingSharedNote(found);
        setShowLanding(false);
        setActiveSection('notes');
        showToast(`Opened shared study note: "${found.title}"`);
      }
      clearSharedNoteQueryParam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Ambient Web Audio lifecycle
  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  const handleSelectSoundscape = useCallback(
    (nextSound: SoundscapeId) => {
      setSoundscape(nextSound);
      ambientAudio.play(nextSound, audioVolume);
    },
    [audioVolume]
  );

  const handleChangeVolume = useCallback((vol: number) => {
    setAudioVolume(vol);
    ambientAudio.setVolume(vol);
  }, []);

  const todayWeekdayShort = WEEKDAY_SHORTS[new Date().getDay()];

  const weeklyChartData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const startOfWeekOffset = (now.getDay() + 6) % 7; // Mon=0..Sun=6
    const weekKeys = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - startOfWeekOffset + i);
      weekKeys.add(toLocalDateKey(d));
    }

    return days.map((day) => {
      const mins = focusLogs
        .filter((l) => {
          const dk = resolveFocusLogDateKey(l);
          if (dk) return weekKeys.has(dk) && l.dayShort === day;
          return l.dayShort === day;
        })
        .reduce((sum, l) => sum + l.durationMinutes, 0);
      return {
        day,
        hours: Number((mins / 60).toFixed(1)),
        isToday: day === todayWeekdayShort && weekKeys.has(todayKey),
      };
    });
  }, [focusLogs, todayWeekdayShort]);

  const todayHours = useMemo(() => {
    const todayKey = toLocalDateKey(new Date());
    const mins = focusLogs
      .filter((l) => {
        const dk = resolveFocusLogDateKey(l);
        return dk ? dk === todayKey : l.dayShort === todayWeekdayShort;
      })
      .reduce((sum, l) => sum + l.durationMinutes, 0);
    return Number((mins / 60).toFixed(1));
  }, [focusLogs, todayWeekdayShort]);

  const totalLoggedHours = useMemo(() => {
    const mins = focusLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
    return mins / 60;
  }, [focusLogs]);

  const streakDays = useMemo(() => {
    const activeDates = new Set<string>();
    focusLogs.forEach((l) => {
      const dk = resolveFocusLogDateKey(l);
      if (dk) activeDates.add(dk);
    });
    if (activeDates.size === 0) return 0;

    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayKey = toLocalDateKey(yesterday);

    let cursorOffset = activeDates.has(todayKey) ? 0 : activeDates.has(yesterdayKey) ? 1 : -1;
    if (cursorOffset < 0) return 0;

    let count = 0;
    while (true) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - cursorOffset);
      if (!activeDates.has(toLocalDateKey(dt))) break;
      count += 1;
      cursorOffset += 1;
    }
    return count;
  }, [focusLogs]);

  // Hydrate Firebase Realtime Database + Firestore data once per authenticated session
  // Always merges cloud records with locally saved records and honors deletedIds tombstones
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      syncedUidRef.current = null;
      rtdbSyncedUidRef.current = null;
      return;
    }

    // Isolate cached local workspace when a different account signs into this browser
    let isAccountSwitch = false;
    try {
      const storedActiveUid = window.localStorage.getItem('focusx_active_uid');
      if (storedActiveUid && storedActiveUid !== user.uid) {
        isAccountSwitch = true;
        setPreferences(INITIAL_PREFERENCES);
        setTasks(INITIAL_TASKS);
        setBooks(INITIAL_BOOKS);
        setHighlights(INITIAL_HIGHLIGHTS);
        setNotes(INITIAL_NOTES);
        setFocusLogs(INITIAL_FOCUS_LOGS);
        setArtifacts(INITIAL_ARTIFACTS);
        setGameScores(INITIAL_GAME_SCORES);
        setDeletedIds([]);
        setHwText(DEFAULT_HANDWRITING_TEXT);
        setHwFreestyleStrokes([]);
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setApprovedUploadIds(new Set());
        deletedIdSetRef.current = new Set();
      }
      window.localStorage.setItem('focusx_active_uid', user.uid);
    } catch {
      // ignore storage error
    }

    if (user.displayName && (isAccountSwitch || !preferences.studentName)) {
      setPreferences((prev) => ({
        ...(isAccountSwitch ? INITIAL_PREFERENCES : prev),
        studentName: user.displayName || (isAccountSwitch ? '' : prev.studentName),
      }));
    }

    let cancelled = false;

    // 1. Hydrate full workspace from Firebase Realtime Database + user's published uploads
    if (rtdbSyncedUidRef.current !== user.uid) {
      rtdbSyncedUidRef.current = user.uid;
      (async () => {
        try {
          const [rtdbData, userUploads] = await Promise.all([
            loadUserWorkspaceFromRTDB(user.uid),
            fetchUserUploads(user.uid).catch(() => [] as PublicUploadItem[]),
          ]);
          if (cancelled) return;

          const combinedDeleted = new Set<string>(isAccountSwitch ? [] : deletedIdSetRef.current);
          if (rtdbData?.deletedIds) {
            rtdbData.deletedIds.forEach((id) => combinedDeleted.add(id));
            recordDeletedIds(rtdbData.deletedIds);
          }

          if (rtdbData?.profile) {
            const basePrefs = isAccountSwitch ? INITIAL_PREFERENCES : preferences;
            const sanitizedProfile = sanitizeLegacyDemoPreferences({
              ...basePrefs,
              ...rtdbData.profile,
            });
            setPreferences(sanitizedProfile);
            if (sanitizedProfile.username) {
              void syncPublicProfileToCloud(user, sanitizedProfile, {
                focusHours: Math.round(isAccountSwitch ? 0 : totalLoggedHours),
                notesCount: isAccountSwitch ? userUploads.length : notes.length + artifacts.length,
                streakDays: isAccountSwitch ? 0 : streakDays,
              });
            }
          }

          if (rtdbData?.tasks && rtdbData.tasks.length > 0) {
            setTasks((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                rtdbData.tasks!,
                LEGACY_DEMO_TASK_IDS,
                combinedDeleted
              )
            );
          }
          if (rtdbData?.focusLogs && rtdbData.focusLogs.length > 0) {
            setFocusLogs((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                rtdbData.focusLogs!,
                LEGACY_DEMO_FOCUS_LOG_IDS,
                combinedDeleted
              )
            );
          }
          if (rtdbData?.books && rtdbData.books.length > 0) {
            setBooks((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                rtdbData.books!,
                LEGACY_DEMO_BOOK_IDS,
                combinedDeleted
              )
            );
          }
          if (rtdbData?.highlights && rtdbData.highlights.length > 0) {
            setHighlights((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                rtdbData.highlights!,
                LEGACY_DEMO_HIGHLIGHT_IDS,
                combinedDeleted
              )
            );
          }

          const uploadDerivedNotes = userUploads
            .filter((u) => u.kind !== 'handwriting' && !combinedDeleted.has(u.id))
            .map((u) => uploadItemToStudyNote(u, user.uid));

          const cloudNotes = [...(rtdbData?.notes ?? []), ...uploadDerivedNotes];
          if (cloudNotes.length > 0) {
            setNotes((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                cloudNotes,
                LEGACY_DEMO_NOTE_IDS,
                combinedDeleted
              )
            );
          }

          if (rtdbData?.artifacts && rtdbData.artifacts.length > 0) {
            setArtifacts((prev) =>
              mergeByIdPreservingSaved(
                isAccountSwitch ? [] : prev,
                rtdbData.artifacts!,
                LEGACY_DEMO_ARTIFACT_IDS,
                combinedDeleted
              )
            );
          }
          if (rtdbData?.gameScores) {
            setGameScores((prev) => {
              const base = isAccountSwitch ? INITIAL_GAME_SCORES : prev;
              const candidate: GameScores = { ...base, ...rtdbData.gameScores };
              if (isUntouchedLegacyDemoGameScores(candidate)) {
                return base;
              }
              return {
                math24: Math.max(base.math24, candidate.math24 || 0),
                math24Streak: Math.max(base.math24Streak, candidate.math24Streak || 0),
                mathSprintBest: Math.max(base.mathSprintBest || 0, candidate.mathSprintBest || 0),
                mathSprintHighQpm: Math.max(
                  base.mathSprintHighQpm || 0,
                  candidate.mathSprintHighQpm || 0
                ),
                stroopBestMs:
                  base.stroopBestMs > 0 && candidate.stroopBestMs > 0
                    ? Math.min(base.stroopBestMs, candidate.stroopBestMs)
                    : Math.max(base.stroopBestMs, candidate.stroopBestMs || 0),
                stroopHigh: Math.max(base.stroopHigh, candidate.stroopHigh || 0),
                memoryBestLevel: Math.max(base.memoryBestLevel, candidate.memoryBestLevel || 0),
                logicSolved: Math.max(base.logicSolved, candidate.logicSolved || 0),
                syllogismSolved: Math.max(base.syllogismSolved || 0, candidate.syllogismSolved || 0),
                reactionBestMs:
                  base.reactionBestMs && candidate.reactionBestMs
                    ? Math.min(base.reactionBestMs, candidate.reactionBestMs)
                    : base.reactionBestMs || candidate.reactionBestMs,
                sequenceSolved: Math.max(base.sequenceSolved || 0, candidate.sequenceSolved || 0),
                totalPulse: Math.max(base.totalPulse, candidate.totalPulse || 0),
              };
            });
          }

          // Backfill any real locally saved items not yet present in RTDB (only for same-account reload)
          if (!isAccountSwitch) {
            const rtdbTaskIds = new Set((rtdbData?.tasks ?? []).map((t) => t.id));
            tasks.forEach((t) => {
              if (!LEGACY_DEMO_TASK_IDS.has(t.id) && !combinedDeleted.has(t.id) && !rtdbTaskIds.has(t.id)) {
                void saveTaskToRTDB(user.uid, t);
              }
            });
            const rtdbNoteIds = new Set((rtdbData?.notes ?? []).map((n) => n.id));
            notes.forEach((n) => {
              if (!LEGACY_DEMO_NOTE_IDS.has(n.id) && !combinedDeleted.has(n.id) && !rtdbNoteIds.has(n.id)) {
                void saveNoteToRTDB(user.uid, n);
              }
            });
            const rtdbBookIds = new Set((rtdbData?.books ?? []).map((b) => b.id));
            books.forEach((b) => {
              if (!LEGACY_DEMO_BOOK_IDS.has(b.id) && !combinedDeleted.has(b.id) && !rtdbBookIds.has(b.id)) {
                void saveBookToRTDB(user.uid, b);
              }
            });
            const rtdbLogIds = new Set((rtdbData?.focusLogs ?? []).map((l) => l.id));
            focusLogs.forEach((l) => {
              if (
                !LEGACY_DEMO_FOCUS_LOG_IDS.has(l.id) &&
                !combinedDeleted.has(l.id) &&
                !rtdbLogIds.has(l.id)
              ) {
                void saveFocusLogToRTDB(user.uid, l);
              }
            });
            const rtdbArtIds = new Set((rtdbData?.artifacts ?? []).map((a) => a.id));
            artifacts.forEach((a) => {
              if (
                !LEGACY_DEMO_ARTIFACT_IDS.has(a.id) &&
                !combinedDeleted.has(a.id) &&
                !rtdbArtIds.has(a.id)
              ) {
                void saveArtifactToRTDB(user.uid, a);
              }
            });
          }
        } catch (err) {
          console.warn('Realtime Database hydration skipped:', err);
        }
      })();
    }

    // 2. Hydrate Firestore records for verified accounts (create/load user doc before subcollection queries)
    if (user.emailVerified && syncedUidRef.current !== user.uid) {
      syncedUidRef.current = user.uid;
      (async () => {
        try {
          const basePrefsForCloud = isAccountSwitch ? INITIAL_PREFERENCES : preferences;
          const cloudProfile = await ensureAndLoadUserProfile(user, basePrefsForCloud);
          if (cancelled) return;
          if (cloudProfile) {
            const mergedCloud = sanitizeLegacyDemoPreferences({ ...basePrefsForCloud, ...cloudProfile });
            setPreferences(mergedCloud);
            if (mergedCloud.username) {
              setCachedUsernameForUid(user.uid, mergedCloud.username);
              void syncPublicProfileToCloud(user, mergedCloud, {
                focusHours: Math.round(totalLoggedHours),
                notesCount: notes.length + artifacts.length,
                streakDays,
              });
            }
          }
          const [cloudTasks, cloudLogs] = await Promise.all([
            loadCloudTasks(user.uid),
            loadCloudFocusLogs(user.uid),
          ]);
          if (cancelled) return;
          const activeDeleted = deletedIdSetRef.current;
          if (cloudTasks.length > 0) {
            setTasks((prev) =>
              mergeByIdPreservingSaved(prev, cloudTasks, LEGACY_DEMO_TASK_IDS, activeDeleted)
            );
          }
          if (cloudLogs.length > 0) {
            setFocusLogs((prev) =>
              mergeByIdPreservingSaved(prev, cloudLogs, LEGACY_DEMO_FOCUS_LOG_IDS, activeDeleted)
            );
          }
        } catch (err) {
          console.error('Cloud sync error:', err);
        }
      })();
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user]);

  const recordFocusBlock = useCallback(
    (minutesLogged: number) => {
      const mins = Math.max(5, Math.round(minutesLogged));
      const linkedTask = tasks.find((t) => t.id === linkedTaskId);
      const now = new Date();
      const dayShort = WEEKDAY_SHORTS[now.getDay()];
      const nowLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const newLog: FocusSessionLog = {
        id: `f-${Date.now()}`,
        subject: timerSubject,
        durationMinutes: mins,
        completedAt: `${dayShort} · ${nowLabel}`,
        dayShort,
        isoDate: toLocalDateKey(now),
        taskTitle: linkedTask?.title,
      };
      setFocusLogs((prev) => [newLog, ...prev]);

      if (user) {
        void saveFocusLogToRTDB(user.uid, newLog);
        if (user.emailVerified) {
          void createCloudFocusLog(user.uid, newLog).catch(() => {});
        }
      }

      if (linkedTask) {
        const nextBlocks = Math.min(linkedTask.estimatedBlocks + 2, linkedTask.completedBlocks + 1);
        const updatedTask: AcademicTask = { ...linkedTask, completedBlocks: nextBlocks };
        setTasks((prev) =>
          prev.map((t) => (t.id === linkedTask.id ? updatedTask : t))
        );
        if (user) {
          void saveTaskToRTDB(user.uid, updatedTask);
          if (user.emailVerified) {
            void updateCloudTaskBlocks(user.uid, linkedTask.id, nextBlocks).catch(() => {});
          }
        }
      }
      showToast(`Logged ${mins} min focus session in ${timerSubject}.`);
    },
    [linkedTaskId, setFocusLogs, setTasks, showToast, tasks, timerSubject, user]
  );

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setTimerRunning(false);
          if (timerMode === 'focus') {
            recordFocusBlock(Math.round(timerTotalSeconds / 60));
            const breakSecs = preferences.defaultBreakMinutes * 60;
            setTimerMode('break');
            setTimerTotalSeconds(breakSecs);
            return breakSecs;
          } else {
            const focusSecs = preferences.defaultFocusMinutes * 60;
            setTimerMode('focus');
            setTimerTotalSeconds(focusSecs);
            showToast('Break complete — ready for your next FocusX deep work block.');
            return focusSecs;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [
    preferences.defaultBreakMinutes,
    preferences.defaultFocusMinutes,
    recordFocusBlock,
    showToast,
    timerMode,
    timerRunning,
    timerTotalSeconds,
  ]);

  // Global Lenis silky inertial smooth-scroll (auto-resizes when view or active section changes)
  useLenisSmoothScroll(showLanding ? 'landing' : activeSection);

  const handleEnterWorkspace = useCallback(
    (targetSection: SectionId = 'overview') => {
      if (!user) {
        setPendingTargetSection(targetSection);
        setAuthModalMode('login');
        setAuthModalOpen(true);
        return;
      }
      setActiveSection(targetSection);
      setShowLanding(false);
      lenisScrollTo(0, { immediate: true });
    },
    [user]
  );

  const handleOpenAuthModal = useCallback((mode: 'login' | 'signup' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleAuthModalSuccess = useCallback(() => {
    const dest = pendingTargetSection ?? activeSection ?? 'overview';
    setAuthModalOpen(false);
    setPendingTargetSection(null);
    setActiveSection(dest);
    setShowLanding(false);
    lenisScrollTo(0, { immediate: true });
    showToast('Welcome to FocusX! You are now signed in.');
  }, [activeSection, pendingTargetSection, showToast]);

  const handleOpenLanding = useCallback(() => {
    setShowLanding(true);
    lenisScrollTo(0, { immediate: true });
  }, []);

  const handleNavigate = useCallback(
    (sec: SectionId) => {
      if (activeSection !== sec) {
        setNavHistory((h) => [...h.slice(-24), activeSection]);
      }
      setActiveSection(sec);
      lenisScrollTo(0, { duration: 0.95 });
    },
    [activeSection]
  );

  const handleGoBack = useCallback(() => {
    if (navHistory.length > 0) {
      const target = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveSection(target);
      lenisScrollTo(0, { duration: 0.85 });
      return;
    }
    setActiveSection('overview');
    lenisScrollTo(0, { duration: 0.85 });
  }, [navHistory]);

  const handleOpenUserProfile = useCallback(
    (uid: string) => {
      setProfileTargetUserId(uid);
      setProfileOpenInEdit(false);
      if (activeSection !== 'profile') {
        setNavHistory((h) => [...h.slice(-24), activeSection]);
      }
      setActiveSection('profile');
      lenisScrollTo(0, { duration: 0.95 });
    },
    [activeSection]
  );

  const handleOpenEditProfile = useCallback(() => {
    if (!user) return;
    setProfileTargetUserId(null);
    setProfileOpenInEdit(true);
    if (activeSection !== 'profile') {
      setNavHistory((h) => [...h.slice(-24), activeSection]);
    }
    setActiveSection('profile');
    lenisScrollTo(0, { duration: 0.95 });
  }, [activeSection, user]);

  useEffect(() => {
    if (!user) {
      setSiteProfileOpen(false);
      setProfileOpenInEdit(false);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      if (activeSection === 'profile') {
        setActiveSection('overview');
      }
    }
  }, [user, activeSection]);

  // Real-time subscription to private-note access requests for navbar Notifications
  // + persistent approvedUploadIds hydrated immediately across refreshes
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setApprovedUploadIds(new Set());
      return;
    }
    let cancelled = false;
    // Instant hydration from local cache so approved docs never flash "Request Access" on refresh
    setApprovedUploadIds(readCachedApprovedUploadIds(user.uid));

    void fetchApprovedUploadIdsForUser(user.uid).then((fetched) => {
      if (!cancelled) {
        setApprovedUploadIds(new Set(fetched));
      }
    });

    const unsub = subscribeToAccessRequests(user.uid, ({ incoming, outgoing }) => {
      setIncomingRequests(incoming);
      setOutgoingRequests(outgoing);
      const approvedFromStream = outgoing
        .filter((r) => r.status === 'approved')
        .map((r) => r.uploadId);
      if (approvedFromStream.length > 0) {
        const synced = syncCachedApprovedUploadIds(user.uid, approvedFromStream);
        setApprovedUploadIds(new Set(synced));
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, user?.uid]);

  const handleRespondAccessRequest = useCallback(
    async (request: NoteAccessRequest, decision: 'approved' | 'declined') => {
      if (!user) return;
      const result = await respondToAccessRequest(user, request, decision);
      if (result.ok) {
        const targetHandle = request.requesterUsername
          ? `@${request.requesterUsername}`
          : request.requesterName;
        if (decision === 'approved') {
          showToast(`Approved access for ${targetHandle} — they can now open the note.`);
        } else {
          showToast(`Declined access request from ${targetHandle}.`);
        }
      } else {
        showToast('Could not update that access request right now.');
      }
    },
    [showToast, user]
  );

  const handleMarkNotificationsRead = useCallback(() => {
    if (!user) return;
    void markAccessRequestsRead(user, incomingRequests, 'owner');
    void markAccessRequestsRead(user, outgoingRequests, 'requester');
  }, [incomingRequests, outgoingRequests, user]);

  const handleOpenApprovedUploadFromNotification = useCallback(
    async (uploadId: string) => {
      const item = await fetchUploadById(uploadId);
      if (!item) {
        showToast('That note could not be found or was removed.');
        return;
      }
      setGlobalUploadDetail(item);
    },
    [showToast]
  );

  const handleToggleTimer = () => setTimerRunning((r) => !r);

  const handleResetTimer = () => {
    setTimerRunning(false);
    const secs =
      timerMode === 'focus'
        ? preferences.defaultFocusMinutes * 60
        : preferences.defaultBreakMinutes * 60;
    setTimerTotalSeconds(secs);
    setTimerSecondsLeft(secs);
  };

  const handleSkipTimer = () => {
    setTimerRunning(false);
    if (timerMode === 'focus') {
      const breakSecs = preferences.defaultBreakMinutes * 60;
      setTimerMode('break');
      setTimerTotalSeconds(breakSecs);
      setTimerSecondsLeft(breakSecs);
    } else {
      const focusSecs = preferences.defaultFocusMinutes * 60;
      setTimerMode('focus');
      setTimerTotalSeconds(focusSecs);
      setTimerSecondsLeft(focusSecs);
    }
  };

  const handleSetPreset = (minutes: number, mode: 'focus' | 'break') => {
    setTimerRunning(false);
    setTimerMode(mode);
    setTimerTotalSeconds(minutes * 60);
    setTimerSecondsLeft(minutes * 60);
  };

  const handleStartQuickPomodoro = () => {
    const secs = preferences.defaultFocusMinutes * 60;
    setTimerMode('focus');
    setTimerTotalSeconds(secs);
    setTimerSecondsLeft(secs);
    setTimerRunning(true);
    handleNavigate('focus');
    showToast(`Started ${preferences.defaultFocusMinutes}-minute FocusX Pomodoro session.`);
  };

  const handleToggleTask = (id: string) => {
    const existing = tasks.find((t) => t.id === id);
    const nextStatus: TaskStatus = existing?.status === 'done' ? 'todo' : 'done';
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: nextStatus } : t))
    );
    if (user) {
      if (existing) {
        void saveTaskToRTDB(user.uid, { ...existing, status: nextStatus });
      }
      if (user.emailVerified) {
        void updateCloudTaskStatus(user.uid, id, nextStatus).catch(() => {});
      }
    }
  };

  const handleUpdateTaskStatus = (id: string, status: TaskStatus) => {
    const existing = tasks.find((t) => t.id === id);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    if (user) {
      if (existing) {
        void saveTaskToRTDB(user.uid, { ...existing, status });
      }
      if (user.emailVerified) {
        void updateCloudTaskStatus(user.uid, id, status).catch(() => {});
      }
    }
  };

  const handleAddTask = (newTask: Omit<AcademicTask, 'id'>) => {
    const created: AcademicTask = { ...newTask, id: `task-${Date.now()}` };
    setTasks((prev) => [created, ...prev]);
    if (user) {
      void saveTaskToRTDB(user.uid, created);
      if (user.emailVerified) {
        void createCloudTask(user.uid, created).catch(() => {});
      }
    }
    showToast(`Added "${newTask.title}" to your task list.`);
  };

  const handleDeleteTask = (id: string) => {
    recordDeletedIds([id]);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (user) {
      void deleteTaskFromRTDB(user.uid, id);
      if (user.emailVerified) {
        void deleteCloudTask(user.uid, id).catch(() => {});
      }
    }
    showToast('Task removed.');
  };

  const handleSavePreferences = useCallback(
    async (overridePrefs?: UserPreferences): Promise<SaveProfileResult> => {
      const targetPrefs = overridePrefs ?? preferences;
      if (overridePrefs) {
        setPreferences(overridePrefs);
      }

      if (user) {
        const cleanedUsername = normalizeUsername(targetPrefs.username || '');
        const [rtdbResult, cloudResult] = await Promise.all([
          saveProfileToRTDB(user, targetPrefs, preferences.username),
          user.emailVerified
            ? saveUserProfileToCloud(user, targetPrefs)
            : Promise.resolve<SaveProfileResult>({ ok: true }),
        ]);

        if (!rtdbResult.ok && rtdbResult.reason === 'username-taken') {
          showToast('That username is already taken. Please pick another.');
          return { ok: false, reason: 'username-taken' };
        }

        if (user.emailVerified && !cloudResult.ok) {
          if (cloudResult.reason === 'username-taken') {
            showToast('That username is already taken. Please pick another.');
            return cloudResult;
          }
          if (cloudResult.reason === 'invalid-username') {
            showToast('Username must be 3–24 lowercase letters, numbers, or underscores.');
            return cloudResult;
          }
          if (!rtdbResult.ok) {
            showToast('Saved locally. Cloud sync will retry shortly.');
            return cloudResult;
          }
        }

        const syncedPrefs: UserPreferences = cleanedUsername
          ? {
              ...targetPrefs,
              username: cleanedUsername,
              handle: `@${cleanedUsername}`,
            }
          : targetPrefs;

        if (cleanedUsername) {
          setCachedUsernameForUid(user.uid, cleanedUsername);
          setPreferences((prev) => ({
            ...prev,
            username: cleanedUsername,
            handle: `@${cleanedUsername}`,
          }));
        }

        void syncPublicProfileToCloud(user, syncedPrefs, {
          focusHours: Math.round(totalLoggedHours),
          notesCount: notes.length + artifacts.length,
          streakDays,
        });

        showToast('Saved and synced your FocusX profile.');
        return { ok: true, savedUsername: cleanedUsername || undefined };
      }

      showToast('FocusX profile saved locally.');
      return { ok: true };
    },
    [artifacts.length, notes.length, preferences, setPreferences, showToast, streakDays, totalLoggedHours, user]
  );

  const handleUsernameClaimed = useCallback(
    async (claimedUsername: string, fullName?: string): Promise<boolean> => {
      const cleaned = normalizeUsername(claimedUsername);
      if (!cleaned) return false;
      const nextPrefs: UserPreferences = {
        ...preferences,
        studentName: (fullName || preferences.studentName || user?.displayName || 'FocusX Scholar').trim(),
        username: cleaned,
        handle: `@${cleaned}`,
      };
      const result = await handleSavePreferences(nextPrefs);
      return result.ok;
    },
    [handleSavePreferences, preferences, user?.displayName]
  );

  const handleSignOut = useCallback(async () => {
    setSiteProfileOpen(false);
    setProfileOpenInEdit(false);
    setGlobalUploadDetail(null);
    setGlobalDMOpen(false);
    setGlobalDMPartner(null);
    await signOutAccount();
    setPreferences(INITIAL_PREFERENCES);
    setTasks(INITIAL_TASKS);
    setBooks(INITIAL_BOOKS);
    setHighlights(INITIAL_HIGHLIGHTS);
    setNotes(INITIAL_NOTES);
    setFocusLogs(INITIAL_FOCUS_LOGS);
    setArtifacts(INITIAL_ARTIFACTS);
    setGameScores(INITIAL_GAME_SCORES);
    setDeletedIds([]);
    setHwText(DEFAULT_HANDWRITING_TEXT);
    setHwFreestyleStrokes([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);
    setApprovedUploadIds(new Set());
    try {
      window.localStorage.removeItem('focusx_active_uid');
    } catch {
      // ignore storage error
    }
    setShowLanding(true);
    lenisScrollTo(0, { immediate: true });
    showToast('Signed out of your FocusX account.');
  }, [
    setArtifacts,
    setBooks,
    setDeletedIds,
    setFocusLogs,
    setGameScores,
    setHighlights,
    setNotes,
    setPreferences,
    setTasks,
    showToast,
    signOutAccount,
  ]);

  const handleResendVerification = useCallback(async () => {
    const sent = await resendVerificationEmail();
    showToast(
      sent
        ? 'Verification email sent — check your inbox to activate cloud sync.'
        : 'Unable to send verification email right now. Try again shortly.'
    );
  }, [resendVerificationEmail, showToast]);

  const handleFocusOnTask = (task: AcademicTask) => {
    setLinkedTaskId(task.id);
    if (task.subject) {
      setTimerSubject(task.subject);
    }
    setTimerMode('focus');
    const secs = preferences.defaultFocusMinutes * 60;
    setTimerTotalSeconds(secs);
    setTimerSecondsLeft(secs);
    setTimerRunning(true);
    handleNavigate('focus');
    showToast(`Focusing on: ${task.title}`);
  };

  const handleLogPages = (bookId: string, delta: number) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    const nextPage = Math.min(target.totalPages, target.currentPage + delta);
    const completedNow = nextPage >= target.totalPages;
    const updatedBook: BookItem = {
      ...target,
      currentPage: nextPage,
      shelf: completedNow ? 'finished' : target.shelf,
      lastRead: 'Just now',
    };
    setBooks((prev) => prev.map((b) => (b.id === bookId ? updatedBook : b)));
    if (user) {
      void saveBookToRTDB(user.uid, updatedBook);
    }
    showToast(
      completedNow
        ? `Finished "${target.title}"! Moved to Finished shelf.`
        : `Logged +${delta} pages in "${target.title}" (${nextPage}/${target.totalPages}).`
    );
  };

  const handleChangeBookShelf = (bookId: string, shelf: BookShelf) => {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    const updatedBook: BookItem = {
      ...target,
      shelf,
      currentPage: shelf === 'finished' ? target.totalPages : target.currentPage,
    };
    setBooks((prev) => prev.map((b) => (b.id === bookId ? updatedBook : b)));
    if (user) {
      void saveBookToRTDB(user.uid, updatedBook);
    }
  };

  const handleAddBook = useCallback(
    (newBook: BookItem) => {
      setBooks((prev) => [newBook, ...prev]);
      if (user) {
        void saveBookToRTDB(user.uid, newBook);
        // When a book file is attached, handleUploadFileToCloud publishes the single complete
        // catalog record + database blob under newBook.id to avoid duplicate uploads.
        if (!newBook.fileName) {
          void publishPublicUpload(user, preferences, {
            id: newBook.id,
            kind: 'document',
            title: newBook.title,
            subtitle: `By ${newBook.author} · ${newBook.totalPages} pages`,
            subject: newBook.category || 'Reading',
            fileName: '',
            pages: newBook.totalPages,
            content: `${newBook.title} by ${newBook.author} (${newBook.category || 'Reading'}) — ${newBook.totalPages} pages.`,
          });
        }
      }
      if (!newBook.fileName) {
        showToast(`Added "${newBook.title}" to your bookshelf and Profile Uploads.`);
      }
    },
    [preferences, setBooks, showToast, user]
  );

  const handleSyncBookState = useCallback(
    (
      bookId: string,
      patch: { currentPage: number; bookmarkedPages: number[]; ribbonColor?: RibbonColorId }
    ) => {
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== bookId) return b;
          const nextPage = Math.max(1, Math.min(b.totalPages, patch.currentPage));
          const samePage = b.currentPage === nextPage;
          const sameRibbon = !patch.ribbonColor || b.ribbonColor === patch.ribbonColor;
          const sameBm =
            (b.bookmarkedPages?.length || 0) === patch.bookmarkedPages.length &&
            patch.bookmarkedPages.every((p, idx) => b.bookmarkedPages?.[idx] === p);
          if (samePage && sameRibbon && sameBm) return b;
          const updatedBook: BookItem = {
            ...b,
            currentPage: nextPage,
            bookmarkedPages: patch.bookmarkedPages,
            ribbonColor: patch.ribbonColor ?? b.ribbonColor,
            lastRead: 'Just now',
          };
          if (user) {
            void saveBookToRTDB(user.uid, updatedBook);
          }
          return updatedBook;
        })
      );
    },
    [setBooks, user]
  );

  const handleDeleteBook = useCallback(
    (bookId: string) => {
      const legacyFileUploadId = `${bookId}_file`;
      recordDeletedIds([bookId, legacyFileUploadId]);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      setNotes((prev) =>
        prev.filter(
          (n) =>
            n.id !== bookId &&
            n.sourceUploadId !== bookId &&
            n.id !== legacyFileUploadId &&
            n.sourceUploadId !== legacyFileUploadId
        )
      );
      if (user) {
        void deleteBookFromRTDB(user.uid, bookId);
        void markItemDeletedInRTDB(user.uid, legacyFileUploadId);
        void deletePublicUpload(user, bookId).catch(() => {});
        void deletePublicUpload(user, legacyFileUploadId).catch(() => {});
      }
      showToast('Book removed from your bookshelf.');
    },
    [recordDeletedIds, setBooks, setNotes, showToast, user]
  );

  const handleAddHighlight = (newHl: Omit<BookHighlight, 'id'>) => {
    const created: BookHighlight = { ...newHl, id: `hl-${Date.now()}` };
    setHighlights((prev) => [created, ...prev]);
    if (user) {
      void saveHighlightToRTDB(user.uid, created);
    }
    showToast('Highlight saved to reading notes.');
  };

  const handleDeleteHighlight = useCallback(
    (highlightId: string) => {
      recordDeletedIds([highlightId]);
      setHighlights((prev) => prev.filter((h) => h.id !== highlightId));
      if (user) {
        void deleteHighlightFromRTDB(user.uid, highlightId);
      }
      showToast('Highlight deleted.');
    },
    [recordDeletedIds, setHighlights, showToast, user]
  );

  const handleStartReadingSession = (bookTitle: string) => {
    setTimerSubject(`Reading: ${bookTitle.slice(0, 22)}`);
    setTimerMode('focus');
    setTimerTotalSeconds(30 * 60);
    setTimerSecondsLeft(30 * 60);
    setTimerRunning(true);
    handleNavigate('focus');
    showToast(`Started 30m reading focus block for "${bookTitle}".`);
  };

  const handleToggleSaveNote = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    const updated: StudyNote = { ...target, saved: !target.saved };
    setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    if (user) {
      void saveNoteToRTDB(user.uid, updated);
    }
  };

  const handleToggleUpvoteNote = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    const updated: StudyNote = {
      ...target,
      upvoted: !target.upvoted,
      upvotes: target.upvoted ? target.upvotes - 1 : target.upvotes + 1,
    };
    setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    if (user) {
      void saveNoteToRTDB(user.uid, updated);
    }
  };

  const handleIncrementNoteDownload = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    const updated: StudyNote = { ...target, downloads: target.downloads + 1 };
    setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    if (user) {
      void saveNoteToRTDB(user.uid, updated);
    }
  };

  const handleAddNote = (newNote: Omit<StudyNote, 'id'>): StudyNote => {
    const allowDownload = newNote.allowDownload !== false;
    const created: StudyNote = {
      ...newNote,
      id: `note-${Date.now()}`,
      ownerId: user?.uid,
      allowDownload,
    };
    const isPrivate = created.visibility === 'private';
    setNotes((prev) => [created, ...prev]);
    if (user) {
      void saveNoteToRTDB(user.uid, created);
      // If a binary/file attachment is being uploaded immediately after, handleUploadFileToCloud
      // will publish the complete catalog entry (with previewThumb & database blob) under created.id.
      if (!created.fileName) {
        void publishPublicUpload(user, preferences, {
          id: created.id,
          kind: 'note',
          title: created.title,
          subtitle: created.subtitle,
          subject: created.field,
          pages: created.pages,
          sizeBytes: created.content.length,
          content: created.content,
          visibility: created.visibility || 'public',
          allowDownload,
        });
      }
    }
    if (!created.fileName) {
      showToast(
        isPrivate
          ? `Published private note "${newNote.title}" (owner approval required).`
          : `Published public note "${newNote.title}" to Notes & your Profile Uploads.`
      );
    }
    return created;
  };

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      const target = notes.find((n) => n.id === noteId);
      const idsToTombstone = [noteId];
      if (target?.sourceUploadId && target.ownerId === user?.uid) {
        idsToTombstone.push(target.sourceUploadId);
      }
      recordDeletedIds(idsToTombstone);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (user) {
        void deleteNoteFromRTDB(user.uid, noteId);
        if (!target?.ownerId || target.ownerId === user.uid) {
          const uploadIdToDelete = target?.sourceUploadId || noteId;
          void deletePublicUpload(user, uploadIdToDelete).catch(() => {});
          void markItemDeletedInRTDB(user.uid, uploadIdToDelete);
        }
      }
      showToast('Note deleted.');
    },
    [notes, recordDeletedIds, setNotes, showToast, user]
  );

  const handleToggleNoteDownloadPermission = useCallback(
    (noteId: string, allowDownload: boolean) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      const updated: StudyNote = { ...target, allowDownload };
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
      if (user) {
        void saveNoteToRTDB(user.uid, updated);
        void updateUploadDownloadPermission(user, target.sourceUploadId || noteId, allowDownload);
      }
      showToast(
        allowDownload
          ? `Downloads enabled for "${target.title}".`
          : `Downloads disabled — "${target.title}" is now view-only for others.`
      );
    },
    [notes, setNotes, showToast, user]
  );

  const handleSaveUploadToMyNotes = useCallback(
    (item: PublicUploadItem) => {
      const existingNote = notes.find(
        (n) => n.sourceUploadId === item.id || n.id === item.id
      );
      if (existingNote) {
        const nextSaved = !existingNote.saved;
        const updated: StudyNote = {
          ...existingNote,
          saved: nextSaved,
          allowDownload: item.allowDownload !== false,
          fileName: item.fileName || existingNote.fileName,
          mimeType: item.mimeType || existingNote.mimeType,
          sizeBytes: item.sizeBytes || existingNote.sizeBytes,
          downloadURL: item.downloadURL || existingNote.downloadURL,
          previewThumb: item.previewThumb || existingNote.previewThumb,
          hasBlob: Boolean(item.hasBlob || existingNote.hasBlob),
          sourceUploadId: item.id,
        };
        setNotes((prev) => prev.map((n) => (n.id === existingNote.id ? updated : n)));
        if (user) {
          void saveNoteToRTDB(user.uid, updated);
        }
        showToast(
          nextSaved
            ? `Saved "${item.title}" to Saved Notes.`
            : `Removed "${item.title}" from Saved Notes.`
        );
        return;
      }

      const uploaderLabel = item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName;
      const allowDownload = item.allowDownload !== false;
      const savedNote: StudyNote = {
        id: `note-saved-${Date.now()}`,
        title: item.title,
        subtitle: item.subtitle || `Uploaded by ${uploaderLabel}`,
        field:
          item.subject === 'STEM' ||
          item.subject === 'Medicine & Bio' ||
          item.subject === 'Computer Science' ||
          item.subject === 'Economics' ||
          item.subject === 'Humanities'
            ? item.subject
            : 'STEM',
        format: 'Lecture Synthesis',
        pages: item.pages || 1,
        author: uploaderLabel,
        institution: 'FocusX Community',
        rating: 5.0,
        ratingCount: 1,
        downloads: 1,
        upvotes: 1,
        saved: true,
        collection: 'Saved from Community',
        updatedAt: 'Just now',
        previewVariant: 'algo',
        visibility: item.visibility,
        allowDownload,
        ownerId: item.ownerId,
        sourceUploadId: item.id,
        fileName: item.fileName || undefined,
        mimeType: item.mimeType || undefined,
        sizeBytes: item.sizeBytes || undefined,
        downloadURL: item.downloadURL || undefined,
        previewThumb: item.previewThumb || undefined,
        hasBlob: Boolean(item.hasBlob),
        content:
          item.content ||
          (item.downloadURL && allowDownload
            ? `Uploaded by ${uploaderLabel}\nFile: ${item.fileName || item.title}\nDownload: ${item.downloadURL}`
            : `Uploaded by ${uploaderLabel}\nFile: ${item.fileName || item.title}`),
      };
      setNotes((prev) => [savedNote, ...prev]);
      if (user) {
        void saveNoteToRTDB(user.uid, savedNote);
      }
      showToast(`Saved "${item.title}" to Saved Notes.`);
    },
    [notes, setNotes, showToast, user]
  );

  const handleSendNoteToHandwriting = (note: StudyNote) => {
    setHwText(note.content);
    setHwFreestyleStrokes([]);
    handleNavigate('handwriting');
    showToast(`Loaded "${note.title}" into FocusX Handwriting Studio.`);
  };

  const handleOpenArtifact = (art: HandwritingArtifact) => {
    setHwText(art.text);
    setHwFont(art.font);
    setHwPaper(art.paper);
    setHwInk(art.ink);
    setHwFreestyleStrokes(art.freestyleStrokes ?? []);
    handleNavigate('handwriting');
  };

  const handleSaveArtifact = (title: string, subject: string) => {
    const pages = Math.max(1, Math.ceil(hwText.length / 750));
    const newArt: HandwritingArtifact = {
      id: `art-${Date.now()}`,
      title,
      subject,
      updatedAt: 'Just now',
      pages,
      text: hwText,
      font: hwFont,
      paper: hwPaper,
      ink: hwInk,
      freestyleStrokes: hwFreestyleStrokes,
    };
    setArtifacts((prev) => [newArt, ...prev]);
    if (user) {
      void saveArtifactToRTDB(user.uid, newArt);
      void publishPublicUpload(user, preferences, {
        id: newArt.id,
        kind: 'handwriting',
        title: newArt.title,
        subtitle: `${newArt.pages} handwritten pages`,
        subject: newArt.subject,
        pages: newArt.pages,
        content: newArt.text,
      });
    }
    showToast(`Saved "${title}" to Handwriting Studio and Profile Uploads.`);
  };

  const handleDeleteArtifact = useCallback(
    (artifactId: string) => {
      recordDeletedIds([artifactId]);
      setArtifacts((prev) => prev.filter((a) => a.id !== artifactId));
      if (user) {
        void deleteArtifactFromRTDB(user.uid, artifactId);
        void deletePublicUpload(user, artifactId).catch(() => {});
      }
      showToast('Handwriting sheet deleted.');
    },
    [recordDeletedIds, setArtifacts, showToast, user]
  );

  const handleUpdateGameScores: React.Dispatch<React.SetStateAction<GameScores>> = useCallback(
    (updater) => {
      setGameScores((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (user) {
          void saveGameScoresToRTDB(user.uid, next);
        }
        return next;
      });
    },
    [setGameScores, user]
  );

  const handleUploadFileToCloud = useCallback(
    async (
      file: File,
      category: 'book' | 'note',
      relatedItemId: string,
      options?: {
        visibility?: NoteVisibility;
        allowDownload?: boolean;
        title?: string;
        subtitle?: string;
        subject?: string;
        content?: string;
        pages?: number;
      }
    ) => {
      if (!user) return;

      const rollbackCreatedItem = () => {
        if (category === 'note') {
          setNotes((prev) => prev.filter((n) => n.id !== relatedItemId));
          void deleteNoteFromRTDB(user.uid, relatedItemId);
        } else {
          setBooks((prev) => prev.filter((b) => b.id !== relatedItemId));
          void deleteBookFromRTDB(user.uid, relatedItemId);
        }
      };

      const currentUsed = await fetchUserDatabaseStorageUsedBytes(user.uid);
      const quotaCheck = validateFileUploadQuota(file, currentUsed);
      if (!quotaCheck.ok) {
        rollbackCreatedItem();
        showToast(quotaCheck.message || 'Upload exceeds the 10 MB file or 50 MB account storage limit.');
        return;
      }

      const visibility: NoteVisibility = options?.visibility === 'private' ? 'private' : 'public';
      const allowDownload = options?.allowDownload !== false;
      const uploadId = relatedItemId;

      // Generate real Page-1 thumbnail, page count, and text excerpt
      const [previewMeta, blobRes, legacyRec] = await Promise.all([
        generateUploadPreviewMeta(file),
        saveDocumentBlobToDatabase(user, uploadId, file, visibility),
        uploadUserFileToFirebase(user.uid, file, category, relatedItemId).catch(() => null),
      ]);

      if (!blobRes.ok && !legacyRec?.downloadURL) {
        rollbackCreatedItem();
        showToast(blobRes.error || 'Could not save file to the database. Please try again.');
        return;
      }

      const matchingNote = category === 'note' ? notes.find((n) => n.id === relatedItemId) : undefined;
      const matchingBook = category === 'book' ? books.find((b) => b.id === relatedItemId) : undefined;
      const resolvedTitle =
        options?.title?.trim() ||
        matchingNote?.title ||
        matchingBook?.title ||
        file.name.replace(/\.[^.]+$/, '') ||
        file.name;
      const resolvedSubtitle =
        options?.subtitle?.trim() ||
        matchingNote?.subtitle ||
        (matchingBook ? `By ${matchingBook.author} · ${matchingBook.totalPages} pages` : '') ||
        `Uploaded ${category === 'book' ? 'document' : 'note'} · ${file.name}`;
      const resolvedSubject =
        options?.subject?.trim() ||
        matchingNote?.field ||
        matchingBook?.category ||
        (category === 'book' ? 'Reading' : 'Study Notes');
      const excerpt = (
        options?.content ||
        matchingNote?.content ||
        previewMeta.textExcerpt ||
        legacyRec?.textExcerpt ||
        ''
      ).slice(0, 18000);
      const pages = Math.max(
        previewMeta.pages || 1,
        options?.pages || 1,
        matchingNote?.pages || 1,
        matchingBook?.totalPages || 1
      );
      const isDocFile = /\.(pdf|doc|docx|epub|ppt|pptx)$/i.test(file.name);

      await publishPublicUpload(user, preferences, {
        id: uploadId,
        kind: category === 'book' || isDocFile ? 'document' : 'note',
        title: resolvedTitle,
        subtitle: resolvedSubtitle,
        subject: resolvedSubject,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        pages,
        content: excerpt,
        downloadURL: legacyRec?.downloadURL || '',
        previewThumb: visibility === 'public' ? previewMeta.previewThumb : '',
        hasBlob: blobRes.ok,
        visibility,
        allowDownload,
      });

      if (category === 'note') {
        setNotes((prev) =>
          prev.map((n) => {
            if (n.id !== relatedItemId) return n;
            const patched: StudyNote = {
              ...n,
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              sizeBytes: file.size,
              pages,
              downloadURL: legacyRec?.downloadURL || n.downloadURL,
              previewThumb: previewMeta.previewThumb || n.previewThumb,
              hasBlob: blobRes.ok,
              sourceUploadId: uploadId,
              content: n.content || excerpt,
            };
            void saveNoteToRTDB(user.uid, patched);
            return patched;
          })
        );
      }

      showToast(
        visibility === 'private'
          ? `Saved private "${file.name}" to database (owner approval required).`
          : `Saved "${file.name}" to database & your FocusX Uploads.`
      );
    },
    [books, notes, preferences, setBooks, setNotes, showToast, user]
  );

  const handleDeleteUpload = useCallback(
    async (uploadId: string) => {
      if (!user) return;
      const legacyFileUploadId = `${uploadId}_file`;
      const relatedNoteIds = notes
        .filter((n) => n.id === uploadId || n.sourceUploadId === uploadId)
        .map((n) => n.id);
      recordDeletedIds([uploadId, legacyFileUploadId, ...relatedNoteIds]);
      setNotes((prev) =>
        prev.filter((n) => n.id !== uploadId && n.sourceUploadId !== uploadId)
      );
      setBooks((prev) => prev.filter((b) => b.id !== uploadId));
      setArtifacts((prev) => prev.filter((a) => a.id !== uploadId));
      await Promise.all([
        deletePublicUpload(user, uploadId).catch(() => {}),
        deletePublicUpload(user, legacyFileUploadId).catch(() => {}),
        deleteNoteFromRTDB(user.uid, uploadId),
        ...relatedNoteIds.map((nid) => deleteNoteFromRTDB(user.uid, nid)),
        deleteBookFromRTDB(user.uid, uploadId),
        deleteArtifactFromRTDB(user.uid, uploadId),
        markItemDeletedInRTDB(user.uid, uploadId),
      ]);
      setGlobalUploadDetail((curr) => (curr?.id === uploadId ? null : curr));
      showToast('Deleted upload permanently.');
    },
    [notes, recordDeletedIds, setArtifacts, setBooks, setNotes, showToast, user]
  );

  const handleUpdateUpload = useCallback(
    (updated: PublicUploadItem) => {
      setGlobalUploadDetail((curr) => (curr?.id === updated.id ? updated : curr));
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id !== updated.id && n.sourceUploadId !== updated.id) return n;
          const patched: StudyNote = { ...n, allowDownload: updated.allowDownload };
          if (user) {
            void saveNoteToRTDB(user.uid, patched);
          }
          return patched;
        })
      );
    },
    [setNotes, user]
  );

  const handleQuickUploadFile = useCallback(
    async (
      file: File,
      options?: { visibility: NoteVisibility; allowDownload?: boolean }
    ): Promise<PublicUploadItem | null> => {
      if (!user) return null;

      const currentUsed = await fetchUserDatabaseStorageUsedBytes(user.uid);
      const quotaCheck = validateFileUploadQuota(file, currentUsed);
      if (!quotaCheck.ok) {
        showToast(quotaCheck.message || 'Upload exceeds the 10 MB file or 50 MB account storage limit.');
        return null;
      }

      const uploadId = `file-${Date.now()}`;
      const isDoc = /\.(pdf|doc|docx|epub|ppt|pptx)$/i.test(file.name);
      const isNote = /\.(md|txt)$/i.test(file.name);
      const visibility: NoteVisibility = options?.visibility === 'private' ? 'private' : 'public';
      const allowDownload = options?.allowDownload !== false;

      const [previewMeta, blobRes, legacyRec] = await Promise.all([
        generateUploadPreviewMeta(file),
        saveDocumentBlobToDatabase(user, uploadId, file, visibility),
        uploadUserFileToFirebase(user.uid, file, isDoc ? 'book' : 'note', uploadId).catch(() => null),
      ]);

      if (!blobRes.ok && !legacyRec?.downloadURL) {
        showToast(blobRes.error || 'Could not save file to the database. Please try again.');
        return null;
      }

      const textContent = (previewMeta.textExcerpt || legacyRec?.textExcerpt || '').slice(0, 18000);
      const pages = Math.max(1, previewMeta.pages || (textContent ? Math.ceil(textContent.length / 650) : 1));

      const published = await publishPublicUpload(user, preferences, {
        id: uploadId,
        kind: isDoc ? 'document' : isNote ? 'note' : 'file',
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        subtitle: `Uploaded file · ${file.name}`,
        subject: preferences.major || 'Study',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        pages,
        content: textContent,
        downloadURL: legacyRec?.downloadURL || '',
        previewThumb: visibility === 'public' ? previewMeta.previewThumb : '',
        hasBlob: blobRes.ok,
        visibility,
        allowDownload,
      });

      if (published) {
        // Also mirror into My Notes and RTDB so the uploaded file always shows in Notes until deleted
        const mirroredNote = uploadItemToStudyNote(published, user.uid);
        setNotes((prev) => {
          const exists = prev.some((n) => n.id === mirroredNote.id || n.sourceUploadId === mirroredNote.id);
          return exists ? prev : [mirroredNote, ...prev];
        });
        void saveNoteToRTDB(user.uid, mirroredNote);
        showToast(
          visibility === 'private'
            ? `Saved private file "${file.name}" to database (owner approval required).`
            : `Saved "${file.name}" to database & your Profile Uploads.`
        );
      }
      return published;
    },
    [preferences, setNotes, showToast, user]
  );

  const handleResetAllData = () => {
    setPreferences(INITIAL_PREFERENCES);
    setTasks(INITIAL_TASKS);
    setBooks(INITIAL_BOOKS);
    setHighlights(INITIAL_HIGHLIGHTS);
    setNotes(INITIAL_NOTES);
    setFocusLogs(INITIAL_FOCUS_LOGS);
    setArtifacts(INITIAL_ARTIFACTS);
    setGameScores(INITIAL_GAME_SCORES);
    setHwText(DEFAULT_HANDWRITING_TEXT);
    showToast('Cleared local FocusX workspace data.');
  };

  const pendingTaskCount = tasks.filter((t) => t.status !== 'done').length;

  // Clean, single-pass C2-smooth symmetrical glass-capsule displacement map (zero seams, zero edge artifacts)
  const liquidLensMapHref = useMemo(() => {
    if (typeof document === 'undefined') return '';
    const W = 384;
    const H = 64;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const img = ctx.createImageData(W, H);
    const data = img.data;

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      const ny = v * 2 - 1;
      const edgeV = 1 - ny * ny;
      const vArch = Math.sin(v * Math.PI);
      const vScurve = Math.sin(ny * Math.PI);

      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const nx = u * 2 - 1;
        const edgeU = 1 - Math.pow(Math.abs(nx), 4);

        // Symmetrical, strictly monotonic vertical lens (identical top & bottom curvature, 0 offset at rims)
        const dyRaw = -1.5 * ny * edgeV * (0.88 + 0.12 * edgeU);

        // Gentle smooth horizontal liquid-glass bow (0 at top, bottom, and pill tips)
        const pillBow = -0.52 * nx * (1 - nx * nx) * vArch;
        const glassWave = 0.34 * Math.sin(u * Math.PI * 4) * vArch;
        const softCurve = 0.38 * vScurve * (0.68 + 0.32 * Math.cos(u * Math.PI * 3));
        const dxRaw = Math.tanh((pillBow + glassWave + softCurve) * edgeU);

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(128 + dxRaw * 127)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + dyRaw * 127)));
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {/* Global Single-Pass Smooth Optical Liquid-Glass Refraction Filter */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
      >
        <defs>
          <filter
            id="fx-liquid-refraction"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            filterUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            {liquidLensMapHref && (
              <>
                <feImage
                  href={liquidLensMapHref}
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  preserveAspectRatio="none"
                  result="lensMap"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="lensMap"
                  scale="24"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </>
            )}
          </filter>
        </defs>
      </svg>

      <AnimatePresence mode="wait" initial={false}>
        {showLanding ? (
          <motion.div
            key="focusx-landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.99 }}
            transition={{ duration: 0.45, ease: FLOW_EASE }}
          >
            <LandingPage
              onEnterWorkspace={handleEnterWorkspace}
              studentName={preferences.studentName}
              user={
                user
                  ? {
                      displayName: user.displayName,
                      email: user.email,
                      photoURL: user.photoURL,
                    }
                  : null
              }
              onOpenAuthModal={handleOpenAuthModal}
              onOpenProfileSection={user ? () => setSiteProfileOpen(true) : undefined}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              onRespondAccessRequest={handleRespondAccessRequest}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onOpenApprovedUpload={(uploadId) =>
                void handleOpenApprovedUploadFromNotification(uploadId)
              }
            />
          </motion.div>
        ) : (
          <motion.div
            key="focusx-workspace"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: FLOW_EASE }}
            className="min-h-screen focusx-canvas text-[#1F1A1E] dark:text-[#F5EFF3] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
        <TopBar
          studentName={preferences.studentName || user?.displayName || 'FocusX User'}
          streakDays={streakDays}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
          onQuickFocus={() => handleNavigate('focus')}
          onOpenProfile={() => handleNavigate('profile')}
          onOpenStreak={() => setStreakModalOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onGoHome={() => handleNavigate('overview')}
          canGoBack={navHistory.length > 0 || activeSection !== 'overview'}
          onGoBack={handleGoBack}
          onOpenLanding={handleOpenLanding}
          globalSearch={globalSearch}
          onGlobalSearchChange={(q) => {
            setGlobalSearch(q);
          }}
          activeSection={activeSection}
          timerRunning={timerRunning}
          timerFormatted={formatShortClock(timerSecondsLeft)}
          userPhotoURL={user?.photoURL ?? null}
          currentUserId={user?.uid ?? null}
          isAuthenticated={Boolean(user)}
          onOpenAuthModal={handleOpenAuthModal}
          onSelectUserProfile={handleOpenUserProfile}
          onSelectCommunityUpload={(item) => {
            setGlobalUploadDetail(item);
          }}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          onRespondAccessRequest={handleRespondAccessRequest}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onOpenApprovedUpload={(uploadId) =>
            void handleOpenApprovedUploadFromNotification(uploadId)
          }
        />

        <Sidebar
          activeSection={activeSection}
          onSelectSection={handleNavigate}
          onOpenLanding={handleOpenLanding}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          preferences={preferences}
          pendingTaskCount={pendingTaskCount}
          timerRunning={timerRunning}
          isAuthenticated={Boolean(user)}
        />

        {/* Main Content Canvas */}
        <div
          className={`pt-16 transition-[padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
          }`}
        >
          <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 12, scale: 0.994 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.996 }}
                transition={{ duration: 0.32, ease: FLOW_EASE }}
                style={{ willChange: 'transform, opacity' }}
              >
                {activeSection === 'overview' && (
                  <OverviewSection
                    preferences={preferences}
                    tasks={tasks}
                    books={books}
                    notes={notes}
                    focusLogs={focusLogs}
                    artifacts={artifacts}
                    streakDays={streakDays}
                    todayHours={todayHours}
                    totalLoggedHours={totalLoggedHours}
                    weeklyChartData={weeklyChartData}
                    onNavigate={handleNavigate}
                    onAddTask={handleAddTask}
                    onToggleTask={handleToggleTask}
                    onOpenArtifact={handleOpenArtifact}
                    timerSecondsLeft={timerSecondsLeft}
                    timerTotalSeconds={timerTotalSeconds}
                    timerRunning={timerRunning}
                    timerMode={timerMode}
                    timerSubject={timerSubject}
                    soundscape={soundscape}
                    onToggleTimer={handleToggleTimer}
                    onResetTimer={handleResetTimer}
                    onSkipTimer={handleSkipTimer}
                    onSelectSubject={setTimerSubject}
                    onSelectSoundscape={handleSelectSoundscape}
                    onStartQuickPomodoro={handleStartQuickPomodoro}
                    isAuthenticated={Boolean(user)}
                    onEditProfile={user ? handleOpenEditProfile : undefined}
                  />
                )}

                {activeSection === 'focus' && (
                  <FocusModeSection
                    timerSecondsLeft={timerSecondsLeft}
                    timerTotalSeconds={timerTotalSeconds}
                    timerRunning={timerRunning}
                    timerMode={timerMode}
                    timerSubject={timerSubject}
                    linkedTaskId={linkedTaskId}
                    soundscape={soundscape}
                    volume={audioVolume}
                    tasks={tasks}
                    focusLogs={focusLogs}
                    onToggleTimer={handleToggleTimer}
                    onResetTimer={handleResetTimer}
                    onSkipTimer={handleSkipTimer}
                    onSetPreset={handleSetPreset}
                    onSelectSubject={setTimerSubject}
                    onSelectLinkedTask={setLinkedTaskId}
                    onSelectSoundscape={handleSelectSoundscape}
                    onChangeVolume={handleChangeVolume}
                    onLogCurrentSession={() => {
                      const elapsedMins = Math.max(
                        5,
                        Math.round((timerTotalSeconds - timerSecondsLeft) / 60) ||
                          Math.round(timerTotalSeconds / 60)
                      );
                      recordFocusBlock(elapsedMins);
                      handleResetTimer();
                    }}
                  />
                )}

                {activeSection === 'analytics' && (
                  <AnalyticsSection
                    focusLogs={focusLogs}
                    weeklyChartData={weeklyChartData}
                    preferences={preferences}
                    streakDays={streakDays}
                    todayHours={todayHours}
                  />
                )}

                {activeSection === 'tasks' && (
                  <TaskManagerSection
                    tasks={tasks}
                    globalSearch={globalSearch}
                    onAddTask={handleAddTask}
                    onToggleTask={handleToggleTask}
                    onUpdateStatus={handleUpdateTaskStatus}
                    onDeleteTask={handleDeleteTask}
                    onFocusTask={handleFocusOnTask}
                  />
                )}

                {activeSection === 'reading' && (
                  <ReadingTrackerSection
                    books={books}
                    highlights={highlights}
                    focusLogs={focusLogs}
                    preferences={preferences}
                    globalSearch={globalSearch}
                    streakDays={streakDays}
                    onLogPages={handleLogPages}
                    onChangeShelf={handleChangeBookShelf}
                    onAddBook={handleAddBook}
                    onDeleteBook={handleDeleteBook}
                    onSyncBookState={handleSyncBookState}
                    onAddHighlight={handleAddHighlight}
                    onDeleteHighlight={handleDeleteHighlight}
                    onStartReadingSession={handleStartReadingSession}
                    onFileUploaded={(file, bookId, options) =>
                      void handleUploadFileToCloud(file, 'book', bookId, options)
                    }
                    onNotify={showToast}
                  />
                )}

                {activeSection === 'notes' && (
                  <NotesExplorerSection
                    notes={notes}
                    globalSearch={globalSearch}
                    initialOpenNote={pendingSharedNote}
                    onClearInitialOpenNote={() => setPendingSharedNote(null)}
                    onToggleSave={handleToggleSaveNote}
                    onToggleUpvote={handleToggleUpvoteNote}
                    onIncrementDownload={handleIncrementNoteDownload}
                    onAddNote={handleAddNote}
                    onDeleteNote={handleDeleteNote}
                    onSendToHandwriting={handleSendNoteToHandwriting}
                    onFileUploaded={(file, noteId, options) =>
                      void handleUploadFileToCloud(file, 'note', noteId, options)
                    }
                    currentAuthorName={
                      preferences.username
                        ? `@${preferences.username}`
                        : preferences.studentName || user?.displayName || 'FocusX User'
                    }
                    currentInstitution={preferences.institution || 'FocusX Workspace'}
                    currentUserId={user?.uid ?? null}
                    currentUserPrefs={preferences}
                    onRequireAuth={() => handleOpenAuthModal('login')}
                    onToggleNoteDownloadPermission={handleToggleNoteDownloadPermission}
                    onSaveCommunityUpload={handleSaveUploadToMyNotes}
                    onOpenUserProfile={handleOpenUserProfile}
                    onOpenCommunityUpload={(item) => {
                      setGlobalUploadDetail(item);
                    }}
                    approvedUploadIds={approvedUploadIds}
                    onGoBack={handleGoBack}
                    onNotify={showToast}
                  />
                )}

                {activeSection === 'handwriting' && (
                  <HandwritingStudioSection
                    text={hwText}
                    onChangeText={setHwText}
                    font={hwFont}
                    onChangeFont={setHwFont}
                    paper={hwPaper}
                    onChangePaper={setHwPaper}
                    ink={hwInk}
                    onChangeInk={setHwInk}
                    freestyleStrokes={hwFreestyleStrokes}
                    onChangeFreestyleStrokes={setHwFreestyleStrokes}
                    artifacts={artifacts}
                    onLoadArtifact={handleOpenArtifact}
                    onSaveArtifact={handleSaveArtifact}
                    onDeleteArtifact={handleDeleteArtifact}
                    onNotify={showToast}
                  />
                )}

                {activeSection === 'games' && (
                  <BrainGamesSection
                    scores={gameScores}
                    onUpdateScores={handleUpdateGameScores}
                    onNotify={showToast}
                  />
                )}

                {activeSection === 'profile' && (
                  <ProfileSection
                    preferences={preferences}
                    onUpdatePreferences={(patch) => setPreferences((p) => ({ ...p, ...patch }))}
                    onSavePreferences={handleSavePreferences}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((d) => !d)}
                    totalNotes={notes.length + artifacts.length}
                    totalHours={totalLoggedHours}
                    streakDays={streakDays}
                    totalPulse={gameScores.totalPulse}
                    notes={notes}
                    artifacts={artifacts}
                    initialViewUserId={profileTargetUserId}
                    onClearInitialViewUser={() => setProfileTargetUserId(null)}
                    initialOpenEdit={profileOpenInEdit}
                    onClearInitialOpenEdit={() => setProfileOpenInEdit(false)}
                    onQuickUploadFile={handleQuickUploadFile}
                    onSaveUploadToMyNotes={handleSaveUploadToMyNotes}
                    onDeleteUpload={user ? handleDeleteUpload : undefined}
                    onUpdateUpload={handleUpdateUpload}
                    onResetAllData={handleResetAllData}
                    onNotify={showToast}
                    firebaseUser={
                      user
                        ? {
                            uid: user.uid,
                            displayName: user.displayName,
                            email: user.email,
                            photoURL: user.photoURL,
                            emailVerified: user.emailVerified,
                          }
                        : null
                    }
                    onOpenAuthModal={handleOpenAuthModal}
                    onSignOut={handleSignOut}
                    onResendVerification={handleResendVerification}
                    approvedUploadIds={approvedUploadIds}
                    onGoBack={handleGoBack}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Global Interactive Command Palette (Cmd+K / Ctrl+K) */}
        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          isDark={isDark}
          timerRunning={timerRunning}
          tasks={tasks}
          books={books}
          notes={notes}
          onNavigate={handleNavigate}
          onToggleTheme={() => setIsDark((d) => !d)}
          onToggleTimer={handleToggleTimer}
          onFocusTask={handleFocusOnTask}
          onSendNoteToHandwriting={handleSendNoteToHandwriting}
        />

        {/* Centered Monthly Study Streak Modal with Fire Animation */}
        <StreakModal
          open={streakModalOpen}
          onClose={() => setStreakModalOpen(false)}
          streakDays={streakDays}
          focusLogs={focusLogs}
        />

        {/* Subtle Toast Feedback */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.28, ease: FLOW_EASE }}
              className="fixed bottom-5 right-5 z-50 bg-[#1F1A1E] dark:bg-[#F5EFF3] text-[#FFF8FB] dark:text-[#1F1A1E] px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium max-w-sm"
              role="status"
              aria-live="polite"
            >
              <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] dark:text-[#006948] shrink-0" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Website Profile Section Modal (only when signed in) */}
      <SiteProfileModal
        open={siteProfileOpen && Boolean(user)}
        onClose={() => setSiteProfileOpen(false)}
        preferences={preferences}
        onOpenAuthModal={handleOpenAuthModal}
        onOpenWorkspace={() => handleEnterWorkspace('overview')}
        onSignOut={handleSignOut}
        onSaveUploadToMyNotes={handleSaveUploadToMyNotes}
        onDeleteUpload={user ? handleDeleteUpload : undefined}
        onUpdateUpload={handleUpdateUpload}
        approvedUploadIds={approvedUploadIds}
        totalNotes={notes.length + artifacts.length}
        totalHours={totalLoggedHours}
        streakDays={streakDays}
        firebaseUser={
          user
            ? {
                uid: user.uid,
                displayName: user.displayName,
                email: user.email,
                photoURL: user.photoURL,
                emailVerified: user.emailVerified,
              }
            : null
        }
      />

      {/* Global Uploaded Note / Document / File Viewer Modal */}
      <UploadDetailModal
        item={globalUploadDetail}
        onClose={() => {
          setGlobalUploadDetail(null);
        }}
        currentUserId={user?.uid ?? null}
        currentUserPrefs={preferences}
        knownApproved={Boolean(globalUploadDetail && approvedUploadIds.has(globalUploadDetail.id))}
        isSaved={Boolean(
          globalUploadDetail &&
            notes.some(
              (n) =>
                n.saved &&
                (n.sourceUploadId === globalUploadDetail.id || n.id === globalUploadDetail.id)
            )
        )}
        onUpdateUpload={handleUpdateUpload}
        onRequireAuth={() => {
          setGlobalUploadDetail(null);
          handleOpenAuthModal('login');
        }}
        onNotify={showToast}
        onViewUploaderProfile={(uid) => {
          setGlobalUploadDetail(null);
          setShowLanding(false);
          handleOpenUserProfile(uid);
        }}
        onMessageUploader={(partner) => {
          setGlobalUploadDetail(null);
          if (!user) {
            handleOpenAuthModal('login');
            return;
          }
          setGlobalDMPartner(partner);
          setGlobalDMOpen(true);
        }}
        onSaveToMyNotes={(item) => {
          handleSaveUploadToMyNotes(item);
        }}
        onDeleteUpload={user ? handleDeleteUpload : undefined}
      />

      {/* Global Direct Messages Modal (from Upload Detail or Profile shortcuts) */}
      <DirectMessagesModal
        open={globalDMOpen && Boolean(user)}
        onClose={() => setGlobalDMOpen(false)}
        initialPartner={globalDMPartner}
        currentUserPrefs={preferences}
        onViewProfile={(uid) => {
          setGlobalDMOpen(false);
          setShowLanding(false);
          handleOpenUserProfile(uid);
        }}
        onNotify={showToast}
      />

      {/* Login & Sign Up Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        targetSection={pendingTargetSection}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingTargetSection(null);
        }}
        onAuthSuccess={handleAuthModalSuccess}
        onUsernameClaimed={handleUsernameClaimed}
      />
    </MotionConfig>
  );
}

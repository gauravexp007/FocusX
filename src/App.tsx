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
  deleteTaskFromRTDB,
  loadUserWorkspaceFromRTDB,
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
  publishPublicUpload,
  PublicUploadItem,
  syncPublicProfileToCloud,
} from './utils/socialService';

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
      // ignore quota errors
    }
  }, [key, state]);

  return [state, setState];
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [siteProfileOpen, setSiteProfileOpen] = useState(false);
  const [profileTargetUserId, setProfileTargetUserId] = useState<string | null>(null);
  const [globalUploadDetail, setGlobalUploadDetail] = useState<PublicUploadItem | null>(null);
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
  const [timerSubject, setTimerSubject] = useState('Organic Chemistry');
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>('task-1');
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

  // Hydrate Firebase Realtime Database + Firestore data once per authenticated session
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      syncedUidRef.current = null;
      rtdbSyncedUidRef.current = null;
      return;
    }

    if (user.displayName && preferences.studentName === INITIAL_PREFERENCES.studentName) {
      setPreferences((prev) => ({
        ...prev,
        studentName: user.displayName || prev.studentName,
      }));
    }

    let cancelled = false;

    // 1. Hydrate full workspace from Firebase Realtime Database for any signed-in user
    if (rtdbSyncedUidRef.current !== user.uid) {
      rtdbSyncedUidRef.current = user.uid;
      (async () => {
        try {
          const rtdbData = await loadUserWorkspaceFromRTDB(user.uid);
          if (cancelled || !rtdbData) return;
          if (rtdbData.profile) {
            const mergedRtdb = { ...preferences, ...rtdbData.profile };
            setPreferences((prev) => ({ ...prev, ...rtdbData.profile }));
            if (mergedRtdb.username) {
              void syncPublicProfileToCloud(user, mergedRtdb, {
                focusHours: Math.round(totalLoggedHours),
                notesCount: notes.length + artifacts.length,
                streakDays: 14,
              });
            }
          }
          if (rtdbData.tasks && rtdbData.tasks.length > 0) {
            setTasks(rtdbData.tasks);
          }
          if (rtdbData.focusLogs && rtdbData.focusLogs.length > 0) {
            setFocusLogs(rtdbData.focusLogs);
          }
          if (rtdbData.books && rtdbData.books.length > 0) {
            setBooks(rtdbData.books);
          }
          if (rtdbData.highlights && rtdbData.highlights.length > 0) {
            setHighlights(rtdbData.highlights);
          }
          if (rtdbData.notes && rtdbData.notes.length > 0) {
            setNotes(rtdbData.notes);
          }
          if (rtdbData.artifacts && rtdbData.artifacts.length > 0) {
            setArtifacts(rtdbData.artifacts);
          }
          if (rtdbData.gameScores) {
            setGameScores((prev) => ({ ...prev, ...rtdbData.gameScores }));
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
          const cloudProfile = await ensureAndLoadUserProfile(user, preferences);
          if (cancelled) return;
          if (cloudProfile) {
            const mergedCloud = { ...preferences, ...cloudProfile };
            setPreferences((prev) => ({ ...prev, ...cloudProfile }));
            if (mergedCloud.username) {
              setCachedUsernameForUid(user.uid, mergedCloud.username);
              void syncPublicProfileToCloud(user, mergedCloud, {
                focusHours: Math.round(totalLoggedHours),
                notesCount: notes.length + artifacts.length,
                streakDays: 14,
              });
            }
          }
          const [cloudTasks, cloudLogs] = await Promise.all([
            loadCloudTasks(user.uid),
            loadCloudFocusLogs(user.uid),
          ]);
          if (cancelled) return;
          if (cloudTasks.length > 0) {
            setTasks(cloudTasks);
          }
          if (cloudLogs.length > 0) {
            setFocusLogs(cloudLogs);
          }
        } catch (err) {
          console.error('Firebase sync error:', err);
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
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const newLog: FocusSessionLog = {
        id: `f-${Date.now()}`,
        subject: timerSubject,
        durationMinutes: mins,
        completedAt: `Thu · ${nowLabel}`,
        dayShort: 'Thu',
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

  const weeklyChartData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map((day) => {
      const mins = focusLogs
        .filter((l) => l.dayShort === day)
        .reduce((sum, l) => sum + l.durationMinutes, 0);
      return {
        day,
        hours: Number((mins / 60).toFixed(1)),
        isToday: day === 'Thu',
      };
    });
  }, [focusLogs]);

  const todayHours = useMemo(() => {
    const thu = weeklyChartData.find((d) => d.day === 'Thu');
    return thu ? thu.hours : 0;
  }, [weeklyChartData]);

  const totalLoggedHours = useMemo(() => {
    const mins = focusLogs.reduce((acc, l) => acc + l.durationMinutes, 0);
    return 122 + mins / 60;
  }, [focusLogs]);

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

  const handleNavigate = useCallback((sec: SectionId) => {
    setActiveSection(sec);
    lenisScrollTo(0, { duration: 0.95 });
  }, []);

  const handleOpenUserProfile = useCallback((uid: string) => {
    setProfileTargetUserId(uid);
    setActiveSection('profile');
    lenisScrollTo(0, { duration: 0.95 });
  }, []);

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
          streakDays: 14,
        });

        showToast('Saved and synced your FocusX profile.');
        return { ok: true, savedUsername: cleanedUsername || undefined };
      }

      showToast('FocusX profile saved locally.');
      return { ok: true };
    },
    [artifacts.length, notes.length, preferences, setPreferences, showToast, totalLoggedHours, user]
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
    await signOutAccount();
    setShowLanding(true);
    lenisScrollTo(0, { immediate: true });
    showToast('Signed out of your FocusX account.');
  }, [showToast, signOutAccount]);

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
        void publishPublicUpload(user, preferences, {
          id: newBook.id,
          kind: 'document',
          title: newBook.title,
          subtitle: `By ${newBook.author} · ${newBook.totalPages} pages`,
          subject: newBook.category || 'Reading',
          fileName: newBook.fileName || '',
          pages: newBook.totalPages,
          content: `${newBook.title} by ${newBook.author} (${newBook.category || 'Reading'}) — ${newBook.totalPages} pages.`,
        });
      }
      showToast(`Added "${newBook.title}" to your bookshelf and Profile Uploads.`);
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

  const handleAddHighlight = (newHl: Omit<BookHighlight, 'id'>) => {
    const created: BookHighlight = { ...newHl, id: `hl-${Date.now()}` };
    setHighlights((prev) => [created, ...prev]);
    if (user) {
      void saveHighlightToRTDB(user.uid, created);
    }
    showToast('Highlight saved to reading notes.');
  };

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
    const created: StudyNote = { ...newNote, id: `note-${Date.now()}` };
    setNotes((prev) => [created, ...prev]);
    if (user) {
      void saveNoteToRTDB(user.uid, created);
      void publishPublicUpload(user, preferences, {
        id: created.id,
        kind: 'note',
        title: created.title,
        subtitle: created.subtitle,
        subject: created.field,
        pages: created.pages,
        content: created.content,
      });
    }
    showToast(`Published "${newNote.title}" to Notes & your Profile Uploads.`);
    return created;
  };

  const handleSaveUploadToMyNotes = useCallback(
    (item: PublicUploadItem) => {
      const uploaderLabel = item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName;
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
        content:
          item.content ||
          (item.downloadURL
            ? `Uploaded by ${uploaderLabel}\nFile: ${item.fileName || item.title}\nDownload: ${item.downloadURL}`
            : `Uploaded by ${uploaderLabel}`),
      };
      setNotes((prev) => [savedNote, ...prev]);
      if (user) {
        void saveNoteToRTDB(user.uid, savedNote);
      }
      showToast(`Saved "${item.title}" to your Notes.`);
    },
    [setNotes, showToast, user]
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
    setArtifacts((prev) => [newArt, ...prev.slice(0, 7)]);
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
    async (file: File, category: 'book' | 'note', relatedItemId: string) => {
      if (!user) return;
      const rec = await uploadUserFileToFirebase(user.uid, file, category, relatedItemId);
      const isTextLike =
        file.type.startsWith('text/') || /\.(md|txt|csv|json)$/i.test(file.name);
      let excerpt = rec?.textExcerpt || '';
      if (!excerpt && isTextLike && file.size <= 400_000) {
        try {
          excerpt = (await file.text()).slice(0, 16000);
        } catch {
          // ignore read fallback error
        }
      }
      await publishPublicUpload(user, preferences, {
        id: `${relatedItemId}_file`,
        kind: category === 'book' ? 'document' : 'file',
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        subtitle: `Uploaded ${category === 'book' ? 'document' : 'file'} · ${file.name}`,
        subject: category === 'book' ? 'Reading' : 'Study Notes',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        content: excerpt,
        downloadURL: rec?.downloadURL || '',
      });
      if (rec?.downloadURL) {
        showToast(`Uploaded "${file.name}" to your FocusX Uploads.`);
      }
    },
    [preferences, showToast, user]
  );

  const handleQuickUploadFile = useCallback(
    async (file: File): Promise<PublicUploadItem | null> => {
      if (!user) return null;
      const uploadId = `file-${Date.now()}`;
      const isDoc = /\.(pdf|doc|docx|epub|ppt|pptx)$/i.test(file.name);
      const isNote = /\.(md|txt)$/i.test(file.name);
      const rec = await uploadUserFileToFirebase(
        user.uid,
        file,
        isDoc ? 'book' : 'note',
        uploadId
      );
      let textContent = rec?.textExcerpt || '';
      if (!textContent && (isNote || file.type.startsWith('text/')) && file.size <= 400_000) {
        try {
          textContent = (await file.text()).slice(0, 16000);
        } catch {
          // ignore
        }
      }
      const published = await publishPublicUpload(user, preferences, {
        id: uploadId,
        kind: isDoc ? 'document' : isNote ? 'note' : 'file',
        title: file.name.replace(/\.[^.]+$/, '') || file.name,
        subtitle: `Uploaded file · ${file.name}`,
        subject: preferences.major || 'Study',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        pages: textContent ? Math.max(1, Math.ceil(textContent.length / 650)) : 1,
        content: textContent,
        downloadURL: rec?.downloadURL || '',
      });
      if (published) {
        showToast(`Uploaded "${file.name}" to your Profile > Uploads.`);
      }
      return published;
    },
    [preferences, showToast, user]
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
    showToast('FocusX workspace reset to default sample academic data.');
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
              onOpenProfileSection={() => setSiteProfileOpen(true)}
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
          studentName={preferences.studentName}
          streakDays={14}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
          onQuickFocus={() => handleNavigate('focus')}
          onOpenProfile={() => handleNavigate('profile')}
          onOpenStreak={() => setStreakModalOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onGoHome={() => handleNavigate('overview')}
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
          onSelectCommunityUpload={(item) => setGlobalUploadDetail(item)}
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
                    streakDays={14}
                    todayHours={todayHours}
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
                    streakDays={14}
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
                    preferences={preferences}
                    globalSearch={globalSearch}
                    streakDays={14}
                    onLogPages={handleLogPages}
                    onChangeShelf={handleChangeBookShelf}
                    onAddBook={handleAddBook}
                    onSyncBookState={handleSyncBookState}
                    onAddHighlight={handleAddHighlight}
                    onStartReadingSession={handleStartReadingSession}
                    onFileUploaded={(file, bookId) =>
                      void handleUploadFileToCloud(file, 'book', bookId)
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
                    onSendToHandwriting={handleSendNoteToHandwriting}
                    onFileUploaded={(file, noteId) =>
                      void handleUploadFileToCloud(file, 'note', noteId)
                    }
                    currentAuthorName={
                      preferences.username
                        ? `@${preferences.username}`
                        : preferences.studentName || user?.displayName || 'FocusX Scholar'
                    }
                    currentInstitution={preferences.institution || 'FocusX Workspace'}
                    onOpenUserProfile={handleOpenUserProfile}
                    onOpenCommunityUpload={(item) => setGlobalUploadDetail(item)}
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
                    streakDays={14}
                    totalPulse={gameScores.totalPulse}
                    notes={notes}
                    artifacts={artifacts}
                    initialViewUserId={profileTargetUserId}
                    onClearInitialViewUser={() => setProfileTargetUserId(null)}
                    onQuickUploadFile={handleQuickUploadFile}
                    onSaveUploadToMyNotes={handleSaveUploadToMyNotes}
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
          streakDays={14}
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

      {/* Main Website Profile Section Modal */}
      <SiteProfileModal
        open={siteProfileOpen}
        onClose={() => setSiteProfileOpen(false)}
        preferences={preferences}
        onSaveProfile={handleSavePreferences}
        onOpenAuthModal={handleOpenAuthModal}
        onOpenWorkspace={() => handleEnterWorkspace('overview')}
        onSignOut={handleSignOut}
        onSaveUploadToMyNotes={handleSaveUploadToMyNotes}
        totalNotes={notes.length + artifacts.length}
        totalHours={totalLoggedHours}
        streakDays={14}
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
        onClose={() => setGlobalUploadDetail(null)}
        currentUserId={user?.uid ?? null}
        onViewUploaderProfile={(uid) => {
          setGlobalUploadDetail(null);
          handleOpenUserProfile(uid);
        }}
        onSaveToMyNotes={(item) => {
          handleSaveUploadToMyNotes(item);
        }}
        onDeleteUpload={
          user
            ? async (uploadId) => {
                await deletePublicUpload(user, uploadId);
                setGlobalUploadDetail(null);
                showToast('Removed upload from your Profile > Uploads.');
              }
            : undefined
        }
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

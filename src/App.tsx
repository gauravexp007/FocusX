/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

function usePersistentState<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const saved = window.localStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : initialValue;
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
  const [showLanding, setShowLanding] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const [pendingSharedNote, setPendingSharedNote] = useState<StudyNote | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isDark, setIsDark] = usePersistentState<boolean>('focusx_theme_dark', false);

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

      if (linkedTask) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === linkedTask.id
              ? { ...t, completedBlocks: Math.min(t.estimatedBlocks + 2, t.completedBlocks + 1) }
              : t
          )
        );
      }
      showToast(`Logged ${mins} min focus session in ${timerSubject}.`);
    },
    [linkedTaskId, setFocusLogs, setTasks, showToast, tasks, timerSubject]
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

  const handleEnterWorkspace = useCallback((targetSection: SectionId = 'overview') => {
    setActiveSection(targetSection);
    setShowLanding(false);
    lenisScrollTo(0, { immediate: true });
  }, []);

  const handleOpenLanding = useCallback(() => {
    setShowLanding(true);
    lenisScrollTo(0, { immediate: true });
  }, []);

  const handleNavigate = useCallback((sec: SectionId) => {
    setActiveSection(sec);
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
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: t.status === 'done' ? 'todo' : 'done' } : t
      )
    );
  };

  const handleUpdateTaskStatus = (id: string, status: TaskStatus) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  };

  const handleAddTask = (newTask: Omit<AcademicTask, 'id'>) => {
    setTasks((prev) => [{ ...newTask, id: `task-${Date.now()}` }, ...prev]);
    showToast(`Added "${newTask.title}" to your task list.`);
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    showToast('Task removed.');
  };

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
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const nextPage = Math.min(b.totalPages, b.currentPage + delta);
        const completedNow = nextPage >= b.totalPages;
        showToast(
          completedNow
            ? `Finished "${b.title}"! Moved to Finished shelf.`
            : `Logged +${delta} pages in "${b.title}" (${nextPage}/${b.totalPages}).`
        );
        return {
          ...b,
          currentPage: nextPage,
          shelf: completedNow ? 'finished' : b.shelf,
          lastRead: 'Just now',
        };
      })
    );
  };

  const handleChangeBookShelf = (bookId: string, shelf: BookShelf) => {
    setBooks((prev) =>
      prev.map((b) =>
        b.id === bookId
          ? { ...b, shelf, currentPage: shelf === 'finished' ? b.totalPages : b.currentPage }
          : b
      )
    );
  };

  const handleAddBook = useCallback(
    (newBook: BookItem) => {
      setBooks((prev) => [newBook, ...prev]);
      showToast(`Added "${newBook.title}" to your bookshelf.`);
    },
    [setBooks, showToast]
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
          return {
            ...b,
            currentPage: nextPage,
            bookmarkedPages: patch.bookmarkedPages,
            ribbonColor: patch.ribbonColor ?? b.ribbonColor,
            lastRead: 'Just now',
          };
        })
      );
    },
    [setBooks]
  );

  const handleAddHighlight = (newHl: Omit<BookHighlight, 'id'>) => {
    setHighlights((prev) => [{ ...newHl, id: `hl-${Date.now()}` }, ...prev]);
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
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, saved: !n.saved } : n)));
  };

  const handleToggleUpvoteNote = (noteId: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? { ...n, upvoted: !n.upvoted, upvotes: n.upvoted ? n.upvotes - 1 : n.upvotes + 1 }
          : n
      )
    );
  };

  const handleIncrementNoteDownload = (noteId: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, downloads: n.downloads + 1 } : n))
    );
  };

  const handleAddNote = (newNote: Omit<StudyNote, 'id'>): StudyNote => {
    const created: StudyNote = { ...newNote, id: `note-${Date.now()}` };
    setNotes((prev) => [created, ...prev]);
    showToast(`Published "${newNote.title}" — shareable link ready!`);
    return created;
  };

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
    showToast(`Saved "${title}" to your FocusX Handwriting Studio sheets.`);
  };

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

  // Optical lower-edge liquid-glass displacement maps (C1-continuous at bottom edge, zero blur)
  const liquidLowerYHref =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="gy" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgb(128,128,128)"/><stop offset="44%" stop-color="rgb(128,128,128)"/><stop offset="66%" stop-color="rgb(128,166,128)"/><stop offset="82%" stop-color="rgb(128,252,128)"/><stop offset="93%" stop-color="rgb(128,204,128)"/><stop offset="100%" stop-color="rgb(128,128,128)"/></linearGradient></defs><rect width="100" height="100" fill="url(#gy)"/></svg>`
    );

  const liquidLowerXHref =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="gx" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="rgb(248,128,128)"/><stop offset="22%" stop-color="rgb(172,128,128)"/><stop offset="50%" stop-color="rgb(128,128,128)"/><stop offset="78%" stop-color="rgb(84,128,128)"/><stop offset="100%" stop-color="rgb(8,128,128)"/></linearGradient><linearGradient id="ym" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="black"/><stop offset="46%" stop-color="black"/><stop offset="72%" stop-color="rgb(185,185,185)"/><stop offset="84%" stop-color="white"/><stop offset="94%" stop-color="rgb(160,160,160)"/><stop offset="100%" stop-color="black"/></linearGradient><mask id="m"><rect width="100" height="100" fill="url(#ym)"/></mask></defs><rect width="100" height="100" fill="rgb(128,128,128)"/><rect width="100" height="100" fill="url(#gx)" mask="url(#m)"/></svg>`
    );

  const liquidLowerBandMaskHref =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="white" stop-opacity="0"/><stop offset="48%" stop-color="white" stop-opacity="0"/><stop offset="74%" stop-color="white" stop-opacity="0.72"/><stop offset="85%" stop-color="white" stop-opacity="1"/><stop offset="94%" stop-color="white" stop-opacity="0.62"/><stop offset="100%" stop-color="white" stop-opacity="0"/></linearGradient></defs><rect width="100" height="100" fill="url(#bm)"/></svg>`
    );

  return (
    <MotionConfig reducedMotion="user">
      {/* Global Optical Liquid-Glass Refraction Filter (smooth bend from the lower edge, zero blur) */}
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
            <feImage
              href={liquidLowerYHref}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="lensY"
            />
            <feImage
              href={liquidLowerXHref}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="lensX"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensY"
              scale="40"
              xChannelSelector="R"
              yChannelSelector="G"
              result="bentY"
            />
            <feDisplacementMap
              in="bentY"
              in2="lensX"
              scale="30"
              xChannelSelector="R"
              yChannelSelector="G"
              result="bentLens"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011 0.032"
              numOctaves="2"
              seed="7"
              result="rawWave"
            />
            <feImage
              href={liquidLowerBandMaskHref}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="bandMask"
            />
            <feFlood floodColor="rgb(128,128,128)" result="neutral" />
            <feComposite in="rawWave" in2="bandMask" operator="in" result="maskedWave" />
            <feComposite in="maskedWave" in2="neutral" operator="over" result="lowerLiquidRipple" />
            <feDisplacementMap
              in="bentLens"
              in2="lowerLiquidRipple"
              scale="14"
              xChannelSelector="R"
              yChannelSelector="G"
            />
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
            <LandingPage onEnterWorkspace={handleEnterWorkspace} />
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
            if (q.trim() && activeSection === 'overview') {
              setActiveSection('notes');
            }
          }}
          activeSection={activeSection}
          timerRunning={timerRunning}
          timerFormatted={formatShortClock(timerSecondsLeft)}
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
                    onUpdateScores={setGameScores}
                    onNotify={showToast}
                  />
                )}

                {activeSection === 'profile' && (
                  <ProfileSection
                    preferences={preferences}
                    onUpdatePreferences={(patch) => setPreferences((p) => ({ ...p, ...patch }))}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((d) => !d)}
                    totalNotes={notes.length + artifacts.length}
                    totalHours={totalLoggedHours}
                    streakDays={14}
                    totalPulse={gameScores.totalPulse}
                    onResetAllData={handleResetAllData}
                    onNotify={showToast}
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
    </MotionConfig>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  FileUp,
  Headphones,
  Loader2,
  MessageSquareQuote,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BookHighlight,
  BookItem,
  BookShelf,
  FocusSessionLog,
  RibbonColorId,
  UserPreferences,
} from '../types';
import { BookOpenRequest, InteractiveBookCover } from './InteractiveBookCover';
import { BookReaderModal } from './BookReaderModal';
import {
  AnimatedModal,
  FLOW_EASE,
  FLOW_SPRING,
  flowItem,
  SegmentedControl,
  staggerContainer,
} from './MotionPrimitives';
import {
  gsap,
  GsapMagneticButton,
  GsapSplitHeading,
  prefersReducedMotion,
} from '../utils/gsapMotion';
import { parseUploadedBookFile, saveUploadedBookData } from '../utils/bookStorage';
import { formatStorageBytes, MAX_SINGLE_UPLOAD_BYTES } from '../utils/documentBlobStore';

interface ReadingTrackerSectionProps {
  books: BookItem[];
  highlights: BookHighlight[];
  focusLogs: FocusSessionLog[];
  preferences: UserPreferences;
  globalSearch: string;
  streakDays: number;
  onLogPages: (bookId: string, delta: number) => void;
  onChangeShelf: (bookId: string, shelf: BookShelf) => void;
  onAddBook: (book: BookItem) => void;
  onDeleteBook?: (bookId: string) => void;
  onSyncBookState: (
    bookId: string,
    patch: { currentPage: number; bookmarkedPages: number[]; ribbonColor?: RibbonColorId }
  ) => void;
  onAddHighlight: (hl: Omit<BookHighlight, 'id'>) => void;
  onDeleteHighlight?: (highlightId: string) => void;
  onStartReadingSession: (bookTitle: string) => void;
  onFileUploaded?: (
    file: File,
    bookId: string,
    options?: { title?: string; subtitle?: string; subject?: string; pages?: number }
  ) => void;
  onNotify: (msg: string) => void;
}

const SHELF_TABS: Array<{ id: BookShelf; label: string }> = [
  { id: 'reading', label: 'Reading' },
  { id: 'want', label: 'Want' },
  { id: 'finished', label: 'Finished' },
  { id: 'textbook', label: 'Textbooks' },
];

const RIBBON_CYCLE: RibbonColorId[] = ['crimson', 'emerald', 'gold', 'royal', 'plum'];

function formatExactPct(value: number): string {
  const clamped = Math.max(0, Math.min(100, value));
  if (clamped === 0 || clamped === 100) return `${Math.round(clamped)}%`;
  const rounded = Number(clamped.toFixed(1));
  return `${rounded}%`;
}

function getAccurateReadingStats(book: BookItem) {
  const totalPages = Math.max(1, book.totalPages);
  const pagesRead = Math.max(0, Math.min(totalPages, book.currentPage || 0));
  const remaining = Math.max(0, totalPages - pagesRead);
  const readFrac = pagesRead / totalPages;
  const remFrac = remaining / totalPages;
  const readPct = readFrac * 100;
  const remPct = remFrac * 100;

  // Dynamic chapter progress derived directly from pagesRead so it never drifts or double-counts
  const chapterSize = Math.max(10, book.activeChapterPages || Math.ceil(totalPages / 12));
  const totalChapters = Math.max(1, Math.ceil(totalPages / chapterSize));
  const currentChapter =
    pagesRead === 0 ? 1 : Math.min(totalChapters, Math.floor((pagesRead - 1) / chapterSize) + 1);
  const chapterStart = (currentChapter - 1) * chapterSize;
  const chapterEnd = Math.min(totalPages, currentChapter * chapterSize);
  const chapterLen = Math.max(1, chapterEnd - chapterStart);
  const chapterPagesRead = Math.max(0, Math.min(chapterLen, pagesRead - chapterStart));

  return {
    totalPages,
    pagesRead,
    remaining,
    readFrac,
    remFrac,
    readPct,
    remPct,
    readPctLabel: formatExactPct(readPct),
    remPctLabel: formatExactPct(remPct),
    currentChapter,
    totalChapters,
    chapterPagesRead,
    chapterLen,
  };
}

const BookDonut: React.FC<{ book: BookItem }> = ({ book }) => {
  const [hoverInfo, setHoverInfo] = useState<{ val: string; lbl: string } | null>(null);
  const stats = getAccurateReadingStats(book);

  const r = 34;
  const c = 2 * Math.PI * r;
  const readLen = stats.readFrac * c;
  const remLen = Math.max(0, c - readLen);

  return (
    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-label={`${stats.readPctLabel} read`}>
        {/* Unread Remaining Track (exact remaining portion) */}
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#E5D9E1"
          strokeWidth="14"
          className="cursor-pointer dark:stroke-[#2D2638]"
          onMouseEnter={() => setHoverInfo({ val: `${stats.remaining}p`, lbl: `Left · ${stats.remPctLabel}` })}
          onMouseLeave={() => setHoverInfo(null)}
        />
        {/* Accurate Read Progress Arc — fills strictly from 0 up to pagesRead / totalPages */}
        {readLen > 0 && (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="#065F46"
            strokeWidth="14"
            strokeLinecap={stats.readFrac >= 0.995 ? 'butt' : 'round'}
            strokeDasharray={`${readLen.toFixed(3)} ${remLen.toFixed(3)}`}
            strokeDashoffset={0}
            className="cursor-pointer transition-all duration-500 dark:stroke-[#34D399]"
            onMouseEnter={() => setHoverInfo({ val: `${stats.pagesRead}p`, lbl: `Read · ${stats.readPctLabel}` })}
            onMouseLeave={() => setHoverInfo(null)}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
        <span className="font-mono text-[13px] font-bold text-[#1F1A1E] dark:text-[#F5EFF3] tabular-nums leading-none">
          {hoverInfo ? hoverInfo.val : stats.readPctLabel}
        </span>
        <span className="text-[9.5px] text-[#8A7177] dark:text-[#9D8F99] mt-0.5 font-medium tabular-nums">
          {hoverInfo ? hoverInfo.lbl : `${stats.pagesRead}/${stats.totalPages}`}
        </span>
      </div>
    </div>
  );
};

export const ReadingTrackerSection: React.FC<ReadingTrackerSectionProps> = ({
  books,
  highlights,
  focusLogs,
  preferences,
  globalSearch,
  streakDays,
  onLogPages,
  onChangeShelf,
  onAddBook,
  onDeleteBook,
  onSyncBookState,
  onAddHighlight,
  onDeleteHighlight,
  onStartReadingSession,
  onFileUploaded,
  onNotify,
}) => {
  const [activeShelf, setActiveShelf] = useState<BookShelf>('reading');
  const [localSearch, setLocalSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'uploaded' | 'bookmarked'>('all');
  const [searchAllShelves, setSearchAllShelves] = useState(false);
  const [showAddBookModal, setShowAddBookModal] = useState(false);
  const [showAddHighlight, setShowAddHighlight] = useState(false);

  // Active Book Reader session (captures whether user clicked the cover or pulled/clicked the bookmark!)
  const [readerSession, setReaderSession] = useState<{
    bookId: string;
    mode: 'cover' | 'bookmark';
    originRect?: { left: number; top: number; width: number; height: number };
  } | null>(null);

  // Upload book state & toolbar refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const uploadPopoverRef = useRef<HTMLDivElement | null>(null);
  const shelfListRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Manual book form state
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState('Cognitive Science');
  const [newPages, setNewPages] = useState(320);
  const [newShelf, setNewShelf] = useState<BookShelf>('reading');

  // Highlight form state
  const [hlBook, setHlBook] = useState(books[0]?.title || '');
  const [hlPage, setHlPage] = useState(1);
  const [hlQuote, setHlQuote] = useState('');

  useEffect(() => {
    if (!hlBook && books.length > 0) {
      setHlBook(books[0].title);
    }
  }, [books, hlBook]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!filterOpen && !uploadOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterOpen && filterPopoverRef.current && !filterPopoverRef.current.contains(target)) {
        setFilterOpen(false);
      }
      if (uploadOpen && uploadPopoverRef.current && !uploadPopoverRef.current.contains(target)) {
        setUploadOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
        setUploadOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [filterOpen, uploadOpen]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return Array.from(set);
  }, [books]);

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (sourceFilter !== 'all' ? 1 : 0) +
    (searchAllShelves ? 1 : 0);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  const filteredBooks = useMemo(() => {
    return books.filter((b) => {
      if (!searchAllShelves && b.shelf !== activeShelf) return false;
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (sourceFilter === 'uploaded' && (!b.sourceType || b.sourceType === 'builtin')) return false;
      if (sourceFilter === 'bookmarked' && (!b.bookmarkedPages || b.bookmarkedPages.length === 0)) {
        return false;
      }
      if (
        effectiveSearch &&
        !b.title.toLowerCase().includes(effectiveSearch) &&
        !b.author.toLowerCase().includes(effectiveSearch) &&
        !b.category.toLowerCase().includes(effectiveSearch)
      ) {
        return false;
      }
      return true;
    });
  }, [books, activeShelf, searchAllShelves, categoryFilter, sourceFilter, effectiveSearch]);

  const readingBook = useMemo(
    () => (readerSession ? books.find((b) => b.id === readerSession.bookId) || null : null),
    [books, readerSession]
  );

  // GSAP.com-style kinetic staggered shelf entrance when shelf or search updates
  useEffect(() => {
    const container = shelfListRef.current;
    if (!container || prefersReducedMotion()) return;
    const cards = container.querySelectorAll<HTMLElement>('.gsap-book-card');
    if (cards.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { opacity: 0, y: 26, scale: 0.975 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.56,
          stagger: 0.065,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, shelfListRef);

    return () => ctx.revert();
  }, [activeShelf, categoryFilter, sourceFilter, searchAllShelves, effectiveSearch, filteredBooks.length]);

  const finishedCount = books.filter((b) => b.shelf === 'finished').length;

  const processBookFile = useCallback(
    async (file: File) => {
      setUploadError(null);
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!['pdf', 'txt', 'md', 'markdown', 'html', 'htm'].includes(ext)) {
        setUploadError('Please upload a PDF, TXT, Markdown (.md), or HTML book file.');
        return;
      }
      if (file.size > MAX_SINGLE_UPLOAD_BYTES) {
        const msg = `File is too large (${formatStorageBytes(file.size)}). Maximum allowed file size is ${formatStorageBytes(MAX_SINGLE_UPLOAD_BYTES)}.`;
        setUploadError(msg);
        onNotify(msg);
        return;
      }

      setIsUploading(true);
      try {
        const parsed = await parseUploadedBookFile(file);
        const bookId = `book-upload-${Date.now()}`;
        const variants: BookItem['coverVariant'][] = [
          'kahneman',
          'kleppmann',
          'newport',
          'neuro',
          'algorithms',
          'macro',
          'atomic',
          'design',
        ];

        await saveUploadedBookData({
          bookId,
          sourceType: parsed.sourceType,
          fileName: parsed.fileName,
          totalPages: parsed.totalPages,
          pdfBuffer: parsed.pdfBuffer,
          pages: parsed.pages,
          coverImageUrl: parsed.coverImageUrl,
        });

        const newBook: BookItem = {
          id: bookId,
          title: parsed.title,
          author: parsed.author,
          category: parsed.sourceType === 'pdf' ? 'Uploaded PDF' : 'Uploaded Volume',
          shelf: 'reading',
          currentPage: 1,
          totalPages: parsed.totalPages,
          activeChapterPages: Math.min(25, parsed.totalPages),
          coverVariant: variants[books.length % variants.length],
          lastRead: 'Just uploaded',
          sourceType: parsed.sourceType,
          fileName: parsed.fileName,
          coverImageUrl: parsed.coverImageUrl,
          ribbonColor: RIBBON_CYCLE[books.length % RIBBON_CYCLE.length],
          bookmarkedPages: [1],
        };

        onAddBook(newBook);
        onFileUploaded?.(file, bookId, {
          title: newBook.title,
          subtitle: `By ${newBook.author} · ${newBook.totalPages} pages`,
          subject: newBook.category,
          pages: newBook.totalPages,
        });
        setActiveShelf('reading');
        setUploadOpen(false);
        setShowAddBookModal(false);
        onNotify(`Uploaded "${newBook.title}" (${parsed.totalPages} pages).`);
        setReaderSession({ bookId, mode: 'cover' });
      } catch {
        setUploadError('Could not read file. Try PDF, TXT, or MD.');
      } finally {
        setIsUploading(false);
      }
    },
    [books.length, onAddBook, onFileUploaded, onNotify]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processBookFile(file);
    }
    e.target.value = '';
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processBookFile(file);
    }
  };

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const variants: BookItem['coverVariant'][] = [
      'kahneman',
      'kleppmann',
      'newport',
      'neuro',
      'algorithms',
      'macro',
      'atomic',
      'design',
    ];
    const safeTotal = Math.max(1, Number.isFinite(newPages) ? Math.floor(newPages) : 1);
    const newBook: BookItem = {
      id: `book-${Date.now()}`,
      title: newTitle.trim(),
      author: newAuthor.trim() || 'Academic Press',
      category: newCategory.trim() || 'General',
      shelf: newShelf,
      currentPage: newShelf === 'finished' ? safeTotal : 0,
      totalPages: safeTotal,
      activeChapterPages: Math.min(30, safeTotal),
      coverVariant: variants[books.length % variants.length],
      lastRead: 'Just added',
      sourceType: 'builtin',
      ribbonColor: RIBBON_CYCLE[books.length % RIBBON_CYCLE.length],
    };
    onAddBook(newBook);
    setActiveShelf(newShelf);
    setNewTitle('');
    setNewAuthor('');
    setShowAddBookModal(false);
  };

  const handleCreateHighlight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hlQuote.trim()) return;
    const validSelectedBook = books.some((b) => b.title === hlBook) ? hlBook : books[0]?.title || '';
    const safePage = Math.max(1, Number.isFinite(hlPage) ? Math.floor(hlPage) : 1);
    onAddHighlight({
      bookTitle: validSelectedBook || hlBook.trim() || 'General Reading',
      page: safePage,
      quote: hlQuote.trim(),
      createdAt: 'Just now',
    });
    setHlQuote('');
    setShowAddHighlight(false);
  };

  const { calendarDays, currentMonthLabel } = useMemo(() => {
    const minutesByDate = new Map<string, number>();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toKey = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

    focusLogs.forEach((log) => {
      let key = log.isoDate;
      if (!key) {
        const match = /^f-(\d{13})/.exec(log.id);
        if (match) {
          const dt = new Date(Number(match[1]));
          if (!Number.isNaN(dt.getTime())) key = toKey(dt);
        }
      }
      if (key) {
        minutesByDate.set(key, (minutesByDate.get(key) || 0) + log.durationMinutes);
      }
    });

    const today = new Date();
    const todayKey = toKey(today);
    // Align a clean 2-week (14-day) Monday-to-Sunday grid containing today
    const mondayOffset = (today.getDay() + 6) % 7;
    const startOfCurrentWeek = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - mondayOffset
    );
    const gridStart = new Date(
      startOfCurrentWeek.getFullYear(),
      startOfCurrentWeek.getMonth(),
      startOfCurrentWeek.getDate() - 7
    );

    const days = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + idx);
      const key = toKey(dt);
      const mins = minutesByDate.get(key) || 0;
      const level = mins >= 90 ? 3 : mins >= 45 ? 2 : mins > 0 ? 1 : 0;
      return {
        key,
        d: dt.getDate(),
        level,
        today: key === todayKey,
      };
    });

    const label = today.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    return { calendarDays: days, currentMonthLabel: label };
  }, [focusLogs]);

  const activeEveningBook = useMemo(
    () => books.find((b) => b.shelf === 'reading') || books[0] || null,
    [books]
  );

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDropFile}
      className="relative flex flex-col gap-5"
    >
      {/* Hidden Global Book File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,.markdown,.html,.htm,application/pdf,text/plain,text/markdown"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Full-Section Drag & Drop Overlay (only appears while dragging a file over Reading Studio) */}
      <AnimatePresence>
        {isDraggingFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-4 z-50 rounded-3xl border-2 border-dashed border-[#006948] dark:border-[#58CD9B] bg-[#ece9f0]/90 dark:bg-[#191622]/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 pointer-events-none"
          >
            <div className="w-14 h-14 rounded-2xl fx-neu-raised flex items-center justify-center text-[#006948] dark:text-[#58CD9B]">
              <FileUp className="w-7 h-7" />
            </div>
            <p className="fx-luxury-heading text-2xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Drop book to upload
            </p>
            <p className="text-xs text-[#8A7177] dark:text-[#9D8F99]">PDF · TXT · MD</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Minimal Header + Compact Action Icons (Search + Filter + Small Upload Symbol) */}
      <motion.div variants={flowItem} className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <GsapSplitHeading
            as="h1"
            text="Reading Studio"
            highlightLastWord
            className="fx-luxury-heading text-3xl sm:text-4xl font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]"
          />
          <span className="fx-lemon text-xs text-[#8A7177] dark:text-[#9D8F99]">
            {finishedCount}/{preferences.readingGoalBooks}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Expandable Search Icon + Input */}
          <div className="flex items-center">
            <AnimatePresence initial={false}>
              {(searchOpen || localSearch) && (
                <motion.div
                  key="reading-search-box"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 200, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: FLOW_EASE }}
                  className="overflow-hidden mr-1.5"
                >
                  <div className="fx-neu-inset flex items-center rounded-xl px-3 h-9">
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      placeholder="Search..."
                      className="w-full bg-transparent text-xs text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none"
                    />
                    {localSearch && (
                      <button
                        type="button"
                        onClick={() => setLocalSearch('')}
                        aria-label="Clear search"
                        className="text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3] cursor-pointer ml-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => {
                if (searchOpen && !localSearch) {
                  setSearchOpen(false);
                } else {
                  setSearchOpen(true);
                }
              }}
              aria-label="Search books"
              title="Search"
              className={`fx-neu-raised w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen || localSearch
                  ? 'text-[#A3265B] dark:text-[#FFB1C6]'
                  : 'text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          </div>

          {/* Filter Icon + Dropdown Popover */}
          <div ref={filterPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setFilterOpen((prev) => !prev);
                setUploadOpen(false);
              }}
              aria-label="Filter books"
              title="Filter"
              className={`fx-neu-raised relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                filterOpen || activeFilterCount > 0
                  ? 'text-[#A3265B] dark:text-[#FFB1C6]'
                  : 'text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F56498] text-[#1A0814] text-[9px] fx-lemon flex items-center justify-center shadow-xs">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {filterOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: FLOW_EASE }}
                  data-no-wobble="true"
                  className="fx-card absolute right-0 top-full mt-2 z-40 w-60 rounded-2xl p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                      Filters
                    </span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('all');
                          setSourceFilter('all');
                          setSearchAllShelves(false);
                        }}
                        className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Scope */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
                      Scope
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSearchAllShelves(false)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          !searchAllShelves
                            ? 'bg-[#FFB9F9]/85 text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814]'
                            : 'fx-neu-inset text-[#574146] dark:text-[#C4B7C1]'
                        }`}
                      >
                        Current Shelf
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchAllShelves(true)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          searchAllShelves
                            ? 'bg-[#FFB9F9]/85 text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814]'
                            : 'fx-neu-inset text-[#574146] dark:text-[#C4B7C1]'
                        }`}
                      >
                        All Shelves
                      </button>
                    </div>
                  </div>

                  {/* Type */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
                      Type
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'uploaded', label: 'Uploaded' },
                          { id: 'bookmarked', label: 'Saved' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSourceFilter(opt.id)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            sourceFilter === opt.id
                              ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                              : 'fx-neu-inset text-[#574146] dark:text-[#C4B7C1]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Category */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-semibold text-[#8A7177] dark:text-[#9D8F99]">
                      Field
                    </span>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Filter by field"
                      className="fx-neu-inset rounded-xl px-2.5 py-1.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                    >
                      <option value="all">All Fields</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Small Upload Symbol Button (Click -> File Picker / Drag & Drop Popover; Drop directly supported too) */}
          <div ref={uploadPopoverRef} className="relative">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setUploadOpen((prev) => !prev);
                setFilterOpen(false);
                setUploadError(null);
              }}
              aria-label="Upload book"
              title="Upload book (PDF, TXT, MD)"
              className="w-9 h-9 rounded-xl bg-[#006948] hover:bg-[#05825A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] flex items-center justify-center shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </button>

            <AnimatePresence>
              {uploadOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: FLOW_EASE }}
                  data-no-wobble="true"
                  className="fx-card absolute right-0 top-full mt-2 z-40 w-64 rounded-2xl p-3.5 flex flex-col gap-3"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      handleDropFile(e);
                    }}
                    className="rounded-xl border-2 border-dashed border-[#006948]/45 dark:border-[#58CD9B]/45 bg-[#D1FAE5]/20 dark:bg-[#133A2E]/25 hover:bg-[#D1FAE5]/35 dark:hover:bg-[#133A2E]/40 px-4 py-5 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
                  >
                    <FileUp className="w-6 h-6 text-[#006948] dark:text-[#58CD9B]" />
                    <span className="text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                      Drop file
                    </span>
                    <span className="text-[10px] text-[#8A7177] dark:text-[#9D8F99]">
                      PDF · TXT · MD
                    </span>
                  </div>

                  {uploadError && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 text-center">
                      {uploadError}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E3DCEB] dark:border-[#2C2638]">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer"
                    >
                      Browse
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadOpen(false);
                        setShowAddBookModal(true);
                      }}
                      className="fx-neu-raised px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#574146] dark:text-[#C4B7C1] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Manual
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>

      {/* Compact Shelf Tabs (minimal text) */}
      <motion.div variants={flowItem} className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          layoutId="reading-shelf-tabs"
          variant="rose"
          size="md"
          value={activeShelf}
          onChange={(next) => {
            setActiveShelf(next);
            if (searchAllShelves) setSearchAllShelves(false);
          }}
          options={SHELF_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            count: books.filter((b) => b.shelf === t.id).length,
          }))}
        />

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSourceFilter('all');
              setSearchAllShelves(false);
            }}
            className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
          >
            Clear filters ×
          </button>
        )}
      </motion.div>

      {/* Main Grid */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Book Cards */}
        <div ref={shelfListRef} className="lg:col-span-8 flex flex-col gap-5">
          {filteredBooks.length === 0 ? (
            <div className="fx-card rounded-2xl p-10 text-center flex flex-col items-center gap-3">
              <BookOpen className="w-8 h-8 text-[#8A7177]" />
              <p className="font-display text-base font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Empty shelf
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer"
                >
                  Upload
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddBookModal(true)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          ) : (
            filteredBooks.map((book) => {
              const stats = getAccurateReadingStats(book);

              return (
                <article
                  key={book.id}
                  className="gsap-book-card group fx-card rounded-2xl p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center hover:border-[#006948]/40 dark:hover:border-[#6EE7B7]/35 transition-colors"
                >
                  {/* Hardcover Preview with Hanging Pullable Silk Bookmark Ribbon */}
                  <InteractiveBookCover
                    book={book}
                    onOpenBook={(req: BookOpenRequest) =>
                      setReaderSession({
                        bookId: req.book.id,
                        mode: req.mode,
                        originRect: req.originRect,
                      })
                    }
                    className="w-24 h-36 sm:w-28 sm:h-40"
                  />

                  <div className="flex-1 min-w-0 w-full flex flex-col gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                        {book.title}
                      </h3>
                      <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] truncate mt-0.5">
                        {book.author}
                        {book.category ? ` · ${book.category}` : ''}
                        {book.sourceType && book.sourceType !== 'builtin' ? ` · ${book.sourceType.toUpperCase()}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 fx-neu-inset rounded-xl p-3">
                      <BookDonut book={book} />
                      <div className="flex flex-col gap-1 flex-1 text-xs tabular-nums min-w-0">
                        <div className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] font-mono">
                          {stats.pagesRead} / {stats.totalPages} pgs
                        </div>
                        <div className="text-[#8A7177] dark:text-[#9D8F99] text-[11px]">
                          {stats.remaining} left · Ch. {stats.currentChapter}/{stats.totalChapters}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <GsapMagneticButton
                          type="button"
                          strength={0.2}
                          onClick={(e) => {
                            const coverEl = document.querySelector<HTMLElement>(`[data-book-cover-id="${book.id}"]`);
                            const rect = (coverEl || e.currentTarget).getBoundingClientRect();
                            setReaderSession({
                              bookId: book.id,
                              mode: 'cover',
                              originRect: {
                                left: rect.left,
                                top: rect.top,
                                width: rect.width,
                                height: rect.height,
                              },
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#006948] hover:bg-[#05825A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Read
                        </GsapMagneticButton>

                        {book.shelf !== 'finished' && (
                          <>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() => onLogPages(book.id, 10)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F3E7EE] hover:bg-[#EAE0E5] text-[#1F1A1E] dark:bg-[#2B2534] dark:hover:bg-[#362E42] dark:text-[#F5EFF3] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              +10p
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() => onLogPages(book.id, 25)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] transition-colors cursor-pointer whitespace-nowrap"
                            >
                              +25p
                            </motion.button>
                          </>
                        )}

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => onStartReadingSession(book.title)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] hover:bg-[#D1FAE5]/40 dark:hover:bg-[#133A2E] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Focus
                        </motion.button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={book.shelf}
                          onChange={(e) => onChangeShelf(book.id, e.target.value as BookShelf)}
                          aria-label="Move book to shelf"
                          className="bg-transparent border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2 py-1 text-xs text-[#574146] dark:text-[#C4B7C1] outline-none cursor-pointer"
                        >
                          <option value="reading" className="bg-white dark:bg-[#1B1722]">Reading</option>
                          <option value="want" className="bg-white dark:bg-[#1B1722]">Want</option>
                          <option value="finished" className="bg-white dark:bg-[#1B1722]">Finished</option>
                          <option value="textbook" className="bg-white dark:bg-[#1B1722]">Textbook</option>
                        </select>
                        {onDeleteBook && (
                          <button
                            type="button"
                            onClick={() => {
                              if (readerSession?.bookId === book.id) setReaderSession(null);
                              onDeleteBook(book.id);
                            }}
                            aria-label={`Delete ${book.title}`}
                            title="Delete book"
                            className="p-1.5 rounded-lg text-[#8A7177] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#3A1C24] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-5">
          {/* Reading Streak Calendar */}
          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Streak
              </h2>
              <span className="text-xs font-semibold text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                {streakDays}d
              </span>
            </div>
            <div className="text-xs text-[#8A7177] dark:text-[#9D8F99]">{currentMonthLabel}</div>
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-mono tabular-nums">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={`${d}-${i}`} className="text-[#8A7177] font-semibold pb-1">
                  {d}
                </span>
              ))}
              {calendarDays.map((item) => (
                <motion.span
                  key={item.key}
                  whileHover={{ scale: 1.12 }}
                  transition={FLOW_SPRING}
                  className={`py-1.5 rounded-lg font-semibold ${
                    item.level === 3
                      ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                      : item.level === 2
                        ? 'bg-[#85F8C3]/75 text-[#003724] dark:bg-[#1C4D3B] dark:text-[#A7F3D0]'
                        : item.level === 1
                          ? 'bg-[#D1FAE5]/70 text-[#065F46] dark:bg-[#14332A] dark:text-[#6EE7B7]'
                          : 'text-[#8A7177] opacity-50'
                  } ${item.today ? 'ring-2 ring-[#F56498] ring-offset-1 dark:ring-offset-[#1B1722]' : ''}`}
                >
                  {item.d}
                </motion.span>
              ))}
            </div>
          </section>

          {/* Highlights */}
          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4 text-[#A3265B] dark:text-[#FFB1C6]" />
                Highlights
              </h2>
              <button
                type="button"
                onClick={() => setShowAddHighlight((s) => !s)}
                className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
              >
                {showAddHighlight ? 'Close' : '+ Add'}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {showAddHighlight && (
                <motion.form
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: FLOW_EASE }}
                  onSubmit={handleCreateHighlight}
                  className="bg-[#FCF1F6] dark:bg-[#231E2B] rounded-xl p-3 flex flex-col gap-2.5"
                >
                  <div className="flex gap-2">
                    {books.length > 0 ? (
                      <select
                        value={hlBook}
                        onChange={(e) => setHlBook(e.target.value)}
                        className="flex-1 bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2 py-1.5 text-xs outline-none"
                      >
                        {books.map((b) => (
                          <option key={b.id} value={b.title}>
                            {b.title}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={hlBook}
                        onChange={(e) => setHlBook(e.target.value)}
                        placeholder="Book title"
                        className="flex-1 bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2 py-1.5 text-xs outline-none"
                      />
                    )}
                    <input
                      type="number"
                      min={1}
                      value={hlPage}
                      onChange={(e) => setHlPage(Number(e.target.value))}
                      className="w-20 bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2 py-1.5 text-xs font-mono outline-none"
                      placeholder="Pg"
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={hlQuote}
                    onChange={(e) => setHlQuote(e.target.value)}
                    placeholder="Quote..."
                    className="bg-white dark:bg-[#1B1722] border border-[#EAE0E5] dark:border-[#342D3E] rounded-lg px-2.5 py-1.5 text-xs outline-none resize-none"
                  />
                  <button
                    type="submit"
                    className="self-end px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer"
                  >
                    Save
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="flex flex-col gap-2.5">
              {highlights.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#FCF1F6] dark:bg-[#231E2B] text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  No saved highlights yet. Add a favorite quote to keep it here.
                </div>
              ) : (
                highlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="p-3 rounded-xl bg-[#FCF1F6] dark:bg-[#231E2B] flex flex-col gap-1 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] font-medium truncate">
                        {hl.bookTitle} · p.{hl.page}
                      </div>
                      {onDeleteHighlight && (
                        <button
                          type="button"
                          onClick={() => onDeleteHighlight(hl.id)}
                          aria-label="Delete highlight"
                          title="Delete highlight"
                          className="p-1 rounded-md text-[#8A7177] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] opacity-70 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#1F1A1E] dark:text-[#F5EFF3] italic leading-relaxed line-clamp-2">
                      “{hl.quote}”
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Evening Reading Launcher */}
          <section className="fx-surface-tinted rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                Evening Read
              </h3>
              <span className="font-mono text-[11px] text-[#8A7177] dark:text-[#9D8F99]">20:00</span>
            </div>
            <p className="text-xs text-[#574146] dark:text-[#B5A8B2] truncate">
              {activeEveningBook
                ? `${activeEveningBook.title} · p.${activeEveningBook.currentPage}`
                : 'Start a focused reading session'}
            </p>
            <div className="flex items-center gap-2 fx-neu-inset px-3 py-2 rounded-xl text-xs text-[#1F1A1E] dark:text-[#F5EFF3]">
              <Headphones className="w-4 h-4 text-[#006948] dark:text-[#6EE7B7]" />
              <span>40Hz Focus</span>
            </div>
            <GsapMagneticButton
              type="button"
              onClick={() => onStartReadingSession(activeEveningBook?.title || 'Reading Session')}
              className="w-full py-2.5 rounded-xl bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Start Session
            </GsapMagneticButton>
          </section>
        </aside>
      </motion.div>

      {/* Animated Add Book Modal (with Quick File Upload option) */}
      <AnimatedModal open={showAddBookModal} onClose={() => setShowAddBookModal(false)} maxWidthClass="max-w-md">
        <div className="p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Add Book
            </h2>
            <button
              type="button"
              onClick={() => setShowAddBookModal(false)}
              className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Direct File Upload Option inside Modal */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full p-3 rounded-xl border border-dashed border-[#006948]/45 dark:border-[#6EE7B7]/40 bg-[#D1FAE5]/25 dark:bg-[#133A2E]/30 hover:bg-[#D1FAE5]/40 transition-colors flex items-center justify-center gap-2 text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload PDF / TXT / MD
          </button>

          <form onSubmit={handleCreateBook} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Book title"
                className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">Author</label>
                <input
                  type="text"
                  required
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="Author name"
                  className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">Pages</label>
                <input
                  type="number"
                  min={20}
                  max={2500}
                  value={newPages}
                  onChange={(e) => setNewPages(Number(e.target.value))}
                  className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm font-mono text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">Field</label>
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">Shelf</label>
                <select
                  value={newShelf}
                  onChange={(e) => setNewShelf(e.target.value as BookShelf)}
                  className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
                >
                  <option value="reading">Reading</option>
                  <option value="want">Want</option>
                  <option value="textbook">Textbook</option>
                  <option value="finished">Finished</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddBookModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
              >
                Add
              </motion.button>
            </div>
          </form>
        </div>
      </AnimatedModal>

      {/* Full-Screen Interactive Dual-Spread Book Reader & Annotation Studio */}
      {readingBook && readerSession && (
        <BookReaderModal
          book={readingBook}
          openMode={readerSession.mode}
          originRect={readerSession.originRect}
          onClose={() => setReaderSession(null)}
          onSyncBookState={onSyncBookState}
          onAddHighlight={onAddHighlight}
          onStartReadingSession={onStartReadingSession}
        />
      )}
    </motion.div>
  );
};

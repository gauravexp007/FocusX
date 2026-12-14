import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Command,
  File,
  FileText,
  Flame,
  Home,
  Loader2,
  Lock,
  Menu,
  Moon,
  PenTool,
  Search,
  Sun,
  Timer,
  User,
} from 'lucide-react';
import { SectionId } from '../types';
import {
  formatFileSize,
  NoteAccessRequest,
  PublicUploadItem,
  PublicUserProfile,
  searchCommunityUploads,
  searchUsersByUsername,
} from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { NotificationCenter } from './NotificationCenter';
import { FLOW_EASE, FocusXMark, HoverRollText } from './MotionPrimitives';

interface TopBarProps {
  studentName: string;
  streakDays: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onToggleMobileMenu: () => void;
  onQuickFocus: () => void;
  onOpenProfile: () => void;
  onOpenStreak: () => void;
  onOpenCommandPalette: () => void;
  onGoHome: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
  onOpenLanding?: () => void;
  globalSearch: string;
  onGlobalSearchChange: (q: string) => void;
  activeSection: SectionId;
  timerRunning: boolean;
  timerFormatted: string;
  userPhotoURL?: string | null;
  currentUserId?: string | null;
  isAuthenticated?: boolean;
  onOpenAuthModal?: (mode?: 'login' | 'signup') => void;
  onSelectUserProfile?: (uid: string) => void;
  onSelectCommunityUpload?: (item: PublicUploadItem) => void;
  incomingRequests?: NoteAccessRequest[];
  outgoingRequests?: NoteAccessRequest[];
  onRespondAccessRequest?: (
    request: NoteAccessRequest,
    decision: 'approved' | 'declined'
  ) => Promise<void>;
  onMarkNotificationsRead?: () => void;
  onOpenApprovedUpload?: (uploadId: string) => void;
}

const SECTION_TITLES: Record<SectionId, string> = {
  overview: 'Overview',
  focus: 'Focus Mode',
  analytics: 'Study Analytics',
  tasks: 'Task Manager',
  reading: 'Reading Tracker',
  notes: 'Notes Explorer',
  handwriting: 'Text to Handwriting',
  games: 'Mind & Logic Games',
  profile: 'Profile & Preferences',
};

const UPLOAD_KIND_LABEL: Record<PublicUploadItem['kind'], string> = {
  note: 'Note',
  document: 'Document',
  file: 'File',
  handwriting: 'Handwriting',
};

export const TopBar: React.FC<TopBarProps> = ({
  studentName,
  streakDays,
  isDark,
  onToggleTheme,
  onToggleSidebar,
  onToggleMobileMenu,
  onQuickFocus,
  onOpenProfile,
  onOpenStreak,
  onOpenCommandPalette,
  onGoHome,
  canGoBack,
  onGoBack,
  onOpenLanding,
  globalSearch,
  onGlobalSearchChange,
  activeSection,
  timerRunning,
  timerFormatted,
  userPhotoURL,
  currentUserId,
  isAuthenticated,
  onOpenAuthModal,
  onSelectUserProfile,
  onSelectCommunityUpload,
  incomingRequests = [],
  outgoingRequests = [],
  onRespondAccessRequest,
  onMarkNotificationsRead,
  onOpenApprovedUpload,
}) => {
  const [searchFocused, setSearchFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const [userResults, setUserResults] = useState<PublicUserProfile[]>([]);
  const [uploadResults, setUploadResults] = useState<PublicUploadItem[]>([]);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const q = globalSearch.trim();
    if (!q || !searchFocused) {
      setUserResults([]);
      setUploadResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const [users, uploads] = await Promise.all([
          searchUsersByUsername(q),
          searchCommunityUploads(q),
        ]);
        if (cancelled) return;
        setUserResults(users.slice(0, 5));
        setUploadResults(uploads.slice(0, 6));
      } catch {
        if (!cancelled) {
          setUserResults([]);
          setUploadResults([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [globalSearch, searchFocused]);

  const showDropdown = searchFocused && globalSearch.trim().length > 0;

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-14 sm:h-16 transform-gpu fx-workspace-glass transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
      <div className="h-full w-full px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
        {/* Zone 1: Menu + FocusX Emblem & Animated Breadcrumb */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 shrink-0 min-w-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleSidebar}
            aria-label="Toggle sidebar"
            className="hidden lg:flex w-9 h-9 rounded-xl items-center justify-center text-[#574146] hover:text-[#1F1A1E] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-[#26212C] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            className="flex lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl items-center justify-center text-[#574146] hover:text-[#1F1A1E] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-[#26212C] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </motion.button>

          <button
            type="button"
            onClick={onGoHome}
            className="fx-logo-trigger group flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3265B] rounded-lg"
          >
            <FocusXMark className="w-6 h-6 sm:w-7 sm:h-7" />
            <span className="fx-lemon text-sm sm:text-base lg:text-lg font-bold tracking-wide text-[#1F1A1E] dark:text-[#F5EFF3]">
              Focus<span className="text-[#006948] dark:text-[#6EE7B7]">X</span>
            </span>
          </button>

          {canGoBack && onGoBack && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={onGoBack}
              aria-label="Go back to previous view"
              title="Back"
              className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl text-xs font-semibold text-[#574146] hover:text-[#1F1A1E] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-[#26212C] border border-[#EAE0E5]/80 dark:border-[#342D3E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Back</span>
            </motion.button>
          )}

          <span className="hidden xl:inline text-[#D2C2CD] dark:text-[#3A3344]" aria-hidden="true">
            /
          </span>

          <div className="hidden xl:flex items-center overflow-hidden h-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={activeSection}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: FLOW_EASE }}
                className="text-sm font-medium text-[#574146] dark:text-[#B5A8B2] whitespace-nowrap"
              >
                {SECTION_TITLES[activeSection]}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Zone 2: Unified Search for Users (@username), Notes, Files & Documents */}
        <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-[280px] lg:max-w-sm xl:max-w-md hidden md:flex items-center">
          <div className="w-full flex items-center fx-neu-inset px-3.5 py-2 rounded-xl focus-within:ring-2 focus-within:ring-[#A3265B]/35 dark:focus-within:ring-[#F56498]/40 transition-all">
            <Search className="w-4 h-4 text-[#8A7177] dark:text-[#9D8F99] mr-2.5 shrink-0" />
            <input
              type="text"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                onGlobalSearchChange(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search users (@username), notes, files, tasks..."
              aria-label="Search users, notes, files, and workspace"
              className="w-full bg-transparent border-0 outline-none text-sm text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] dark:placeholder:text-[#847782]"
            />
            {globalSearch ? (
              <button
                type="button"
                onClick={() => onGlobalSearchChange('')}
                className="text-xs text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-white ml-2 cursor-pointer"
              >
                Clear
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Open Quick Command Palette"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8A7177] hover:text-[#1F1A1E] dark:text-[#9D8F99] dark:hover:text-white bg-white dark:bg-[#282233] border border-[#EAE0E5] dark:border-[#383145] px-1.5 py-0.5 rounded-md cursor-pointer shrink-0 transition-colors"
              >
                <Command className="w-3 h-3" />
                <span>K</span>
              </button>
            )}
          </div>

          <AnimatePresence>
            {showDropdown && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.18, ease: FLOW_EASE }}
                className="absolute top-[calc(100%+8px)] left-0 right-0 z-50 rounded-2xl fx-card shadow-2xl border border-[#EAE0E5] dark:border-[#342D3E] overflow-hidden max-h-[420px] overflow-y-auto"
              >
                <div className="px-3 py-2 border-b border-[#EAE0E5]/80 dark:border-[#342D3E] flex items-center justify-between gap-2 bg-[#FAF5F8]/70 dark:bg-[#1B1723]/70">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      onGlobalSearchChange('');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#574146] hover:text-[#1F1A1E] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-[#2A2334] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <span className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                    Search results
                  </span>
                </div>
                {searching ? (
                  <div className="px-4 py-5 flex items-center justify-center gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A3265B] dark:text-[#FFB1C6]" />
                    <span>Searching users, notes, and uploaded files...</span>
                  </div>
                ) : userResults.length === 0 && uploadResults.length === 0 ? (
                  <div className="px-4 py-5 text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                    No matching users or shared uploads for &ldquo;{globalSearch.trim()}&rdquo;.
                  </div>
                ) : (
                  <div className="p-2 flex flex-col gap-2">
                    {userResults.length > 0 && (
                      <div>
                        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                          Users
                        </div>
                        <div className="flex flex-col gap-1">
                          {userResults.map((u) => {
                            const isMe = currentUserId && u.uid === currentUserId;
                            return (
                              <button
                                key={u.uid}
                                type="button"
                                onClick={() => {
                                  setSearchFocused(false);
                                  onSelectUserProfile?.(u.uid);
                                }}
                                className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left hover:bg-[#FCF1F6] dark:hover:bg-[#272132] transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {u.photoURL ? (
                                    <img
                                      src={u.photoURL}
                                      alt={u.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-8 h-8 rounded-full object-cover shrink-0"
                                    />
                                  ) : (
                                    <ScholarAvatar name={u.displayName || u.username} size="sm" tone="rose" />
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                                      {u.displayName}
                                      {isMe && (
                                        <span className="ml-1.5 text-[10px] font-medium text-[#A3265B] dark:text-[#FFB1C6]">
                                          (You)
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                                      @{u.username}
                                      {u.institution ? ` · ${u.institution}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[10px] font-semibold text-[#006948] dark:text-[#6EE7B7] shrink-0 whitespace-nowrap">
                                  View Uploads →
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {uploadResults.length > 0 && (
                      <div>
                        <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8A7177] dark:text-[#9D8F99]">
                          Uploaded Notes, Documents &amp; Files
                        </div>
                        <div className="flex flex-col gap-1">
                          {uploadResults.map((item) => {
                            const sizeText = formatFileSize(item.sizeBytes);
                            const KindIcon =
                              item.kind === 'document'
                                ? BookOpen
                                : item.kind === 'file'
                                ? File
                                : item.kind === 'handwriting'
                                ? PenTool
                                : FileText;
                            return (
                              <div
                                key={item.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setSearchFocused(false);
                                  onSelectCommunityUpload?.(item);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSearchFocused(false);
                                    onSelectCommunityUpload?.(item);
                                  }
                                }}
                                className="w-full px-2.5 py-2 rounded-xl flex items-start gap-2.5 text-left hover:bg-[#FCF1F6] dark:hover:bg-[#272132] transition-colors cursor-pointer"
                              >
                                <div className="w-8 h-8 rounded-lg fx-neu-inset flex items-center justify-center text-[#A3265B] dark:text-[#FFB1C6] shrink-0 mt-0.5">
                                  <KindIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                                      {item.title}
                                    </span>
                                    {item.requiresCode && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                                        <Lock className="w-2.5 h-2.5" />
                                        Private
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                                    {UPLOAD_KIND_LABEL[item.kind]}
                                    {item.subject ? ` · ${item.subject}` : ''}
                                    {sizeText ? ` · ${sizeText}` : item.pages ? ` · ${item.pages} pgs` : ''}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSearchFocused(false);
                                      onSelectUserProfile?.(item.ownerId);
                                    }}
                                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                                  >
                                    <User className="w-3 h-3 shrink-0" />
                                    Uploaded by{' '}
                                    {item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Zone 3: Landing Shortcut + Streak + Theme Switch + Focus CTA + Profile */}
        <div className="flex items-center gap-1 sm:gap-2 lg:gap-2.5 shrink-0">
          {onOpenLanding && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onOpenLanding}
              aria-label="Back to landing page"
              title="Back to Landing Page"
              className="group hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-xl text-xs font-medium text-[#574146] hover:text-[#1F1A1E] hover:bg-white/60 dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">
                <HoverRollText text="Landing" />
              </span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onOpenStreak}
            aria-label={`View monthly study streak (${streakDays} days)`}
            title={`Monthly Streak (${streakDays} days) — click to preview`}
            className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#FFF7ED] to-[#FFE4E6] dark:from-[#331B12] dark:to-[#2E1624] border border-[#FDBA74]/60 dark:border-[#EA580C]/45 text-[#EA580C] dark:text-[#FBBF24] shadow-[0_2px_10px_-3px_rgba(234,88,12,0.45)] cursor-pointer shrink-0"
          >
            <Flame className="w-[17px] h-[17px] sm:w-[19px] sm:h-[19px] fill-[#F97316]/35 dark:fill-[#FBBF24]/35 fx-flame-inner" />
          </motion.button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open quick command palette"
            className="flex md:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-xl items-center justify-center text-[#574146] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:bg-[#26212C] transition-colors cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-[#574146] hover:text-[#1F1A1E] hover:bg-[#F3E7EE] dark:text-[#C4B7C1] dark:hover:text-[#F5EFF3] dark:hover:bg-[#26212C] transition-colors cursor-pointer overflow-hidden shrink-0"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? 'sun' : 'moon'}
                initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.24, ease: FLOW_EASE }}
                className="flex items-center justify-center"
              >
                {isDark ? <Sun className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] text-amber-300" /> : <Moon className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>

          {isAuthenticated && onRespondAccessRequest && onMarkNotificationsRead && onOpenApprovedUpload && (
            <NotificationCenter
              incoming={incomingRequests}
              outgoing={outgoingRequests}
              onRespond={onRespondAccessRequest}
              onMarkAllRead={onMarkNotificationsRead}
              onOpenApprovedNote={onOpenApprovedUpload}
              onViewUserProfile={onSelectUserProfile}
            />
          )}

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            onClick={onQuickFocus}
            className="group flex items-center gap-1.5 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-[11px] sm:text-xs font-semibold px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          >
            <Timer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="tabular-nums sm:hidden">
              {timerRunning ? timerFormatted : 'Focus'}
            </span>
            <span className="tabular-nums hidden sm:inline">
              {timerRunning ? `Focus · ${timerFormatted}` : <HoverRollText text="Start Focus" />}
            </span>
          </motion.button>

          {!isAuthenticated && onOpenAuthModal && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onOpenAuthModal('login')}
              className="inline-flex items-center px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold bg-white/85 hover:bg-white dark:bg-[#25202D] dark:hover:bg-[#2F2839] border border-[#EAE0E5] dark:border-[#342D3E] text-[#1F1A1E] dark:text-[#F5EFF3] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign In
            </motion.button>
          )}

          {isAuthenticated && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onOpenProfile}
              aria-label="Open profile and preferences"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full ring-2 ring-transparent hover:ring-[#F56498]/50 transition-all cursor-pointer shrink-0 overflow-hidden flex items-center justify-center"
            >
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={studentName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <ScholarAvatar name={studentName} size="md" tone="rose" />
              )}
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
};

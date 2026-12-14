import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Search,
  Send,
  User as UserIcon,
  X,
} from 'lucide-react';
import { UserPreferences } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  DirectConversationThread,
  DirectMessage,
  DMPartner,
  formatDMTimestamp,
  markConversationRead,
  sendDirectMessage,
  subscribeToDMMessages,
  subscribeToDMThreads,
} from '../utils/dmService';
import { PublicUserProfile, searchUsersByUsername } from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_EASE } from './MotionPrimitives';

interface DirectMessagesModalProps {
  open: boolean;
  onClose: () => void;
  initialPartner?: DMPartner | null;
  currentUserPrefs: UserPreferences;
  onViewProfile?: (uid: string) => void;
  onNotify?: (msg: string) => void;
  forceLight?: boolean;
}

export const DirectMessagesModal: React.FC<DirectMessagesModalProps> = ({
  open,
  onClose,
  initialPartner,
  currentUserPrefs,
  onViewProfile,
  onNotify,
  forceLight = false,
}) => {
  const { user: authUser } = useFirebaseAuth();
  const [threads, setThreads] = useState<DirectConversationThread[]>([]);
  const [activePartner, setActivePartner] = useState<DMPartner | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Quick user search to start a new DM
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const myUid = authUser?.uid ?? null;

  // Sync active partner when modal opens with a target user
  useEffect(() => {
    if (!open) return;
    if (initialPartner && initialPartner.uid !== myUid) {
      setActivePartner(initialPartner);
    } else if (!initialPartner) {
      setActivePartner(null);
    }
    setSearchQuery('');
  }, [open, initialPartner, myUid]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Subscribe to all DM threads while open
  useEffect(() => {
    if (!open || !myUid) {
      setThreads([]);
      return;
    }
    const unsub = subscribeToDMThreads(myUid, (list) => {
      setThreads(list);
    });
    return () => unsub();
  }, [open, myUid]);

  // Subscribe to messages for the currently selected partner
  useEffect(() => {
    if (!open || !myUid || !activePartner) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToDMMessages(myUid, activePartner.uid, (list) => {
      setMessages(list);
    });
    if (authUser) {
      void markConversationRead(authUser, activePartner.uid);
    }
    return () => unsub();
  }, [open, myUid, activePartner, authUser]);

  // Mark as read whenever new incoming messages arrive while viewing the thread
  useEffect(() => {
    if (!open || !authUser || !activePartner || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last.senderId === activePartner.uid) {
      void markConversationRead(authUser, activePartner.uid);
    }
  }, [open, authUser, activePartner, messages]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activePartner?.uid]);

  // Focus input when selecting a conversation
  useEffect(() => {
    if (open && activePartner) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(t);
    }
  }, [open, activePartner]);

  // Debounced user search for starting new DMs
  useEffect(() => {
    const q = searchQuery.trim();
    if (!open || !q) {
      setSearchResults([]);
      setSearchingUsers(false);
      return;
    }
    let cancelled = false;
    setSearchingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const found = await searchUsersByUsername(q, myUid);
        if (!cancelled) setSearchResults(found);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, searchQuery, myUid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !activePartner || !draft.trim() || sending) return;
    const textToSend = draft.trim();
    setDraft('');
    setSending(true);
    try {
      const sent = await sendDirectMessage(authUser, currentUserPrefs, activePartner, textToSend);
      if (!sent) {
        setDraft(textToSend);
        onNotify?.('Could not send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0),
    [threads]
  );

  const surfaceCls = forceLight
    ? 'bg-white border-black/[0.08] text-[#141218]'
    : 'bg-[#FFF8FB] dark:bg-[#191522] border-[#E6DCE4] dark:border-white/[0.08] text-[#1F1A1E] dark:text-[#F5EFF3]';
  const sidebarCls = forceLight
    ? 'bg-[#FAF8FC] border-black/[0.06]'
    : 'bg-[#F6F0F5] dark:bg-[#15111D] border-[#E6DCE4] dark:border-white/[0.06]';
  const mutedCls = forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]';
  const inputCls = forceLight
    ? 'bg-[#F4F1F7] border-black/[0.08] text-[#141218] placeholder:text-[#8B8196]'
    : 'bg-white dark:bg-[#231E2D] border-[#E6DCE4] dark:border-white/[0.08] text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177]';

  const dmModal = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-dm-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: FLOW_EASE }}
          onClick={onClose}
          data-lenis-prevent
          className="fixed inset-0 z-[93] flex items-center justify-center p-2.5 sm:p-5 bg-black/52 backdrop-blur-[6px] overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="Direct Messages"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.24, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
            className={`w-full max-w-[760px] h-[78dvh] max-h-[620px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${surfaceCls}`}
          >
            {/* Header */}
            <div
              className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
                forceLight
                  ? 'border-black/[0.06] bg-white'
                  : 'border-[#E6DCE4] dark:border-white/[0.06]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#006948]/12 dark:bg-[#58CD9B]/15 text-[#006948] dark:text-[#58CD9B] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold truncate flex items-center gap-2">
                    <span>Direct Messages</span>
                    {totalUnread > 0 && (
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E11D6C] text-white tabular-nums">
                        {totalUnread}
                      </span>
                    )}
                  </h2>
                  <p className={`text-[11px] truncate ${mutedCls}`}>
                    Message scholars to discuss notes, share study tips, or collaborate
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Direct Messages"
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  forceLight
                    ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                    : 'bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.1] dark:hover:bg-white/[0.12]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Split Inbox + Active Chat */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* Left Pane: Threads & New Message Search */}
              <aside
                className={`w-full md:w-[290px] shrink-0 border-r flex flex-col min-h-0 ${sidebarCls} ${
                  activePartner ? 'hidden md:flex' : 'flex'
                }`}
              >
                <div className="p-3 border-b border-black/[0.05] dark:border-white/[0.05]">
                  <div className="relative">
                    <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search @username to message..."
                      className={`w-full pl-8 pr-7 py-2 rounded-xl border text-xs outline-none focus:border-[#006948] dark:focus:border-[#58CD9B] transition-colors ${inputCls}`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear user search"
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${mutedCls}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {searchQuery.trim() ? (
                    <>
                      <div className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                        Start a conversation
                      </div>
                      {searchingUsers ? (
                        <div className={`py-6 flex items-center justify-center gap-2 text-xs ${mutedCls}`}>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#006948]" />
                          Searching scholars...
                        </div>
                      ) : searchResults.length === 0 ? (
                        <div className={`py-6 px-3 text-center text-xs ${mutedCls}`}>
                          No users found for "{searchQuery}".
                        </div>
                      ) : (
                        searchResults.map((person) => (
                          <button
                            key={person.uid}
                            type="button"
                            onClick={() => {
                              setActivePartner({
                                uid: person.uid,
                                username: person.username,
                                displayName: person.displayName,
                                photoURL: person.photoURL,
                              });
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                          >
                            {person.photoURL ? (
                              <img
                                src={person.photoURL}
                                alt={person.displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <ScholarAvatar name={person.displayName} size="sm" tone="emerald" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate">
                                @{person.username || 'scholar'}
                              </div>
                              <div className={`text-[11px] truncate ${mutedCls}`}>
                                {person.displayName}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </>
                  ) : threads.length === 0 ? (
                    <div className="py-10 px-4 text-center space-y-2">
                      <MessageCircle className={`w-7 h-7 mx-auto opacity-50 ${mutedCls}`} />
                      <div className="text-xs font-semibold">No messages yet</div>
                      <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
                        Search any scholar above or click Message on someone's profile to start a DM.
                      </p>
                    </div>
                  ) : (
                    threads.map((thread) => {
                      const isSelected = activePartner?.uid === thread.partnerId;
                      return (
                        <button
                          key={thread.conversationId}
                          type="button"
                          onClick={() =>
                            setActivePartner({
                              uid: thread.partnerId,
                              username: thread.partnerUsername,
                              displayName: thread.partnerName,
                              photoURL: thread.partnerPhoto,
                            })
                          }
                          className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            isSelected
                              ? forceLight
                                ? 'bg-white shadow-xs border border-black/[0.06]'
                                : 'bg-white dark:bg-[#241E30] shadow-xs border border-[#E6DCE4] dark:border-white/[0.08]'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          {thread.partnerPhoto ? (
                            <img
                              src={thread.partnerPhoto}
                              alt={thread.partnerName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <ScholarAvatar name={thread.partnerName} size="sm" tone="rose" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold truncate">
                                @{thread.partnerUsername || thread.partnerName}
                              </span>
                              <span className={`text-[10px] shrink-0 tabular-nums ${mutedCls}`}>
                                {formatDMTimestamp(thread.lastMessageAtMs)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <span
                                className={`text-[11px] truncate ${
                                  thread.unreadCount > 0 ? 'font-semibold' : mutedCls
                                }`}
                              >
                                {thread.lastSenderId === myUid ? 'You: ' : ''}
                                {thread.lastMessage}
                              </span>
                              {thread.unreadCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D6C] text-white text-[10px] font-bold shrink-0 tabular-nums">
                                  {thread.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Pane: Active Chat Thread */}
              <div
                className={`flex-1 min-w-0 flex flex-col min-h-0 ${
                  activePartner ? 'flex' : 'hidden md:flex'
                }`}
              >
                {activePartner ? (
                  <>
                    {/* Chat Partner Bar */}
                    <div
                      className={`px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${
                        forceLight
                          ? 'border-black/[0.06] bg-[#FAF8FC]'
                          : 'border-[#E6DCE4] dark:border-white/[0.06] bg-[#FAF4F8]/70 dark:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => setActivePartner(null)}
                          aria-label="Back to conversations"
                          className={`md:hidden w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
                            forceLight
                              ? 'bg-white border border-black/[0.08]'
                              : 'bg-black/[0.05] dark:bg-white/[0.07]'
                          }`}
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        {activePartner.photoURL ? (
                          <img
                            src={activePartner.photoURL}
                            alt={activePartner.displayName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <ScholarAvatar name={activePartner.displayName} size="sm" tone="emerald" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold truncate">
                            @{activePartner.username || activePartner.displayName}
                          </div>
                          <div className={`text-[11px] truncate ${mutedCls}`}>
                            {activePartner.displayName}
                          </div>
                        </div>
                      </div>

                      {onViewProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetUid = activePartner.uid;
                            onClose();
                            onViewProfile(targetUid);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                            forceLight
                              ? 'bg-white border border-black/[0.08] hover:bg-[#F3EEF6] text-[#006948]'
                              : 'bg-white/80 dark:bg-white/[0.06] border border-[#E6DCE4] dark:border-white/[0.08] text-[#006948] dark:text-[#58CD9B] hover:border-[#006948]/40'
                          }`}
                        >
                          <UserIcon className="w-3.5 h-3.5" />
                          View Profile & Notes
                        </button>
                      )}
                    </div>

                    {/* Messages Scroll Viewport */}
                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
                      {messages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-[#006948]/10 dark:bg-[#58CD9B]/15 text-[#006948] dark:text-[#58CD9B] flex items-center justify-center">
                            <MessageCircle className="w-5 h-5" />
                          </div>
                          <div className="text-sm font-bold">
                            Say hello to @{activePartner.username || activePartner.displayName}
                          </div>
                          <p className={`text-xs max-w-xs ${mutedCls}`}>
                            Send a direct message to ask about study notes, coordinate focus sessions, or share resources.
                          </p>
                        </div>
                      ) : (
                        messages.map((msg) => {
                          const isMine = msg.senderId === myUid;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                                  isMine
                                    ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] rounded-br-md shadow-xs'
                                    : forceLight
                                      ? 'bg-[#F2EEF6] text-[#141218] rounded-bl-md'
                                      : 'bg-[#F1E7EE] dark:bg-[#262032] text-[#1F1A1E] dark:text-[#F5EFF3] rounded-bl-md'
                                }`}
                              >
                                {msg.text}
                              </div>
                              <span className={`text-[10px] mt-1 px-1 tabular-nums ${mutedCls}`}>
                                {formatDMTimestamp(msg.createdAtMs)}
                              </span>
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Message Composer */}
                    <form
                      onSubmit={handleSend}
                      className={`p-3 border-t flex items-center gap-2 shrink-0 ${
                        forceLight
                          ? 'border-black/[0.06] bg-white'
                          : 'border-[#E6DCE4] dark:border-white/[0.06]'
                      }`}
                    >
                      <input
                        ref={inputRef}
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        maxLength={1000}
                        placeholder={`Message @${activePartner.username || activePartner.displayName}...`}
                        className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none focus:border-[#006948] dark:focus:border-[#58CD9B] transition-colors ${inputCls}`}
                      />
                      <button
                        type="submit"
                        disabled={!draft.trim() || sending}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {sending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Send
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-[#006948]/10 dark:bg-[#58CD9B]/15 text-[#006948] dark:text-[#58CD9B] flex items-center justify-center">
                      <MessageCircle className="w-6 h-6" />
                    </div>
                    <div className="font-display text-base font-bold">Your Direct Messages</div>
                    <p className={`text-xs max-w-xs leading-relaxed ${mutedCls}`}>
                      Select a conversation on the left or search any FocusX scholar by @username to send a direct message.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(dmModal, document.body);
};

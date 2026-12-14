import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  Loader2,
  Lock,
  Send,
  Unlock,
  X,
} from 'lucide-react';
import {
  formatNotificationTimestamp,
  NoteAccessRequest,
} from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_EASE } from './MotionPrimitives';

interface NotificationCenterProps {
  incoming: NoteAccessRequest[];
  outgoing: NoteAccessRequest[];
  onRespond: (request: NoteAccessRequest, decision: 'approved' | 'declined') => Promise<void>;
  onMarkAllRead: () => void;
  onOpenApprovedNote: (uploadId: string) => void;
  onViewUserProfile?: (uid: string) => void;
  forceLight?: boolean;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  incoming,
  outgoing,
  onRespond,
  onMarkAllRead,
  onOpenApprovedNote,
  onViewUserProfile,
  forceLight = false,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; right: number }>({ top: 68, right: 16 });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const unreadIncomingCount = useMemo(
    () => incoming.filter((r) => !r.ownerRead || r.status === 'pending').length,
    [incoming]
  );
  const unreadOutgoingCount = useMemo(
    () => outgoing.filter((r) => !r.requesterRead).length,
    [outgoing]
  );
  const totalBadgeCount = useMemo(() => {
    const unreadIn = incoming.filter((r) => !r.ownerRead).length;
    const pendingIn = incoming.filter((r) => r.status === 'pending').length;
    const unreadOut = outgoing.filter((r) => !r.requesterRead).length;
    return Math.max(unreadIn, pendingIn) + unreadOut;
  }, [incoming, outgoing]);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        if (unreadIncomingCount > 0) setTab('incoming');
        else if (unreadOutgoingCount > 0) setTab('outgoing');
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const top = Math.min(window.innerHeight - 120, rect.bottom + 10);
      const right = Math.max(12, window.innerWidth - rect.right);
      setPanelPos({ top, right });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleRespond = async (request: NoteAccessRequest, decision: 'approved' | 'declined') => {
    setBusyId(request.id);
    try {
      await onRespond(request, decision);
    } finally {
      setBusyId(null);
    }
  };

  const panelBg = forceLight
    ? 'bg-white text-[#141218] border border-black/[0.08] shadow-[0_24px_64px_rgba(20,18,24,0.22)]'
    : 'bg-[#FAF7FB] dark:bg-[#191522] text-[#1F1A1E] dark:text-[#F5EFF3] border border-[#E6DCE4] dark:border-white/[0.09] shadow-[0_24px_64px_rgba(20,14,24,0.28)]';

  const cardBg = forceLight
    ? 'bg-[#F8F5FA] border border-black/[0.05]'
    : 'bg-white/85 dark:bg-[#231D2E] border border-[#EAE0E7]/80 dark:border-white/[0.06]';

  const mutedText = forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]';
  const subText = forceLight ? 'text-[#51495B]' : 'text-[#574146] dark:text-[#C4B7C1]';

  const dropdown = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: 0.18, ease: FLOW_EASE }}
          style={{
            position: 'fixed',
            top: panelPos.top,
            right: panelPos.right,
            width: 'min(410px, calc(100vw - 24px))',
          }}
          className={`z-[90] rounded-2xl overflow-hidden ${panelBg}`}
          role="dialog"
          aria-label="Private note access notifications"
        >
          {/* Header */}
          <div
            className={`px-4 py-3.5 border-b ${
              forceLight ? 'border-black/[0.07]' : 'border-[#E6DCE4] dark:border-white/[0.07]'
            } flex items-center justify-between gap-2`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#006948] dark:text-[#58CD9B] shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold leading-tight truncate">
                  Notifications
                </h3>
                <p className={`text-[11px] truncate ${mutedText}`}>
                  Private note access requests &amp; approvals
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {totalBadgeCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                    forceLight
                      ? 'bg-[#F3EEF6] hover:bg-[#EAE2EF] text-[#141218]'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.11]'
                  }`}
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                  Mark read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                  forceLight
                    ? 'hover:bg-[#F3EEF6] text-[#51495B]'
                    : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-[#6D5B63] dark:text-[#B5A8B2]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div
            className={`px-3 pt-2.5 pb-2 border-b ${
              forceLight ? 'border-black/[0.06]' : 'border-[#E6DCE4] dark:border-white/[0.06]'
            } grid grid-cols-2 gap-1.5`}
          >
            <button
              type="button"
              onClick={() => setTab('incoming')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'incoming'
                  ? forceLight
                    ? 'bg-[#141218] text-white'
                    : 'bg-[#006948] dark:bg-[#58CD9B] text-white dark:text-[#072116]'
                  : forceLight
                    ? 'bg-[#F5F1F8] text-[#51495B] hover:text-[#141218]'
                    : 'bg-black/[0.03] dark:bg-white/[0.04] text-[#6D5B63] dark:text-[#B5A8B2]'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Access Requests
              {unreadIncomingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E11D6C] text-white tabular-nums">
                  {unreadIncomingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('outgoing')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'outgoing'
                  ? forceLight
                    ? 'bg-[#141218] text-white'
                    : 'bg-[#006948] dark:bg-[#58CD9B] text-white dark:text-[#072116]'
                  : forceLight
                    ? 'bg-[#F5F1F8] text-[#51495B] hover:text-[#141218]'
                    : 'bg-black/[0.03] dark:bg-white/[0.04] text-[#6D5B63] dark:text-[#B5A8B2]'
              }`}
            >
              <Unlock className="w-3.5 h-3.5" />
              My Requests
              {unreadOutgoingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#006948] text-white tabular-nums">
                  {unreadOutgoingCount}
                </span>
              )}
            </button>
          </div>

          {/* Body List */}
          <div className="max-h-[62vh] overflow-y-auto p-3 space-y-2.5">
            {tab === 'incoming' ? (
              incoming.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <Bell className={`w-7 h-7 mx-auto ${mutedText}`} />
                  <div className="text-xs font-bold">No incoming permission requests</div>
                  <p className={`text-[11px] max-w-[260px] mx-auto ${mutedText}`}>
                    When someone asks to view one of your private notes, their request will appear here with a timestamp.
                  </p>
                </div>
              ) : (
                incoming.map((req) => {
                  const isBusy = busyId === req.id;
                  const unread = !req.ownerRead || req.status === 'pending';
                  return (
                    <div
                      key={req.id}
                      className={`rounded-xl p-3.5 space-y-2.5 ${cardBg} ${
                        unread ? 'ring-1 ring-[#006948]/30 dark:ring-[#58CD9B]/30' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (onViewUserProfile) {
                              setOpen(false);
                              onViewUserProfile(req.requesterId);
                            }
                          }}
                          className="shrink-0 cursor-pointer"
                        >
                          {req.requesterPhoto ? (
                            <img
                              src={req.requesterPhoto}
                              alt={req.requesterName}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover"
                            />
                          ) : (
                            <ScholarAvatar name={req.requesterName} size="sm" tone="emerald" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold truncate">
                              @{req.requesterUsername || req.requesterName}
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] shrink-0 tabular-nums ${mutedText}`}
                              title={new Date(req.updatedAtMs).toLocaleString()}
                            >
                              <Clock className="w-3 h-3" />
                              {formatNotificationTimestamp(req.createdAtMs)}
                            </span>
                          </div>

                          <p className={`text-[11px] mt-0.5 leading-relaxed ${subText}`}>
                            Requested permission to open{' '}
                            <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                              “{req.uploadTitle}”
                            </span>
                          </p>

                          {req.message && (
                            <div
                              className={`mt-1.5 text-[11px] italic px-2.5 py-1.5 rounded-lg ${
                                forceLight
                                  ? 'bg-white text-[#51495B]'
                                  : 'bg-black/[0.03] dark:bg-white/[0.04] text-[#6D5B63] dark:text-[#B5A8B2]'
                              }`}
                            >
                              “{req.message}”
                            </div>
                          )}
                        </div>
                      </div>

                      {req.status === 'pending' ? (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRespond(req, 'declined')}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                              forceLight
                                ? 'bg-white border border-black/[0.09] text-[#51495B] hover:text-[#93000A]'
                                : 'bg-black/[0.04] dark:bg-white/[0.06] hover:bg-rose-500/10 text-[#6D5B63] dark:text-[#C4B7C1] hover:text-[#BA1A1A] dark:hover:text-[#FCA5A5]'
                            }`}
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRespond(req, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer transition-colors disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            Approve Access
                          </button>
                        </div>
                      ) : req.status === 'approved' ? (
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#006948] dark:text-[#58CD9B]">
                            <Check className="w-3.5 h-3.5" />
                            Access granted
                          </span>
                          <span className={`text-[10px] tabular-nums ${mutedText}`}>
                            {formatNotificationTimestamp(req.updatedAtMs)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                          <span className="font-semibold text-[#93000A] dark:text-[#FCA5A5]">
                            Request declined
                          </span>
                          <span className={`text-[10px] tabular-nums ${mutedText}`}>
                            {formatNotificationTimestamp(req.updatedAtMs)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : outgoing.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <Unlock className={`w-7 h-7 mx-auto ${mutedText}`} />
                <div className="text-xs font-bold">No access requests sent yet</div>
                <p className={`text-[11px] max-w-[260px] mx-auto ${mutedText}`}>
                  When you request access to someone’s private note, their approval will show up here so you can open it directly.
                </p>
              </div>
            ) : (
              outgoing.map((req) => (
                <div
                  key={req.id}
                  className={`rounded-xl p-3.5 space-y-2.5 ${cardBg} ${
                    !req.requesterRead ? 'ring-1 ring-[#006948]/35 dark:ring-[#58CD9B]/35' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{req.uploadTitle}</div>
                      <div className={`text-[11px] truncate ${mutedText}`}>
                        Owner: @{req.ownerUsername || req.ownerName}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] shrink-0 tabular-nums ${mutedText}`}
                      title={new Date(req.updatedAtMs).toLocaleString()}
                    >
                      <Clock className="w-3 h-3" />
                      {formatNotificationTimestamp(req.updatedAtMs)}
                    </span>
                  </div>

                  {req.status === 'approved' ? (
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006948] dark:text-[#58CD9B]">
                        <Check className="w-3.5 h-3.5" />
                        Permission granted
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenApprovedNote(req.uploadId);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer transition-colors"
                      >
                        <Unlock className="w-3 h-3" />
                        Open Note
                      </button>
                    </div>
                  ) : req.status === 'pending' ? (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        Waiting for owner approval
                      </span>
                      <span className={`text-[10px] tabular-nums ${mutedText}`}>
                        Sent {formatNotificationTimestamp(req.createdAtMs)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#93000A] dark:text-[#FCA5A5]">
                        Declined by owner
                      </span>
                      <span className={`text-[10px] tabular-nums ${mutedText}`}>
                        {formatNotificationTimestamp(req.updatedAtMs)}
                      </span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <motion.button
        ref={buttonRef}
        type="button"
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.94 }}
        onClick={handleToggleOpen}
        aria-label={`Notifications${totalBadgeCount > 0 ? ` (${totalBadgeCount} unread)` : ''}`}
        title="Notifications & Private Note Access Requests"
        className={
          forceLight
            ? 'relative w-8 h-8 rounded-full flex items-center justify-center bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218] transition-colors cursor-pointer shrink-0'
            : 'relative fx-neu-raised w-9 h-9 rounded-xl flex items-center justify-center text-[#574146] dark:text-[#D5CAD2] hover:text-[#006948] dark:hover:text-[#58CD9B] transition-colors cursor-pointer shrink-0'
        }
      >
        <Bell className="w-4 h-4" />
        {totalBadgeCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E11D6C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
            {totalBadgeCount > 9 ? '9+' : totalBadgeCount}
          </span>
        )}
      </motion.button>

      {typeof document !== 'undefined' ? createPortal(dropdown, document.body) : null}
    </>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Search, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { FollowUserSummary } from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_EASE } from './MotionPrimitives';

interface FollowListModalProps {
  open: boolean;
  onClose: () => void;
  initialTab: 'followers' | 'following';
  profileUsername: string;
  followers: FollowUserSummary[];
  following: FollowUserSummary[];
  currentUserId?: string | null;
  myFollowingIds: Set<string>;
  onToggleFollow: (target: FollowUserSummary) => Promise<void>;
  onSelectUser: (uid: string) => void;
  forceLight?: boolean;
}

export const FollowListModal: React.FC<FollowListModalProps> = ({
  open,
  onClose,
  initialTab,
  profileUsername,
  followers,
  following,
  currentUserId,
  myFollowingIds,
  onToggleFollow,
  onSelectUser,
  forceLight = false,
}) => {
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setSearchQuery('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const list = activeTab === 'followers' ? followers : following;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return list;
    return list.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
    );
  }, [list, searchQuery]);

  const handleFollowClick = async (e: React.MouseEvent, target: FollowUserSummary) => {
    e.stopPropagation();
    setBusyUid(target.uid);
    try {
      await onToggleFollow(target);
    } finally {
      setBusyUid(null);
    }
  };

  const followModal = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="focusx-follow-list-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: FLOW_EASE }}
          onClick={onClose}
          data-lenis-prevent
          className={`fixed inset-0 z-[91] flex items-center justify-center p-3 sm:p-4 backdrop-blur-[10px] overflow-y-auto overscroll-contain ${
            forceLight ? 'bg-black/35' : 'bg-black/45 dark:bg-black/65'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={`${profileUsername} ${activeTab}`}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.24, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl overflow-hidden flex flex-col max-h-[76dvh] ${
              forceLight
                ? 'bg-white border border-black/[0.08] shadow-[0_28px_70px_-20px_rgba(20,18,24,0.28)] text-[#141218]'
                : 'fx-card text-[#1F1A1E] dark:text-[#F5EFF3]'
            }`}
          >
            {/* Header */}
            <div
              className={`px-5 pt-4 pb-3 flex items-center justify-between border-b ${
                forceLight
                  ? 'border-[#EFEAF2]'
                  : 'border-[#DED6E3]/80 dark:border-white/[0.07]'
              }`}
            >
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold truncate">
                  {profileUsername ? `@${profileUsername.replace(/^@/, '')}` : 'Connections'}
                </h3>
                <p
                  className={`text-[11px] ${
                    forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                  }`}
                >
                  FocusX Study Network
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close list"
                className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                  forceLight
                    ? 'bg-[#F5F2F7] hover:bg-[#EAE3EE] text-[#141218]'
                    : 'fx-neu-raised text-[#574146] dark:text-[#C4B7C1]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div
              className={`grid grid-cols-2 border-b ${
                forceLight
                  ? 'border-[#EFEAF2]'
                  : 'border-[#DED6E3]/80 dark:border-white/[0.07]'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('followers')}
                className={`py-3 text-xs font-semibold transition-colors relative cursor-pointer whitespace-nowrap ${
                  activeTab === 'followers'
                    ? forceLight
                      ? 'text-[#141218]'
                      : 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                    : forceLight
                      ? 'text-[#7C7286] hover:text-[#141218]'
                      : 'text-[#8A7177] dark:text-[#9D8F99]'
                }`}
              >
                <span className="tabular-nums">{followers.length}</span> Followers
                {activeTab === 'followers' && (
                  <span className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full bg-[#006948] dark:bg-[#58CD9B]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('following')}
                className={`py-3 text-xs font-semibold transition-colors relative cursor-pointer whitespace-nowrap ${
                  activeTab === 'following'
                    ? forceLight
                      ? 'text-[#141218]'
                      : 'text-[#1F1A1E] dark:text-[#F5EFF3]'
                    : forceLight
                      ? 'text-[#7C7286] hover:text-[#141218]'
                      : 'text-[#8A7177] dark:text-[#9D8F99]'
                }`}
              >
                <span className="tabular-nums">{following.length}</span> Following
                {activeTab === 'following' && (
                  <span className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full bg-[#006948] dark:bg-[#58CD9B]" />
                )}
              </button>
            </div>

            {/* Search Input */}
            <div className="px-4 pt-3.5 pb-2">
              <div className="relative">
                <Search
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                    forceLight ? 'text-[#7C7286]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                  }`}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${activeTab}...`}
                  className={`w-full pl-9 pr-3.5 py-2 rounded-xl text-xs outline-none ${
                    forceLight
                      ? 'bg-[#FAF8FB] border border-black/[0.08] text-[#141218] placeholder:text-[#968CA0] focus:border-[#006948]'
                      : 'fx-neu-inset text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] dark:placeholder:text-[#7D7182] focus:ring-2 focus:ring-[#006948]/30 dark:focus:ring-[#58CD9B]/30'
                  }`}
                />
              </div>
            </div>

            {/* User List */}
            <div className="flex-1 overflow-y-auto px-4 pb-4 pt-1 space-y-2 min-h-[220px]">
              {filteredList.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center gap-2">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                      forceLight ? 'bg-[#F5F2F7] text-[#7C7286]' : 'fx-neu-inset text-[#8A7177]'
                    }`}
                  >
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-semibold">
                    {searchQuery.trim()
                      ? 'No matching users found'
                      : activeTab === 'followers'
                        ? 'No followers yet'
                        : 'Not following anyone yet'}
                  </div>
                  <p
                    className={`text-[11px] max-w-[240px] ${
                      forceLight ? 'text-[#7C7286]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                    }`}
                  >
                    {searchQuery.trim()
                      ? 'Try searching a different @username.'
                      : 'Search FocusX users by @username to connect and follow their study journey.'}
                  </p>
                </div>
              ) : (
                filteredList.map((person) => {
                  const isSelf = Boolean(currentUserId && person.uid === currentUserId);
                  const isFollowingPerson = myFollowingIds.has(person.uid);
                  const isBusy = busyUid === person.uid;

                  return (
                    <div
                      key={person.uid}
                      onClick={() => {
                        onClose();
                        onSelectUser(person.uid);
                      }}
                      className={`flex items-center justify-between gap-3 p-2.5 rounded-2xl cursor-pointer transition-colors ${
                        forceLight
                          ? 'hover:bg-[#FAF8FB]'
                          : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`rounded-full p-0.5 shrink-0 ${
                            forceLight ? 'border border-black/[0.08]' : 'fx-neu-raised'
                          }`}
                        >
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
                          <div className="text-xs font-bold truncate">
                            {person.username ? `@${person.username}` : person.displayName}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                            }`}
                          >
                            {person.displayName}
                          </div>
                        </div>
                      </div>

                      {!isSelf && currentUserId && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleFollowClick(e, person)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                            isFollowingPerson
                              ? forceLight
                                ? 'bg-[#F5F2F7] hover:bg-[#EAE3EE] text-[#141218]'
                                : 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                              : 'bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116]'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isFollowingPerson ? (
                            <UserCheck className="w-3 h-3" />
                          ) : (
                            <UserPlus className="w-3 h-3" />
                          )}
                          {isFollowingPerson ? 'Following' : 'Follow'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(followModal, document.body);
};

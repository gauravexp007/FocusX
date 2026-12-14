import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  File,
  FileText,
  Globe,
  Link2,
  Loader2,
  Lock,
  LogIn,
  MessageCircle,
  PenTool,
  Send,
  ShieldBan,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { StudyNote, UserPreferences } from '../types';
import { INITIAL_PREFERENCES } from '../data/initialData';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { buildShareableNoteUrl } from '../utils/noteSharing';
import {
  fetchApprovedPrivateUploadContent,
  fetchSingleAccessRequest,
  fetchSocialGraphForUser,
  followUserAccount,
  formatFileSize,
  formatNotificationTimestamp,
  NoteAccessRequest,
  PublicUploadItem,
  requestPrivateNoteAccess,
  unfollowUserAccount,
  updateUploadDownloadPermission,
} from '../utils/socialService';
import { loadDocumentBlobFromDatabase } from '../utils/documentBlobStore';
import { DMPartner } from '../utils/dmService';
import { ScholarAvatar } from './BookCoverArt';
import { NoteContentPreview } from './NoteContentPreview';
import { NotePaperReaderModal } from './NotePaperReaderModal';
import { FLOW_EASE } from './MotionPrimitives';

interface UploadDetailModalProps {
  item: PublicUploadItem | null;
  onClose: () => void;
  currentUserId?: string | null;
  currentUserPrefs?: UserPreferences;
  isSaved?: boolean;
  onRequireAuth?: () => void;
  onNotify?: (msg: string) => void;
  onViewUploaderProfile: (uid: string) => void;
  onMessageUploader?: (partner: DMPartner) => void;
  onSaveToMyNotes?: (item: PublicUploadItem) => void;
  onUpdateUpload?: (updated: PublicUploadItem) => void;
  onDeleteUpload?: (uploadId: string) => Promise<void>;
  knownApproved?: boolean;
  forceLight?: boolean;
}

const KIND_LABELS: Record<PublicUploadItem['kind'], string> = {
  note: 'Study Note',
  document: 'Document',
  file: 'Uploaded File',
  handwriting: 'Handwriting Sheet',
};

function safeDownloadHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const UploadDetailModal: React.FC<UploadDetailModalProps> = ({
  item,
  onClose,
  currentUserId,
  currentUserPrefs,
  isSaved = false,
  onRequireAuth,
  onNotify,
  onViewUploaderProfile,
  onMessageUploader,
  onSaveToMyNotes,
  onUpdateUpload,
  onDeleteUpload,
  knownApproved = false,
  forceLight = false,
}) => {
  const { user: authUser } = useFirebaseAuth();
  const [copiedContent, setCopiedContent] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [savedLocal, setSavedLocal] = useState(isSaved);
  const [deleting, setDeleting] = useState(false);
  const [allowDownloadState, setAllowDownloadState] = useState(true);
  const [updatingDownloadPerm, setUpdatingDownloadPerm] = useState(false);
  const [isFollowingOwner, setIsFollowingOwner] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [paperReaderOpen, setPaperReaderOpen] = useState(false);

  // Private approval-only unlock state
  const [loadingPrivate, setLoadingPrivate] = useState(false);
  const [unlockedContent, setUnlockedContent] = useState<string>('');
  const [unlockedDownloadURL, setUnlockedDownloadURL] = useState<string>('');
  const [unlockedFileName, setUnlockedFileName] = useState<string>('');
  const [isUnlocked, setIsUnlocked] = useState(false);

  const [accessRequest, setAccessRequest] = useState<NoteAccessRequest | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isOwner = Boolean(item && currentUserId && item.ownerId === currentUserId);
  const isPrivate = Boolean(item && (item.visibility === 'private' || item.requiresCode));
  const isApprovedAccess = isOwner || knownApproved || accessRequest?.status === 'approved' || isUnlocked;
  const canDownload = isOwner || allowDownloadState;

  useEffect(() => {
    setSavedLocal(isSaved);
  }, [isSaved, item?.id]);

  // Check whether current user is following the uploader
  useEffect(() => {
    if (!item || !currentUserId || item.ownerId === currentUserId) {
      setIsFollowingOwner(false);
      return;
    }
    let cancelled = false;
    fetchSocialGraphForUser(currentUserId)
      .then((graph) => {
        if (!cancelled) {
          setIsFollowingOwner(graph.following.some((u) => u.uid === item.ownerId));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item, currentUserId]);

  const handleToggleFollowOwner = async () => {
    if (!item) return;
    if (!authUser) {
      onRequireAuth?.();
      return;
    }
    if (authUser.uid === item.ownerId) return;
    setFollowBusy(true);
    try {
      if (isFollowingOwner) {
        const ok = await unfollowUserAccount(authUser, item.ownerId);
        if (ok) {
          setIsFollowingOwner(false);
          onNotify?.(`Unfollowed @${item.ownerUsername || item.ownerName}.`);
        }
      } else {
        const ok = await followUserAccount(authUser, currentUserPrefs || INITIAL_PREFERENCES, {
          uid: item.ownerId,
          username: item.ownerUsername,
          displayName: item.ownerName,
          photoURL: item.ownerPhoto,
        });
        if (ok) {
          setIsFollowingOwner(true);
          onNotify?.(
            `Following @${item.ownerUsername || item.ownerName} — find their notes anytime in Notes > Following.`
          );
        }
      }
    } finally {
      setFollowBusy(false);
    }
  };

  // Reset & hydrate private state when opened item changes
  useEffect(() => {
    if (!item) return;
    setCopiedContent(false);
    setCopiedShareLink(false);
    setAllowDownloadState(item.allowDownload !== false);
    setUnlockedContent('');
    setUnlockedDownloadURL('');
    setUnlockedFileName('');
    setIsUnlocked(knownApproved || !isPrivate || isOwner);
    setAccessRequest(null);
    setRequestMessage('');
    setStatusNotice(null);
    setPaperReaderOpen(false);

    if (!isPrivate) {
      setIsUnlocked(true);
      setLoadingPrivate(false);
      return;
    }

    if (!authUser) {
      setLoadingPrivate(false);
      return;
    }

    let active = true;
    setLoadingPrivate(!knownApproved && !isOwner);

    (async () => {
      try {
        if (isOwner) {
          const payload = await fetchApprovedPrivateUploadContent(authUser, item);
          if (!active) return;
          setUnlockedContent(payload.content || item.content || '');
          setUnlockedDownloadURL(payload.downloadURL || item.downloadURL || '');
          setUnlockedFileName(payload.fileName || item.fileName || '');
          setIsUnlocked(true);
          return;
        }

        // Non-owner: check existing request status; if approved (or knownApproved), unlock permanently!
        const existingReq = await fetchSingleAccessRequest(item.id, authUser.uid);
        if (!active) return;
        setAccessRequest(existingReq);

        if (existingReq?.status === 'approved' || knownApproved) {
          setIsUnlocked(true);
          const payload = await fetchApprovedPrivateUploadContent(authUser, item);
          if (!active) return;
          setUnlockedContent(payload.content || item.content || '');
          setUnlockedDownloadURL(payload.downloadURL || item.downloadURL || '');
          setUnlockedFileName(payload.fileName || item.fileName || '');
          setIsUnlocked(true);
        }
      } finally {
        if (active) setLoadingPrivate(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authUser, isOwner, isPrivate, item, knownApproved]);

  const effectiveContent = useMemo(() => {
    if (!item) return '';
    if (!isPrivate) return item.content;
    return isUnlocked ? unlockedContent : '';
  }, [isPrivate, isUnlocked, item, unlockedContent]);

  const viewerFileUrl = useMemo(() => {
    if (!item) return null;
    const raw = isPrivate ? (isUnlocked ? unlockedDownloadURL : '') : item.downloadURL;
    return safeDownloadHref(raw);
  }, [isPrivate, isUnlocked, item, unlockedDownloadURL]);

  const effectiveDownloadUrl = useMemo(() => {
    if (!canDownload) return null;
    return viewerFileUrl;
  }, [canDownload, viewerFileUrl]);

  const effectiveFileName = useMemo(() => {
    if (!item) return '';
    return (isPrivate ? unlockedFileName : '') || item.fileName;
  }, [isPrivate, item, unlockedFileName]);

  const handleToggleDownloadPermission = async () => {
    if (!item || !authUser || !isOwner || updatingDownloadPerm) return;
    const nextVal = !allowDownloadState;
    setUpdatingDownloadPerm(true);
    try {
      const ok = await updateUploadDownloadPermission(authUser, item.id, nextVal);
      if (ok) {
        setAllowDownloadState(nextVal);
        onUpdateUpload?.({ ...item, allowDownload: nextVal });
        onNotify?.(
          nextVal
            ? 'Downloads enabled — other users can now download this note.'
            : 'Downloads disabled — other users can view this note online only.'
        );
      } else {
        onNotify?.('Could not update download permission right now.');
      }
    } finally {
      setUpdatingDownloadPerm(false);
    }
  };

  const handleRequestPermission = async () => {
    if (!item) return;
    if (!authUser) {
      onRequireAuth?.();
      return;
    }
    setRequestBusy(true);
    setStatusNotice(null);
    try {
      const created = await requestPrivateNoteAccess(
        authUser,
        currentUserPrefs || INITIAL_PREFERENCES,
        item,
        requestMessage
      );
      if (created) {
        setAccessRequest(created);
        setRequestMessage('');
        setStatusNotice(
          `Permission request sent to @${item.ownerUsername || item.ownerName}. Once they approve, you can open this note immediately.`
        );
        onNotify?.(`Access request sent to @${item.ownerUsername || item.ownerName}.`);
      } else {
        setStatusNotice('Could not send permission request. Please try again.');
      }
    } finally {
      setRequestBusy(false);
    }
  };

  const [downloadingBlob, setDownloadingBlob] = useState(false);

  const handleDownloadOriginalFile = async () => {
    if (!item || !canDownload) return;
    if (effectiveDownloadUrl) {
      const link = document.createElement('a');
      link.href = effectiveDownloadUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.download = effectiveFileName || item.title || 'document';
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }
    setDownloadingBlob(true);
    try {
      const blobRec = await loadDocumentBlobFromDatabase(item.id);
      if (!blobRec) {
        onNotify?.('Could not locate the uploaded file in the database.');
        return;
      }
      const fileBlob = new Blob([blobRec.buffer], {
        type: blobRec.mimeType || item.mimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(fileBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = blobRec.fileName || effectiveFileName || `${item.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.(`Downloaded "${a.download}".`);
    } finally {
      setDownloadingBlob(false);
    }
  };

  const handleDownloadText = () => {
    if (!item || !effectiveContent || !canDownload) return;
    const blob = new Blob([`${item.title}\nBy @${item.ownerUsername || item.ownerName}\n\n${effectiveContent}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyContent = async () => {
    if (!effectiveContent || !canDownload) return;
    try {
      await navigator.clipboard.writeText(effectiveContent);
      setCopiedContent(true);
      window.setTimeout(() => setCopiedContent(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleCopyShareLink = async () => {
    if (!item || isPrivate) return;
    const shareNote: StudyNote = {
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      field: 'STEM',
      format: 'Lecture Synthesis',
      pages: item.pages,
      author: item.ownerName,
      institution: item.ownerUsername ? `@${item.ownerUsername}` : 'FocusX Community',
      rating: 5,
      ratingCount: 1,
      downloads: 1,
      upvotes: 1,
      updatedAt: 'Shared',
      previewVariant: 'chem',
      content: effectiveContent,
      visibility: 'public',
      allowDownload: allowDownloadState,
    };
    const url = buildShareableNoteUrl(shareNote);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      onNotify?.('Public share link copied to clipboard.');
      window.setTimeout(() => setCopiedShareLink(false), 1800);
    } catch {
      onNotify?.('Could not copy share link.');
    }
  };

  const handleSave = () => {
    if (!item || !onSaveToMyNotes || (isPrivate && !isUnlocked)) return;
    onSaveToMyNotes({
      ...item,
      content: effectiveContent,
      downloadURL: canDownload ? effectiveDownloadUrl || '' : '',
      fileName: effectiveFileName,
      allowDownload: allowDownloadState,
    });
    setSavedLocal((prev) => !prev);
  };

  const handleDelete = async () => {
    if (!item || !onDeleteUpload) return;
    setDeleting(true);
    try {
      await onDeleteUpload(item.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const KindIcon =
    item?.kind === 'handwriting'
      ? PenTool
      : item?.kind === 'document'
        ? BookOpen
        : item?.kind === 'file'
          ? File
          : FileText;

  const surfaceClass = forceLight
    ? 'bg-white text-[#141218] border border-black/[0.08] shadow-[0_28px_80px_rgba(20,18,24,0.22)]'
    : 'bg-[#FAF7FB] dark:bg-[#191522] text-[#1F1A1E] dark:text-[#F5EFF3] border border-[#E6DCE4] dark:border-white/[0.08] shadow-[0_28px_80px_rgba(20,14,24,0.34)]';

  const mutedText = forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]';
  const subText = forceLight ? 'text-[#51495B]' : 'text-[#574146] dark:text-[#C4B7C1]';

  const modalMarkup = (
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          data-lenis-prevent
          className="fixed inset-0 z-[92] flex items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-sm overflow-y-auto overscroll-contain"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl max-h-[82dvh] rounded-2xl overflow-hidden flex flex-col ${surfaceClass}`}
          >
            {/* Header */}
            <div
              className={`px-4 sm:px-5 py-3.5 border-b ${
                forceLight ? 'border-black/[0.07]' : 'border-[#E6DCE4] dark:border-white/[0.07]'
              } flex items-start justify-between gap-3`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Go back"
                  className={`mt-0.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    forceLight
                      ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                      : 'bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.1] dark:hover:bg-white/[0.12]'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#006948] dark:text-[#58CD9B]">
                    <KindIcon className="w-3.5 h-3.5" />
                    {KIND_LABELS[item.kind]}
                  </span>
                  <span className={mutedText}>·</span>
                  <span className={mutedText}>{item.subject}</span>
                  <span className={mutedText}>·</span>
                  {isPrivate ? (
                    <span className="inline-flex items-center gap-1 text-[#A3265B] dark:text-[#FFB1C6]">
                      {isUnlocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {isUnlocked ? 'Private (Approved)' : 'Private · Approval Required'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#006948] dark:text-[#58CD9B]">
                      <Globe className="w-3 h-3" />
                      Public
                    </span>
                  )}
                  {!allowDownloadState && (
                    <>
                      <span className={mutedText}>·</span>
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                        <ShieldBan className="w-3 h-3" />
                        View Only
                      </span>
                    </>
                  )}
                  {item.sizeBytes > 0 && (
                    <>
                      <span className={mutedText}>·</span>
                      <span className={`${mutedText} tabular-nums`}>
                        {formatFileSize(item.sizeBytes)}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold mt-1 leading-snug">
                  {item.title}
                </h2>
                {item.subtitle && (
                  <p className={`text-xs mt-1 leading-relaxed ${subText}`}>{item.subtitle}</p>
                )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close upload details"
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  forceLight
                    ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                    : 'bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.1] dark:hover:bg-white/[0.12]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Uploader Strip */}
            <div
              className={`px-6 py-3 border-b ${
                forceLight
                  ? 'border-black/[0.06] bg-[#FAF8FC]'
                  : 'border-[#E6DCE4] dark:border-white/[0.06] bg-[#F4EFF7]/70 dark:bg-white/[0.02]'
              } flex flex-wrap items-center justify-between gap-3`}
            >
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewUploaderProfile(item.ownerId);
                }}
                className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
              >
                {item.ownerPhoto ? (
                  <img
                    src={item.ownerPhoto}
                    alt={item.ownerName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <ScholarAvatar name={item.ownerName} size="sm" tone="emerald" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors">
                    @{item.ownerUsername || 'focusx_scholar'}
                  </div>
                  <div className={`text-[11px] truncate ${mutedText}`}>
                    Uploaded by {item.ownerName}
                  </div>
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {!isOwner && (
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={() => void handleToggleFollowOwner()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 ${
                      isFollowingOwner
                        ? forceLight
                          ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                          : 'bg-white/80 dark:bg-white/[0.08] border border-[#E6DCE4] dark:border-white/[0.1] text-[#1F1A1E] dark:text-[#F5EFF3]'
                        : 'bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116]'
                    }`}
                  >
                    {followBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isFollowingOwner ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    {isFollowingOwner ? 'Following' : 'Follow'}
                  </button>
                )}

                {!isOwner && onMessageUploader && (
                  <button
                    type="button"
                    onClick={() =>
                      onMessageUploader({
                        uid: item.ownerId,
                        username: item.ownerUsername,
                        displayName: item.ownerName,
                        photoURL: item.ownerPhoto,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      forceLight
                        ? 'bg-white border border-black/[0.08] hover:bg-[#F3EEF6] text-[#141218]'
                        : 'bg-white/80 dark:bg-white/[0.06] border border-[#E6DCE4] dark:border-white/[0.08] hover:border-[#006948]/40'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                    Message
                  </button>
                )}

                {!isPrivate && (
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      forceLight
                        ? 'bg-white border border-black/[0.08] hover:bg-[#F3EEF6] text-[#141218]'
                        : 'bg-white/80 dark:bg-white/[0.06] border border-[#E6DCE4] dark:border-white/[0.08] hover:border-[#006948]/40'
                    }`}
                  >
                    {copiedShareLink ? (
                      <Check className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                    )}
                    {copiedShareLink ? 'Link Copied' : 'Share Link'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewUploaderProfile(item.ownerId);
                  }}
                  className="text-xs font-semibold text-[#006948] dark:text-[#58CD9B] hover:underline cursor-pointer whitespace-nowrap"
                >
                  View Profile →
                </button>
              </div>
            </div>

            {/* Owner Download Permission Control Bar */}
            {isOwner && (
              <div
                className={`px-6 py-2.5 border-b ${
                  forceLight
                    ? 'border-black/[0.06] bg-[#F7F3FA]'
                    : 'border-[#E6DCE4] dark:border-white/[0.06] bg-[#F6F1F8]/90 dark:bg-[#221A2E]/85'
                } flex flex-wrap items-center justify-between gap-2`}
              >
                <div className="flex items-center gap-2 text-xs">
                  {allowDownloadState ? (
                    <ShieldCheck className="w-4 h-4 text-[#006948] dark:text-[#58CD9B] shrink-0" />
                  ) : (
                    <ShieldBan className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <span className="font-semibold">
                    {allowDownloadState
                      ? 'Other users can download this note/file'
                      : 'Downloads disabled for other users (View Only)'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={updatingDownloadPerm}
                  onClick={() => void handleToggleDownloadPermission()}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                    allowDownloadState
                      ? 'bg-[#006948]/12 text-[#006948] dark:bg-[#58CD9B]/18 dark:text-[#58CD9B] hover:bg-[#006948]/20'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                  }`}
                >
                  {updatingDownloadPerm && <Loader2 className="w-3 h-3 animate-spin" />}
                  {allowDownloadState ? 'Disable Downloads' : 'Allow Downloads'}
                </button>
              </div>
            )}

            {/* Non-owner View-Only Banner when downloads are disabled */}
            {!isOwner && !allowDownloadState && isUnlocked && (
              <div
                className={`px-6 py-2.5 border-b ${
                  forceLight
                    ? 'border-amber-200/80 bg-amber-50/90 text-amber-900'
                    : 'border-amber-500/20 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                } flex items-center gap-2 text-xs font-medium`}
              >
                <ShieldBan className="w-4 h-4 shrink-0" />
                <span>
                  View Only — The owner has disabled downloading for this file. You can read it here.
                </span>
              </div>
            )}

            {/* Body Preview / Approval Gate */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {loadingPrivate ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#006948] dark:text-[#58CD9B]" />
                  Checking permission...
                </div>
              ) : isPrivate && !isApprovedAccess ? (
                <div className="space-y-4">
                  {/* Locked Approval-Only Banner */}
                  <div
                    className={`rounded-2xl p-5 border ${
                      forceLight
                        ? 'bg-[#FCF7FA] border-[#EED9E5]'
                        : 'bg-[#FFF5FA]/70 dark:bg-[#271C2D] border-[#ECCEE0] dark:border-white/[0.08]'
                    } space-y-3`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#A3265B]/12 dark:bg-[#FFB1C6]/15 text-[#A3265B] dark:text-[#FFB1C6] flex items-center justify-center shrink-0">
                        <Lock className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold">
                          This note is private
                        </h3>
                        <p className={`text-xs mt-0.5 leading-relaxed ${subText}`}>
                          Ask{' '}
                          <span className="font-semibold">
                            @{item.ownerUsername || item.ownerName}
                          </span>{' '}
                          for access. Once they approve your request, this note opens automatically—no access code needed.
                        </p>
                      </div>
                    </div>

                    {statusNotice && (
                      <div className="flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[#006948]/10 text-[#006948] dark:bg-[#58CD9B]/15 dark:text-[#6EE7B7]">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{statusNotice}</span>
                      </div>
                    )}

                    {/* Request Permission Panel */}
                    <div
                      className={`rounded-2xl p-4 space-y-2.5 ${
                        forceLight
                          ? 'bg-white border border-black/[0.06]'
                          : 'bg-white/80 dark:bg-[#1E1929] border border-[#E6DCE4] dark:border-white/[0.06]'
                      }`}
                    >
                      {!authUser ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className={`text-xs ${subText}`}>
                            Sign in to request access from @{item.ownerUsername || item.ownerName}.
                          </span>
                          <button
                            type="button"
                            onClick={() => onRequireAuth?.()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#141218] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Sign In to Request
                          </button>
                        </div>
                      ) : accessRequest?.status === 'pending' ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                            <Clock className="w-4 h-4" />
                            Access request pending owner approval
                          </span>
                          <span className={`text-[11px] tabular-nums ${mutedText}`}>
                            Requested {formatNotificationTimestamp(accessRequest.createdAtMs)}
                          </span>
                        </div>
                      ) : (
                        <>
                          {accessRequest?.status === 'declined' && (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#93000A] dark:text-[#FCA5A5]">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Your previous request was declined. You can send a new request below.
                            </div>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              maxLength={180}
                              value={requestMessage}
                              onChange={(e) => setRequestMessage(e.target.value)}
                              placeholder="Optional note to owner (e.g., studying for midterm)"
                              className={`flex-1 px-3 py-2 rounded-xl text-xs outline-none ${
                                forceLight
                                  ? 'bg-[#F6F2F8] border border-black/[0.07] text-[#141218]'
                                  : 'bg-[#F5F0F7] dark:bg-[#171320] border border-[#E6DCE4] dark:border-white/[0.08] text-[#1F1A1E] dark:text-[#F5EFF3]'
                              }`}
                            />
                            <button
                              type="button"
                              disabled={requestBusy}
                              onClick={() => void handleRequestPermission()}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer transition-colors disabled:opacity-60 shrink-0"
                            >
                              {requestBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              {requestBusy ? 'Sending...' : 'Request Access'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {effectiveFileName && (
                    <div className="space-y-3">
                      <div
                        onClick={() => setPaperReaderOpen(true)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPaperReaderOpen(true);
                          }
                        }}
                        className="rounded-2xl overflow-hidden border border-[#E6DCE4] dark:border-white/[0.08] cursor-pointer group hover:border-[#006948]/55 transition-colors"
                      >
                        <NoteContentPreview
                          title={item.title}
                          subtitle={item.subtitle}
                          content={effectiveContent}
                          fileName={effectiveFileName}
                          downloadURL={viewerFileUrl || undefined}
                          previewThumb={item.previewThumb}
                          blobUploadId={item.hasBlob || effectiveFileName ? item.id : undefined}
                          pages={item.pages}
                          format={KIND_LABELS[item.kind]}
                          visibility="public"
                          heightClass="h-52"
                        />
                      </div>

                      <div
                        className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 ${
                          forceLight
                            ? 'bg-[#F6F3F9] border border-black/[0.06]'
                            : 'bg-white/80 dark:bg-white/[0.04] border border-[#E6DCE4] dark:border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#006948]/12 dark:bg-[#58CD9B]/15 text-[#006948] dark:text-[#58CD9B] flex items-center justify-center shrink-0">
                            <File className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{effectiveFileName}</div>
                            <div className={`text-xs ${mutedText}`}>
                              {item.mimeType || 'Study file'}
                              {item.sizeBytes > 0 ? ` · ${formatFileSize(item.sizeBytes)}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPaperReaderOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] transition-colors cursor-pointer shrink-0"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            Open Document
                          </button>

                          {canDownload ? (
                            (effectiveDownloadUrl || item.hasBlob || effectiveFileName) && (
                              <button
                                type="button"
                                disabled={downloadingBlob}
                                onClick={() => void handleDownloadOriginalFile()}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                                  forceLight
                                    ? 'bg-white border border-black/[0.09] hover:bg-[#F3EEF6] text-[#141218]'
                                    : 'bg-white/80 dark:bg-white/[0.08] border border-[#E6DCE4] dark:border-white/[0.1] text-[#1F1A1E] dark:text-[#F5EFF3]'
                                }`}
                              >
                                {downloadingBlob ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                Download File
                              </button>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 shrink-0">
                              <ShieldBan className="w-3.5 h-3.5" />
                              View Only
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {effectiveContent ? (
                    <div className="space-y-2.5">
                      {!effectiveFileName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-medium ${mutedText}`}>
                            Click anywhere on the note below to read full pages
                          </span>
                          <button
                            type="button"
                            onClick={() => setPaperReaderOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            Open Note
                          </button>
                        </div>
                      )}
                      <div
                        onClick={() => setPaperReaderOpen(true)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPaperReaderOpen(true);
                          }
                        }}
                        className={`rounded-2xl p-5 whitespace-pre-wrap text-sm leading-relaxed font-sans cursor-pointer hover:border-[#006948]/45 transition-colors ${
                          !canDownload ? 'select-none' : ''
                        } ${
                          forceLight
                            ? 'bg-[#FAF8FC] border border-black/[0.06] text-[#231F29]'
                            : 'bg-white/85 dark:bg-[#221D2D] border border-[#E6DCE4] dark:border-white/[0.06] text-[#2B2228] dark:text-[#ECE5EC]'
                        }`}
                      >
                        {effectiveContent}
                      </div>
                    </div>
                  ) : (
                    !effectiveFileName && (
                      <div className={`py-8 text-center text-xs ${mutedText}`}>
                        No text preview attached for this upload.
                      </div>
                    )
                  )}
                </>
              )}
            </div>

            {/* Footer Actions */}
            <div
              className={`px-6 py-3.5 border-t ${
                forceLight
                  ? 'border-black/[0.07] bg-[#FAF8FC]'
                  : 'border-[#E6DCE4] dark:border-white/[0.07] bg-[#F4EFF7]/60 dark:bg-white/[0.02]'
              } flex flex-wrap items-center justify-between gap-2.5`}
            >
              <div className="flex flex-wrap items-center gap-2">
                {isUnlocked && onSaveToMyNotes && (
                  <button
                    type="button"
                    onClick={handleSave}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      savedLocal
                        ? 'bg-[#006948]/14 text-[#006948] dark:bg-[#58CD9B]/20 dark:text-[#58CD9B]'
                        : forceLight
                          ? 'bg-white border border-black/[0.09] hover:bg-[#F3EEF6] text-[#141218]'
                          : 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                    }`}
                  >
                    {savedLocal ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    )}
                    {savedLocal ? 'Saved in Saved Notes' : 'Save Note'}
                  </button>
                )}

                {isUnlocked && effectiveContent && canDownload && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyContent()}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        forceLight
                          ? 'bg-white border border-black/[0.09] hover:bg-[#F3EEF6] text-[#141218]'
                          : 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                      }`}
                    >
                      {copiedContent ? (
                        <Check className="w-3.5 h-3.5 text-[#006948]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedContent ? 'Copied' : 'Copy Text'}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadText}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download .md
                    </button>
                  </>
                )}
              </div>

              {isOwner && onDeleteUpload && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#93000A] dark:text-[#FCA5A5] hover:bg-rose-500/10 cursor-pointer transition-colors disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Remove Upload
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Full-Screen On-Platform Document & Note Reader */}
      <NotePaperReaderModal
        document={
          item && paperReaderOpen && isUnlocked
            ? {
                id: item.id,
                blobUploadId: item.hasBlob || effectiveFileName ? item.id : undefined,
                title: item.title,
                subtitle: item.subtitle,
                authorName: item.ownerName,
                authorUsername: item.ownerUsername,
                subject: item.subject,
                format: KIND_LABELS[item.kind],
                pagesHint: item.pages,
                content: effectiveContent,
                fileName: effectiveFileName,
                mimeType: item.mimeType,
                sizeBytes: item.sizeBytes,
                downloadURL: viewerFileUrl || undefined,
                previewThumb: item.previewThumb,
                visibility: isPrivate ? 'private' : 'public',
                allowDownload: allowDownloadState,
                isOwner,
              }
            : null
        }
        onClose={() => setPaperReaderOpen(false)}
        isSaved={savedLocal}
        onToggleSave={onSaveToMyNotes ? handleSave : undefined}
        onShareLink={!isPrivate ? () => void handleCopyShareLink() : undefined}
        onDownload={
          canDownload
            ? effectiveFileName || item?.hasBlob || effectiveDownloadUrl
              ? () => void handleDownloadOriginalFile()
              : effectiveContent
                ? handleDownloadText
                : undefined
            : undefined
        }
        onToggleDownloadPermission={isOwner ? () => void handleToggleDownloadPermission() : undefined}
        onViewAuthor={
          item
            ? () => {
                onClose();
                onViewUploaderProfile(item.ownerId);
              }
            : undefined
        }
        onNotify={onNotify}
      />
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalMarkup, document.body);
};

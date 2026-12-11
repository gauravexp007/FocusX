import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookmarkPlus,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  File,
  FileText,
  PenTool,
  Trash2,
  X,
} from 'lucide-react';
import { formatFileSize, PublicUploadItem } from '../utils/socialService';
import { ScholarAvatar } from './BookCoverArt';
import { FLOW_EASE } from './MotionPrimitives';

interface UploadDetailModalProps {
  item: PublicUploadItem | null;
  onClose: () => void;
  currentUserId?: string | null;
  onViewUploaderProfile: (uid: string) => void;
  onSaveToMyNotes?: (item: PublicUploadItem) => void;
  onDeleteUpload?: (uploadId: string) => Promise<void>;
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
  onViewUploaderProfile,
  onSaveToMyNotes,
  onDeleteUpload,
  forceLight = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [savedCopy, setSavedCopy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setCopied(false);
    setSavedCopy(false);
    setDeleting(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  const handleCopyContent = () => {
    if (!item?.content) return;
    navigator.clipboard?.writeText(item.content).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  const handleDownloadText = () => {
    if (!item) return;
    const safeName = (item.fileName || `${item.title.replace(/[^a-z0-9]+/gi, '_')}.txt`).slice(0, 80);
    const body = item.content || `${item.title}\n${item.subtitle}`;
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.click();
    URL.revokeObjectURL(url);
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

  const isOwner = Boolean(item && currentUserId && item.ownerId === currentUserId);
  const validFileUrl = item ? safeDownloadHref(item.downloadURL) : null;
  const KindIcon =
    item?.kind === 'document'
      ? BookOpen
      : item?.kind === 'handwriting'
        ? PenTool
        : item?.kind === 'file'
          ? File
          : FileText;

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          key="focusx-upload-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: FLOW_EASE }}
          onClick={onClose}
          className={`fixed inset-0 z-[70] flex items-center justify-center p-4 backdrop-blur-[10px] ${
            forceLight ? 'bg-black/35' : 'bg-black/50 dark:bg-black/70'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={item.title}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.26, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-2xl max-h-[86vh] rounded-3xl overflow-hidden flex flex-col ${
              forceLight
                ? 'bg-white border border-black/[0.08] shadow-[0_28px_80px_-20px_rgba(20,18,24,0.3)] text-[#141218]'
                : 'fx-card text-[#1F1A1E] dark:text-[#F5EFF3]'
            }`}
          >
            {/* Header */}
            <div
              className={`px-6 py-5 border-b flex items-start justify-between gap-4 ${
                forceLight
                  ? 'border-[#EFEAF2]'
                  : 'border-[#DED6E3]/80 dark:border-white/[0.07]'
              }`}
            >
              <div className="min-w-0 space-y-1.5">
                <div
                  className={`flex flex-wrap items-center gap-2 text-xs ${
                    forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 font-semibold text-[#006948] dark:text-[#58CD9B]">
                    <KindIcon className="w-3.5 h-3.5" />
                    {KIND_LABELS[item.kind]}
                  </span>
                  {item.subject && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.subject}</span>
                    </>
                  )}
                  {item.pages > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.pages} pages</span>
                    </>
                  )}
                  {item.sizeBytes > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatFileSize(item.sizeBytes)}</span>
                    </>
                  )}
                </div>

                <h3 className="font-display text-lg sm:text-xl font-bold leading-snug">
                  {item.title}
                </h3>

                {item.subtitle && (
                  <p
                    className={`text-xs sm:text-sm ${
                      forceLight ? 'text-[#5C5366]' : 'text-[#574146] dark:text-[#B5A8B2]'
                    }`}
                  >
                    {item.subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close document viewer"
                className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                  forceLight
                    ? 'bg-[#F5F2F7] hover:bg-[#EAE3EE] text-[#141218]'
                    : 'fx-neu-raised text-[#574146] dark:text-[#C4B7C1]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Clickable Uploader Attribution Row */}
            <div
              className={`px-6 py-3 border-b flex items-center justify-between gap-3 ${
                forceLight
                  ? 'bg-[#FAF8FB] border-[#EFEAF2]'
                  : 'bg-black/[0.015] dark:bg-white/[0.02] border-[#DED6E3]/80 dark:border-white/[0.06]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewUploaderProfile(item.ownerId);
                }}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer group text-left"
              >
                <div
                  className={`rounded-full p-0.5 shrink-0 ${
                    forceLight ? 'border border-black/[0.08]' : 'fx-neu-raised'
                  }`}
                >
                  {item.ownerPhoto ? (
                    <img
                      src={item.ownerPhoto}
                      alt={item.ownerName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center">
                      <ScholarAvatar name={item.ownerName} size="sm" tone="rose" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate group-hover:text-[#006948] dark:group-hover:text-[#58CD9B] transition-colors">
                    Uploaded by{' '}
                    <span className="font-bold text-[#006948] dark:text-[#58CD9B]">
                      @{item.ownerUsername || item.ownerName.toLowerCase().replace(/\s+/g, '_')}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                    }`}
                  >
                    {item.ownerName} · View Profile &amp; Uploads
                  </div>
                </div>
              </button>

              {item.fileName && (
                <span
                  className={`text-[11px] font-mono truncate max-w-[180px] hidden sm:inline ${
                    forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                  }`}
                >
                  {item.fileName}
                </span>
              )}
            </div>

            {/* Content / Document Body */}
            <div className="flex-1 overflow-y-auto p-6">
              {item.content ? (
                <div
                  className={`rounded-2xl p-5 text-sm leading-relaxed whitespace-pre-wrap font-sans ${
                    forceLight
                      ? 'bg-[#FAF8FB] border border-black/[0.06] text-[#1F1A1E]'
                      : 'fx-neu-inset text-[#1F1A1E] dark:text-[#EFE8EE]'
                  }`}
                >
                  {item.content}
                </div>
              ) : (
                <div
                  className={`rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3 ${
                    forceLight ? 'bg-[#FAF8FB] border border-black/[0.06]' : 'fx-neu-inset'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                      forceLight ? 'bg-white border border-black/[0.07]' : 'fx-neu-raised'
                    }`}
                  >
                    <KindIcon className="w-6 h-6 text-[#006948] dark:text-[#58CD9B]" />
                  </div>
                  <div className="text-sm font-bold">{item.fileName || item.title}</div>
                  <p
                    className={`text-xs max-w-sm ${
                      forceLight ? 'text-[#6E6678]' : 'text-[#8A7177] dark:text-[#9D8F99]'
                    }`}
                  >
                    {validFileUrl
                      ? 'This uploaded document is ready to open or download.'
                      : 'Metadata recorded for this upload. Open the uploader profile to view related study notes.'}
                  </p>
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div
              className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-2.5 ${
                forceLight
                  ? 'border-[#EFEAF2] bg-white'
                  : 'border-[#DED6E3]/80 dark:border-white/[0.07]'
              }`}
            >
              <div className="flex items-center gap-2">
                {isOwner && onDeleteUpload && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                      forceLight
                        ? 'bg-[#FFF1F2] text-[#9F1239] hover:bg-[#FFE4E6]'
                        : 'fx-neu-raised text-[#93000A] dark:text-[#FCA5A5]'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deleting ? 'Removing...' : 'Remove Upload'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {item.content && (
                  <button
                    type="button"
                    onClick={handleCopyContent}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      forceLight
                        ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                        : 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#006948]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Text'}
                  </button>
                )}

                {!isOwner && onSaveToMyNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToMyNotes(item);
                      setSavedCopy(true);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      forceLight
                        ? 'bg-[#F4F1F7] hover:bg-[#EAE3EE] text-[#141218]'
                        : 'fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3]'
                    }`}
                  >
                    {savedCopy ? (
                      <Check className="w-3.5 h-3.5 text-[#006948]" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                    )}
                    {savedCopy ? 'Saved to Notes' : 'Save to My Notes'}
                  </button>
                )}

                {validFileUrl ? (
                  <a
                    href={validFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] whitespace-nowrap transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open / Download File
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleDownloadText}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] hover:bg-[#00553A] text-white dark:bg-[#58CD9B] dark:hover:bg-[#6EE7B7] dark:text-[#072116] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Note
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

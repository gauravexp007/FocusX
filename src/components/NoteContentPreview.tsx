import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Lock } from 'lucide-react';
import { StudyNote } from '../types';
import { loadDocumentBlobFromDatabase } from '../utils/documentBlobStore';

const previewThumbCache = new Map<string, string | null>();

function extractFileExt(fileName?: string, subtitle?: string): string {
  const source = (fileName || subtitle || '').trim();
  const match = source.match(/\.([a-z0-9]{2,5})(?:\s|$|\))/i);
  return match ? match[1].toUpperCase() : '';
}

function isMetadataOnlyBody(content?: string): boolean {
  if (!content) return true;
  const trimmed = content.trim();
  if (!trimmed) return true;
  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (
    lines.length <= 3 &&
    lines.every(
      (l) =>
        /^Uploaded by\s+/i.test(l) ||
        /^File:\s+/i.test(l) ||
        /^Download:\s+/i.test(l)
    )
  ) {
    return true;
  }
  return false;
}

function extractCleanSnippetLines(content: string): string[] {
  return content
    .split('\n')
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/^\s*[-*•]\s+/, '• ')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim()
    )
    .filter(Boolean)
    .slice(0, 6);
}

interface NoteContentPreviewProps {
  title: string;
  subtitle?: string;
  content?: string;
  fileName?: string;
  downloadURL?: string;
  previewThumb?: string;
  blobUploadId?: string;
  pages?: number;
  format?: string;
  visibility?: StudyNote['visibility'];
  isLocked?: boolean;
  heightClass?: string;
}

/**
 * Renders an authentic miniature preview of the note's real content, stored Page-1 thumbnail,
 * or database-backed PDF/image preview instead of unrelated placeholder diagrams.
 */
export const NoteContentPreview: React.FC<NoteContentPreviewProps> = ({
  title,
  subtitle,
  content,
  fileName,
  downloadURL,
  previewThumb,
  blobUploadId,
  pages,
  format,
  visibility,
  isLocked = false,
  heightClass = 'h-28',
}) => {
  const cacheKey = blobUploadId ? `blob:${blobUploadId}` : downloadURL || '';
  const [renderedThumb, setRenderedThumb] = useState<string | null>(() => {
    if (previewThumb) return previewThumb;
    if (cacheKey && previewThumbCache.has(cacheKey)) {
      return previewThumbCache.get(cacheKey) || null;
    }
    return null;
  });

  const detectedExt = extractFileExt(fileName, subtitle);
  const isPdf =
    detectedExt === 'PDF' || Boolean(downloadURL && /\.pdf(\?|$)/i.test(downloadURL));
  const isImage =
    ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF'].includes(detectedExt) ||
    Boolean(downloadURL && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(downloadURL));

  useEffect(() => {
    if (previewThumb) {
      setRenderedThumb(previewThumb);
      return;
    }
    if (isLocked || visibility === 'private') {
      setRenderedThumb(null);
      return;
    }
    if (!cacheKey || (!isPdf && !isImage)) return;
    if (previewThumbCache.has(cacheKey)) {
      setRenderedThumb(previewThumbCache.get(cacheKey) || null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        let buffer: ArrayBuffer | null = null;
        let mimeType = '';

        if (blobUploadId) {
          const blob = await loadDocumentBlobFromDatabase(blobUploadId);
          if (blob) {
            buffer = blob.buffer;
            mimeType = blob.mimeType;
          }
        }

        if (!buffer && downloadURL) {
          const res = await fetch(downloadURL);
          if (res.ok) {
            buffer = await res.arrayBuffer();
          }
        }

        if (!buffer || cancelled) {
          if (!cancelled) previewThumbCache.set(cacheKey, null);
          return;
        }

        if (isImage || mimeType.startsWith('image/')) {
          const objBlob = new Blob([buffer], { type: mimeType || 'image/jpeg' });
          const reader = new FileReader();
          const dataUrl = await new Promise<string>((resolve) => {
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(objBlob);
          });
          if (!cancelled) {
            previewThumbCache.set(cacheKey, dataUrl || null);
            setRenderedThumb(dataUrl || null);
          }
          return;
        }

        const { openPdfDocumentFromBuffer, renderPdfPageToDataUrl } = await import(
          '../utils/bookStorage'
        );
        const pdfDoc = await openPdfDocumentFromBuffer(buffer);
        const dataUrl = await renderPdfPageToDataUrl(pdfDoc, 1, 0.8);
        void (pdfDoc as unknown as { destroy?: () => Promise<void> | void }).destroy?.();
        if (!cancelled) {
          previewThumbCache.set(cacheKey, dataUrl || null);
          setRenderedThumb(dataUrl || null);
        }
      } catch {
        if (!cancelled) {
          previewThumbCache.set(cacheKey, null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [blobUploadId, cacheKey, downloadURL, isImage, isLocked, isPdf, previewThumb, visibility]);

  const effectiveThumb = !isLocked && visibility !== 'private' ? previewThumb || renderedThumb : null;
  const hasRealText = !isLocked && visibility !== 'private' && !isMetadataOnlyBody(content);
  const snippetLines = useMemo(
    () => (hasRealText && content ? extractCleanSnippetLines(content) : []),
    [content, hasRealText]
  );

  const displayFileName = useMemo(() => {
    if (fileName && fileName.trim()) return fileName.trim();
    if (subtitle && /Uploaded (?:file|document|note)\s*·\s*/i.test(subtitle)) {
      return subtitle.replace(/^Uploaded (?:file|document|note)\s*·\s*/i, '').trim();
    }
    return '';
  }, [fileName, subtitle]);

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-[#F6F1EC] dark:bg-[#1A1622] border-b border-[#EAE0E5] dark:border-[#312B3A] p-2 flex items-center justify-center select-none`}
      aria-label={`Preview of ${title}`}
    >
      {/* Stacked miniature sheets */}
      <div className="relative w-full h-full max-w-[240px] mx-auto">
        <div
          aria-hidden="true"
          className="absolute inset-x-1.5 top-1 bottom-0 rounded-md bg-[#EDE6DF] dark:bg-[#251F30] border border-[#E0D6CE] dark:border-[#362E43] translate-y-0.5 rotate-[0.8deg]"
        />

        <div className="relative w-full h-full rounded-md bg-[#FFFEFC] dark:bg-[#231E2C] border border-[#E5DDD6] dark:border-[#383045] shadow-[0_6px_16px_-10px_rgba(24,18,30,0.28)] overflow-hidden flex flex-col">
          {/* Dog-ear fold on top-right */}
          <div
            aria-hidden="true"
            className="absolute top-0 right-0 w-3 h-3 pointer-events-none z-20 opacity-85"
            style={{
              background:
                'linear-gradient(225deg, rgba(236,229,222,1) 46%, rgba(196,186,178,0.75) 50%, rgba(255,255,255,0.9) 54%)',
            }}
          />

          {isLocked || visibility === 'private' ? (
            <div className="flex-1 flex flex-col items-center justify-center px-3 text-center gap-1">
              <div className="w-6 h-6 rounded-md bg-[#A3265B]/10 dark:bg-[#FFB1C6]/15 text-[#A3265B] dark:text-[#FFB1C6] flex items-center justify-center">
                <Lock className="w-3.5 h-3.5" />
              </div>
              <p className="text-[10px] font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] line-clamp-1">
                {title}
              </p>
              <p className="text-[9px] text-[#8A7177] dark:text-[#9D8F99]">
                Private · Approval required
              </p>
            </div>
          ) : effectiveThumb ? (
            <div className="relative flex-1 w-full h-full bg-white overflow-hidden">
              <img
                src={effectiveThumb}
                alt={`Preview of ${title}`}
                className="w-full h-full object-cover object-top"
              />
              {(pages && pages > 1) || detectedExt ? (
                <div className="absolute bottom-1 right-1.5 px-1 py-0.5 rounded bg-[#1F1A1E]/75 text-white text-[8.5px] font-mono tabular-nums">
                  {pages && pages > 1 ? `1/${pages}p` : detectedExt || 'DOC'}
                </div>
              ) : null}
            </div>
          ) : isImage && downloadURL ? (
            <div className="relative flex-1 w-full h-full bg-white dark:bg-[#1B1723] overflow-hidden">
              <img
                src={downloadURL}
                alt={title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            </div>
          ) : hasRealText && snippetLines.length > 0 ? (
            <div className="relative flex-1 px-2.5 py-2 flex flex-col overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-30 dark:opacity-12 pointer-events-none"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent 0px, transparent 13px, rgba(148,163,184,0.35) 14px)',
                }}
              />
              <div className="relative z-10 flex items-center justify-between gap-1.5 pb-0.5 mb-0.5 border-b border-[#EFE7EC] dark:border-white/[0.07]">
                <span className="text-[9px] font-bold text-[#1F1A1E] dark:text-[#F5EFF3] truncate pr-2">
                  {title}
                </span>
                <span className="text-[8.5px] font-mono text-[#8A7177] dark:text-[#9D8F99] shrink-0 tabular-nums">
                  {pages ? `${pages}p` : 'Note'}
                </span>
              </div>
              <div className="relative z-10 space-y-0.5 overflow-hidden">
                {snippetLines.slice(0, 4).map((line, i) => (
                  <p
                    key={i}
                    className={
                      i === 0
                        ? 'text-[9px] font-semibold text-[#2B222A] dark:text-[#ECE5EC] leading-[14px] line-clamp-1'
                        : 'text-[8.5px] text-[#5B4D55] dark:text-[#B9ACB6] leading-[14px] line-clamp-1'
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-[#FFFEFC] dark:from-[#231E2C] to-transparent pointer-events-none"
              />
            </div>
          ) : (
            /* Clean document sheet preview */
            <div className="relative flex-1 px-3 py-2 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-1.5 pr-2">
                <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold tracking-wider text-[#006948] dark:text-[#6EE7B7]">
                  <FileText className="w-3 h-3 shrink-0" />
                  {detectedExt || 'DOC'}
                </span>
                <span className="text-[8.5px] font-mono text-[#8A7177] dark:text-[#9D8F99] tabular-nums">
                  {pages ? `${pages}p` : format || 'File'}
                </span>
              </div>

              <div className="my-auto py-0.5">
                <p className="font-display text-[11px] font-bold text-[#1F1A1E] dark:text-[#F5EFF3] line-clamp-2 leading-snug">
                  {title}
                </p>
                {displayFileName && (
                  <p className="text-[9px] font-mono text-[#7C6A72] dark:text-[#A598A3] mt-0.5 truncate">
                    {displayFileName}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-[9px] text-[#8A7177] dark:text-[#9D8F99] pt-1 border-t border-[#EFE7EC] dark:border-white/[0.07]">
                <span className="truncate">{format || 'Document'}</span>
                <span className="font-mono tabular-nums shrink-0">
                  {pages && pages > 0 ? `${pages}p` : detectedExt || 'File'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

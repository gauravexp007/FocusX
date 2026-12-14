import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Lock,
  PenTool,
  ShieldBan,
  ShieldCheck,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { playPageFlipSound } from '../utils/pageFlipSound';
import {
  loadDocumentBlobFromDatabase,
  StoredDocumentBlob,
} from '../utils/documentBlobStore';
import { FLOW_EASE } from './MotionPrimitives';

export interface PaperReaderDocument {
  id: string;
  blobUploadId?: string;
  title: string;
  subtitle?: string;
  authorName: string;
  authorUsername?: string;
  institution?: string;
  subject?: string;
  format?: string;
  pagesHint?: number;
  content?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  downloadURL?: string;
  previewThumb?: string;
  visibility?: 'public' | 'private';
  allowDownload?: boolean;
  isOwner?: boolean;
}

type PaperThemeId = 'warm' | 'crisp' | 'sepia' | 'midnight';

interface TextPageData {
  kind: 'text';
  pageNumber: number;
  isTitlePage?: boolean;
  lines: string[];
}

interface PdfPageData {
  kind: 'pdf';
  pageNumber: number;
}

interface ImagePageData {
  kind: 'image';
  pageNumber: number;
  src: string;
}

interface EmbedPdfPageData {
  kind: 'embed-pdf';
  pageNumber: number;
  src: string;
}

type ReaderPage = TextPageData | PdfPageData | ImagePageData | EmbedPdfPageData;

interface FlipAnimState {
  direction: 'next' | 'prev';
  fromSpread: number;
  toSpread: number;
  progress: 'start' | 'end';
}

interface NotePaperReaderModalProps {
  document: PaperReaderDocument | null;
  onClose: () => void;
  isSaved?: boolean;
  onToggleSave?: () => void;
  onShareLink?: () => void;
  onDownload?: () => void;
  onSendToHandwriting?: () => void;
  onToggleDownloadPermission?: () => void;
  onViewAuthor?: () => void;
  onNotify?: (msg: string) => void;
}

const PAPER_THEMES: Record<
  PaperThemeId,
  {
    label: string;
    pageBg: string;
    pageText: string;
    mutedText: string;
    ruleLine: string;
    border: string;
    swatch: string;
  }
> = {
  warm: {
    label: 'Warm Paper',
    pageBg: '#FCF9F2',
    pageText: '#231D1A',
    mutedText: '#7D6F66',
    ruleLine: 'rgba(139, 115, 95, 0.14)',
    border: '#E5DCCD',
    swatch: '#FCF9F2',
  },
  crisp: {
    label: 'Crisp White',
    pageBg: '#FFFFFF',
    pageText: '#1A1822',
    mutedText: '#6F6878',
    ruleLine: 'rgba(148, 163, 184, 0.16)',
    border: '#E5E1EC',
    swatch: '#FFFFFF',
  },
  sepia: {
    label: 'Sepia',
    pageBg: '#F4EBD7',
    pageText: '#2F2418',
    mutedText: '#7A654C',
    ruleLine: 'rgba(138, 108, 72, 0.16)',
    border: '#DFD0B4',
    swatch: '#F4EBD7',
  },
  midnight: {
    label: 'Midnight',
    pageBg: '#1E1A28',
    pageText: '#EFEAF4',
    mutedText: '#A295B0',
    ruleLine: 'rgba(255, 255, 255, 0.06)',
    border: '#342D45',
    swatch: '#1E1A28',
  },
};

function safeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function isPdfDocument(doc: PaperReaderDocument): boolean {
  const mime = (doc.mimeType || '').toLowerCase();
  const fname = (doc.fileName || '').toLowerCase();
  const sub = (doc.subtitle || '').toLowerCase();
  const url = (doc.downloadURL || '').toLowerCase();
  return (
    mime.includes('pdf') ||
    fname.endsWith('.pdf') ||
    /\.pdf(\s|$)/i.test(sub) ||
    /\.pdf(\?|$)/i.test(url)
  );
}

function isImageDocument(doc: PaperReaderDocument): boolean {
  const mime = (doc.mimeType || '').toLowerCase();
  const fname = (doc.fileName || '').toLowerCase();
  const url = (doc.downloadURL || '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(fname) ||
    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)
  );
}

function paginateTextContent(rawContent: string, title: string, subtitle?: string): TextPageData[] {
  const cleaned = rawContent.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return [
      {
        kind: 'text',
        pageNumber: 1,
        isTitlePage: true,
        lines: subtitle ? [subtitle] : [`No written text content is attached to "${title}".`],
      },
    ];
  }

  const rawLines = cleaned.split('\n');
  const pages: TextPageData[] = [];
  let currentLines: string[] = [];
  let charBudget = 0;

  // Conservative per-page budgets so every page fits cleanly in one view without internal scrolling
  const MAX_CHARS_FIRST = 480;
  const MAX_CHARS_BODY = 640;
  const MAX_LINES_FIRST = 10;
  const MAX_LINES_BODY = 13;

  const pushPage = () => {
    if (currentLines.length === 0) return;
    pages.push({
      kind: 'text',
      pageNumber: pages.length + 1,
      isTitlePage: pages.length === 0,
      lines: currentLines,
    });
    currentLines = [];
    charBudget = 0;
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const isHeading = /^#{1,3}\s+/.test(line.trim());
    const maxChars = pages.length === 0 ? MAX_CHARS_FIRST : MAX_CHARS_BODY;
    const maxLines = pages.length === 0 ? MAX_LINES_FIRST : MAX_LINES_BODY;

    // Avoid starting a heading at the very bottom of a page
    if (isHeading && currentLines.length >= maxLines - 2 && currentLines.length > 2) {
      pushPage();
    }

    // Wrap long paragraphs so they paginate naturally across sheets without overflowing a single view
    if (line.length > 220) {
      const words = line.split(/\s+/);
      let chunk = '';
      for (const word of words) {
        const nextChunk = chunk ? `${chunk} ${word}` : word;
        const limit = pages.length === 0 ? MAX_CHARS_FIRST : MAX_CHARS_BODY;
        const estimatedChunkLines = Math.max(1, Math.ceil(nextChunk.length / 54));
        const curMaxLines = pages.length === 0 ? MAX_LINES_FIRST : MAX_LINES_BODY;
        if (
          (charBudget + nextChunk.length > limit ||
            currentLines.length + estimatedChunkLines > curMaxLines) &&
          (currentLines.length > 0 || chunk.length > 0)
        ) {
          if (chunk) {
            currentLines.push(chunk);
            chunk = word;
          }
          pushPage();
        } else {
          chunk = nextChunk;
        }
      }
      if (chunk) {
        currentLines.push(chunk);
        charBudget += chunk.length + 28;
      }
      continue;
    }

    const visualRows = Math.max(1, Math.ceil(line.length / 54));
    const lineWeight = Math.max(36, line.length + 26);
    if (
      currentLines.length > 0 &&
      (charBudget + lineWeight > maxChars || currentLines.length + visualRows > maxLines)
    ) {
      pushPage();
    }

    currentLines.push(line);
    charBudget += lineWeight;
  }

  pushPage();
  return pages.length > 0
    ? pages
    : [{ kind: 'text', pageNumber: 1, isTitlePage: true, lines: [cleaned] }];
}

function renderInlineFormatting(text: string): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.1] font-mono text-[0.88em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const NotePaperReaderModal: React.FC<NotePaperReaderModalProps> = ({
  document: doc,
  onClose,
  isSaved = false,
  onToggleSave,
  onShareLink,
  onDownload,
  onSendToHandwriting,
  onToggleDownloadPermission,
  onViewAuthor,
  onNotify,
}) => {
  const [paperTheme, setPaperTheme] = useState<PaperThemeId>('warm');
  const [muted, setMuted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'spread' | 'single'>('single');
  const [isDesktopSpread, setIsDesktopSpread] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 880 : true
  );

  // Viewport fit-to-screen & Zoom state (1.0 = exact fit to screen without scrolling)
  const [zoom, setZoom] = useState<number>(1);
  const [docAspect, setDocAspect] = useState<number>(0.74);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1200,
    height: typeof window !== 'undefined' ? Math.max(420, window.innerHeight - 130) : 680,
  }));

  const clampZoom = useCallback(
    (next: number) => Math.max(0.5, Math.min(2.5, Math.round(next * 100) / 100)),
    []
  );
  const handleZoomIn = useCallback(() => setZoom((z) => clampZoom(z + 0.25)), [clampZoom]);
  const handleZoomOut = useCallback(() => setZoom((z) => clampZoom(z - 0.25)), [clampZoom]);
  const handleZoomFit = useCallback(() => {
    setZoom(1);
    if (stageScrollRef.current) {
      stageScrollRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  }, []);

  // PDF & Database Blob engine state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfNumPages, setPdfNumPages] = useState<number>(0);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFailedCors, setPdfFailedCors] = useState(false);
  const [pdfPageImages, setPdfPageImages] = useState<Record<number, string>>({});
  const [blobImageUrl, setBlobImageUrl] = useState<string | null>(null);
  const [blobTextContent, setBlobTextContent] = useState<string>('');
  const [loadedBlobRecord, setLoadedBlobRecord] = useState<StoredDocumentBlob | null>(null);
  const renderingPagesRef = useRef<Set<number>>(new Set());

  // Spread index (0-based; desktop 2-page spread advances by 2, single-page mode by 1)
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [flipAnim, setFlipAnim] = useState<FlipAnimState | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const canDownload = Boolean(doc && (doc.isOwner || doc.allowDownload !== false));
  const safeUrl = useMemo(() => safeHttpUrl(doc?.downloadURL), [doc?.downloadURL]);
  const isPdfDoc = Boolean(doc && isPdfDocument(doc));
  const isImgDoc = Boolean(doc && isImageDocument(doc));
  const isPdf = Boolean(isPdfDoc && (pdfDoc || safeUrl));
  const isImg = Boolean(isImgDoc && (blobImageUrl || safeUrl));

  useEffect(() => {
    const onResize = () => setIsDesktopSpread(window.innerWidth >= 880);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Measure the available stage box so documents always open fitted to the screen
  useEffect(() => {
    if (!doc) return;
    const el = stageScrollRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [doc]);

  // Load real document binary from Firebase Firestore (/uploadBlobs/{id}) first,
  // falling back to downloadURL when present.
  useEffect(() => {
    setSpreadIndex(0);
    setFlipAnim(null);
    setZoom(1);
    setDocAspect(0.74);
    setPdfPageImages({});
    setPdfNumPages(0);
    setPdfFailedCors(false);
    setBlobImageUrl(null);
    setBlobTextContent('');
    setLoadedBlobRecord(null);
    renderingPagesRef.current.clear();

    if (!doc) {
      setPdfDoc(null);
      setPdfLoading(false);
      return;
    }

    const effectiveBlobId = doc.blobUploadId || (doc.fileName ? doc.id : undefined);
    const shouldFetchBinary = Boolean(effectiveBlobId || (safeUrl && (isPdfDoc || isImgDoc)));

    if (!shouldFetchBinary) {
      setPdfDoc(null);
      setPdfLoading(false);
      return;
    }

    let cancelled = false;
    let loadedProxy: PDFDocumentProxy | null = null;
    let createdObjectUrl: string | null = null;
    setPdfLoading(true);

    (async () => {
      try {
        let buffer: ArrayBuffer | null = null;
        let detectedMime = (doc.mimeType || '').toLowerCase();
        let blobRecord: StoredDocumentBlob | null = null;

        if (effectiveBlobId) {
          blobRecord = await loadDocumentBlobFromDatabase(effectiveBlobId);
          if (cancelled) return;
          if (blobRecord && blobRecord.buffer.byteLength > 0) {
            buffer = blobRecord.buffer;
            detectedMime = (blobRecord.mimeType || detectedMime).toLowerCase();
            setLoadedBlobRecord(blobRecord);
          }
        }

        if (!buffer && safeUrl && isPdfDoc) {
          try {
            const res = await fetch(safeUrl);
            if (!res.ok) throw new Error('HTTP error');
            buffer = await res.arrayBuffer();
          } catch {
            if (!cancelled) {
              setPdfDoc(null);
              setPdfFailedCors(true);
            }
            return;
          }
        }

        if (cancelled) return;

        if (!buffer) {
          setPdfDoc(null);
          return;
        }

        const treatAsPdf =
          isPdfDoc ||
          detectedMime.includes('pdf') ||
          Boolean(blobRecord?.fileName.toLowerCase().endsWith('.pdf'));
        const treatAsImg =
          isImgDoc ||
          detectedMime.startsWith('image/') ||
          Boolean(blobRecord && /\.(png|jpe?g|webp|gif)$/i.test(blobRecord.fileName));
        const treatAsText =
          detectedMime.startsWith('text/') ||
          Boolean(blobRecord && /\.(md|markdown|txt|csv|json)$/i.test(blobRecord.fileName));

        if (treatAsPdf) {
          const { openPdfDocumentFromBuffer } = await import('../utils/bookStorage');
          const proxy = await openPdfDocumentFromBuffer(buffer);
          if (cancelled) {
            void (proxy as unknown as { destroy?: () => Promise<void> | void }).destroy?.();
            return;
          }
          loadedProxy = proxy;
          setPdfDoc(proxy);
          setPdfNumPages(proxy.numPages);
          try {
            const firstPage = await proxy.getPage(1);
            const vp = firstPage.getViewport({ scale: 1 });
            if (!cancelled && vp.width > 0 && vp.height > 0) {
              setDocAspect(Math.max(0.55, Math.min(1.6, vp.width / vp.height)));
            }
          } catch {
            // keep default aspect
          }
        } else if (treatAsImg) {
          const imgBlob = new Blob([buffer], { type: detectedMime || 'image/png' });
          createdObjectUrl = URL.createObjectURL(imgBlob);
          if (!cancelled) setBlobImageUrl(createdObjectUrl);
        } else if (treatAsText) {
          const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
          if (!cancelled && decoded.trim()) {
            setBlobTextContent(decoded);
          }
        }
      } catch {
        if (!cancelled) {
          setPdfDoc(null);
          if (safeUrl && isPdfDoc) setPdfFailedCors(true);
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadedProxy) {
        void (loadedProxy as unknown as { destroy?: () => Promise<void> | void }).destroy?.();
      }
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [doc, isImgDoc, isPdfDoc, safeUrl]);

  // Build unified array of reader pages
  const pages = useMemo<ReaderPage[]>(() => {
    if (!doc) return [];
    if (pdfDoc && pdfNumPages > 0) {
      return Array.from({ length: pdfNumPages }, (_, idx) => ({
        kind: 'pdf' as const,
        pageNumber: idx + 1,
      }));
    }
    if (blobImageUrl) {
      return [{ kind: 'image', pageNumber: 1, src: blobImageUrl }];
    }
    if (isPdfDoc && pdfFailedCors && safeUrl) {
      const hasBody = Boolean(doc.content && doc.content.trim().length > 80);
      if (hasBody) {
        return [
          { kind: 'embed-pdf', pageNumber: 1, src: safeUrl },
          ...paginateTextContent(doc.content || '', doc.title, doc.subtitle).map((p, idx) => ({
            ...p,
            pageNumber: idx + 2,
          })),
        ];
      }
      return [{ kind: 'embed-pdf', pageNumber: 1, src: safeUrl }];
    }
    if (isImgDoc && safeUrl) {
      return [{ kind: 'image', pageNumber: 1, src: safeUrl }];
    }
    if ((isPdfDoc || isImgDoc) && doc.previewThumb && !doc.content?.trim()) {
      return [{ kind: 'image', pageNumber: 1, src: doc.previewThumb }];
    }
    const textSource =
      blobTextContent && blobTextContent.length > (doc.content?.length || 0)
        ? blobTextContent
        : doc.content || '';
    return paginateTextContent(textSource, doc.title, doc.subtitle);
  }, [
    blobImageUrl,
    blobTextContent,
    doc,
    isImgDoc,
    isPdfDoc,
    pdfDoc,
    pdfFailedCors,
    pdfNumPages,
    safeUrl,
  ]);

  const pagesPerSpread =
    isDesktopSpread && layoutMode === 'spread' && pages.length >= 2 ? 2 : 1;
  const totalSpreads = Math.max(1, Math.ceil(pages.length / pagesPerSpread));

  // Exact fit-to-screen geometry (so default zoom=1 fits completely in one view with zero scrolling)
  const fittedBox = useMemo(() => {
    const horizontalPad = isDesktopSpread && totalSpreads > 1 ? 124 : 28;
    const verticalPad = 24;
    const availW = Math.max(240, stageSize.width - horizontalPad);
    const availH = Math.max(280, stageSize.height - verticalPad);
    const spreadAspect = Math.max(0.45, docAspect * pagesPerSpread);
    const fitH = Math.min(availH, availW / spreadAspect);
    const fitW = fitH * spreadAspect;
    const width = Math.max(220, Math.round(fitW * zoom));
    const height = Math.max(260, Math.round(fitH * zoom));
    const singlePageW = Math.max(180, width / pagesPerSpread);
    return { width, height, singlePageW };
  }, [docAspect, isDesktopSpread, pagesPerSpread, stageSize.height, stageSize.width, totalSpreads, zoom]);

  // Clamp spread index when resizing between desktop & mobile
  useEffect(() => {
    setSpreadIndex((prev) => Math.max(0, Math.min(totalSpreads - 1, prev)));
  }, [totalSpreads]);

  // Render active + neighbor PDF pages lazily at crisp high DPI so zooming in stays sharp
  useEffect(() => {
    if (!pdfDoc || pdfNumPages === 0) return;
    const basePage = spreadIndex * pagesPerSpread + 1;
    const toRender = [basePage, basePage + 1, basePage + 2, basePage + 3, basePage - 1].filter(
      (n) => n >= 1 && n <= pdfNumPages
    );

    let cancelled = false;
    (async () => {
      const { renderPdfPageToDataUrl } = await import('../utils/bookStorage');
      for (const pageNum of toRender) {
        if (cancelled) break;
        if (pdfPageImages[pageNum] || renderingPagesRef.current.has(pageNum)) continue;
        renderingPagesRef.current.add(pageNum);
        try {
          const url = await renderPdfPageToDataUrl(pdfDoc, pageNum, 2.2);
          if (!cancelled && url) {
            setPdfPageImages((prev) => ({ ...prev, [pageNum]: url }));
          }
        } catch {
          // ignore individual page render error
        } finally {
          renderingPagesRef.current.delete(pageNum);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pagesPerSpread, pdfDoc, pdfNumPages, pdfPageImages, spreadIndex]);

  const startFlip = useCallback(
    (direction: 'next' | 'prev') => {
      if (flipAnim) return;
      const targetSpread = direction === 'next' ? spreadIndex + 1 : spreadIndex - 1;
      if (targetSpread < 0 || targetSpread >= totalSpreads) return;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      playPageFlipSound(muted, 'turn');

      if (reduced) {
        setSpreadIndex(targetSpread);
        return;
      }

      setFlipAnim({
        direction,
        fromSpread: spreadIndex,
        toSpread: targetSpread,
        progress: 'start',
      });

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setFlipAnim((cur) => (cur ? { ...cur, progress: 'end' } : null));
        });
      });

      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
      flipTimerRef.current = window.setTimeout(() => {
        setSpreadIndex(targetSpread);
        setFlipAnim(null);
      }, 540);
    },
    [flipAnim, muted, spreadIndex, totalSpreads]
  );

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  // Keyboard navigation (Escape, ArrowLeft, ArrowRight, +, -, 0 for zoom)
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        startFlip('next');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        startFlip('prev');
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleZoomFit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, handleZoomFit, handleZoomIn, handleZoomOut, onClose, startFlip]);

  const theme = PAPER_THEMES[paperTheme];

  const getSpreadPages = useCallback(
    (sIdx: number): { left: ReaderPage | null; right: ReaderPage | null } => {
      if (pagesPerSpread === 1) {
        return { left: null, right: pages[sIdx] || null };
      }
      const leftIdx = sIdx * 2;
      return {
        left: pages[leftIdx] || null,
        right: pages[leftIdx + 1] || null,
      };
    },
    [pages, pagesPerSpread]
  );

  // Determine what sits on each layer during a 3D leaf turn
  const activeSpread = getSpreadPages(spreadIndex);
  const nextSpread = flipAnim ? getSpreadPages(flipAnim.toSpread) : null;

  const staticLeftPage =
    flipAnim?.direction === 'prev' && nextSpread ? nextSpread.left : activeSpread.left;
  const staticRightPage =
    flipAnim?.direction === 'next' && nextSpread ? nextSpread.right : activeSpread.right;

  const turningFrontPage =
    flipAnim?.direction === 'next'
      ? activeSpread.right
      : flipAnim?.direction === 'prev'
        ? activeSpread.left
        : null;
  const turningBackPage =
    flipAnim?.direction === 'next' && nextSpread
      ? nextSpread.left
      : flipAnim?.direction === 'prev' && nextSpread
        ? nextSpread.right
        : null;

  const currentRangeLabel = useMemo(() => {
    if (pages.length === 0) return 'Page 1';
    if (pagesPerSpread === 1) {
      return `Page ${spreadIndex + 1} of ${pages.length}`;
    }
    const start = spreadIndex * 2 + 1;
    const end = Math.min(pages.length, start + 1);
    return start === end
      ? `Page ${start} of ${pages.length}`
      : `Pages ${start}–${end} of ${pages.length}`;
  }, [pages.length, pagesPerSpread, spreadIndex]);

  const handleCopyText = async () => {
    const textToCopy = blobTextContent || doc?.content || '';
    if (!textToCopy || !canDownload) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      onNotify?.('Copied note text to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadOriginal = () => {
    if (!canDownload || !doc) return;
    if (loadedBlobRecord && loadedBlobRecord.buffer.byteLength > 0) {
      const fileBlob = new Blob([loadedBlobRecord.buffer], {
        type: loadedBlobRecord.mimeType || 'application/octet-stream',
      });
      const url = URL.createObjectURL(fileBlob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = loadedBlobRecord.fileName || doc.fileName || `${doc.title}.pdf`;
      window.document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.(`Downloaded "${a.download}".`);
      return;
    }
    onDownload?.();
  };

  const hasDownloadAction = Boolean(
    canDownload && (loadedBlobRecord || onDownload)
  );

  const renderPageSurface = (page: ReaderPage | null, side: 'left' | 'right' | 'single') => {
    if (!page) {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-6 text-center select-none"
          style={{ backgroundColor: theme.pageBg, color: theme.mutedText }}
        >
          <BookOpen className="w-6 h-6 opacity-35 mb-2" />
          <p className="text-xs font-medium opacity-70">End of notes</p>
        </div>
      );
    }

    if (page.kind === 'pdf') {
      const imgSrc = pdfPageImages[page.pageNumber];
      return (
        <div
          className={`relative w-full h-full flex flex-col overflow-hidden ${
            !canDownload ? 'select-none' : ''
          }`}
          style={{ backgroundColor: '#FFFFFF' }}
        >
          {imgSrc ? (
            <div className="flex-1 w-full h-full flex items-center justify-center p-2 sm:p-3 overflow-hidden bg-white">
              <img
                src={imgSrc}
                alt={`${doc?.title || 'Document'} page ${page.pageNumber}`}
                draggable={false}
                className="max-w-full max-h-full object-contain shadow-[0_2px_10px_rgba(0,0,0,0.06)]"
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-[#6F6878]">
              <Loader2 className="w-5 h-5 animate-spin text-[#006948]" />
              <span>Rendering page {page.pageNumber}...</span>
            </div>
          )}
          <div className="px-4 py-1.5 border-t border-black/[0.06] flex items-center justify-between text-[10px] font-mono text-[#7C7286] tabular-nums shrink-0 bg-[#FAF9FB]">
            <span className="truncate max-w-[70%]">{doc?.fileName || doc?.title}</span>
            <span>{page.pageNumber}</span>
          </div>
        </div>
      );
    }

    if (page.kind === 'embed-pdf') {
      const iframeSrc = canDownload ? page.src : `${page.src}#toolbar=0&navpanes=0`;
      return (
        <div className="relative w-full h-full flex flex-col bg-white overflow-hidden">
          <iframe
            src={iframeSrc}
            title={doc?.title || 'Document viewer'}
            className="w-full flex-1 border-0"
          />
          <div className="px-4 py-1.5 border-t border-black/[0.06] flex items-center justify-between text-[10px] font-mono text-[#7C7286] bg-[#FAF9FB]">
            <span className="truncate">{doc?.fileName || doc?.title}</span>
            {canDownload && (
              <a
                href={page.src}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-sans font-semibold text-[#006948] hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                Full Tab
              </a>
            )}
          </div>
        </div>
      );
    }

    if (page.kind === 'image') {
      return (
        <div
          className="relative w-full h-full flex flex-col overflow-hidden"
          style={{ backgroundColor: theme.pageBg }}
        >
          <div className="flex-1 flex items-center justify-center p-2 sm:p-3 overflow-hidden">
            <img
              src={page.src}
              alt={doc?.title || 'Uploaded image'}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setDocAspect(Math.max(0.5, Math.min(1.75, img.naturalWidth / img.naturalHeight)));
                }
              }}
              className="w-full h-full object-contain rounded-md shadow-sm"
            />
          </div>
          <div
            className="px-4 py-1.5 border-t flex items-center justify-between text-[10px] font-mono tabular-nums shrink-0"
            style={{ borderColor: theme.border, color: theme.mutedText }}
          >
            <span className="truncate">{doc?.fileName || doc?.title}</span>
            <span>1 / 1</span>
          </div>
        </div>
      );
    }

    // Text / Markdown notebook page:
    // Rendered inside a proportional virtual sheet scaled to the exact fitted page dimensions
    // so every line fits in one single view at Fit (100%) and scales smoothly when zoomed in.
    const VIRTUAL_W = 500;
    const VIRTUAL_H = Math.round(VIRTUAL_W / Math.max(0.55, docAspect));
    const sheetScale = Math.max(0.38, fittedBox.singlePageW / VIRTUAL_W);

    return (
      <div
        className={`relative w-full h-full overflow-hidden ${!canDownload ? 'select-none' : ''}`}
        style={{
          backgroundColor: theme.pageBg,
          color: theme.pageText,
        }}
      >
        <div
          className="relative flex flex-col overflow-hidden"
          style={{
            width: `${VIRTUAL_W}px`,
            height: `${VIRTUAL_H}px`,
            transform: `scale(${sheetScale})`,
            transformOrigin: 'top left',
            backgroundColor: theme.pageBg,
            color: theme.pageText,
          }}
        >
          {/* Subtle horizontal notebook ruling */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, ${theme.ruleLine} 28px)`,
              backgroundPosition: '0 44px',
            }}
          />

          {/* Subtle inner spine shading */}
          {side === 'left' && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-9 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to left, rgba(24, 16, 12, 0.12), rgba(24, 16, 12, 0.03) 45%, transparent)',
              }}
            />
          )}
          {side === 'right' && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-9 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to right, rgba(24, 16, 12, 0.11), rgba(24, 16, 12, 0.03) 45%, transparent)',
              }}
            />
          )}

          {/* Running Header */}
          <div
            className="relative z-10 px-6 pt-3.5 pb-2 flex items-center justify-between gap-2 text-[10px] font-medium tracking-wide border-b shrink-0"
            style={{ borderColor: theme.border, color: theme.mutedText }}
          >
            <span className="truncate">
              {doc?.subject || doc?.format || 'FocusX Notes'}
            </span>
            <span className="truncate font-mono">
              {doc?.authorUsername ? `@${doc.authorUsername}` : doc?.authorName}
            </span>
          </div>

          {/* Page Body — fits cleanly in one view without forced scrolling */}
          <div className="relative z-10 flex-1 overflow-hidden px-6 py-3.5 space-y-2 text-[13.5px] leading-[1.58]">
            {page.isTitlePage && doc && (
              <div className="pb-2.5 mb-2 border-b" style={{ borderColor: theme.border }}>
                <h2 className="font-display text-lg font-bold leading-snug">
                  {doc.title}
                </h2>
                {doc.subtitle && (
                  <p className="text-xs mt-1 leading-relaxed line-clamp-2" style={{ color: theme.mutedText }}>
                    {doc.subtitle}
                  </p>
                )}
              </div>
            )}

            {page.lines.map((line, idx) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return <div key={idx} className="h-1.5" />;
              }
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={idx} className="font-display text-[13.5px] font-bold pt-1.5">
                    {renderInlineFormatting(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={idx} className="font-display text-[14.5px] font-bold pt-2">
                    {renderInlineFormatting(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={idx} className="font-display text-[15.5px] font-bold pt-1.5">
                    {renderInlineFormatting(trimmed.slice(2))}
                  </h2>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={idx} className="flex items-start gap-2 pl-1">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: '#006948' }}
                    />
                    <span className="flex-1">
                      {renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}
                    </span>
                  </div>
                );
              }
              return (
                <p key={idx} className="whitespace-pre-wrap break-words">
                  {renderInlineFormatting(line)}
                </p>
              );
            })}
          </div>

          {/* Running Footer with Page Number */}
          <div
            className="relative z-10 px-6 py-2 border-t flex items-center justify-between text-[10.5px] font-mono tabular-nums shrink-0"
            style={{ borderColor: theme.border, color: theme.mutedText }}
          >
            <span className="truncate max-w-[70%]">{doc?.title}</span>
            <span>
              {page.pageNumber} / {pages.length}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const readerModal = (
    <AnimatePresence>
      {doc && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          data-lenis-prevent
          className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-4 md:p-5 bg-black/72 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Reading ${doc.title}`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.22, ease: FLOW_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[960px] h-[88dvh] rounded-2xl overflow-hidden flex flex-col bg-[#14101A]/98 border border-white/[0.1] shadow-[0_28px_80px_rgba(0,0,0,0.55)] text-[#F5EFF3]"
          >
          {/* Top Reader Header with unmistakable Back Button */}
          <header className="px-3 sm:px-5 py-2.5 bg-[#1A1523]/92 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-[#B5A8B2]">
                  <span className="truncate font-semibold text-[#6EE7B7]">
                    {doc.subject || doc.format || 'Study Note'}
                  </span>
                  {doc.visibility === 'private' && (
                    <span className="inline-flex items-center gap-1 text-[#FFB1C6] shrink-0">
                      <Lock className="w-3 h-3" />
                      Private
                    </span>
                  )}
                  {!canDownload && (
                    <span className="inline-flex items-center gap-1 text-amber-300 shrink-0">
                      <ShieldBan className="w-3 h-3" />
                      View Only
                    </span>
                  )}
                </div>
                <h1 className="font-display text-sm sm:text-base font-bold text-white truncate max-w-[200px] sm:max-w-md">
                  {doc.title}
                </h1>
                {onViewAuthor && (doc.authorUsername || doc.authorName) && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewAuthor();
                    }}
                    className="text-[11px] text-[#B5A8B2] hover:text-[#6EE7B7] transition-colors cursor-pointer truncate block"
                  >
                    by {doc.authorUsername ? `@${doc.authorUsername}` : doc.authorName}
                  </button>
                )}
              </div>
            </div>

            {/* Paper Theme Switcher + Sound + Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {!isPdf && (
                <div
                  className="hidden sm:flex items-center gap-1 bg-white/[0.06] border border-white/[0.08] rounded-xl p-1"
                  aria-label="Paper theme"
                >
                  {(Object.keys(PAPER_THEMES) as PaperThemeId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPaperTheme(id)}
                      title={PAPER_THEMES[id].label}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        paperTheme === id
                          ? 'bg-white text-[#141218] font-semibold'
                          : 'text-[#C8BDD0] hover:text-white'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: PAPER_THEMES[id].swatch }}
                      />
                      <span className="hidden lg:inline">{PAPER_THEMES[id].label}</span>
                    </button>
                  ))}
                </div>
              )}

              {doc.isOwner && onToggleDownloadPermission && (
                <button
                  type="button"
                  onClick={onToggleDownloadPermission}
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    doc.allowDownload !== false
                      ? 'bg-[#58CD9B]/18 text-[#6EE7B7] hover:bg-[#58CD9B]/28'
                      : 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  }`}
                >
                  {doc.allowDownload !== false ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldBan className="w-3.5 h-3.5" />
                  )}
                  {doc.allowDownload !== false ? 'Downloads On' : 'View Only'}
                </button>
              )}

              {isDesktopSpread && pages.length >= 2 && (
                <button
                  type="button"
                  onClick={() =>
                    setLayoutMode((m) => (m === 'spread' ? 'single' : 'spread'))
                  }
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-semibold text-[#E5DCEB] cursor-pointer transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#58CD9B]" />
                  {pagesPerSpread === 2 ? '2-Page' : '1-Page'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={muted ? 'Unmute page-flip sound' : 'Mute page-flip sound'}
                aria-label={muted ? 'Unmute page-flip sound' : 'Mute page-flip sound'}
                className="w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[#E5DCEB] cursor-pointer transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {onToggleSave && (
                <button
                  type="button"
                  onClick={onToggleSave}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSaved
                      ? 'bg-[#58CD9B] text-[#072116]'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] text-white'
                  }`}
                >
                  {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
                </button>
              )}

              {onShareLink && doc.visibility !== 'private' && (
                <button
                  type="button"
                  onClick={onShareLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.15] text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#7DD3FC]" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              )}

              {canDownload && doc.content && !isPdf && (
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.15] text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}

              {hasDownloadAction && (
                <button
                  type="button"
                  onClick={handleDownloadOriginal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#58CD9B] hover:bg-[#6EE7B7] text-[#072116] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </button>
              )}

              {onSendToHandwriting && doc.content && !isPdf && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSendToHandwriting();
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Handwrite
                </button>
              )}
            </div>
          </header>

          {/* Main Fit-to-Screen Stage with Zoom Support */}
          <div className="flex-1 min-h-0 relative overflow-hidden">
            {/* Pinned Left Flip Arrow Button */}
            {totalSpreads > 1 && (
              <button
                type="button"
                disabled={spreadIndex <= 0 || Boolean(flipAnim)}
                onClick={() => startFlip('prev')}
                aria-label="Previous page"
                className="hidden sm:flex absolute left-3 lg:left-5 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-[#1A1523]/85 hover:bg-[#2A2237] border border-white/[0.16] text-white items-center justify-center transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed shadow-lg"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* Pinned Right Flip Arrow Button */}
            {totalSpreads > 1 && (
              <button
                type="button"
                disabled={spreadIndex >= totalSpreads - 1 || Boolean(flipAnim)}
                onClick={() => startFlip('next')}
                aria-label="Next page"
                className="hidden sm:flex absolute right-3 lg:right-5 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-[#1A1523]/85 hover:bg-[#2A2237] border border-white/[0.16] text-white items-center justify-center transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed shadow-lg"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            {/* Scrollable Stage Surface (zero scroll at Fit 100%, smooth scroll when zoomed > 100%) */}
            <div
              ref={stageScrollRef}
              data-lenis-prevent
              className={`w-full h-full ${
                zoom > 1 ? 'overflow-auto' : 'overflow-hidden'
              }`}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  setZoom((z) => clampZoom(z + (e.deltaY < 0 ? 0.15 : -0.15)));
                }
              }}
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (zoom > 1.05 || touchStartXRef.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                const delta = endX - touchStartXRef.current;
                touchStartXRef.current = null;
                if (delta < -48) startFlip('next');
                else if (delta > 48) startFlip('prev');
              }}
            >
              <div className="min-w-full min-h-full flex items-center justify-center p-2.5 sm:p-3">
                {/* Open Document Sheet Container */}
                {pdfLoading ? (
                  <div className="flex flex-col items-center justify-center gap-3 text-sm text-[#D6CBD9]">
                    <Loader2 className="w-7 h-7 animate-spin text-[#58CD9B]" />
                    <span>Opening document pages on FocusX...</span>
                  </div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 10 }}
                    transition={{ duration: 0.24, ease: FLOW_EASE }}
                    className="relative shrink-0"
                    style={{
                      width: `${fittedBox.width}px`,
                      height: `${fittedBox.height}px`,
                      perspective: '2200px',
                    }}
                  >
                    {/* Book Casing + Paper Stack Edge Depth */}
                    <div
                      className="relative w-full h-full rounded-2xl p-1 sm:p-1.5 shadow-[0_28px_80px_-18px_rgba(0,0,0,0.68)]"
                      style={{
                        background:
                          'linear-gradient(145deg, #2B2235 0%, #1B1624 50%, #271E31 100%)',
                        border: '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                  {/* Stacked Paper Edges (Left & Right) */}
                  {pagesPerSpread === 2 && (
                    <>
                      <div
                        aria-hidden="true"
                        className="hidden sm:block absolute left-1 top-3 bottom-3 w-1.5 rounded-l-md opacity-75 pointer-events-none"
                        style={{
                          background:
                            'repeating-linear-gradient(to right, #D8CFC4 0px, #F5EFE6 1px, #CFC5B9 2px)',
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="hidden sm:block absolute right-1 top-3 bottom-3 w-1.5 rounded-r-md opacity-75 pointer-events-none"
                        style={{
                          background:
                            'repeating-linear-gradient(to left, #D8CFC4 0px, #F5EFE6 1px, #CFC5B9 2px)',
                        }}
                      />
                    </>
                  )}

                  {/* Active Inner Spread */}
                  <div
                    className={`relative w-full h-full rounded-xl overflow-visible ${
                      pagesPerSpread === 2 ? 'grid grid-cols-2' : 'grid grid-cols-1'
                    }`}
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    {/* Desktop Left Static Page */}
                    {pagesPerSpread === 2 && (
                      <div
                        className="relative h-full rounded-l-xl overflow-hidden border-r"
                        style={{ borderColor: theme.border }}
                      >
                        {renderPageSurface(staticLeftPage, 'left')}
                        {/* Click left outer edge to flip back */}
                        {spreadIndex > 0 && !flipAnim && (
                          <button
                            type="button"
                            onClick={() => startFlip('prev')}
                            aria-label="Flip to previous page"
                            className="group absolute inset-y-0 left-0 w-10 z-20 cursor-pointer bg-transparent hover:bg-black/[0.04] transition-colors flex items-center justify-start pl-1.5"
                          >
                            <span className="opacity-0 group-hover:opacity-100 transition-opacity w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Right (or Mobile Single) Static Page */}
                    <div
                      className={`relative h-full overflow-hidden ${
                        pagesPerSpread === 2 ? 'rounded-r-xl' : 'rounded-xl'
                      }`}
                    >
                      {renderPageSurface(
                        staticRightPage,
                        pagesPerSpread === 2 ? 'right' : 'single'
                      )}

                      {/* Click right outer edge to flip forward */}
                      {spreadIndex < totalSpreads - 1 && !flipAnim && (
                        <button
                          type="button"
                          onClick={() => startFlip('next')}
                          aria-label="Flip to next page"
                          className="group absolute inset-y-0 right-0 w-12 z-20 cursor-pointer bg-transparent hover:bg-black/[0.04] transition-colors flex items-center justify-end pr-2"
                        >
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Center Spine Crease Shadow (2-page spread) */}
                    {pagesPerSpread === 2 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-5 z-20"
                        style={{
                          background:
                            'linear-gradient(to right, transparent, rgba(16,12,20,0.22) 48%, rgba(255,255,255,0.16) 52%, transparent)',
                        }}
                      />
                    )}

                    {/* 3D Turning Paper Leaf Overlay (Desktop 2-Page Spread) */}
                    {flipAnim && pagesPerSpread === 2 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 z-30"
                        style={{
                          left: flipAnim.direction === 'next' ? '50%' : '0%',
                          width: '50%',
                          transformStyle: 'preserve-3d',
                          transformOrigin:
                            flipAnim.direction === 'next' ? 'left center' : 'right center',
                          transition: 'transform 520ms cubic-bezier(0.32, 0.72, 0.24, 1)',
                          transform:
                            flipAnim.progress === 'end'
                              ? flipAnim.direction === 'next'
                                ? 'rotateY(-180deg)'
                                : 'rotateY(180deg)'
                              : 'rotateY(0deg)',
                        }}
                      >
                        {/* Front of turning paper leaf */}
                        <div
                          className={`absolute inset-0 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.28)] ${
                            flipAnim.direction === 'next' ? 'rounded-r-xl' : 'rounded-l-xl'
                          }`}
                          style={{ backfaceVisibility: 'hidden' }}
                        >
                          {renderPageSurface(
                            turningFrontPage,
                            flipAnim.direction === 'next' ? 'right' : 'left'
                          )}
                          {/* Realistic moving light/shadow sweep */}
                          <div
                            className="absolute inset-0 transition-opacity duration-500"
                            style={{
                              opacity: flipAnim.progress === 'end' ? 0.28 : 0,
                              background:
                                flipAnim.direction === 'next'
                                  ? 'linear-gradient(to left, rgba(0,0,0,0.35), transparent 65%)'
                                  : 'linear-gradient(to right, rgba(0,0,0,0.35), transparent 65%)',
                            }}
                          />
                        </div>

                        {/* Back of turning paper leaf */}
                        <div
                          className={`absolute inset-0 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.26)] ${
                            flipAnim.direction === 'next' ? 'rounded-l-xl' : 'rounded-r-xl'
                          }`}
                          style={{
                            backfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg)',
                          }}
                        >
                          {renderPageSurface(
                            turningBackPage,
                            flipAnim.direction === 'next' ? 'left' : 'right'
                          )}
                          <div
                            className="absolute inset-0 transition-opacity duration-500"
                            style={{
                              opacity: flipAnim.progress === 'end' ? 0 : 0.24,
                              background:
                                flipAnim.direction === 'next'
                                  ? 'linear-gradient(to right, rgba(0,0,0,0.32), transparent 65%)'
                                  : 'linear-gradient(to left, rgba(0,0,0,0.32), transparent 65%)',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* 3D Turning Paper Leaf Overlay (Mobile Single-Page Mode) */}
                    {flipAnim && pagesPerSpread === 1 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-30 rounded-xl overflow-hidden shadow-2xl"
                        style={{
                          transformStyle: 'preserve-3d',
                          transformOrigin:
                            flipAnim.direction === 'next' ? 'left center' : 'right center',
                          transition: 'transform 460ms cubic-bezier(0.32, 0.72, 0.24, 1), opacity 460ms ease',
                          transform:
                            flipAnim.progress === 'end'
                              ? flipAnim.direction === 'next'
                                ? 'rotateY(-92deg)'
                                : 'rotateY(92deg)'
                              : 'rotateY(0deg)',
                          opacity: flipAnim.progress === 'end' ? 0.15 : 1,
                        }}
                      >
                        {renderPageSurface(activeSpread.right, 'single')}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
              </div>
            </div>
          </div>

          {/* Bottom Navigation & Zoom Bar */}
          <footer className="px-3 sm:px-6 py-2.5 bg-[#1A1523]/92 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs text-[#C5B9C9]">
              <FileText className="w-3.5 h-3.5 text-[#58CD9B] shrink-0" />
              <span className="font-mono tabular-nums font-semibold text-white">
                {currentRangeLabel}
              </span>
              {totalSpreads > 1 && (
                <span className="hidden lg:inline text-[11px] text-[#9A8FA0]">
                  · Use ← / → to turn pages · + / − to zoom
                </span>
              )}
            </div>

            {/* Zoom Controls (- | Fit / % | +) */}
            <div
              className="flex items-center gap-1 bg-white/[0.07] border border-white/[0.1] rounded-xl p-1"
              aria-label="Zoom controls"
            >
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                aria-label="Zoom out"
                title="Zoom out (−)"
                className="w-7 h-7 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#E5DCEB] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleZoomFit}
                title="Reset to fit screen (0)"
                className={`px-2.5 h-7 rounded-lg text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  zoom === 1
                    ? 'bg-[#58CD9B]/20 text-[#6EE7B7]'
                    : 'bg-white/[0.08] text-white hover:bg-white/[0.16]'
                }`}
              >
                {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 2.5}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="w-7 h-7 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#E5DCEB] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mobile + Desktop Page Controls */}
            <div className="flex items-center gap-2">
              {totalSpreads > 1 && totalSpreads <= 12 && (
                <div className="hidden sm:flex items-center gap-1 mr-1">
                  {Array.from({ length: totalSpreads }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Jump to page ${idx + 1}`}
                      onClick={() => {
                        if (idx === spreadIndex || flipAnim) return;
                        playPageFlipSound(muted, 'turn');
                        setSpreadIndex(idx);
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === spreadIndex
                          ? 'w-5 bg-[#58CD9B]'
                          : 'w-1.5 bg-white/25 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={spreadIndex <= 0 || Boolean(flipAnim)}
                onClick={() => startFlip('prev')}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Prev
              </button>
              <button
                type="button"
                disabled={spreadIndex >= totalSpreads - 1 || Boolean(flipAnim)}
                onClick={() => startFlip('next')}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#58CD9B] hover:bg-[#6EE7B7] text-xs font-semibold text-[#072116] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(readerModal, document.body);
};

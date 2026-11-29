import { FreestyleStroke, HandwritingFontId, InkColorId, PaperStyleId } from '../types';

export const FONT_FAMILIES: Record<
  HandwritingFontId,
  { label: string; css: string; canvasFont: string; tag: string }
> = {
  caveat: { label: 'Natural Cursive', css: '"Caveat", cursive', canvasFont: 'Caveat, cursive', tag: 'Classic' },
  patrick: { label: 'Neat Print', css: '"Patrick Hand", cursive', canvasFont: '"Patrick Hand", cursive', tag: 'Clean' },
  architect: { label: 'Architect', css: '"Architects Daughter", cursive', canvasFont: '"Architects Daughter", cursive', tag: 'Drafting' },
  kalam: { label: 'Fast Scribble', css: '"Kalam", cursive', canvasFont: 'Kalam, cursive', tag: 'Lecture' },
  indie: { label: 'Freestyle Casual', css: '"Indie Flower", cursive', canvasFont: '"Indie Flower", cursive', tag: 'Freestyle' },
  shadows: { label: 'Airy Script', css: '"Shadows Into Light", cursive', canvasFont: '"Shadows Into Light", cursive', tag: 'Freestyle' },
  homemade: { label: 'Fountain Script', css: '"Homemade Apple", cursive', canvasFont: '"Homemade Apple", cursive', tag: 'Signature' },
  reenie: { label: 'Quick Sketch', css: '"Reenie Beanie", cursive', canvasFont: '"Reenie Beanie", cursive', tag: 'Expressive' },
};

export const INK_COLORS: Record<InkColorId, { label: string; hex: string }> = {
  royal: { label: 'Royal Blue', hex: '#1E3A8A' },
  charcoal: { label: 'Obsidian Ink', hex: '#1F2937' },
  forest: { label: 'Forest Pen', hex: '#065F46' },
  plum: { label: 'Academic Plum', hex: '#701A75' },
  crimson: { label: 'Grading Red', hex: '#991B1B' },
  teal: { label: 'Ocean Teal', hex: '#0F766E' },
  sepia: { label: 'Vintage Sepia', hex: '#78350F' },
  chalk: { label: 'Chalk White', hex: '#F1F5F9' },
};

export const PAPER_STYLES: Record<PaperStyleId, { label: string; bg: string; className: string; dark?: boolean }> = {
  ruled: { label: 'College Ruled', bg: '#FEFDFB', className: 'paper-ruled' },
  cornell: { label: 'Cornell Split', bg: '#FEFDF9', className: 'paper-cornell' },
  grid: { label: 'Engineering Grid', bg: '#FCFCFA', className: 'paper-grid' },
  dotted: { label: 'Bullet Dotted', bg: '#FDFCF8', className: 'paper-dotted' },
  parchment: { label: 'Warm Parchment', bg: '#F6EEDC', className: 'paper-parchment' },
  darkboard: { label: 'Chalk Slate', bg: '#1C242B', className: 'paper-darkboard', dark: true },
  blank: { label: 'Clean Sheet', bg: '#FFFFFF', className: 'paper-blank' },
};

export interface ExportHandwritingOptions {
  text: string;
  font: HandwritingFontId;
  paper: PaperStyleId;
  ink: InkColorId;
  fontSize: number;
  lineSpacing: number;
  letterSpacing?: number;
  slantDeg?: number;
  inkOpacity?: number;
  organicJitter: boolean;
  showMarginMarks: boolean;
  freestyleStrokes?: FreestyleStroke[];
  format?: 'png' | 'jpeg';
  fileName?: string;
}

export async function exportHandwritingImage(opts: ExportHandwritingOptions): Promise<void> {
  if (typeof document === 'undefined') return;
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Paper Base
  ctx.fillStyle = PAPER_STYLES[opts.paper].bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Paper Texture / Ruling
  const lineStep = Math.round(opts.lineSpacing * 2);
  const topOffset = 140;

  if (opts.paper === 'ruled' || opts.paper === 'parchment' || opts.paper === 'cornell') {
    ctx.strokeStyle =
      opts.paper === 'parchment' ? 'rgba(161, 130, 92, 0.25)' : 'rgba(147, 197, 253, 0.55)';
    ctx.lineWidth = 1.5;
    for (let y = topOffset; y < height - 60; y += lineStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const marginX = opts.paper === 'cornell' ? 315 : 165;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, 0);
    ctx.lineTo(marginX, height);
    ctx.stroke();

    if (opts.paper !== 'cornell') {
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = '#E5E1D8';
        ctx.beginPath();
        ctx.arc(54, 160 + i * 175, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (opts.paper === 'grid') {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    const step = 42;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (opts.paper === 'dotted') {
    ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
    const step = 40;
    for (let x = 40; x < width - 20; x += step) {
      for (let y = 40; y < height - 20; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 3. Optional Margin Annotations
  if (
    opts.showMarginMarks &&
    (opts.paper === 'ruled' || opts.paper === 'parchment' || opts.paper === 'cornell')
  ) {
    ctx.save();
    ctx.translate(82, 270);
    ctx.rotate(-0.14);
    ctx.fillStyle = '#DC2626';
    ctx.font = `700 30px ${FONT_FAMILIES[opts.font].canvasFont}`;
    ctx.fillText('KEY!', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(78, 620);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#D97706';
    ctx.font = `700 28px ${FONT_FAMILIES[opts.font].canvasFont}`;
    ctx.fillText('★ EXAM', 0, 0);
    ctx.restore();
  }

  // 4. Render Wrapped Typed Handwriting
  const leftMargin =
    opts.paper === 'cornell'
      ? 345
      : opts.paper === 'ruled' || opts.paper === 'parchment'
        ? 195
        : 100;
  const maxWidth = width - leftMargin - 85;
  const inkHex = INK_COLORS[opts.ink].hex;
  const baseFontSize = Math.round(opts.fontSize * 1.9);
  const slantRad = ((opts.slantDeg ?? 0) * Math.PI) / 180;
  const inkAlpha = opts.inkOpacity ?? 1;

  const rawLines = opts.text.split('\n');
  let cursorY = topOffset - 10;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (cursorY > height - 90) break;

    if (raw.trim() === '') {
      cursorY += lineStep * 0.7;
      continue;
    }

    const isHeading = raw.startsWith('# ');
    const isNumbered = /^\d+\.\s/.test(raw);
    const isStar = raw.startsWith('* ');
    const displayStr = isHeading ? raw.replace(/^#\s+/, '') : raw;

    const size = isHeading
      ? Math.round(baseFontSize * 1.38)
      : isNumbered
        ? Math.round(baseFontSize * 1.12)
        : baseFontSize;
    const weight = isHeading || isNumbered ? '700' : '400';
    ctx.font = `${weight} ${size}px ${FONT_FAMILIES[opts.font].canvasFont}`;

    const words = displayStr.split(' ');
    let currentLine = '';
    const wrapped: string[] = [];

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        wrapped.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) wrapped.push(currentLine);

    for (const line of wrapped) {
      if (cursorY > height - 90) break;
      ctx.save();
      ctx.globalAlpha = inkAlpha;
      const tilt = opts.organicJitter ? (Math.sin(cursorY * 0.05) * 0.45 * Math.PI) / 180 : 0;
      const offsetX = opts.organicJitter ? Math.cos(cursorY * 0.1) * 3 : 0;
      ctx.translate(leftMargin + offsetX, cursorY);
      ctx.transform(1, 0, Math.tan(-slantRad), 1, 0, 0);
      ctx.rotate(tilt);

      if (isHeading) {
        const metrics = ctx.measureText(line);
        ctx.fillStyle = opts.paper === 'darkboard' ? 'rgba(250, 204, 21, 0.25)' : 'rgba(254, 240, 138, 0.55)';
        ctx.fillRect(-4, -size * 0.25, Math.min(metrics.width + 8, maxWidth), size * 0.35);
      }

      ctx.fillStyle = isStar ? (opts.paper === 'darkboard' ? '#FCD34D' : '#B45309') : inkHex;
      ctx.fillText(line, 0, 0);
      ctx.restore();
      cursorY += lineStep;
    }
  }

  // 5. Composite Freestyle Hand-Drawn Strokes on Top!
  if (opts.freestyleStrokes && opts.freestyleStrokes.length > 0) {
    for (const stroke of opts.freestyleStrokes) {
      if (stroke.points.length === 0) continue;
      ctx.save();
      ctx.globalAlpha = stroke.opacity;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineCap = stroke.tool === 'highlighter' ? 'butt' : 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = stroke.width * 2;

      if (stroke.tool === 'highlighter') {
        ctx.globalCompositeOperation = opts.paper === 'darkboard' ? 'screen' : 'multiply';
      }

      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.x * width, pt.y * height, stroke.width, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
        for (let i = 1; i < stroke.points.length - 1; i++) {
          const curr = stroke.points[i];
          const next = stroke.points[i + 1];
          const midX = ((curr.x + next.x) / 2) * width;
          const midY = ((curr.y + next.y) / 2) * height;
          ctx.quadraticCurveTo(curr.x * width, curr.y * height, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x * width, last.y * height);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 6. Trigger Download
  const fmt = opts.format ?? 'png';
  const mime = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
  const defaultName =
    fmt === 'jpeg' ? 'focusx-handwritten-notes.jpg' : 'focusx-handwritten-notes.png';
  const link = document.createElement('a');
  link.download = opts.fileName || defaultName;
  link.href = canvas.toDataURL(mime, 0.94);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Backwards-compatible alias
export async function exportHandwritingPng(opts: ExportHandwritingOptions): Promise<void> {
  return exportHandwritingImage({ ...opts, format: 'png' });
}

export function downloadHandwritingText(text: string, title = 'focusx-handwritten-notes') {
  const safe =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'focusx-handwritten-notes';
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safe}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

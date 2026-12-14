import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Brush,
  Eraser,
  Feather,
  FileImage,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Pencil,
  PenTool,
  Printer,
  Redo2,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import {
  FreestylePenKind,
  FreestyleStroke,
  HandwritingArtifact,
  HandwritingFontId,
  InkColorId,
  NormalizedPoint,
  PaperStyleId,
} from '../types';
import {
  downloadHandwritingText,
  exportHandwritingImage,
  FONT_FAMILIES,
  INK_COLORS,
  PAPER_STYLES,
} from '../utils/handwritingExport';
import { DownloadMenu } from './DownloadMenu';
import {
  FLOW_EASE,
  FLOW_SPRING,
  flowItem,
  staggerContainer,
} from './MotionPrimitives';
import { VerticalBarsSlider } from './VerticalBarsSlider';

interface HandwritingStudioSectionProps {
  text: string;
  onChangeText: (text: string) => void;
  font: HandwritingFontId;
  onChangeFont: (font: HandwritingFontId) => void;
  paper: PaperStyleId;
  onChangePaper: (paper: PaperStyleId) => void;
  ink: InkColorId;
  onChangeInk: (ink: InkColorId) => void;
  freestyleStrokes: FreestyleStroke[];
  onChangeFreestyleStrokes: (strokes: FreestyleStroke[]) => void;
  artifacts: HandwritingArtifact[];
  onLoadArtifact: (art: HandwritingArtifact) => void;
  onSaveArtifact: (title: string, subject: string) => void;
  onDeleteArtifact?: (artifactId: string) => void;
  onNotify: (msg: string) => void;
}

const FREESTYLE_TOOLS: Array<{
  id: FreestylePenKind;
  label: string;
  icon: React.FC<{ className?: string }>;
  defaultWidth: number;
  defaultOpacity: number;
}> = [
  { id: 'fountain', label: 'Fountain', icon: Feather, defaultWidth: 2.6, defaultOpacity: 0.94 },
  { id: 'ballpoint', label: 'Ballpoint', icon: PenTool, defaultWidth: 1.9, defaultOpacity: 0.96 },
  { id: 'pencil', label: 'Pencil', icon: Pencil, defaultWidth: 2.2, defaultOpacity: 0.58 },
  { id: 'brush', label: 'Brush', icon: Brush, defaultWidth: 5.5, defaultOpacity: 0.88 },
  { id: 'highlighter', label: 'Highlight', icon: Highlighter, defaultWidth: 13, defaultOpacity: 0.34 },
  { id: 'eraser', label: 'Eraser', icon: Eraser, defaultWidth: 12, defaultOpacity: 1 },
];

const QUICK_SYMBOLS = ['★', '→', '⇒', '✓', '∑', '∫', 'Δ', '∞', '≈', '∴'];

function buildSmoothSvgPath(points: NormalizedPoint[], w = 1000, h = 1414): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${(p.x * w).toFixed(1)} ${(p.y * h).toFixed(1)} l 0.1 0.1`;
  }
  let d = `M ${(points[0].x * w).toFixed(1)} ${(points[0].y * h).toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = ((curr.x + next.x) / 2) * w;
    const midY = ((curr.y + next.y) / 2) * h;
    d += ` Q ${(curr.x * w).toFixed(1)} ${(curr.y * h).toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last.x * w).toFixed(1)} ${(last.y * h).toFixed(1)}`;
  return d;
}

export const HandwritingStudioSection: React.FC<HandwritingStudioSectionProps> = ({
  text,
  onChangeText,
  font,
  onChangeFont,
  paper,
  onChangePaper,
  ink,
  onChangeInk,
  freestyleStrokes,
  onChangeFreestyleStrokes,
  artifacts,
  onLoadArtifact,
  onSaveArtifact,
  onDeleteArtifact,
  onNotify,
}) => {
  const [studioMode, setStudioMode] = useState<'type' | 'freestyle'>('type');
  const [fontSize, setFontSize] = useState(22);
  const [lineSpacing, setLineSpacing] = useState(32);
  const [letterSpacing, setLetterSpacing] = useState(0);
  const [slantDeg, setSlantDeg] = useState(0);
  const [inkOpacity, setInkOpacity] = useState(0.96);
  const [organicJitter, setOrganicJitter] = useState(true);
  const [showMarginMarks, setShowMarginMarks] = useState(true);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(true);
  const [fullscreenSheet, setFullscreenSheet] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Freestyle Drawing Instrument State
  const [penTool, setPenTool] = useState<FreestylePenKind>('fountain');
  const [brushWidth, setBrushWidth] = useState(2.6);
  const [brushOpacity, setBrushOpacity] = useState(0.94);
  const [activeStroke, setActiveStroke] = useState<FreestyleStroke | null>(null);
  const [redoStack, setRedoStack] = useState<FreestyleStroke[]>([]);

  const sheetRef = useRef<HTMLDivElement | null>(null);

  const wordCount = useMemo(() => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    return words.length;
  }, [text]);

  const parsedLines = useMemo(() => text.split('\n'), [text]);

  const handleSelectFreestyleTool = (toolId: FreestylePenKind) => {
    setPenTool(toolId);
    const meta = FREESTYLE_TOOLS.find((t) => t.id === toolId);
    if (meta && toolId !== 'eraser') {
      setBrushWidth(meta.defaultWidth);
      setBrushOpacity(meta.defaultOpacity);
    }
  };

  const getNormalizedPoint = (e: React.PointerEvent<SVGSVGElement>): NormalizedPoint | null => {
    const el = sheetRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const eraseNearPoint = (pt: NormalizedPoint) => {
    const threshold = 0.025;
    const filtered = freestyleStrokes.filter(
      (stroke) =>
        !stroke.points.some(
          (p) => Math.hypot(p.x - pt.x, p.y - pt.y) < threshold
        )
    );
    if (filtered.length !== freestyleStrokes.length) {
      onChangeFreestyleStrokes(filtered);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (studioMode !== 'freestyle') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (penTool === 'eraser') {
      eraseNearPoint(pt);
      return;
    }

    const strokeColor =
      penTool === 'highlighter'
        ? '#FACC15'
        : penTool === 'pencil'
          ? paper === 'darkboard'
            ? '#CBD5E1'
            : '#334155'
          : INK_COLORS[ink].hex;

    const stroke: FreestyleStroke = {
      id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: penTool,
      color: strokeColor,
      width: brushWidth,
      opacity: brushOpacity,
      points: [pt],
    };
    setActiveStroke(stroke);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (studioMode !== 'freestyle') return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (penTool === 'eraser' && e.buttons > 0) {
      eraseNearPoint(pt);
      return;
    }

    if (!activeStroke) return;
    setActiveStroke((prev) => {
      if (!prev) return null;
      const last = prev.points[prev.points.length - 1];
      if (last && Math.hypot(last.x - pt.x, last.y - pt.y) < 0.002) {
        return prev;
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const handleCanvasPointerUp = () => {
    if (!activeStroke) return;
    onChangeFreestyleStrokes([...freestyleStrokes, activeStroke]);
    setRedoStack([]);
    setActiveStroke(null);
  };

  const handleUndoStroke = () => {
    if (freestyleStrokes.length === 0) return;
    const popped = freestyleStrokes[freestyleStrokes.length - 1];
    onChangeFreestyleStrokes(freestyleStrokes.slice(0, -1));
    setRedoStack((r) => [popped, ...r]);
  };

  const handleRedoStroke = () => {
    if (redoStack.length === 0) return;
    const [first, ...rest] = redoStack;
    onChangeFreestyleStrokes([...freestyleStrokes, first]);
    setRedoStack(rest);
  };

  const handleExportFormat = async (format: 'png' | 'jpeg') => {
    setIsExporting(true);
    try {
      const firstLine = parsedLines.find((l) => l.trim().length > 0) || 'focusx-handwritten-notes';
      const safeName =
        firstLine
          .replace(/^#\s*/, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 44) || 'focusx-handwritten-notes';

      await exportHandwritingImage({
        text,
        font,
        paper,
        ink,
        fontSize,
        lineSpacing,
        letterSpacing,
        slantDeg,
        inkOpacity,
        organicJitter,
        showMarginMarks,
        freestyleStrokes,
        format,
        fileName: `${safeName}.${format === 'jpeg' ? 'jpg' : 'png'}`,
      });
      onNotify(`Downloaded handwritten sheet as high-res .${format === 'jpeg' ? 'jpg' : 'png'}.`);
    } catch {
      onNotify('Could not export handwritten image — please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSavedArtifact = async (art: HandwritingArtifact, format: 'png' | 'jpeg' | 'txt') => {
    try {
      if (format === 'txt') {
        downloadHandwritingText(art.text, `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`);
        onNotify(`Downloaded "${art.title}" as .txt.`);
        return;
      }
      await exportHandwritingImage({
        text: art.text,
        font: art.font,
        paper: art.paper,
        ink: art.ink,
        fontSize: 22,
        lineSpacing: 32,
        organicJitter: true,
        showMarginMarks: true,
        freestyleStrokes: art.freestyleStrokes ?? [],
        format,
        fileName: `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format === 'jpeg' ? 'jpg' : 'png'}`,
      });
      onNotify(`Downloaded "${art.title}" as handwritten .${format === 'jpeg' ? 'jpg' : 'png'}.`);
    } catch {
      onNotify('Could not download saved sheet.');
    }
  };

  const handleSaveSheet = () => {
    if (!text.trim() && freestyleStrokes.length === 0) {
      onNotify('Write some notes or draw a sketch before saving.');
      return;
    }
    const firstLine = parsedLines.find((l) => l.trim().length > 0) || 'Untitled Handwritten Sheet';
    const cleanTitle = firstLine.replace(/^#\s*/, '').slice(0, 48);
    onSaveArtifact(cleanTitle, 'FocusX Studio');
  };

  const showRedMargin = paper === 'ruled' || paper === 'parchment';
  const isCornell = paper === 'cornell';
  const isDarkPaper = paper === 'darkboard';
  const effectiveInkHex = isDarkPaper && ink === 'charcoal' ? '#F1F5F9' : INK_COLORS[ink].hex;

  const allStrokes = activeStroke ? [...freestyleStrokes, activeStroke] : freestyleStrokes;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Header Toolbar */}
      <motion.div variants={flowItem} className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            Handwriting &amp; Freestyle Studio
          </h1>
          <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-1">
            Convert typed notes or write freestyle directly on notebook paper, then download as PNG, JPG, TXT, or PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleSaveSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold fx-card text-[#1F1A1E] dark:text-[#F5EFF3] hover:border-[#006948]/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4 text-[#006948] dark:text-[#6EE7B7]" />
            Save Sheet
          </motion.button>

          <DownloadMenu
            variant="button"
            align="right"
            disabled={isExporting}
            ariaLabel={isExporting ? 'Rendering handwritten note...' : 'Download handwritten note'}
            options={[
              {
                id: 'png',
                label: 'Handwritten Image',
                ext: '.png',
                description: 'Crisp lossless high-res sheet',
                icon: <ImageIcon className="w-3.5 h-3.5" />,
                onSelect: () => handleExportFormat('png'),
              },
              {
                id: 'jpg',
                label: 'Compact Image',
                ext: '.jpg',
                description: 'Lightweight shareable photo',
                icon: <FileImage className="w-3.5 h-3.5" />,
                onSelect: () => handleExportFormat('jpeg'),
              },
              {
                id: 'txt',
                label: 'Plain Text Notes',
                ext: '.txt',
                description: 'Raw typed text backup',
                icon: <FileText className="w-3.5 h-3.5" />,
                onSelect: () => {
                  downloadHandwritingText(text);
                  onNotify('Downloaded source study notes as .txt.');
                },
              },
              {
                id: 'pdf',
                label: 'Print / Save PDF',
                ext: '.pdf',
                description: 'A4 printable document',
                icon: <Printer className="w-3.5 h-3.5" />,
                onSelect: () => window.print(),
              },
            ]}
          />
        </div>
      </motion.div>

      {/* Saved Templates Strip with Icon Download Format Dropdown & Delete */}
      <motion.div variants={flowItem} className="flex flex-wrap items-center gap-2 pb-1">
        <span className="text-xs font-semibold text-[#8A7177] dark:text-[#9D8F99] shrink-0 mr-1">
          Saved Sheets:
        </span>
        {artifacts.length === 0 ? (
          <span className="text-xs text-[#8A7177] dark:text-[#9D8F99] italic">
            No saved sheets yet — save your sheet above to keep it here until deleted.
          </span>
        ) : (
          artifacts.map((art) => (
            <div
              key={art.id}
              className="inline-flex items-center rounded-xl fx-card shrink-0"
            >
              <button
                type="button"
                onClick={() => onLoadArtifact(art)}
                className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] hover:text-[#A3265B] dark:hover:text-[#FFB1C6] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                {art.title}
              </button>
              <div className="border-l border-[#EAE0E5] dark:border-[#342D3E] px-1 flex items-center gap-0.5">
                <DownloadMenu
                  variant="icon"
                  align="right"
                  ariaLabel={`Download ${art.title}`}
                  options={[
                    {
                      id: 'png',
                      label: 'Handwritten Image',
                      ext: '.png',
                      icon: <ImageIcon className="w-3.5 h-3.5" />,
                      onSelect: () => handleDownloadSavedArtifact(art, 'png'),
                    },
                    {
                      id: 'jpg',
                      label: 'Compact Image',
                      ext: '.jpg',
                      icon: <FileImage className="w-3.5 h-3.5" />,
                      onSelect: () => handleDownloadSavedArtifact(art, 'jpeg'),
                    },
                    {
                      id: 'txt',
                      label: 'Plain Text Notes',
                      ext: '.txt',
                      icon: <FileText className="w-3.5 h-3.5" />,
                      onSelect: () => handleDownloadSavedArtifact(art, 'txt'),
                    },
                  ]}
                />
                {onDeleteArtifact && (
                  <button
                    type="button"
                    onClick={() => onDeleteArtifact(art.id)}
                    aria-label={`Delete ${art.title}`}
                    title="Delete saved sheet"
                    className="p-1.5 rounded-lg text-[#8A7177] hover:text-[#BA1A1A] dark:hover:text-[#FCA5A5] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </motion.div>

      {/* Main Split Workspace */}
      <motion.div variants={flowItem} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT PANE: Mode Switcher, Typed Notes & Freestyle Styling Controls (5 cols) */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E]">
                <button
                  type="button"
                  onClick={() => setStudioMode('type')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    studioMode === 'type'
                      ? 'bg-[#A3265B] text-white dark:bg-[#F56498] dark:text-[#1A0814]'
                      : 'text-[#574146] dark:text-[#C4B7C1]'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Typed Notes
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('freestyle')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    studioMode === 'freestyle'
                      ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                      : 'text-[#574146] dark:text-[#C4B7C1]'
                  }`}
                >
                  <Feather className="w-3.5 h-3.5" />
                  Freestyle Draw
                </button>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowSettingsDrawer((s) => !s)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FCF1F6] dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] cursor-pointer whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                {showSettingsDrawer ? 'Hide Styling' : 'Styling'}
              </motion.button>
            </div>

            {studioMode === 'type' ? (
              <>
                <textarea
                  value={text}
                  onChange={(e) => onChangeText(e.target.value)}
                  rows={11}
                  placeholder="# Lecture Title&#10;1. Main Section&#10;- Key bullet points..."
                  className="w-full p-4 bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl font-mono text-xs leading-relaxed text-[#1F1A1E] dark:text-[#F5EFF3] outline-none focus:border-[#A3265B] resize-y"
                />

                {/* Quick Study Symbols Strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#8A7177] mr-1">Insert:</span>
                  {QUICK_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => onChangeText(`${text}${text.endsWith(' ') || text.endsWith('\n') ? '' : ' '}${sym} `)}
                      className="w-7 h-7 rounded-lg bg-[#FCF1F6] dark:bg-[#25202D] hover:bg-[#F3E7EE] dark:hover:bg-[#322A3E] text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
                    >
                      {sym}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-[#8A7177] dark:text-[#9D8F99] font-mono tabular-nums">
                  <span>
                    {wordCount} words · {parsedLines.length} lines
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#006948] dark:text-[#6EE7B7] font-sans font-medium">
                    <Sparkles className="w-3.5 h-3.5" />
                    Live rendering active
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-4 py-1">
                <p className="text-xs text-[#574146] dark:text-[#B5A8B2] leading-relaxed">
                  Write equations, diagrams, underlines, or freehand notes directly on the paper canvas on the right. Your strokes export directly into PNG &amp; JPG downloads!
                </p>

                {/* Freestyle Instrument Picker */}
                <div className="grid grid-cols-3 gap-2">
                  {FREESTYLE_TOOLS.map((tool) => {
                    const Icon = tool.icon;
                    const active = penTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => handleSelectFreestyleTool(tool.id)}
                        className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#006948] border-[#006948] text-white dark:bg-[#58CD9B] dark:border-[#58CD9B] dark:text-[#072116]'
                            : 'bg-[#FCF1F6] dark:bg-[#231E2B] border-[#EAE0E5] dark:border-[#342D3E] text-[#574146] dark:text-[#C4B7C1]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tool.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Parallel Vertical Lines Sliders for Freestyle Stroke Width & Opacity */}
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Pen Tip Width</span>
                      <span className="font-mono font-bold tabular-nums text-[#A3265B] dark:text-[#FFB1C6]">
                        {brushWidth.toFixed(1)}px
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={brushWidth}
                      min={1}
                      max={18}
                      step={0.5}
                      bars={23}
                      accent="rose"
                      heightClass="h-8"
                      ariaLabel="Freestyle pen tip width"
                      onChange={setBrushWidth}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Stroke Flow Opacity</span>
                      <span className="font-mono font-bold tabular-nums text-[#006948] dark:text-[#6EE7B7]">
                        {Math.round(brushOpacity * 100)}%
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={brushOpacity}
                      min={0.2}
                      max={1}
                      step={0.05}
                      bars={21}
                      accent="emerald"
                      heightClass="h-8"
                      ariaLabel="Freestyle stroke opacity"
                      onChange={setBrushOpacity}
                    />
                  </div>
                </div>

                {/* Undo / Redo / Clear Freestyle Strokes */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE0E5] dark:border-[#342D3E]">
                  <span className="text-xs font-mono text-[#8A7177] tabular-nums">
                    {freestyleStrokes.length} freestyle strokes
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={freestyleStrokes.length === 0}
                      onClick={handleUndoStroke}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FCF1F6] dark:bg-[#25202D] text-[#1F1A1E] dark:text-[#F5EFF3] disabled:opacity-40 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={redoStack.length === 0}
                      onClick={handleRedoStroke}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FCF1F6] dark:bg-[#25202D] text-[#1F1A1E] dark:text-[#F5EFF3] disabled:opacity-40 cursor-pointer"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                      Redo
                    </button>
                    <button
                      type="button"
                      disabled={freestyleStrokes.length === 0}
                      onClick={() => {
                        onChangeFreestyleStrokes([]);
                        setRedoStack([]);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FFDAD6]/70 dark:bg-[#4A1C22] text-[#93000A] dark:text-[#FCA5A5] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <AnimatePresence initial={false}>
            {showSettingsDrawer && (
              <motion.section
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: FLOW_EASE }}
                className="fx-card rounded-2xl p-5 flex flex-col gap-4"
              >
                {/* Paper Style with shared layoutId */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Paper Stock
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(PAPER_STYLES) as PaperStyleId[]).map((pId) => {
                      const active = paper === pId;
                      return (
                        <button
                          key={pId}
                          type="button"
                          onClick={() => onChangePaper(pId)}
                          className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'text-white dark:text-[#072116] font-semibold'
                              : 'bg-[#FCF1F6] dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="hw-paper-pill"
                              transition={FLOW_SPRING}
                              className="absolute inset-0 rounded-lg bg-[#006948] dark:bg-[#58CD9B]"
                            />
                          )}
                          <span className="relative z-10">{PAPER_STYLES[pId].label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ink Color Palette (8 inks including Teal, Sepia, Chalk) */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-[#574146] dark:text-[#C4B7C1]">
                    Fountain &amp; Freestyle Ink
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(INK_COLORS) as InkColorId[]).map((cId) => {
                      const active = ink === cId;
                      return (
                        <motion.button
                          key={cId}
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => onChangeInk(cId)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#A3265B] dark:border-[#F56498] bg-[#FCF1F6] dark:bg-[#291E2D] font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]'
                              : 'border-[#EAE0E5] dark:border-[#342D3E] text-[#574146] dark:text-[#B5A8B2]'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: INK_COLORS[cId].hex }}
                          />
                          {INK_COLORS[cId].label}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* Parallel Vertical Lines Sliders for Handwriting Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Ink Size</span>
                      <span className="font-mono font-semibold tabular-nums text-[#A3265B] dark:text-[#FFB1C6]">
                        {fontSize}px
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={fontSize}
                      min={15}
                      max={32}
                      step={1}
                      bars={19}
                      accent="rose"
                      heightClass="h-7"
                      ariaLabel="Handwriting ink size"
                      onChange={setFontSize}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Line Height</span>
                      <span className="font-mono font-semibold tabular-nums text-[#006948] dark:text-[#6EE7B7]">
                        {lineSpacing}px
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={lineSpacing}
                      min={24}
                      max={46}
                      step={1}
                      bars={19}
                      accent="emerald"
                      heightClass="h-7"
                      ariaLabel="Handwriting line height"
                      onChange={setLineSpacing}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Pen Slant</span>
                      <span className="font-mono font-semibold tabular-nums text-[#D97706] dark:text-[#FBBF24]">
                        {slantDeg > 0 ? `+${slantDeg}°` : `${slantDeg}°`}
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={slantDeg}
                      min={-10}
                      max={10}
                      step={1}
                      bars={19}
                      accent="amber"
                      heightClass="h-7"
                      ariaLabel="Handwriting pen slant angle"
                      onChange={setSlantDeg}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Letter Spacing</span>
                      <span className="font-mono font-semibold tabular-nums text-[#0284C7] dark:text-[#38BDF8]">
                        {letterSpacing.toFixed(1)}px
                      </span>
                    </div>
                    <VerticalBarsSlider
                      value={letterSpacing}
                      min={-1}
                      max={4}
                      step={0.5}
                      bars={19}
                      accent="sky"
                      heightClass="h-7"
                      ariaLabel="Handwriting letter spacing"
                      onChange={setLetterSpacing}
                    />
                  </div>
                </div>

                {/* Ink Pressure / Opacity Vertical Line Control */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#574146] dark:text-[#C4B7C1]">Ink Pressure / Darkness</span>
                    <span className="font-mono font-semibold tabular-nums text-[#574146] dark:text-[#C4B7C1]">
                      {Math.round(inkOpacity * 100)}%
                    </span>
                  </div>
                  <VerticalBarsSlider
                    value={inkOpacity}
                    min={0.5}
                    max={1}
                    step={0.05}
                    bars={25}
                    accent="rose"
                    heightClass="h-7"
                    ariaLabel="Handwriting ink pressure darkness"
                    onChange={setInkOpacity}
                  />
                </div>

                {/* Toggles */}
                <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-[#F0E5EB] dark:border-[#2B2533] text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#1F1A1E] dark:text-[#F5EFF3]">
                    <input
                      type="checkbox"
                      checked={organicJitter}
                      onChange={(e) => setOrganicJitter(e.target.checked)}
                      className="accent-[#A3265B] w-4 h-4 rounded cursor-pointer"
                    />
                    Natural freestyle wobble
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#1F1A1E] dark:text-[#F5EFF3]">
                    <input
                      type="checkbox"
                      checked={showMarginMarks}
                      onChange={(e) => setShowMarginMarks(e.target.checked)}
                      className="accent-[#006948] w-4 h-4 rounded cursor-pointer"
                    />
                    Study margin annotations
                  </label>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* RIGHT PANE: Realistic Paper Sheet + Live Freestyle Canvas Overlay (7 cols) */}
        <div
          className={
            fullscreenSheet
              ? 'fixed inset-0 z-50 bg-[#EDE7EB] dark:bg-[#121016] p-6 overflow-y-auto flex flex-col items-center gap-4'
              : 'xl:col-span-7 flex flex-col gap-4'
          }
        >
          {/* Expanded 8-Style Freestyle Handwriting Selector Bar */}
          <div className="w-full fx-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[#574146] dark:text-[#B5A8B2] mr-1">
                Handwriting Styles:
              </span>
              {(Object.keys(FONT_FAMILIES) as HandwritingFontId[]).map((fId) => {
                const active = font === fId;
                return (
                  <button
                    key={fId}
                    type="button"
                    onClick={() => onChangeFont(fId)}
                    style={{ fontFamily: FONT_FAMILIES[fId].css }}
                    className={`relative px-3 py-1 rounded-lg text-sm transition-colors cursor-pointer ${
                      active
                        ? 'text-white dark:text-[#072116] font-bold'
                        : 'bg-[#FCF1F6] dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="hw-font-pill"
                        transition={FLOW_SPRING}
                        className="absolute inset-0 rounded-lg bg-[#006948] dark:bg-[#58CD9B] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{FONT_FAMILIES[fId].label}</span>
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => setFullscreenSheet((f) => !f)}
              aria-label={fullscreenSheet ? 'Exit fullscreen preview' : 'Fullscreen preview'}
              className="p-1.5 rounded-lg text-[#574146] dark:text-[#C4B7C1] hover:bg-[#FCF1F6] dark:hover:bg-[#25202D] cursor-pointer"
            >
              {fullscreenSheet ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </motion.button>
          </div>

          {/* Paper Canvas Stage */}
          <div className="w-full rounded-2xl bg-[#EFE9EE]/90 dark:bg-[#16131C]/90 border border-[#EAE0E5] dark:border-[#2B2533] p-4 sm:p-8 flex flex-col items-center gap-3 overflow-x-auto">
            {studioMode === 'freestyle' && (
              <div className="text-xs font-semibold text-[#006948] dark:text-[#6EE7B7] bg-white/90 dark:bg-[#231D2D] border border-[#006948]/30 px-3.5 py-1.5 rounded-xl">
                Freestyle Drawing Active — sketch equations, underlines, or handwritten annotations directly on the sheet below
              </div>
            )}

            <motion.div
              ref={sheetRef}
              key={`${paper}-${font}`}
              initial={{ opacity: 0.85, scale: 0.992 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.22, ease: FLOW_EASE }}
              id="handwritten-printable-sheet"
              data-no-wobble="true"
              style={{ ['--hw-font-family' as string]: FONT_FAMILIES[font].css }}
              className={`relative w-full max-w-[660px] min-h-[780px] rounded-sm shadow-[0_20px_45px_-14px_rgba(20,25,35,0.22)] overflow-hidden transition-transform duration-300 ${
                PAPER_STYLES[paper].className
              } ${organicJitter && studioMode !== 'freestyle' ? '-rotate-[0.25deg] hover:rotate-0' : ''}`}
            >
              {showRedMargin && (
                <>
                  <div className="absolute left-3 top-10 flex flex-col gap-12 z-10 pointer-events-none">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="w-3.5 h-3.5 rounded-full bg-[#E1DDD5] shadow-inner"
                      />
                    ))}
                  </div>
                  <div className="absolute left-16 sm:left-20 top-0 bottom-0 w-[1.5px] bg-[#F87171]/60 z-10 pointer-events-none" />
                </>
              )}

              {showMarginMarks && (showRedMargin || isCornell) && (
                <>
                  <div
                    className="hidden sm:flex flex-col items-center absolute left-4 top-28 text-[#DC2626] -rotate-12 select-none pointer-events-none z-20"
                    style={{ fontFamily: FONT_FAMILIES[font].css }}
                  >
                    <span className="font-bold text-base leading-none">KEY!</span>
                    <span className="text-xs text-[#D97706]">★ ★</span>
                  </div>
                  <div
                    className="hidden sm:block absolute left-5 top-[340px] text-[#DC2626] -rotate-12 font-bold text-sm select-none pointer-events-none z-20"
                    style={{ fontFamily: FONT_FAMILIES[font].css }}
                  >
                    EXAM!!
                  </div>
                </>
              )}

              {/* Typed Handwriting Layer */}
              <div
                className={`relative z-10 pt-12 pb-16 pr-7 sm:pr-10 select-none ${
                  isCornell
                    ? 'pl-44 sm:pl-48'
                    : showRedMargin
                      ? 'pl-20 sm:pl-24'
                      : 'pl-8 sm:pl-12'
                }`}
                style={{
                  fontFamily: FONT_FAMILIES[font].css,
                  color: effectiveInkHex,
                  opacity: inkOpacity,
                  fontSize: `${fontSize}px`,
                  lineHeight: `${lineSpacing}px`,
                  letterSpacing: `${letterSpacing}px`,
                  textShadow: isDarkPaper ? '0 0 1.5px rgba(255,255,255,0.2)' : '0 0 0.4px rgba(0,0,0,0.18)',
                }}
              >
                {parsedLines.map((line, index) => {
                  const trimmed = line.trim();
                  if (!trimmed) {
                    return <div key={index} style={{ height: `${Math.round(lineSpacing * 0.6)}px` }} />;
                  }

                  const isHeading = trimmed.startsWith('# ');
                  const isSection = /^\d+\.\s/.test(trimmed);
                  const isCallout = trimmed.startsWith('* ');
                  const tiltDeg = organicJitter ? ((index % 3) - 1) * 0.35 : 0;
                  const transformStr = `rotate(${tiltDeg}deg) skewX(${-slantDeg}deg)`;

                  if (isHeading) {
                    return (
                      <h2
                        key={index}
                        className="font-bold tracking-tight mb-2 inline-block px-1.5 rounded-xs"
                        style={{
                          fontSize: `${Math.round(fontSize * 1.42)}px`,
                          lineHeight: `${Math.round(lineSpacing * 1.25)}px`,
                          transform: transformStr,
                          backgroundColor: isDarkPaper
                            ? 'rgba(250, 204, 21, 0.22)'
                            : 'rgba(254, 240, 138, 0.55)',
                        }}
                      >
                        {trimmed.replace(/^#\s+/, '')}
                      </h2>
                    );
                  }

                  if (isSection) {
                    return (
                      <div
                        key={index}
                        className="font-bold underline decoration-current/40 mt-2"
                        style={{
                          fontSize: `${Math.round(fontSize * 1.15)}px`,
                          transform: transformStr,
                        }}
                      >
                        {trimmed}
                      </div>
                    );
                  }

                  if (isCallout) {
                    return (
                      <div
                        key={index}
                        className={`mt-3 font-bold ${isDarkPaper ? 'text-[#FCD34D]' : 'text-[#B45309]'}`}
                        style={{ transform: `rotate(${tiltDeg - 0.5}deg) skewX(${-slantDeg}deg)` }}
                      >
                        ★ {trimmed.replace(/^\*\s+/, '')}
                      </div>
                    );
                  }

                  return (
                    <p
                      key={index}
                      style={{ transform: transformStr }}
                      className="break-words"
                    >
                      {line}
                    </p>
                  );
                })}
              </div>

              {/* Interactive Freestyle SVG Drawing Layer (always visible; interactive in Freestyle mode) */}
              <svg
                viewBox="0 0 1000 1414"
                preserveAspectRatio="none"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className={`absolute inset-0 w-full h-full z-20 ${
                  studioMode === 'freestyle'
                    ? penTool === 'eraser'
                      ? 'cursor-cell touch-none pointer-events-auto'
                      : 'cursor-crosshair touch-none pointer-events-auto'
                    : 'pointer-events-none'
                }`}
              >
                {allStrokes.map((stroke) => (
                  <path
                    key={stroke.id}
                    d={buildSmoothSvgPath(stroke.points)}
                    fill="none"
                    stroke={stroke.color}
                    strokeWidth={stroke.width * 1.65}
                    strokeOpacity={stroke.opacity}
                    strokeLinecap={stroke.tool === 'highlighter' ? 'butt' : 'round'}
                    strokeLinejoin="round"
                    style={
                      stroke.tool === 'highlighter'
                        ? { mixBlendMode: isDarkPaper ? 'screen' : 'multiply' }
                        : undefined
                    }
                  />
                ))}
              </svg>

              <div className="absolute bottom-0 right-0 w-10 h-10 bg-gradient-to-tl from-black/[0.08] to-transparent pointer-events-none" />
            </motion.div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

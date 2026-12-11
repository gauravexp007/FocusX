import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Copy,
  Download,
  File,
  FileCode2,
  FileText,
  FileUp,
  FolderOpen,
  Grid,
  Link2,
  List,
  Loader2,
  PenTool,
  Plus,
  Search,
  Share2,
  Star,
  ThumbsUp,
  Upload,
  User,
  X,
} from 'lucide-react';
import { NoteField, NoteFormat, StudyNote } from '../types';
import { buildShareableNoteUrl, downloadStudyNote } from '../utils/noteSharing';
import { formatFileSize, PublicUploadItem, searchCommunityUploads } from '../utils/socialService';
import { NotePreviewArt, ScholarAvatar } from './BookCoverArt';
import { DownloadMenu } from './DownloadMenu';
import {
  AnimatedModal,
  FLOW_SPRING,
  flowItem,
  SegmentedControl,
  staggerContainer,
} from './MotionPrimitives';

interface NotesExplorerSectionProps {
  notes: StudyNote[];
  globalSearch: string;
  initialOpenNote?: StudyNote | null;
  onClearInitialOpenNote?: () => void;
  onToggleSave: (noteId: string) => void;
  onToggleUpvote: (noteId: string) => void;
  onIncrementDownload: (noteId: string) => void;
  onAddNote: (note: Omit<StudyNote, 'id'>) => StudyNote;
  onSendToHandwriting: (note: StudyNote) => void;
  onFileUploaded?: (file: File, noteId: string) => void;
  currentAuthorName?: string;
  currentInstitution?: string;
  onOpenUserProfile?: (uid: string) => void;
  onOpenCommunityUpload?: (item: PublicUploadItem) => void;
  onNotify: (msg: string) => void;
}

const FIELDS: Array<'All' | NoteField> = ['All', 'STEM', 'Medicine & Bio', 'Computer Science', 'Economics', 'Humanities'];
const FORMATS: Array<'All' | NoteFormat> = ['All', 'Cornell Format', 'Quick Ref', 'Mind Map', 'Lecture Synthesis'];

const COMMUNITY_KIND_LABELS: Record<PublicUploadItem['kind'], string> = {
  note: 'Study Note',
  document: 'Document',
  file: 'Uploaded File',
  handwriting: 'Handwriting Sheet',
};

const TOP_CONTRIBUTORS = [
  { name: 'Siddharth Rao', meta: "MIT '25 · 8 Notes", karma: '+1.4k', tone: 'emerald' as const },
  { name: 'Clara Oswald', meta: "Oxford '24 · 5 Notes", karma: '+980', tone: 'sky' as const },
  { name: 'Devon Vance', meta: "Yale '26 · 4 Notes", karma: '+840', tone: 'amber' as const },
];

export const NotesExplorerSection: React.FC<NotesExplorerSectionProps> = ({
  notes,
  globalSearch,
  initialOpenNote,
  onClearInitialOpenNote,
  onToggleSave,
  onToggleUpvote,
  onIncrementDownload,
  onAddNote,
  onSendToHandwriting,
  onFileUploaded,
  currentAuthorName,
  currentInstitution,
  onOpenUserProfile,
  onOpenCommunityUpload,
  onNotify,
}) => {
  const [selectedField, setSelectedField] = useState<'All' | NoteField>('All');
  const [selectedFormat, setSelectedFormat] = useState<'All' | NoteFormat>('All');
  const [sortBy, setSortBy] = useState<'rating' | 'downloads' | 'recent'>('rating');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [activeNote, setActiveNote] = useState<StudyNote | null>(null);
  const [shareNoteTarget, setShareNoteTarget] = useState<StudyNote | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newField, setNewField] = useState<NoteField>('STEM');
  const [newFormat, setNewFormat] = useState<NoteFormat>('Cornell Format');
  const [newContent, setNewContent] = useState('');
  const [importedFile, setImportedFile] = useState<File | null>(null);
  const [communityUploads, setCommunityUploads] = useState<PublicUploadItem[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialOpenNote) {
      setActiveNote(initialOpenNote);
      onClearInitialOpenNote?.();
    }
  }, [initialOpenNote, onClearInitialOpenNote]);

  const effectiveSearch = (localSearch || globalSearch).trim().toLowerCase();

  useEffect(() => {
    let cancelled = false;
    setLoadingCommunity(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchCommunityUploads(effectiveSearch);
        if (!cancelled) {
          setCommunityUploads(results);
        }
      } catch {
        if (!cancelled) setCommunityUploads([]);
      } finally {
        if (!cancelled) setLoadingCommunity(false);
      }
    }, effectiveSearch ? 200 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveSearch, notes.length]);

  const filteredNotes = useMemo(() => {
    const list = notes.filter((n) => {
      if (selectedField !== 'All' && n.field !== selectedField) return false;
      if (selectedFormat !== 'All' && n.format !== selectedFormat) return false;
      if (collectionFilter === '__saved__' && !n.saved) return false;
      if (collectionFilter && collectionFilter !== '__saved__' && n.collection !== collectionFilter) return false;
      if (
        effectiveSearch &&
        !n.title.toLowerCase().includes(effectiveSearch) &&
        !n.subtitle.toLowerCase().includes(effectiveSearch) &&
        !n.author.toLowerCase().includes(effectiveSearch)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'downloads') return b.downloads - a.downloads;
      if (sortBy === 'rating') return b.rating - a.rating || b.upvotes - a.upvotes;
      return 0;
    });
  }, [notes, selectedField, selectedFormat, sortBy, collectionFilter, effectiveSearch]);

  const shareUrl = useMemo(
    () => (shareNoteTarget ? buildShareableNoteUrl(shareNoteTarget) : ''),
    [shareNoteTarget]
  );

  const handleOpenShare = (note: StudyNote) => {
    const url = buildShareableNoteUrl(note);
    setShareNoteTarget(note);
    setCopiedLink(false);
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedLink(true);
      onNotify(`Shareable link copied for "${note.title}".`);
    }).catch(() => {});
  };

  const handleCopyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    onNotify('Shareable FocusX note link copied to clipboard.');
  };

  const handleDownloadNote = (note: StudyNote, format: 'md' | 'txt' = 'md') => {
    downloadStudyNote(note, format);
    onIncrementDownload(note.id);
    onNotify(`Downloaded "${note.title}" as .${format}.`);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!newTitle.trim()) {
        setNewTitle(file.name.replace(/\.(md|txt)$/i, ''));
      }
      setNewContent(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUploadNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    const previewMap: Record<NoteField, StudyNote['previewVariant']> = {
      STEM: 'chem',
      'Medicine & Bio': 'bio',
      'Computer Science': 'algo',
      Economics: 'econ',
      Humanities: 'calc',
    };
    const created = onAddNote({
      title: newTitle.trim(),
      subtitle: newSubtitle.trim() || 'Student-authored study synthesis.',
      field: newField,
      format: newFormat,
      pages: Math.max(1, Math.ceil(newContent.length / 600)),
      author: currentAuthorName?.trim() || 'FocusX Scholar',
      institution: currentInstitution?.trim() || 'FocusX Workspace',
      rating: 5.0,
      ratingCount: 1,
      downloads: 1,
      upvotes: 1,
      saved: true,
      collection: 'My Uploads',
      updatedAt: 'Just now',
      previewVariant: previewMap[newField],
      content: newContent.trim(),
    });
    if (importedFile) {
      onFileUploaded?.(importedFile, created.id);
      setImportedFile(null);
    }
    setNewTitle('');
    setNewSubtitle('');
    setNewContent('');
    setShowUploadModal(false);
    // Immediately offer the live shareable link for the newly uploaded note!
    setShareNoteTarget(created);
    setCopiedLink(false);
  };

  const uploadedCount = notes.filter((n) => n.collection === 'My Uploads').length;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Header */}
      <motion.div variants={flowItem} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
            Notes Explorer
          </h1>
          <p className="text-sm text-[#574146] dark:text-[#B5A8B2] mt-1">
            Upload, share live note links, download guides, or send any note straight to FocusX Handwriting Studio.
          </p>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => setShowUploadModal(true)}
          className="inline-flex items-center gap-1.5 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-xs font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-xs"
        >
          <Upload className="w-4 h-4" />
          Upload Study Note
        </motion.button>
      </motion.div>

      {/* Command Search & Filter Strip */}
      <motion.section variants={flowItem} className="fx-card rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="flex items-center bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3.5 py-2 flex-1 focus-within:border-[#A3265B] transition-colors">
            <Search className="w-4 h-4 text-[#8A7177] mr-2 shrink-0" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search study notes, files, documents, courses, or @username..."
              className="w-full bg-transparent text-xs text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value as 'All' | NoteFormat)}
              aria-label="Filter by format"
              className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3 py-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
            >
              {FORMATS.map((f) => (
                <option key={f} value={f} className="bg-white dark:bg-[#1B1722]">
                  {f === 'All' ? 'All Formats' : f}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'rating' | 'downloads' | 'recent')}
              aria-label="Sort notes"
              className="bg-[#FCF1F6] dark:bg-[#231E2B] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl px-3 py-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
            >
              <option value="rating" className="bg-white dark:bg-[#1B1722]">Top Rated</option>
              <option value="downloads" className="bg-white dark:bg-[#1B1722]">Most Downloaded</option>
              <option value="recent" className="bg-white dark:bg-[#1B1722]">Recently Added</option>
            </select>

            <SegmentedControl
              layoutId="notes-view-mode"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { id: 'grid', label: 'Grid', icon: <Grid className="w-3.5 h-3.5" /> },
                { id: 'list', label: 'List', icon: <List className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
        </div>

        {/* Subject Filter Tabs with shared layoutId */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            layoutId="notes-field-filter"
            variant="rose"
            value={collectionFilter ? ('__none__' as 'All' | NoteField) : selectedField}
            onChange={(field) => {
              setSelectedField(field);
              setCollectionFilter(null);
            }}
            options={FIELDS.map((f) => ({
              id: f,
              label: f === 'All' ? 'All Fields' : f,
              count: f === 'All' ? notes.length : undefined,
            }))}
          />

          {collectionFilter && (
            <button
              type="button"
              onClick={() => setCollectionFilter(null)}
              className="text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer"
            >
              Clear collection ({collectionFilter === '__saved__' ? 'Saved' : collectionFilter}) ×
            </button>
          )}
        </div>
      </motion.section>

      {/* Main Split */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Community Uploads + Study Guides */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {(loadingCommunity || communityUploads.length > 0) && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  {effectiveSearch
                    ? `Matching User Uploads (${communityUploads.length})`
                    : `Shared by FocusX Users (${communityUploads.length})`}
                </span>
                <span>Click any uploader to view all their Profile &gt; Uploads</span>
              </div>

              {loadingCommunity && communityUploads.length === 0 ? (
                <div className="fx-card rounded-2xl p-6 flex items-center justify-center gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#A3265B] dark:text-[#FFB1C6]" />
                  <span>Searching user uploads...</span>
                </div>
              ) : (
                <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'flex flex-col gap-3'}>
                  {communityUploads.slice(0, effectiveSearch ? 12 : 4).map((item) => {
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
                      <motion.article
                        key={item.id}
                        whileHover={{ y: -2 }}
                        transition={FLOW_SPRING}
                        onClick={() => onOpenCommunityUpload?.(item)}
                        className="group fx-card hover:border-[#A3265B]/50 dark:hover:border-[#F56498]/50 rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl fx-neu-inset flex items-center justify-center text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                            <KindIcon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                              <strong className="font-semibold text-[#006948] dark:text-[#6EE7B7]">
                                {COMMUNITY_KIND_LABELS[item.kind]}
                              </strong>
                              {item.subject ? ` · ${item.subject}` : ''}
                              {sizeText ? ` · ${sizeText}` : item.pages ? ` · ${item.pages} pgs` : ''}
                            </div>
                            <h3 className="font-display text-sm font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors line-clamp-1 mt-0.5">
                              {item.title}
                            </h3>
                            {(item.subtitle || item.fileName) && (
                              <p className="text-xs text-[#574146] dark:text-[#B5A8B2] mt-1 line-clamp-2">
                                {item.subtitle || item.fileName}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-[#F0E5EB] dark:border-[#2B2533] flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenUserProfile?.(item.ownerId);
                            }}
                            className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                          >
                            <User className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Uploaded by {item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName}
                            </span>
                          </button>
                          <span className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] shrink-0 whitespace-nowrap">
                            Open →
                          </span>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
            <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              High-Yield Study Guides ({filteredNotes.length})
            </span>
            <span>Read, download, share link, or send to handwriting</span>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="fx-card rounded-2xl p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-base font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                No notes match this filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedField('All');
                  setSelectedFormat('All');
                  setCollectionFilter(null);
                  setLocalSearch('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'flex flex-col gap-3'}>
              {filteredNotes.map((note) => (
                <motion.article
                  layout
                  key={note.id}
                  whileHover={{ y: -3 }}
                  transition={FLOW_SPRING}
                  className={`group fx-card hover:border-[#A3265B]/50 dark:hover:border-[#F56498]/50 rounded-2xl transition-colors flex ${
                    viewMode === 'grid' ? 'flex-col' : 'flex-col sm:flex-row'
                  }`}
                >
                  {viewMode === 'grid' && (
                    <div
                      onClick={() => setActiveNote(note)}
                      className="cursor-pointer overflow-hidden rounded-t-2xl"
                    >
                      <div className="transition-transform duration-300 group-hover:scale-[1.03]">
                        <NotePreviewArt variant={note.previewVariant} title={note.title} />
                      </div>
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                        <span className="truncate">
                          <strong className="font-semibold text-[#006948] dark:text-[#6EE7B7]">{note.field}</strong>
                          {' · '}
                          {note.format}
                          {' · '}
                          {note.pages} pgs
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.85 }}
                            onClick={() => handleOpenShare(note)}
                            aria-label="Share note link"
                            title="Copy & preview shareable link"
                            className="p-1.5 rounded-lg text-[#8A7177] hover:text-[#006782] dark:hover:text-[#7DD3FC] hover:bg-[#FCF1F6] dark:hover:bg-[#2A2334] cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </motion.button>
                          <DownloadMenu
                            variant="icon"
                            align="right"
                            ariaLabel={`Download ${note.title}`}
                            options={[
                              {
                                id: 'md',
                                label: 'Markdown Study Note',
                                ext: '.md',
                                description: 'Formatted headings & bullets',
                                icon: <FileCode2 className="w-3.5 h-3.5" />,
                                onSelect: () => handleDownloadNote(note, 'md'),
                              },
                              {
                                id: 'txt',
                                label: 'Plain Text File',
                                ext: '.txt',
                                description: 'Universal clean text',
                                icon: <FileText className="w-3.5 h-3.5" />,
                                onSelect: () => handleDownloadNote(note, 'txt'),
                              },
                            ]}
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.8 }}
                            onClick={() => onToggleSave(note.id)}
                            aria-label={note.saved ? 'Remove bookmark' : 'Bookmark note'}
                            className="p-1.5 rounded-lg text-[#8A7177] hover:text-[#A3265B] dark:hover:text-[#FFB1C6] hover:bg-[#FCF1F6] dark:hover:bg-[#2A2334] cursor-pointer"
                          >
                            {note.saved ? (
                              <BookmarkCheck className="w-3.5 h-3.5 text-[#A3265B] dark:text-[#FFB1C6]" />
                            ) : (
                              <Bookmark className="w-3.5 h-3.5" />
                            )}
                          </motion.button>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-no-wobble="true"
                        onClick={() => setActiveNote(note)}
                        className="text-left mt-1 block w-full cursor-pointer"
                      >
                        <h3 className="font-display text-sm font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors line-clamp-1">
                          {note.title}
                        </h3>
                        <p className="text-xs text-[#574146] dark:text-[#B5A8B2] mt-1 line-clamp-2">
                          {note.subtitle}
                        </p>
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[#F0E5EB] dark:border-[#2B2533] flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <ScholarAvatar name={note.author} size="sm" tone="sky" />
                        <span className="truncate font-medium text-[#1F1A1E] dark:text-[#F5EFF3]">
                          {note.author}{' '}
                          <span className="text-[#8A7177] font-normal">({note.institution})</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-0.5 text-[#B45309] dark:text-[#FCD34D] font-semibold">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {note.rating.toFixed(1)}
                        </span>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={() => onToggleUpvote(note.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                            note.upvoted
                              ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                              : 'bg-[#FCF1F6] dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E]'
                          }`}
                        >
                          <ThumbsUp className="w-3 h-3" />
                          {note.upvotes}
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-5">
          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#006782] dark:text-[#7DD3FC]" />
              Saved Collections
            </h2>

            <div className="flex flex-col gap-2 text-xs">
              {[
                { key: 'My Uploads', label: 'My Uploaded Notes', count: uploadedCount },
                { key: '__saved__', label: 'All Bookmarked Guides', count: notes.filter((n) => n.saved).length },
                { key: 'Biochem Midterm II', label: 'Biochem Midterm II', count: notes.filter((n) => n.collection === 'Biochem Midterm II').length },
                { key: 'Algorithm Interviews', label: 'Algorithm Interviews', count: notes.filter((n) => n.collection === 'Algorithm Interviews').length },
              ].map((col) => {
                const active = collectionFilter === col.key;
                return (
                  <motion.button
                    key={col.key}
                    type="button"
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setCollectionFilter(active ? null : col.key)}
                    className={`p-3 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FFB9F9]/55 dark:bg-[#F56498]/25 text-[#1F1A1E] dark:text-[#F5EFF3] font-semibold'
                        : 'bg-[#FCF1F6] dark:bg-[#231E2B] hover:bg-[#F3E7EE] dark:hover:bg-[#2C2536] text-[#1F1A1E] dark:text-[#F5EFF3]'
                    }`}
                  >
                    <span className="truncate font-medium">{col.label}</span>
                    <span className="font-mono text-[#8A7177] dark:text-[#9D8F99] tabular-nums shrink-0">
                      {col.count} guides
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </section>

          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#B45309] dark:text-[#FCD34D]" />
                Top Contributors
              </h2>
              <span className="text-xs text-[#8A7177] dark:text-[#9D8F99]">This Week</span>
            </div>

            <div className="flex flex-col divide-y divide-[#F0E5EB] dark:divide-[#2B2533]">
              {TOP_CONTRIBUTORS.map((c, idx) => (
                <div key={c.name} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#8A7177] w-4">#{idx + 1}</span>
                    <ScholarAvatar name={c.name} size="sm" tone={c.tone} />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">{c.name}</div>
                      <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">{c.meta}</div>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#006948] dark:text-[#6EE7B7] shrink-0">
                    {c.karma}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </motion.div>

      {/* Animated Note Reader Modal (with Share Link & Download .md/.txt) */}
      <AnimatedModal open={Boolean(activeNote)} onClose={() => setActiveNote(null)} maxWidthClass="max-w-2xl">
        {activeNote && (
          <div className="max-h-[85vh] flex flex-col">
            <div className="p-5 border-b border-[#F0E5EB] dark:border-[#2B2533] flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  {activeNote.field} · {activeNote.format} · By {activeNote.author} ({activeNote.institution})
                </div>
                <h2 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-1">
                  {activeNote.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveNote(null)}
                className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#1F1A1E] dark:text-[#EDE6EB]">
                {activeNote.content}
              </pre>
            </div>

            <div className="p-4 border-t border-[#F0E5EB] dark:border-[#2B2533] bg-[#FCF1F6] dark:bg-[#17141C] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#574146] dark:text-[#B5A8B2] font-mono">
                <Download className="w-3.5 h-3.5" />
                <span>{activeNote.downloads.toLocaleString()} downloads</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleOpenShare(activeNote)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#342D3E] text-[#006782] dark:text-[#7DD3FC] cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Share Link
                </motion.button>
                <DownloadMenu
                  variant="subtle"
                  align="right"
                  direction="up"
                  ariaLabel="Download study note"
                  options={[
                    {
                      id: 'md',
                      label: 'Markdown Study Note',
                      ext: '.md',
                      description: 'Formatted headings & bullets',
                      icon: <FileCode2 className="w-3.5 h-3.5" />,
                      onSelect: () => handleDownloadNote(activeNote, 'md'),
                    },
                    {
                      id: 'txt',
                      label: 'Plain Text File',
                      ext: '.txt',
                      description: 'Universal clean text',
                      icon: <FileText className="w-3.5 h-3.5" />,
                      onSelect: () => handleDownloadNote(activeNote, 'txt'),
                    },
                  ]}
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    navigator.clipboard?.writeText(activeNote.content).catch(() => {});
                    onNotify('Copied study note text to clipboard.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#342D3E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    const target = activeNote;
                    setActiveNote(null);
                    onSendToHandwriting(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Handwrite
                </motion.button>
              </div>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Shareable Link Modal */}
      <AnimatedModal
        open={Boolean(shareNoteTarget)}
        onClose={() => setShareNoteTarget(null)}
        maxWidthClass="max-w-lg"
      >
        {shareNoteTarget && (
          <div className="p-5 sm:p-6 overflow-y-auto flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006782] dark:text-[#7DD3FC]">
                  <Link2 className="w-3.5 h-3.5" />
                  FocusX Shareable Note Link
                </span>
                <h2 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-0.5">
                  {shareNoteTarget.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShareNoteTarget(null)}
                className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#574146] dark:text-[#B5A8B2] leading-relaxed">
              Anyone with this link can open, read, download, or convert this exact uploaded study note in FocusX.
            </p>

            <div className="flex items-center gap-2 bg-[#FCF1F6] dark:bg-[#191522] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl p-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Shareable note URL"
                className="flex-1 bg-transparent px-2 text-xs font-mono text-[#1F1A1E] dark:text-[#F5EFF3] outline-none truncate"
              />
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={handleCopyShareUrl}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  copiedLink
                    ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                    : 'bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814]'
                }`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Link Copied' : 'Copy Link'}
              </motion.button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <DownloadMenu
                variant="subtle"
                align="left"
                direction="up"
                ariaLabel="Download shared note"
                options={[
                  {
                    id: 'md',
                    label: 'Markdown Study Note',
                    ext: '.md',
                    icon: <FileCode2 className="w-3.5 h-3.5" />,
                    onSelect: () => handleDownloadNote(shareNoteTarget, 'md'),
                  },
                  {
                    id: 'txt',
                    label: 'Plain Text File',
                    ext: '.txt',
                    icon: <FileText className="w-3.5 h-3.5" />,
                    onSelect: () => handleDownloadNote(shareNoteTarget, 'txt'),
                  },
                ]}
              />
              <button
                type="button"
                onClick={() => setShareNoteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Animated Upload Note Modal (supports typing OR uploading .md/.txt file) */}
      <AnimatedModal open={showUploadModal} onClose={() => setShowUploadModal(false)} maxWidthClass="max-w-lg">
        <div className="p-5 sm:p-6 overflow-y-auto flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Upload &amp; Share Study Note
            </h2>
            <button
              type="button"
              onClick={() => setShowUploadModal(false)}
              className="p-1.5 rounded-lg text-[#8A7177] hover:bg-[#F3E7EE] dark:hover:bg-[#2A2432] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            ref={fileUploadRef}
            type="file"
            accept=".md,.txt,text/plain,text/markdown"
            onChange={handleFileImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileUploadRef.current?.click()}
            className="w-full py-2.5 px-3.5 rounded-xl border border-dashed border-[#A3265B]/45 dark:border-[#F56498]/50 bg-[#FCF1F6]/70 dark:bg-[#241E2F] text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Import from .md or .txt file (optional)
          </button>

          <form onSubmit={handleUploadNote} className="flex flex-col gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Note Title (e.g., Quantum Mechanics: Wave Functions)"
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
            />
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Short summary of key topics covered..."
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newField}
                onChange={(e) => setNewField(e.target.value as NoteField)}
                className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {FIELDS.filter((f) => f !== 'All').map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <select
                value={newFormat}
                onChange={(e) => setNewFormat(e.target.value as NoteFormat)}
                className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-2 text-sm text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {FORMATS.filter((f) => f !== 'All').map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={6}
              required
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="# Heading&#10;1. Key Concept&#10;- Bullet detail..."
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#1F1A1E] dark:text-[#F5EFF3] outline-none resize-none"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Publish &amp; Get Share Link
              </motion.button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </motion.div>
  );
};

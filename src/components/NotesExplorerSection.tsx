import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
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
  Globe,
  Grid,
  Link2,
  List,
  Loader2,
  Lock,
  PenTool,
  Plus,
  Search,
  Share2,
  ShieldBan,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { NoteField, NoteFormat, NoteVisibility, StudyNote, UserPreferences } from '../types';
import { INITIAL_PREFERENCES } from '../data/initialData';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import { buildShareableNoteUrl, downloadStudyNote } from '../utils/noteSharing';
import {
  fetchApprovedPrivateUploadContent,
  fetchSocialGraphForUser,
  followUserAccount,
  FollowUserSummary,
  formatFileSize,
  PublicUploadItem,
  searchCommunityUploads,
  unfollowUserAccount,
} from '../utils/socialService';
import {
  computeUserStorageSummary,
  formatStorageBytes,
  loadDocumentBlobFromDatabase,
  validateFileUploadQuota,
} from '../utils/documentBlobStore';
import { ScholarAvatar } from './BookCoverArt';
import { NoteContentPreview } from './NoteContentPreview';
import { NotePaperReaderModal, PaperReaderDocument } from './NotePaperReaderModal';
import { DownloadMenu } from './DownloadMenu';
import {
  AnimatedModal,
  FLOW_SPRING,
  flowItem,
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
  onDeleteNote?: (noteId: string) => void;
  onSendToHandwriting: (note: StudyNote) => void;
  onFileUploaded?: (
    file: File,
    noteId: string,
    options?: {
      visibility: NoteVisibility;
      allowDownload?: boolean;
      title?: string;
      subtitle?: string;
      subject?: string;
      content?: string;
      pages?: number;
    }
  ) => void;
  onToggleNoteDownloadPermission?: (noteId: string, allowDownload: boolean) => void;
  onSaveCommunityUpload?: (item: PublicUploadItem) => void;
  currentUserId?: string | null;
  currentUserPrefs?: UserPreferences;
  currentAuthorName?: string;
  currentInstitution?: string;
  onRequireAuth?: () => void;
  onOpenUserProfile?: (uid: string) => void;
  onOpenCommunityUpload?: (item: PublicUploadItem) => void;
  approvedUploadIds?: Set<string>;
  onGoBack?: () => void;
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

const CONTRIBUTOR_TONES = ['emerald', 'sky', 'amber'] as const;

export const NotesExplorerSection: React.FC<NotesExplorerSectionProps> = ({
  notes,
  globalSearch,
  initialOpenNote,
  onClearInitialOpenNote,
  onToggleSave,
  onToggleUpvote,
  onIncrementDownload,
  onAddNote,
  onDeleteNote,
  onSendToHandwriting,
  onFileUploaded,
  onToggleNoteDownloadPermission,
  onSaveCommunityUpload,
  currentUserId,
  currentUserPrefs,
  currentAuthorName,
  currentInstitution,
  onRequireAuth,
  onOpenUserProfile,
  onOpenCommunityUpload,
  approvedUploadIds,
  onGoBack,
  onNotify,
}) => {
  const { user: authUser } = useFirebaseAuth();
  const [noteScope, setNoteScope] = useState<'all' | 'following' | 'mine' | 'saved'>('all');
  const [selectedField, setSelectedField] = useState<'All' | NoteField>('All');
  const [selectedFormat, setSelectedFormat] = useState<'All' | NoteFormat>('All');
  const [sortBy, setSortBy] = useState<'rating' | 'downloads' | 'recent'>('rating');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
  const [followingAuthorFilter, setFollowingAuthorFilter] = useState<string | null>(null);
  const [followingUsers, setFollowingUsers] = useState<FollowUserSummary[]>([]);
  const [followBusyUid, setFollowBusyUid] = useState<string | null>(null);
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
  const [newVisibility, setNewVisibility] = useState<NoteVisibility>('public');
  const [newAllowDownload, setNewAllowDownload] = useState<boolean>(true);
  const [importedFile, setImportedFile] = useState<File | null>(null);
  const [communityUploads, setCommunityUploads] = useState<PublicUploadItem[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [activeCommunityReader, setActiveCommunityReader] = useState<{
    upload: PublicUploadItem;
    content: string;
    downloadURL: string;
    fileName: string;
  } | null>(null);
  const [openingUploadId, setOpeningUploadId] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  // Load followed scholars for the Following notes feed & one-click Follow buttons
  useEffect(() => {
    if (!currentUserId) {
      setFollowingUsers([]);
      return;
    }
    let cancelled = false;
    fetchSocialGraphForUser(currentUserId)
      .then((graph) => {
        if (!cancelled) setFollowingUsers(graph.following);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  const followingIds = useMemo(
    () => new Set(followingUsers.map((u) => u.uid)),
    [followingUsers]
  );

  const handleToggleFollowAuthor = async (target: FollowUserSummary) => {
    if (!authUser) {
      onNotify('Please sign in to follow FocusX scholars.');
      onRequireAuth?.();
      return;
    }
    if (target.uid === authUser.uid) return;
    const isCurrentlyFollowing = followingIds.has(target.uid);
    setFollowBusyUid(target.uid);
    try {
      if (isCurrentlyFollowing) {
        const ok = await unfollowUserAccount(authUser, target.uid);
        if (ok) {
          setFollowingUsers((prev) => prev.filter((u) => u.uid !== target.uid));
          if (followingAuthorFilter === target.uid) setFollowingAuthorFilter(null);
          onNotify(`Unfollowed @${target.username || target.displayName}.`);
        }
      } else {
        const ok = await followUserAccount(
          authUser,
          currentUserPrefs || INITIAL_PREFERENCES,
          target
        );
        if (ok) {
          setFollowingUsers((prev) =>
            prev.some((u) => u.uid === target.uid) ? prev : [target, ...prev]
          );
          onNotify(
            `Following @${target.username || target.displayName} — their notes are now in your Following tab.`
          );
        }
      }
    } finally {
      setFollowBusyUid(null);
    }
  };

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

  const isNoteOwnedByUser = (n: StudyNote) =>
    n.collection === 'My Uploads' || (Boolean(currentUserId) && n.ownerId === currentUserId);

  const canDownloadNote = (n: StudyNote) => isNoteOwnedByUser(n) || n.allowDownload !== false;

  const savedUploadIds = useMemo(() => {
    const ids = new Set<string>();
    notes.forEach((n) => {
      if (n.saved) {
        ids.add(n.id);
        if (n.sourceUploadId) ids.add(n.sourceUploadId);
      }
    });
    return ids;
  }, [notes]);

  const myOwnCloudUploads = useMemo(
    () => (currentUserId ? communityUploads.filter((u) => u.ownerId === currentUserId) : []),
    [communityUploads, currentUserId]
  );

  const followingCloudUploads = useMemo(
    () =>
      communityUploads.filter(
        (u) =>
          followingIds.has(u.ownerId) &&
          (!followingAuthorFilter || u.ownerId === followingAuthorFilter)
      ),
    [communityUploads, followingAuthorFilter, followingIds]
  );

  const visibleCommunityUploads = useMemo(() => {
    if (noteScope === 'following') return followingCloudUploads;
    if (noteScope === 'mine') return myOwnCloudUploads;
    if (noteScope === 'saved') {
      return communityUploads.filter((u) => savedUploadIds.has(u.id));
    }
    return communityUploads;
  }, [communityUploads, followingCloudUploads, myOwnCloudUploads, noteScope, savedUploadIds]);

  const exploreAllCount = useMemo(() => {
    const ids = new Set<string>();
    notes.forEach((n) => {
      ids.add(n.sourceUploadId || n.id);
    });
    communityUploads.forEach((u) => {
      ids.add(u.id);
    });
    return ids.size;
  }, [communityUploads, notes]);

  const myNotesCount = useMemo(() => {
    const localIds = new Set(notes.filter(isNoteOwnedByUser).map((n) => n.sourceUploadId || n.id));
    myOwnCloudUploads.forEach((u) => localIds.add(u.id));
    return localIds.size;
  }, [myOwnCloudUploads, notes, currentUserId]);

  const savedNotesCount = useMemo(() => notes.filter((n) => n.saved).length, [notes]);

  const followingUploadsTotalCount = useMemo(
    () => communityUploads.filter((u) => followingIds.has(u.ownerId)).length,
    [communityUploads, followingIds]
  );

  const customCollections = useMemo(() => {
    const counts = new Map<string, number>();
    notes.forEach((n) => {
      if (n.collection && n.collection !== 'My Uploads') {
        counts.set(n.collection, (counts.get(n.collection) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).map(([label, count]) => ({
      key: label,
      label,
      count,
    }));
  }, [notes]);

  const topContributors = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; handle: string; count: number; latestMs: number }
    >();
    communityUploads.forEach((u) => {
      const existing = map.get(u.ownerId);
      if (existing) {
        existing.count += 1;
        existing.latestMs = Math.max(existing.latestMs, u.createdAtMs || 0);
      } else {
        map.set(u.ownerId, {
          uid: u.ownerId,
          name: u.ownerName || `@${u.ownerUsername}`,
          handle: u.ownerUsername ? `@${u.ownerUsername}` : '',
          count: 1,
          latestMs: u.createdAtMs || 0,
        });
      }
    });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.latestMs - a.latestMs)
      .slice(0, 5)
      .map((entry, idx) => ({
        ...entry,
        meta: `${entry.handle ? `${entry.handle} · ` : ''}${entry.count} ${entry.count === 1 ? 'Note' : 'Notes'}`,
        tone: CONTRIBUTOR_TONES[idx % CONTRIBUTOR_TONES.length],
      }));
  }, [communityUploads]);

  const filteredNotes = useMemo(() => {
    if (noteScope === 'following') {
      return notes.filter(
        (n) =>
          Boolean(n.ownerId) &&
          followingIds.has(n.ownerId!) &&
          (!followingAuthorFilter || n.ownerId === followingAuthorFilter)
      );
    }
    const list = notes.filter((n) => {
      if (noteScope === 'mine' && !isNoteOwnedByUser(n)) return false;
      if (noteScope === 'saved' && !n.saved) return false;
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
  }, [notes, noteScope, selectedField, selectedFormat, sortBy, collectionFilter, effectiveSearch, currentUserId, followingIds, followingAuthorFilter]);

  const shareUrl = useMemo(
    () => (shareNoteTarget ? buildShareableNoteUrl(shareNoteTarget) : ''),
    [shareNoteTarget]
  );

  const handleOpenShare = (note: StudyNote) => {
    if (note.visibility === 'private') {
      onNotify(
        'This note is private. Others can request access and open it once you approve in Notifications.'
      );
      return;
    }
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
    if (!canDownloadNote(note)) {
      onNotify('The owner has disabled downloads for this note.');
      return;
    }
    downloadStudyNote(note, format);
    onIncrementDownload(note.id);
    onNotify(`Downloaded "${note.title}" as .${format}.`);
  };

  const myStorageSummary = useMemo(
    () => computeUserStorageSummary(myOwnCloudUploads, notes, currentUserId),
    [currentUserId, myOwnCloudUploads, notes]
  );

  const handleOpenCommunityItemDirectly = async (item: PublicUploadItem) => {
    const isOwner = Boolean(currentUserId && item.ownerId === currentUserId);
    const isPrivate = item.visibility === 'private' || item.requiresCode;
    const isKnownApproved = Boolean(approvedUploadIds?.has(item.id));

    if (!isPrivate) {
      setActiveCommunityReader({
        upload: item,
        content: item.content || '',
        downloadURL: item.downloadURL || '',
        fileName: item.fileName || '',
      });
      return;
    }

    if (!authUser) {
      onOpenCommunityUpload?.(item);
      return;
    }

    setOpeningUploadId(item.id);
    try {
      const unlocked = await fetchApprovedPrivateUploadContent(authUser, item);
      if (unlocked.unlocked || isOwner || isKnownApproved) {
        setActiveCommunityReader({
          upload: item,
          content: unlocked.content || item.content || '',
          downloadURL: unlocked.downloadURL || item.downloadURL || '',
          fileName: unlocked.fileName || item.fileName || '',
        });
      } else {
        // Locked private note without owner approval yet — show access request modal
        onOpenCommunityUpload?.(item);
      }
    } finally {
      setOpeningUploadId(null);
    }
  };

  const handleDownloadCommunityReaderFile = async (
    item: PublicUploadItem,
    content: string,
    downloadURL: string,
    fileName: string
  ) => {
    const isOwner = Boolean(currentUserId && item.ownerId === currentUserId);
    if (!isOwner && item.allowDownload === false) {
      onNotify('The owner has disabled downloads for this note.');
      return;
    }
    if (downloadURL) {
      const a = document.createElement('a');
      a.href = downloadURL;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = fileName || item.title || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (item.hasBlob || fileName) {
      const blobRec = await loadDocumentBlobFromDatabase(item.id);
      if (blobRec) {
        const blob = new Blob([blobRec.buffer], {
          type: blobRec.mimeType || item.mimeType || 'application/octet-stream',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = blobRec.fileName || fileName || `${item.title}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        onNotify(`Downloaded "${a.download}".`);
        return;
      }
    }
    if (content) {
      const blob = new Blob([`${item.title}\n\n${content}`], {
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
      onNotify(`Downloaded "${item.title}.md".`);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const quotaCheck = validateFileUploadQuota(file, myStorageSummary.usedBytes);
    if (!quotaCheck.ok) {
      onNotify(quotaCheck.message || 'This file exceeds the 10 MB upload or 50 MB account storage limit.');
      return;
    }

    setImportedFile(file);
    if (!newTitle.trim()) {
      setNewTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    const isTextLike =
      file.type.startsWith('text/') || /\.(md|markdown|txt|csv|json)$/i.test(file.name);
    if (isTextLike) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        setNewContent(text.slice(0, 18000));
      };
      reader.readAsText(file);
    }
  };

  const handleUploadNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || (!newContent.trim() && !importedFile)) return;

    const isPrivate = newVisibility === 'private';

    const previewMap: Record<NoteField, StudyNote['previewVariant']> = {
      STEM: 'chem',
      'Medicine & Bio': 'bio',
      'Computer Science': 'algo',
      Economics: 'econ',
      Humanities: 'calc',
    };
    const created = onAddNote({
      title: newTitle.trim(),
      subtitle:
        newSubtitle.trim() ||
        (importedFile ? `Uploaded file · ${importedFile.name}` : 'Student-authored study synthesis.'),
      field: newField,
      format: newFormat,
      pages: Math.max(1, Math.ceil(Math.max(1, newContent.length) / 600)),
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
      visibility: newVisibility,
      allowDownload: newAllowDownload,
      ownerId: currentUserId || undefined,
      fileName: importedFile?.name,
      mimeType: importedFile?.type || undefined,
      sizeBytes: importedFile?.size,
      hasBlob: Boolean(importedFile),
    });
    if (importedFile) {
      onFileUploaded?.(importedFile, created.id, {
        visibility: newVisibility,
        allowDownload: newAllowDownload,
        title: created.title,
        subtitle: created.subtitle,
        subject: created.field,
        content: created.content,
        pages: created.pages,
      });
      setImportedFile(null);
    }
    setNewTitle('');
    setNewSubtitle('');
    setNewContent('');
    setNewVisibility('public');
    setNewAllowDownload(true);
    setShowUploadModal(false);

    if (!isPrivate) {
      setShareNoteTarget(created);
      setCopiedLink(false);
    }
  };

  const uploadedCount = myNotesCount;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-4"
    >
      {/* Compact Single-Row Header */}
      <motion.div variants={flowItem} className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {onGoBack && (
            <button
              type="button"
              onClick={() => {
                if (localSearch.trim()) {
                  setLocalSearch('');
                } else if (collectionFilter) {
                  setCollectionFilter(null);
                } else if (followingAuthorFilter) {
                  setFollowingAuthorFilter(null);
                } else if (noteScope !== 'all') {
                  setNoteScope('all');
                } else {
                  onGoBack();
                }
              }}
              aria-label="Go back"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold fx-neu-raised text-[#1F1A1E] dark:text-[#F5EFF3] hover:text-[#A3265B] dark:hover:text-[#FFB1C6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1F1A1E] dark:text-[#F5EFF3] leading-tight truncate">
              Notes Explorer
            </h1>
            <p className="hidden sm:block text-xs text-[#6D5B63] dark:text-[#A295A8] truncate">
              Click any note to open directly, bookmark, or share.
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => setShowUploadModal(true)}
          className="inline-flex items-center gap-1.5 bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:hover:bg-[#FF7AA9] dark:text-[#1A0814] text-xs font-semibold px-3.5 py-2 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
        >
          <Upload className="w-3.5 h-3.5" />
          Upload Note
        </motion.button>
      </motion.div>

      {/* Unified Compact Toolbar: Scope Tabs + Search/Filters + Subject Strip */}
      <motion.section
        variants={flowItem}
        className="fx-card rounded-2xl px-3.5 py-2.5 flex flex-col gap-2"
      >
        {/* Row 1: Scope Tabs (left) + Compact Search, Format, Sort & View Toggle (right) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAE0E5]/80 dark:border-white/[0.07]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {([
              { id: 'all', label: 'Explore All', count: exploreAllCount },
              { id: 'following', label: 'Following', count: followingUploadsTotalCount },
              { id: 'mine', label: 'My Notes', count: myNotesCount },
              { id: 'saved', label: 'Saved', count: savedNotesCount },
            ] as const).map((tab) => {
              const active = noteScope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setNoteScope(tab.id);
                    setCollectionFilter(null);
                    setFollowingAuthorFilter(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                      : 'text-[#574146] dark:text-[#B5A8B2] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-mono tabular-nums ${
                      active ? 'opacity-85' : 'text-[#8A7177] dark:text-[#8E8195]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 flex-1 sm:flex-initial justify-end min-w-0">
            <div className="flex items-center bg-[#FCF1F6]/80 dark:bg-white/[0.04] border border-[#EAE0E5] dark:border-white/[0.09] rounded-lg px-2.5 h-8 flex-1 sm:flex-initial sm:w-52 lg:w-60 focus-within:border-[#A3265B] dark:focus-within:border-[#F56498] transition-colors">
              <Search className="w-3.5 h-3.5 text-[#8A7177] mr-1.5 shrink-0" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search notes, files, @user..."
                className="w-full bg-transparent text-xs text-[#1F1A1E] dark:text-[#F5EFF3] placeholder:text-[#8A7177] outline-none min-w-0"
              />
              {localSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  aria-label="Clear search"
                  className="ml-1 text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value as 'All' | NoteFormat)}
              aria-label="Filter by format"
              className="h-8 bg-[#FCF1F6]/80 dark:bg-white/[0.04] border border-[#EAE0E5] dark:border-white/[0.09] rounded-lg px-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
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
              className="h-8 bg-[#FCF1F6]/80 dark:bg-white/[0.04] border border-[#EAE0E5] dark:border-white/[0.09] rounded-lg px-2 text-xs font-medium text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
            >
              <option value="rating" className="bg-white dark:bg-[#1B1722]">Top Rated</option>
              <option value="downloads" className="bg-white dark:bg-[#1B1722]">Most Downloaded</option>
              <option value="recent" className="bg-white dark:bg-[#1B1722]">Recently Added</option>
            </select>

            <div
              className="inline-flex items-center h-8 p-0.5 rounded-lg bg-[#FCF1F6]/80 dark:bg-white/[0.04] border border-[#EAE0E5] dark:border-white/[0.09] shrink-0"
              role="group"
              aria-label="View layout"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                aria-label="Grid view"
                className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-white/[0.14] text-[#1F1A1E] dark:text-white shadow-2xs'
                    : 'text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-white'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                aria-label="List view"
                className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-white/[0.14] text-[#1F1A1E] dark:text-white shadow-2xs'
                    : 'text-[#8A7177] hover:text-[#1F1A1E] dark:hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Clean Inline Subject Strip (no nested heavy pill container) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {FIELDS.map((field) => {
              const active = !collectionFilter && selectedField === field;
              return (
                <button
                  key={field}
                  type="button"
                  onClick={() => {
                    setSelectedField(field);
                    setCollectionFilter(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#A3265B]/12 text-[#A3265B] dark:bg-[#F56498]/18 dark:text-[#FFB1C6]'
                      : 'text-[#6D5B63] dark:text-[#A295A8] hover:text-[#1F1A1E] dark:hover:text-[#F5EFF3] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{field === 'All' ? 'All Fields' : field}</span>
                  {field === 'All' && (
                    <span className="font-mono tabular-nums opacity-75">
                      {filteredNotes.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {collectionFilter && (
            <button
              type="button"
              onClick={() => setCollectionFilter(null)}
              className="text-[11px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Clear ({collectionFilter === '__saved__' ? 'Saved' : collectionFilter}) ×
            </button>
          )}
        </div>

        {/* Followed Scholars Quick Filter (inline inside toolbar when Following tab is active) */}
        {noteScope === 'following' && (
          <div className="pt-2 border-t border-[#EAE0E5]/80 dark:border-white/[0.07] flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#6D5B63] dark:text-[#A295A8] inline-flex items-center gap-1 shrink-0">
              <Users className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
              Following ({followingUsers.length}):
            </span>
            {followingUsers.length === 0 ? (
              <span className="text-[11px] text-[#8A7177] dark:text-[#9D8F99]">
                Follow scholars on any note card or profile to filter their uploads here.
              </span>
            ) : (
              <>
                {followingUsers.map((person) => {
                  const active = followingAuthorFilter === person.uid;
                  return (
                    <button
                      key={person.uid}
                      type="button"
                      onClick={() =>
                        setFollowingAuthorFilter(active ? null : person.uid)
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                          : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#1F1A1E] dark:text-[#F5EFF3] hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                      }`}
                    >
                      {person.photoURL ? (
                        <img
                          src={person.photoURL}
                          alt={person.displayName}
                          referrerPolicy="no-referrer"
                          className="w-3.5 h-3.5 rounded-full object-cover"
                        />
                      ) : (
                        <User className="w-3 h-3" />
                      )}
                      <span>@{person.username || person.displayName}</span>
                    </button>
                  );
                })}
                {followingAuthorFilter && (
                  <button
                    type="button"
                    onClick={() => setFollowingAuthorFilter(null)}
                    className="text-[11px] font-semibold text-[#006948] dark:text-[#58CD9B] hover:underline cursor-pointer"
                  >
                    All
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </motion.section>

      {/* Main Split */}
      <motion.div variants={flowItem} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Community Uploads + Study Guides */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {(loadingCommunity || visibleCommunityUploads.length > 0) && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  {noteScope === 'following'
                    ? `Notes from Followed Scholars (${visibleCommunityUploads.length})`
                    : noteScope === 'mine'
                      ? `My Cloud Uploads (${visibleCommunityUploads.length})`
                      : noteScope === 'saved'
                        ? `Saved Community Uploads (${visibleCommunityUploads.length})`
                        : effectiveSearch
                          ? `Matching User Uploads (${visibleCommunityUploads.length})`
                          : `Shared by FocusX Users (${visibleCommunityUploads.length})`}
                </span>
                <span>Click anywhere on a note to open it directly</span>
              </div>

              {loadingCommunity && visibleCommunityUploads.length === 0 ? (
                <div className="fx-card rounded-2xl p-6 flex items-center justify-center gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#A3265B] dark:text-[#FFB1C6]" />
                  <span>Searching user uploads...</span>
                </div>
              ) : (
                <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3' : 'flex flex-col gap-2.5'}>
                  {visibleCommunityUploads.slice(0, effectiveSearch || noteScope !== 'all' ? 12 : 9).map((item) => {
                    const sizeText = formatFileSize(item.sizeBytes);
                    const isItemSaved = savedUploadIds.has(item.id);
                    const isOwner = Boolean(currentUserId && item.ownerId === currentUserId);
                    const isApprovedForViewer = Boolean(
                      item.requiresCode && !isOwner && approvedUploadIds?.has(item.id)
                    );
                    const isLockedForViewer = item.requiresCode && !isOwner && !isApprovedForViewer;
                    const isOpening = openingUploadId === item.id;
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
                        onClick={() => void handleOpenCommunityItemDirectly(item)}
                        className="group fx-card hover:border-[#A3265B]/50 dark:hover:border-[#F56498]/50 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer transition-colors"
                      >
                        {viewMode === 'grid' && (
                          <div className="relative overflow-hidden">
                            <div className="transition-transform duration-300 group-hover:scale-[1.02]">
                              <NoteContentPreview
                                title={item.title}
                                subtitle={item.subtitle}
                                content={item.content}
                                fileName={item.fileName}
                                downloadURL={item.downloadURL}
                                previewThumb={item.previewThumb}
                                blobUploadId={item.hasBlob || item.fileName ? item.id : undefined}
                                pages={item.pages}
                                format={COMMUNITY_KIND_LABELS[item.kind]}
                                visibility={item.visibility}
                                isLocked={isLockedForViewer}
                              />
                            </div>
                            {isOpening && (
                              <div className="absolute inset-0 bg-black/35 backdrop-blur-[1px] flex items-center justify-center">
                                <Loader2 className="w-4 h-4 text-white animate-spin" />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                          <div className="flex items-start gap-2">
                            {viewMode === 'list' && (
                              <div className="w-8 h-8 rounded-lg fx-neu-inset flex items-center justify-center text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                                <KindIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#8A7177] dark:text-[#9D8F99]">
                                <span className="truncate">
                                  <strong className="font-semibold text-[#006948] dark:text-[#6EE7B7]">
                                    {COMMUNITY_KIND_LABELS[item.kind]}
                                  </strong>
                                  {item.subject ? ` · ${item.subject}` : ''}
                                  {sizeText ? ` · ${sizeText}` : item.pages ? ` · ${item.pages}p` : ''}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {item.allowDownload === false && (
                                    <span
                                      title="Downloads disabled by owner"
                                      className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300"
                                    >
                                      <ShieldBan className="w-2.5 h-2.5" />
                                      View
                                    </span>
                                  )}
                                  {isApprovedForViewer ? (
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#006948] dark:text-[#6EE7B7] whitespace-nowrap">
                                      <ShieldCheck className="w-2.5 h-2.5" />
                                      Approved
                                    </span>
                                  ) : item.requiresCode ? (
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-[#A3265B] dark:text-[#FFB1C6] whitespace-nowrap">
                                      <Lock className="w-2.5 h-2.5" />
                                      Private
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 text-[#006948] dark:text-[#6EE7B7] whitespace-nowrap">
                                      <Globe className="w-2.5 h-2.5" />
                                      Public
                                    </span>
                                  )}
                                </div>
                              </div>
                              <h3 className="font-display text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors line-clamp-1 mt-0.5 leading-snug">
                                {item.title}
                              </h3>
                              {(item.subtitle || item.fileName || isLockedForViewer) && (
                                <p className="text-[11px] text-[#574146] dark:text-[#B5A8B2] mt-0.5 line-clamp-1 leading-snug">
                                  {isLockedForViewer
                                    ? item.subtitle || 'Private · Request owner approval'
                                    : item.subtitle || item.fileName}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-[#F0E5EB] dark:border-[#2B2533] flex items-center justify-between gap-1.5 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenUserProfile?.(item.ownerId);
                                }}
                                className="inline-flex items-center gap-1 min-w-0 font-semibold text-[#006948] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                              >
                                <User className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {item.ownerUsername ? `@${item.ownerUsername}` : item.ownerName}
                                </span>
                              </button>

                              {item.ownerId !== currentUserId && (
                                <button
                                  type="button"
                                  disabled={followBusyUid === item.ownerId}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleFollowAuthor({
                                      uid: item.ownerId,
                                      username: item.ownerUsername,
                                      displayName: item.ownerName,
                                      photoURL: item.ownerPhoto,
                                    });
                                  }}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                                    followingIds.has(item.ownerId)
                                      ? 'bg-[#F4E7EE] dark:bg-[#2A2334] text-[#574146] dark:text-[#C4B7C1]'
                                      : 'bg-[#006948]/12 hover:bg-[#006948] text-[#006948] hover:text-white dark:bg-[#58CD9B]/15 dark:hover:bg-[#58CD9B] dark:text-[#58CD9B] dark:hover:text-[#072116]'
                                  }`}
                                >
                                  {followBusyUid === item.ownerId ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  ) : followingIds.has(item.ownerId) ? (
                                    <UserCheck className="w-2.5 h-2.5" />
                                  ) : (
                                    <UserPlus className="w-2.5 h-2.5" />
                                  )}
                                  {followingIds.has(item.ownerId) ? 'Following' : 'Follow'}
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {!isLockedForViewer && onSaveCommunityUpload && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSaveCommunityUpload(item);
                                  }}
                                  aria-label={isItemSaved ? 'Saved' : 'Save note'}
                                  title={isItemSaved ? 'Remove from Saved Notes' : 'Save to Saved Notes'}
                                  className="p-1 rounded-md text-[#8A7177] hover:text-[#A3265B] dark:hover:text-[#FFB1C6] cursor-pointer"
                                >
                                  {isItemSaved ? (
                                    <BookmarkCheck className="w-3 h-3 text-[#A3265B] dark:text-[#FFB1C6]" />
                                  ) : (
                                    <Bookmark className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                              {isLockedForViewer && (
                                <span className="text-[10px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] whitespace-nowrap">
                                  Request
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {noteScope !== 'following' && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7177] dark:text-[#9D8F99]">
            <span className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
              {noteScope === 'mine'
                ? `My Notes (${filteredNotes.length})`
                : noteScope === 'saved'
                  ? `Saved Notes (${filteredNotes.length})`
                  : `High-Yield Study Guides (${filteredNotes.length})`}
            </span>
            <span>Read, bookmark, download (when permitted), or send to handwriting</span>
          </div>
          )}

          {noteScope === 'following' && visibleCommunityUploads.length === 0 && !loadingCommunity ? (
            <div className="fx-card rounded-2xl p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-base font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                {followingUsers.length === 0
                  ? 'You are not following anyone yet'
                  : 'No notes from followed scholars yet'}
              </p>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] max-w-sm">
                Follow other users from Explore All or their profiles to browse all their shared notes right here.
              </p>
              <button
                type="button"
                onClick={() => {
                  setNoteScope('all');
                  setFollowingAuthorFilter(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116] cursor-pointer"
              >
                Discover Scholars &amp; Notes
              </button>
            </div>
          ) : noteScope === 'following' ? null : filteredNotes.length === 0 ? (
            <div className="fx-card rounded-2xl p-10 text-center flex flex-col items-center gap-3">
              <p className="font-display text-base font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                {noteScope === 'mine'
                  ? 'You have not uploaded any notes yet'
                  : noteScope === 'saved'
                    ? 'No saved notes yet'
                    : 'No notes match this filter'}
              </p>
              <p className="text-xs text-[#8A7177] dark:text-[#9D8F99] max-w-sm">
                {noteScope === 'mine'
                  ? 'Upload a public or private study note and control whether others can download it.'
                  : noteScope === 'saved'
                    ? 'Tap the bookmark icon on any note or community upload to save it here.'
                    : 'Try adjusting your search query or clearing your active filters.'}
              </p>
              {noteScope === 'mine' ? (
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Your First Note
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNoteScope('all');
                    setSelectedField('All');
                    setSelectedFormat('All');
                    setCollectionFilter(null);
                    setLocalSearch('');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#FFB9F9] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer"
                >
                  {noteScope === 'saved' ? 'Explore Notes' : 'Reset Filters'}
                </button>
              )}
            </div>
          ) : (
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3' : 'flex flex-col gap-2.5'}>
              {filteredNotes.map((note) => {
                const allowDl = canDownloadNote(note);
                return (
                <motion.article
                  layout
                  key={note.id}
                  whileHover={{ y: -2 }}
                  transition={FLOW_SPRING}
                  onClick={() => setActiveNote(note)}
                  className={`group fx-card hover:border-[#A3265B]/50 dark:hover:border-[#F56498]/50 rounded-xl transition-colors cursor-pointer flex ${
                    viewMode === 'grid' ? 'flex-col' : 'flex-col sm:flex-row'
                  }`}
                >
                  {viewMode === 'grid' && (
                    <div className="overflow-hidden rounded-t-xl">
                      <div className="transition-transform duration-300 group-hover:scale-[1.02]">
                        <NoteContentPreview
                          title={note.title}
                          subtitle={note.subtitle}
                          content={note.content}
                          fileName={note.fileName}
                          downloadURL={note.downloadURL}
                          previewThumb={note.previewThumb}
                          blobUploadId={
                            note.sourceUploadId ||
                            (note.hasBlob || note.fileName ? note.id : undefined)
                          }
                          pages={note.pages}
                          format={note.format}
                          visibility={note.visibility}
                        />
                      </div>
                    </div>
                  )}

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#8A7177] dark:text-[#9D8F99]">
                        <span className="truncate flex items-center gap-1">
                          <span className="truncate">
                            <strong className="font-semibold text-[#006948] dark:text-[#6EE7B7]">{note.field}</strong>
                            {' · '}
                            {note.pages}p
                          </span>
                          {note.visibility === 'private' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#A3265B] dark:text-[#FFB1C6] shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              Private
                            </span>
                          )}
                          {note.allowDownload === false && (
                            <span
                              title="Downloads disabled by owner"
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 shrink-0"
                            >
                              <ShieldBan className="w-2.5 h-2.5" />
                              View
                            </span>
                          )}
                        </span>
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {note.visibility !== 'private' && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.85 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenShare(note);
                              }}
                              aria-label="Share note link"
                              title="Copy & preview shareable link"
                              className="p-1 rounded-md text-[#8A7177] hover:text-[#006782] dark:hover:text-[#7DD3FC] hover:bg-[#FCF1F6] dark:hover:bg-[#2A2334] cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                            </motion.button>
                          )}
                          {allowDl && (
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
                          )}
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.8 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSave(note.id);
                            }}
                            aria-label={note.saved ? 'Remove bookmark' : 'Bookmark note'}
                            className="p-1 rounded-md text-[#8A7177] hover:text-[#A3265B] dark:hover:text-[#FFB1C6] hover:bg-[#FCF1F6] dark:hover:bg-[#2A2334] cursor-pointer"
                          >
                            {note.saved ? (
                              <BookmarkCheck className="w-3 h-3 text-[#A3265B] dark:text-[#FFB1C6]" />
                            ) : (
                              <Bookmark className="w-3 h-3" />
                            )}
                          </motion.button>
                          {isNoteOwnedByUser(note) && onDeleteNote && (
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.85 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (activeNote?.id === note.id) setActiveNote(null);
                                onDeleteNote(note.id);
                              }}
                              aria-label={`Delete ${note.title}`}
                              title="Delete note"
                              className="p-1 rounded-md text-[#8A7177] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#3A1C24] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </motion.button>
                          )}
                        </div>
                      </div>

                      <div className="text-left mt-0.5 block w-full">
                        <h3 className="font-display text-xs font-bold text-[#1F1A1E] dark:text-[#F5EFF3] group-hover:text-[#A3265B] dark:group-hover:text-[#FFB1C6] transition-colors line-clamp-1 leading-snug">
                          {note.title}
                        </h3>
                        <p className="text-[11px] text-[#574146] dark:text-[#B5A8B2] mt-0.5 line-clamp-1 leading-snug">
                          {note.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#F0E5EB] dark:border-[#2B2533] flex items-center justify-between gap-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ScholarAvatar name={note.author} size="sm" tone="sky" />
                        <span className="truncate font-medium text-[#1F1A1E] dark:text-[#F5EFF3]">
                          {note.author}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[10.5px]">
                        <span className="inline-flex items-center gap-0.5 text-[#B45309] dark:text-[#FCD34D] font-semibold">
                          <Star className="w-3 h-3 fill-current" />
                          {note.rating.toFixed(1)}
                        </span>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.9 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleUpvote(note.id);
                          }}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                            note.upvoted
                              ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                              : 'bg-[#FCF1F6] dark:bg-[#25202D] text-[#574146] dark:text-[#C4B7C1] hover:text-[#1F1A1E]'
                          }`}
                        >
                          <ThumbsUp className="w-2.5 h-2.5" />
                          {note.upvotes}
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </motion.article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-5">
          <section className="fx-card rounded-2xl p-5 flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#006782] dark:text-[#7DD3FC]" />
              My Library &amp; Collections
            </h2>

            <div className="flex flex-col gap-2 text-xs">
              {[
                { key: '__scope_following__', label: 'Following Feed', count: followingUploadsTotalCount },
                { key: '__scope_mine__', label: 'My Notes', count: uploadedCount },
                { key: '__scope_saved__', label: 'Saved Notes', count: savedNotesCount },
                ...customCollections,
              ].map((col) => {
                const active =
                  (col.key === '__scope_following__' && noteScope === 'following') ||
                  (col.key === '__scope_mine__' && noteScope === 'mine') ||
                  (col.key === '__scope_saved__' && noteScope === 'saved') ||
                  (col.key !== '__scope_following__' &&
                    col.key !== '__scope_mine__' &&
                    col.key !== '__scope_saved__' &&
                    collectionFilter === col.key);
                return (
                  <motion.button
                    key={col.key}
                    type="button"
                    whileHover={{ x: 2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (col.key === '__scope_following__') {
                        setCollectionFilter(null);
                        setFollowingAuthorFilter(null);
                        setNoteScope(noteScope === 'following' ? 'all' : 'following');
                      } else if (col.key === '__scope_mine__') {
                        setCollectionFilter(null);
                        setNoteScope(noteScope === 'mine' ? 'all' : 'mine');
                      } else if (col.key === '__scope_saved__') {
                        setCollectionFilter(null);
                        setNoteScope(noteScope === 'saved' ? 'all' : 'saved');
                      } else {
                        setNoteScope('all');
                        setCollectionFilter(active ? null : col.key);
                      }
                    }}
                    className={`p-3 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FFB9F9]/55 dark:bg-[#F56498]/25 text-[#1F1A1E] dark:text-[#F5EFF3] font-semibold'
                        : 'bg-[#FCF1F6] dark:bg-[#231E2B] hover:bg-[#F3E7EE] dark:hover:bg-[#2C2536] text-[#1F1A1E] dark:text-[#F5EFF3]'
                    }`}
                  >
                    <span className="truncate font-medium">{col.label}</span>
                    <span className="font-mono text-[#8A7177] dark:text-[#9D8F99] tabular-nums shrink-0">
                      {col.count} {col.count === 1 ? 'note' : 'notes'}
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
              <span className="text-xs text-[#8A7177] dark:text-[#9D8F99]">Community</span>
            </div>

            {topContributors.length === 0 ? (
              <div className="py-5 px-3 rounded-xl bg-[#FCF1F6] dark:bg-[#231E2B] text-center text-xs text-[#8A7177] dark:text-[#9D8F99]">
                Upload a public note to appear among community contributors.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[#F0E5EB] dark:divide-[#2B2533]">
                {topContributors.map((c, idx) => (
                  <button
                    key={c.uid}
                    type="button"
                    onClick={() => onOpenUserProfile?.(c.uid)}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs text-left hover:bg-[#FCF1F6]/60 dark:hover:bg-[#231E2B]/60 rounded-lg px-1.5 -mx-1.5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-[#8A7177] w-4">#{idx + 1}</span>
                      <ScholarAvatar name={c.name} size="sm" tone={c.tone} />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1F1A1E] dark:text-[#F5EFF3] truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-[#8A7177] dark:text-[#9D8F99] truncate">
                          {c.meta}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-[#006948] dark:text-[#6EE7B7] shrink-0">
                      {c.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </motion.div>

      {/* Direct On-Platform Reader for My / Saved Study Notes */}
      <NotePaperReaderModal
        document={
          activeNote
            ? ({
                id: activeNote.id,
                blobUploadId:
                  activeNote.sourceUploadId ||
                  (activeNote.hasBlob || activeNote.fileName ? activeNote.id : undefined),
                title: activeNote.title,
                subtitle: activeNote.subtitle,
                authorName: activeNote.author,
                institution: activeNote.institution,
                subject: activeNote.field,
                format: activeNote.format,
                pagesHint: activeNote.pages,
                content: activeNote.content,
                fileName: activeNote.fileName,
                mimeType: activeNote.mimeType,
                sizeBytes: activeNote.sizeBytes,
                downloadURL: activeNote.downloadURL,
                previewThumb: activeNote.previewThumb,
                visibility: activeNote.visibility,
                allowDownload: activeNote.allowDownload,
                isOwner: isNoteOwnedByUser(activeNote),
              } satisfies PaperReaderDocument)
            : null
        }
        onClose={() => setActiveNote(null)}
        isSaved={Boolean(activeNote?.saved)}
        onToggleSave={activeNote ? () => onToggleSave(activeNote.id) : undefined}
        onShareLink={
          activeNote && activeNote.visibility !== 'private'
            ? () => handleOpenShare(activeNote)
            : undefined
        }
        onDownload={
          activeNote && canDownloadNote(activeNote)
            ? () => handleDownloadNote(activeNote, 'md')
            : undefined
        }
        onSendToHandwriting={
          activeNote
            ? () => {
                const target = activeNote;
                setActiveNote(null);
                onSendToHandwriting(target);
              }
            : undefined
        }
        onToggleDownloadPermission={
          activeNote && isNoteOwnedByUser(activeNote) && onToggleNoteDownloadPermission
            ? () => {
                const nextAllow = activeNote.allowDownload === false;
                onToggleNoteDownloadPermission(activeNote.id, nextAllow);
                setActiveNote({ ...activeNote, allowDownload: nextAllow });
              }
            : undefined
        }
        onNotify={onNotify}
      />

      {/* Direct On-Platform Reader for Community / Other Users' Uploads */}
      <NotePaperReaderModal
        document={
          activeCommunityReader
            ? ({
                id: activeCommunityReader.upload.id,
                blobUploadId:
                  activeCommunityReader.upload.hasBlob || activeCommunityReader.fileName
                    ? activeCommunityReader.upload.id
                    : undefined,
                title: activeCommunityReader.upload.title,
                subtitle: activeCommunityReader.upload.subtitle,
                authorName: activeCommunityReader.upload.ownerName,
                authorUsername: activeCommunityReader.upload.ownerUsername,
                subject: activeCommunityReader.upload.subject,
                format: COMMUNITY_KIND_LABELS[activeCommunityReader.upload.kind],
                pagesHint: activeCommunityReader.upload.pages,
                content: activeCommunityReader.content,
                fileName: activeCommunityReader.fileName || activeCommunityReader.upload.fileName,
                mimeType: activeCommunityReader.upload.mimeType,
                sizeBytes: activeCommunityReader.upload.sizeBytes,
                downloadURL: activeCommunityReader.downloadURL || undefined,
                previewThumb: activeCommunityReader.upload.previewThumb,
                visibility: activeCommunityReader.upload.visibility,
                allowDownload: activeCommunityReader.upload.allowDownload,
                isOwner: Boolean(
                  currentUserId && activeCommunityReader.upload.ownerId === currentUserId
                ),
              } satisfies PaperReaderDocument)
            : null
        }
        onClose={() => setActiveCommunityReader(null)}
        isSaved={
          activeCommunityReader ? savedUploadIds.has(activeCommunityReader.upload.id) : false
        }
        onToggleSave={
          activeCommunityReader && onSaveCommunityUpload
            ? () =>
                onSaveCommunityUpload({
                  ...activeCommunityReader.upload,
                  content: activeCommunityReader.content,
                  downloadURL: activeCommunityReader.downloadURL,
                  fileName: activeCommunityReader.fileName || activeCommunityReader.upload.fileName,
                })
            : undefined
        }
        onDownload={
          activeCommunityReader &&
          (activeCommunityReader.upload.ownerId === currentUserId ||
            activeCommunityReader.upload.allowDownload !== false)
            ? () =>
                void handleDownloadCommunityReaderFile(
                  activeCommunityReader.upload,
                  activeCommunityReader.content,
                  activeCommunityReader.downloadURL,
                  activeCommunityReader.fileName || activeCommunityReader.upload.fileName
                )
            : undefined
        }
        onViewAuthor={
          activeCommunityReader && onOpenUserProfile
            ? () => onOpenUserProfile(activeCommunityReader.upload.ownerId)
            : undefined
        }
        onNotify={onNotify}
      />

      {/* Shareable Link Modal */}
      <AnimatedModal
        open={Boolean(shareNoteTarget)}
        onClose={() => setShareNoteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {shareNoteTarget && (
          <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#006782] dark:text-[#7DD3FC]">
                  <Link2 className="w-3 h-3" />
                  FocusX Shareable Note Link
                </span>
                <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3] mt-0.5">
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
              {shareNoteTarget.allowDownload === false
                ? 'Anyone with this link can open and read this public note in FocusX (downloads disabled by owner).'
                : 'Anyone with this link can open, read, download, or convert this exact uploaded study note in FocusX.'}
            </p>

            <div className="flex items-center gap-2 bg-[#FCF1F6] dark:bg-[#191522] border border-[#EAE0E5] dark:border-[#342D3E] rounded-xl p-1.5">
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  copiedLink
                    ? 'bg-[#006948] text-white dark:bg-[#58CD9B] dark:text-[#072116]'
                    : 'bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814]'
                }`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied' : 'Copy Link'}
              </motion.button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {canDownloadNote(shareNoteTarget) ? (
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
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <ShieldBan className="w-3.5 h-3.5" />
                  View Only
                </span>
              )}
              <button
                type="button"
                onClick={() => setShareNoteTarget(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Animated Upload Note Modal (supports typing OR uploading .md/.txt file + Security Mode) */}
      <AnimatedModal open={showUploadModal} onClose={() => setShowUploadModal(false)} maxWidthClass="max-w-[460px]">
        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
              Upload Study Note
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
            accept=".pdf,.png,.jpg,.jpeg,.webp,.md,.txt,text/plain,text/markdown,application/pdf,image/*"
            onChange={handleFileImport}
            className="hidden"
          />

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => fileUploadRef.current?.click()}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-[#A3265B]/45 dark:border-[#F56498]/50 bg-[#FCF1F6]/70 dark:bg-[#241E2F] text-xs font-semibold text-[#A3265B] dark:text-[#FFB1C6] flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {importedFile
                  ? `Attached: ${importedFile.name} (${formatStorageBytes(importedFile.size)})`
                  : 'Upload PDF, image, or text note (up to 10 MB)'}
              </span>
            </button>
            <div className="flex items-center justify-between text-[10.5px] text-[#8A7177] dark:text-[#9D8F99] px-1 tabular-nums">
              <span>Max 10 MB per file · Saved to database</span>
              <span>{formatStorageBytes(myStorageSummary.availableBytes)} available</span>
            </div>
            {importedFile && (
              <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#006948]/10 dark:bg-[#58CD9B]/15 text-[10.5px] text-[#006948] dark:text-[#6EE7B7]">
                <span className="truncate font-medium">
                  Ready: "{importedFile.name}" ({formatStorageBytes(importedFile.size)})
                </span>
                <button
                  type="button"
                  onClick={() => setImportedFile(null)}
                  className="ml-2 font-semibold hover:underline cursor-pointer shrink-0"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleUploadNote} className="flex flex-col gap-2.5">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Note Title (e.g., Quantum Mechanics: Wave Functions)"
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-1.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
            />
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Short summary of key topics covered..."
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-1.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={newField}
                onChange={(e) => setNewField(e.target.value as NoteField)}
                className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-2.5 py-1.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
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
                className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-2.5 py-1.5 text-xs text-[#1F1A1E] dark:text-[#F5EFF3] outline-none cursor-pointer"
              >
                {FORMATS.filter((f) => f !== 'All').map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            {/* Security Mode & Download Permission */}
            <div className="rounded-xl bg-[#FCF1F6] dark:bg-[#1E1927] border border-[#EAE0E5] dark:border-[#342D3E] p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#006948] dark:text-[#58CD9B]" />
                  Security Mode
                </span>
                <span className="text-[10.5px] text-[#8A7177] dark:text-[#9D8F99]">
                  {newVisibility === 'public' ? 'Open access' : 'Owner approval required'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewVisibility('public')}
                  className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                    newVisibility === 'public'
                      ? 'bg-white dark:bg-[#2A2434] border-[#006948] dark:border-[#58CD9B] shadow-xs'
                      : 'bg-transparent border-[#EAE0E5] dark:border-[#342D3E] opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    <Globe className="w-3 h-3 text-[#006948] dark:text-[#58CD9B]" />
                    Public
                  </div>
                  <p className="text-[10px] text-[#574146] dark:text-[#B5A8B2] mt-0.5 leading-snug">
                    Anyone can search, read, and share.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setNewVisibility('private')}
                  className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                    newVisibility === 'private'
                      ? 'bg-white dark:bg-[#2A2434] border-[#A3265B] dark:border-[#F56498] shadow-xs'
                      : 'bg-transparent border-[#EAE0E5] dark:border-[#342D3E] opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    <Lock className="w-3 h-3 text-[#A3265B] dark:text-[#FFB1C6]" />
                    Private
                  </div>
                  <p className="text-[10px] text-[#574146] dark:text-[#B5A8B2] mt-0.5 leading-snug">
                    Opens once you approve access.
                  </p>
                </button>
              </div>

              {/* Download Availability Toggle */}
              <div className="pt-1.5 border-t border-[#EAE0E5]/80 dark:border-[#342D3E] flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#1F1A1E] dark:text-[#F5EFF3]">
                    Allow other users to download
                  </div>
                  <p className="text-[10px] text-[#8A7177] dark:text-[#9D8F99]">
                    {newAllowDownload
                      ? 'Others can download this note (.md / .txt).'
                      : 'View only — downloads disabled.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={newAllowDownload}
                  onClick={() => setNewAllowDownload((prev) => !prev)}
                  className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                    newAllowDownload
                      ? 'bg-[#006948] dark:bg-[#58CD9B]'
                      : 'bg-[#D6CBD4] dark:bg-[#3A3346]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform ${
                      newAllowDownload ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <textarea
              rows={importedFile ? 2 : 3}
              required={!importedFile}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder={
                importedFile
                  ? 'Optional summary or extra notes to accompany your uploaded document...'
                  : '# Heading\n1. Key Concept\n- Bullet detail...'
              }
              className="bg-[#FCF1F6] dark:bg-[#241F2D] border border-[#EAE0E5] dark:border-[#363041] rounded-xl px-3 py-2 text-xs font-mono text-[#1F1A1E] dark:text-[#F5EFF3] outline-none resize-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#F3E7EE] dark:bg-[#26212E] text-[#1F1A1E] dark:text-[#F5EFF3] cursor-pointer"
              >
                Cancel
              </button>
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#FFB9F9] hover:bg-[#F8A2F0] text-[#3B1837] dark:bg-[#F56498] dark:text-[#1A0814] cursor-pointer whitespace-nowrap"
              >
                {newVisibility === 'private' ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    Publish Private Note
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    Publish &amp; Get Share Link
                  </>
                )}
              </motion.button>
            </div>
          </form>
        </div>
      </AnimatedModal>
    </motion.div>
  );
};

import { User } from 'firebase/auth';
import {
  get as rtdbGet,
  onValue as rtdbOnValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore/lite';
import { db, rtdb } from '../firebase';
import { NoteVisibility, UserPreferences } from '../types';
import { isValidUsernameFormat, normalizeUsername, sanitizeDocId } from './firebaseSync';
import {
  deleteDocumentBlobFromDatabase,
  MAX_PREVIEW_THUMB_CHARS,
  MAX_SINGLE_UPLOAD_BYTES,
} from './documentBlobStore';

export interface PublicUserProfile {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  bio: string;
  major: string;
  institution: string;
  location: string;
  website: string;
  studyInterests: string;
  publicPhone: string;
  isSearchable: boolean;
  focusHours: number;
  notesCount: number;
  streakDays: number;
}

export interface FollowUserSummary {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
}

export interface UserSocialGraph {
  followers: FollowUserSummary[];
  following: FollowUserSummary[];
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeRtdbKey(raw: string): string {
  return raw.replace(/[.#$/[\]\s]/g, '_').slice(0, 120);
}

/**
 * Syncs a PII-isolated public profile card to Firestore (/publicProfiles/{uid})
 * and Realtime Database (/publicProfiles/{uid}) so other FocusX users can search
 * by @username, view the Instagram-style profile, and follow/unfollow.
 */
export async function syncPublicProfileToCloud(
  user: User,
  prefs: UserPreferences,
  stats?: { focusHours?: number; notesCount?: number; streakDays?: number }
): Promise<PublicUserProfile> {
  const uid = sanitizeDocId(user.uid, 'user');
  const cleanedUsername = normalizeUsername(prefs.username || '');
  const validUsername = isValidUsernameFormat(cleanedUsername) ? cleanedUsername : '';
  const showPhone = Boolean(prefs.showPhonePublicly && prefs.phoneNumber?.trim());

  const publicCard: PublicUserProfile = {
    uid,
    username: validUsername,
    displayName: clampStr(prefs.studentName || user.displayName, 80, 'FocusX Scholar'),
    photoURL: clampStr(user.photoURL || '', 500, ''),
    bio: clampStr(prefs.bio || '', 260, ''),
    major: clampStr(prefs.major || '', 80, ''),
    institution: clampStr(prefs.institution || '', 100, ''),
    location: clampStr(prefs.location || '', 80, ''),
    website: clampStr(prefs.website || '', 200, ''),
    studyInterests: clampStr(prefs.studyInterests || '', 160, ''),
    publicPhone: showPhone ? clampStr(prefs.phoneNumber, 24, '') : '',
    isSearchable: prefs.publicDossier !== false,
    focusHours: clampNum(stats?.focusHours, 0, 100000, 0),
    notesCount: clampNum(stats?.notesCount, 0, 10000, 0),
    streakDays: clampNum(stats?.streakDays, 0, 10000, 0),
  };

  // 1. Always write to Realtime Database for instant discovery
  try {
    await rtdbSet(rtdbRef(rtdb, `publicProfiles/${sanitizeRtdbKey(uid)}`), {
      ...publicCard,
      updatedAt: rtdbServerTimestamp(),
    });
  } catch (err) {
    console.warn('RTDB public profile sync skipped:', err);
  }

  // 2. Write to Firestore /publicProfiles/{uid} for verified users
  if (user.emailVerified) {
    try {
      await setDoc(doc(db, 'publicProfiles', uid), {
        ...publicCard,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore public profile sync skipped:', err);
    }
  }

  return publicCard;
}

function normalizePublicProfileDoc(raw: Record<string, unknown>, fallbackUid?: string): PublicUserProfile | null {
  const uid = typeof raw.uid === 'string' && raw.uid ? raw.uid : fallbackUid || '';
  if (!uid) return null;
  const username = typeof raw.username === 'string' ? normalizeUsername(raw.username) : '';
  return {
    uid,
    username,
    displayName: clampStr(raw.displayName, 80, username || 'FocusX Scholar'),
    photoURL: clampStr(raw.photoURL, 500, ''),
    bio: clampStr(raw.bio, 260, ''),
    major: clampStr(raw.major, 80, ''),
    institution: clampStr(raw.institution, 100, ''),
    location: clampStr(raw.location, 80, ''),
    website: clampStr(raw.website, 200, ''),
    studyInterests: clampStr(raw.studyInterests, 160, ''),
    publicPhone: clampStr(raw.publicPhone, 24, ''),
    isSearchable: raw.isSearchable !== false,
    focusHours: clampNum(raw.focusHours, 0, 100000, 0),
    notesCount: clampNum(raw.notesCount, 0, 10000, 0),
    streakDays: clampNum(raw.streakDays, 0, 10000, 0),
  };
}

/**
 * Searches FocusX users by @username (or name) like Instagram across Firestore & Realtime Database.
 * Returns ranked matches (exact username -> prefix username -> substring username -> name match).
 */
export async function searchUsersByUsername(
  rawQuery: string,
  excludeUid?: string | null
): Promise<PublicUserProfile[]> {
  const cleaned = rawQuery.trim().toLowerCase().replace(/^@+/, '');
  const mergedMap = new Map<string, PublicUserProfile>();

  const [firestoreProfiles, rtdbProfiles] = await Promise.all([
    (async (): Promise<PublicUserProfile[]> => {
      try {
        const q = query(
          collection(db, 'publicProfiles'),
          where('isSearchable', '==', true),
          limit(60)
        );
        const snap = await getDocs(q);
        const list: PublicUserProfile[] = [];
        snap.docs.forEach((d) => {
          const item = normalizePublicProfileDoc(d.data() as Record<string, unknown>, d.id);
          if (item && item.isSearchable) list.push(item);
        });
        return list;
      } catch {
        return [];
      }
    })(),
    (async (): Promise<PublicUserProfile[]> => {
      try {
        const snap = await rtdbGet(rtdbRef(rtdb, 'publicProfiles'));
        if (!snap.exists()) return [];
        const rawObj = snap.val() as Record<string, Record<string, unknown>> | null;
        if (!rawObj || typeof rawObj !== 'object') return [];
        const list: PublicUserProfile[] = [];
        Object.entries(rawObj).forEach(([key, val]) => {
          if (val && typeof val === 'object') {
            const item = normalizePublicProfileDoc(val, key);
            if (item && item.isSearchable) list.push(item);
          }
        });
        return list;
      } catch {
        return [];
      }
    })(),
  ]);

  // Prefer RTDB or Firestore most complete record per UID
  [...firestoreProfiles, ...rtdbProfiles].forEach((profile) => {
    const existing = mergedMap.get(profile.uid);
    if (!existing || (!existing.username && profile.username)) {
      mergedMap.set(profile.uid, profile);
    }
  });

  const all = Array.from(mergedMap.values()).filter((p) => {
    if (excludeUid && p.uid === excludeUid) return false;
    return Boolean(p.username || p.displayName);
  });

  if (!cleaned) {
    return all
      .sort((a, b) => (b.username ? 1 : 0) - (a.username ? 1 : 0) || b.focusHours - a.focusHours)
      .slice(0, 12);
  }

  const scored = all
    .map((p) => {
      const uname = p.username.toLowerCase();
      const dname = p.displayName.toLowerCase();
      let score = 0;
      if (uname === cleaned) score = 100;
      else if (uname.startsWith(cleaned)) score = 80;
      else if (uname.includes(cleaned)) score = 60;
      else if (dname.startsWith(cleaned)) score = 45;
      else if (dname.includes(cleaned)) score = 30;
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.p.username.localeCompare(b.p.username));

  return scored.slice(0, 20).map((x) => x.p);
}

/**
 * Fetches a single user's public profile card by UID from Firestore or Realtime Database.
 */
export async function fetchPublicProfileByUid(uid: string): Promise<PublicUserProfile | null> {
  const safeUid = sanitizeDocId(uid, 'user');

  try {
    const snap = await getDoc(doc(db, 'publicProfiles', safeUid));
    if (snap.exists()) {
      const parsed = normalizePublicProfileDoc(snap.data() as Record<string, unknown>, safeUid);
      if (parsed) return parsed;
    }
  } catch {
    // fallback to RTDB
  }

  try {
    const snap = await rtdbGet(rtdbRef(rtdb, `publicProfiles/${sanitizeRtdbKey(safeUid)}`));
    if (snap.exists()) {
      const val = snap.val() as Record<string, unknown> | null;
      if (val) return normalizePublicProfileDoc(val, safeUid);
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Loads the Followers and Following lists for any user UID across Firestore & Realtime Database.
 */
export async function fetchSocialGraphForUser(targetUid: string): Promise<UserSocialGraph> {
  const safeUid = sanitizeDocId(targetUid, 'user');
  const followersMap = new Map<string, FollowUserSummary>();
  const followingMap = new Map<string, FollowUserSummary>();

  const [firestoreEdges, rtdbFollowers, rtdbFollowing] = await Promise.all([
    (async () => {
      try {
        const q = query(collection(db, 'follows'), where('isPublic', '==', true), limit(200));
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as Record<string, unknown>);
      } catch {
        return [];
      }
    })(),
    (async () => {
      try {
        const snap = await rtdbGet(rtdbRef(rtdb, `social/followers/${sanitizeRtdbKey(safeUid)}`));
        if (!snap.exists()) return [];
        const obj = snap.val() as Record<string, FollowUserSummary> | null;
        return obj ? Object.values(obj) : [];
      } catch {
        return [];
      }
    })(),
    (async () => {
      try {
        const snap = await rtdbGet(rtdbRef(rtdb, `social/following/${sanitizeRtdbKey(safeUid)}`));
        if (!snap.exists()) return [];
        const obj = snap.val() as Record<string, FollowUserSummary> | null;
        return obj ? Object.values(obj) : [];
      } catch {
        return [];
      }
    })(),
  ]);

  firestoreEdges.forEach((edge) => {
    const fId = typeof edge.followerId === 'string' ? edge.followerId : '';
    const tId = typeof edge.followingId === 'string' ? edge.followingId : '';
    if (tId === safeUid && fId) {
      followersMap.set(fId, {
        uid: fId,
        username: clampStr(edge.followerUsername, 24, ''),
        displayName: clampStr(edge.followerName, 80, 'FocusX Scholar'),
        photoURL: clampStr(edge.followerPhoto, 500, ''),
      });
    }
    if (fId === safeUid && tId) {
      followingMap.set(tId, {
        uid: tId,
        username: clampStr(edge.followingUsername, 24, ''),
        displayName: clampStr(edge.followingName, 80, 'FocusX Scholar'),
        photoURL: clampStr(edge.followingPhoto, 500, ''),
      });
    }
  });

  rtdbFollowers.forEach((f) => {
    if (f && f.uid && !followersMap.has(f.uid)) {
      followersMap.set(f.uid, f);
    }
  });

  rtdbFollowing.forEach((f) => {
    if (f && f.uid && !followingMap.has(f.uid)) {
      followingMap.set(f.uid, f);
    }
  });

  return {
    followers: Array.from(followersMap.values()),
    following: Array.from(followingMap.values()),
  };
}

/**
 * Follows a target user (writes to Firestore /follows/{followerId}_{followingId} & RTDB).
 */
export async function followUserAccount(
  currentUser: User,
  currentPrefs: UserPreferences,
  target: FollowUserSummary
): Promise<boolean> {
  const followerId = sanitizeDocId(currentUser.uid, 'user');
  const followingId = sanitizeDocId(target.uid, 'user');
  if (!followerId || !followingId || followerId === followingId) return false;

  const followerSummary: FollowUserSummary = {
    uid: followerId,
    username: normalizeUsername(currentPrefs.username || ''),
    displayName: clampStr(currentPrefs.studentName || currentUser.displayName, 80, 'FocusX Scholar'),
    photoURL: clampStr(currentUser.photoURL || '', 500, ''),
  };
  const followingSummary: FollowUserSummary = {
    uid: followingId,
    username: normalizeUsername(target.username || ''),
    displayName: clampStr(target.displayName, 80, 'FocusX Scholar'),
    photoURL: clampStr(target.photoURL || '', 500, ''),
  };

  let wroteAny = false;

  // 1. Write to Realtime Database
  try {
    const fKey = sanitizeRtdbKey(followerId);
    const tKey = sanitizeRtdbKey(followingId);
    await Promise.all([
      rtdbSet(rtdbRef(rtdb, `social/following/${fKey}/${tKey}`), {
        ...followingSummary,
        createdAt: rtdbServerTimestamp(),
      }),
      rtdbSet(rtdbRef(rtdb, `social/followers/${tKey}/${fKey}`), {
        ...followerSummary,
        createdAt: rtdbServerTimestamp(),
      }),
    ]);
    wroteAny = true;
  } catch (err) {
    console.warn('RTDB follow write skipped:', err);
  }

  // 2. Write to Firestore /follows/{followerId}_{followingId}
  if (currentUser.emailVerified) {
    try {
      const followId = `${followerId}_${followingId}`;
      await setDoc(doc(db, 'follows', followId), {
        followerId,
        followingId,
        followerUsername: followerSummary.username,
        followerName: followerSummary.displayName,
        followerPhoto: followerSummary.photoURL,
        followingUsername: followingSummary.username,
        followingName: followingSummary.displayName,
        followingPhoto: followingSummary.photoURL,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
      wroteAny = true;
    } catch (err) {
      console.warn('Firestore follow write skipped:', err);
    }
  }

  return wroteAny;
}

/**
 * Unfollows a target user across Firestore & Realtime Database.
 */
export async function unfollowUserAccount(
  currentUser: User,
  targetUid: string
): Promise<boolean> {
  const followerId = sanitizeDocId(currentUser.uid, 'user');
  const followingId = sanitizeDocId(targetUid, 'user');
  if (!followerId || !followingId || followerId === followingId) return false;

  let removedAny = false;

  try {
    const fKey = sanitizeRtdbKey(followerId);
    const tKey = sanitizeRtdbKey(followingId);
    await Promise.all([
      rtdbRemove(rtdbRef(rtdb, `social/following/${fKey}/${tKey}`)),
      rtdbRemove(rtdbRef(rtdb, `social/followers/${tKey}/${fKey}`)),
    ]);
    removedAny = true;
  } catch (err) {
    console.warn('RTDB unfollow skipped:', err);
  }

  if (currentUser.emailVerified) {
    try {
      const followId = `${followerId}_${followingId}`;
      await deleteDoc(doc(db, 'follows', followId));
      removedAny = true;
    } catch (err) {
      console.warn('Firestore unfollow skipped:', err);
    }
  }

  return removedAny;
}

// ============================================================================
// Uploads (Public & Code-Protected Private Notes, Documents, Files & Sheets)
// ============================================================================

export type PublicUploadKind = 'note' | 'document' | 'file' | 'handwriting';

export interface PublicUploadItem {
  id: string;
  ownerId: string;
  ownerUsername: string;
  ownerName: string;
  ownerPhoto: string;
  kind: PublicUploadKind;
  title: string;
  subtitle: string;
  subject: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pages: number;
  content: string;
  downloadURL: string;
  isPublic: boolean;
  visibility: NoteVisibility;
  requiresCode: boolean;
  allowDownload: boolean;
  previewThumb?: string;
  hasBlob?: boolean;
  createdAtMs: number;
}

export interface PublishUploadInput {
  id?: string;
  kind: PublicUploadKind;
  title: string;
  subtitle?: string;
  subject?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  pages?: number;
  content?: string;
  downloadURL?: string;
  previewThumb?: string;
  hasBlob?: boolean;
  visibility?: NoteVisibility;
  allowDownload?: boolean;
}

export interface PrivateNoteVaultRecord {
  uploadId: string;
  ownerId: string;
  content: string;
  downloadURL: string;
  fileName: string;
}

export interface UnlockedPrivatePayload {
  unlocked: boolean;
  content: string;
  downloadURL: string;
  fileName: string;
}

export type AccessRequestStatus = 'pending' | 'approved' | 'declined';

export interface NoteAccessRequest {
  id: string;
  uploadId: string;
  uploadTitle: string;
  uploadKind: PublicUploadKind;
  uploadSubject: string;
  ownerId: string;
  ownerUsername: string;
  ownerName: string;
  ownerPhoto: string;
  requesterId: string;
  requesterUsername: string;
  requesterName: string;
  requesterPhoto: string;
  message: string;
  status: AccessRequestStatus;
  ownerRead: boolean;
  requesterRead: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatNotificationTimestamp(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Just now';
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - ms) / 1000));
  const date = new Date(ms);
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });

  if (diffSec < 45) return `Just now · ${timeStr}`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago · ${timeStr}`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago · ${timeStr}`;
  return `${dateStr} · ${timeStr}`;
}

function extractTimestampMs(rawTs: unknown, fallbackMs: unknown): number {
  if (typeof fallbackMs === 'number' && Number.isFinite(fallbackMs) && fallbackMs > 0) {
    return fallbackMs;
  }
  if (typeof rawTs === 'number' && Number.isFinite(rawTs) && rawTs > 0) {
    return rawTs;
  }
  if (
    rawTs &&
    typeof rawTs === 'object' &&
    'toMillis' in rawTs &&
    typeof (rawTs as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (rawTs as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function normalizeUploadDoc(
  raw: Record<string, unknown>,
  fallbackId?: string
): PublicUploadItem | null {
  const id = typeof raw.id === 'string' && raw.id ? raw.id : fallbackId || '';
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : '';
  const title = clampStr(raw.title, 160, '');
  if (!id || !ownerId || !title) return null;

  const rawKind = typeof raw.kind === 'string' ? raw.kind : 'note';
  const kind: PublicUploadKind =
    rawKind === 'document' || rawKind === 'file' || rawKind === 'handwriting' ? rawKind : 'note';

  const visibility: NoteVisibility =
    raw.visibility === 'private' || raw.requiresCode === true ? 'private' : 'public';
  const requiresCode = visibility === 'private';

  const createdAtMs = extractTimestampMs(raw.createdAt, raw.createdAtMs);

  return {
    id,
    ownerId,
    ownerUsername: clampStr(raw.ownerUsername, 24, ''),
    ownerName: clampStr(raw.ownerName, 80, 'FocusX Scholar'),
    ownerPhoto: clampStr(raw.ownerPhoto, 500, ''),
    kind,
    title,
    subtitle: clampStr(raw.subtitle, 220, ''),
    subject: clampStr(raw.subject, 80, 'Study'),
    fileName: clampStr(raw.fileName, 160, ''),
    mimeType: clampStr(raw.mimeType, 100, ''),
    sizeBytes: clampNum(raw.sizeBytes, 0, MAX_SINGLE_UPLOAD_BYTES, 0),
    pages: clampNum(raw.pages, 1, 5000, 1),
    content: requiresCode ? '' : clampStr(raw.content, 18000, ''),
    downloadURL: requiresCode ? '' : clampStr(raw.downloadURL, 1200, ''),
    previewThumb: requiresCode ? '' : clampStr(raw.previewThumb, MAX_PREVIEW_THUMB_CHARS, ''),
    hasBlob: Boolean(raw.hasBlob),
    isPublic: raw.isPublic !== false,
    visibility,
    requiresCode,
    allowDownload: raw.allowDownload !== false,
    createdAtMs,
  };
}

/**
 * Publishes a user's note, document, file, or handwriting sheet into the shared
 * searchable uploads directory and Profile > Uploads.
 *
 * - Public mode: full content & downloadURL are open to search, reading, and sharing.
 * - Private mode: only safe metadata is published to the catalog; private content and
 *   file URLs stay protected in the owner's private vault until the owner approves a
 *   requester's access request.
 */
export async function publishPublicUpload(
  user: User,
  prefs: UserPreferences,
  input: PublishUploadInput
): Promise<PublicUploadItem | null> {
  const ownerId = sanitizeDocId(user.uid, 'user');
  const uploadId = sanitizeDocId(input.id || `up_${input.kind}_${Date.now()}`, 'upload');
  const ownerUsername = normalizeUsername(prefs.username || '');
  const ownerName = clampStr(prefs.studentName || user.displayName, 80, 'FocusX Scholar');
  const ownerPhoto = clampStr(user.photoURL || '', 500, '');
  const nowMs = Date.now();

  const visibility: NoteVisibility = input.visibility === 'private' ? 'private' : 'public';
  const isPrivate = visibility === 'private';
  const allowDownload = input.allowDownload !== false;
  const rawContent = clampStr(input.content || '', 18000, '');
  const rawDownloadURL = clampStr(input.downloadURL || '', 1200, '');
  const rawFileName = clampStr(input.fileName || '', 160, '');
  const rawPreviewThumb = clampStr(input.previewThumb || '', MAX_PREVIEW_THUMB_CHARS, '');
  const hasBlob = Boolean(input.hasBlob);

  const item: PublicUploadItem = {
    id: uploadId,
    ownerId,
    ownerUsername,
    ownerName,
    ownerPhoto,
    kind: input.kind,
    title: clampStr(input.title, 160, 'Untitled Study Upload'),
    subtitle: clampStr(input.subtitle || '', 220, ''),
    subject: clampStr(input.subject || 'General', 80, 'General'),
    fileName: rawFileName,
    mimeType: clampStr(input.mimeType || '', 100, ''),
    sizeBytes: clampNum(input.sizeBytes, 0, MAX_SINGLE_UPLOAD_BYTES, 0),
    pages: clampNum(input.pages, 1, 5000, 1),
    content: isPrivate ? '' : rawContent,
    downloadURL: isPrivate ? '' : rawDownloadURL,
    previewThumb: isPrivate ? '' : rawPreviewThumb,
    hasBlob,
    isPublic: true,
    visibility,
    requiresCode: isPrivate,
    allowDownload,
    createdAtMs: nowMs,
  };

  const uKey = sanitizeRtdbKey(ownerId);
  const idKey = sanitizeRtdbKey(uploadId);

  const rtdbCatalogPayload = {
    ...item,
    createdAt: rtdbServerTimestamp(),
  };

  const writes: Promise<unknown>[] = [
    rtdbSet(rtdbRef(rtdb, `publicUploads/${idKey}`), rtdbCatalogPayload).catch((err) => {
      console.warn('RTDB public upload sync skipped:', err);
    }),
    rtdbSet(rtdbRef(rtdb, `userUploads/${uKey}/${idKey}`), rtdbCatalogPayload).catch((err) => {
      console.warn('RTDB user upload sync skipped:', err);
    }),
  ];

  if (user.emailVerified) {
    writes.push(
      setDoc(doc(db, 'publicUploads', uploadId), {
        id: item.id,
        ownerId: item.ownerId,
        ownerUsername: item.ownerUsername,
        ownerName: item.ownerName,
        ownerPhoto: item.ownerPhoto,
        kind: item.kind,
        title: item.title,
        subtitle: item.subtitle,
        subject: item.subject,
        fileName: item.fileName,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        pages: item.pages,
        content: item.content,
        downloadURL: item.downloadURL,
        previewThumb: item.previewThumb || '',
        hasBlob: Boolean(item.hasBlob),
        isPublic: true,
        visibility: item.visibility,
        requiresCode: item.requiresCode,
        allowDownload: item.allowDownload,
        createdAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Cloud public upload sync skipped:', err);
      })
    );
  }

  if (isPrivate) {
    const ownerVaultRtdb = {
      uploadId,
      ownerId,
      content: rawContent,
      downloadURL: rawDownloadURL,
      fileName: rawFileName,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };

    writes.push(
      rtdbSet(rtdbRef(rtdb, `privateVaults/${uKey}/${idKey}`), ownerVaultRtdb).catch((err) => {
        console.warn('RTDB private vault sync skipped:', err);
      })
    );

    if (user.emailVerified) {
      writes.push(
        setDoc(doc(db, 'users', ownerId, 'privateVaults', uploadId), {
          uploadId,
          ownerId,
          accessCode: '',
          codeHash: '',
          content: rawContent,
          downloadURL: rawDownloadURL,
          fileName: rawFileName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Cloud private vault sync skipped:', err);
        })
      );
    }
  }

  await Promise.all(writes);
  return item;
}

/**
 * Allows the owner of an uploaded note/file to toggle whether other users may download it.
 */
export async function updateUploadDownloadPermission(
  user: User,
  uploadId: string,
  allowDownload: boolean
): Promise<boolean> {
  const ownerId = sanitizeDocId(user.uid, 'user');
  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  const uKey = sanitizeRtdbKey(ownerId);
  const idKey = sanitizeRtdbKey(safeUploadId);
  let updated = false;

  const writes: Promise<unknown>[] = [
    rtdbUpdate(rtdbRef(rtdb, `publicUploads/${idKey}`), { allowDownload })
      .then(() => {
        updated = true;
      })
      .catch((err) => console.warn('RTDB public upload permission update skipped:', err)),
    rtdbUpdate(rtdbRef(rtdb, `userUploads/${uKey}/${idKey}`), { allowDownload })
      .then(() => {
        updated = true;
      })
      .catch((err) => console.warn('RTDB user upload permission update skipped:', err)),
  ];

  if (user.emailVerified) {
    writes.push(
      updateDoc(doc(db, 'publicUploads', safeUploadId), { allowDownload })
        .then(() => {
          updated = true;
        })
        .catch((err) => console.warn('Cloud upload permission update skipped:', err))
    );
  }

  await Promise.all(writes);
  return updated;
}

/**
 * Loads the owner's own private vault (full content, download URL, file name).
 */
export async function fetchOwnerPrivateVault(
  user: User,
  uploadId: string
): Promise<PrivateNoteVaultRecord | null> {
  const ownerId = sanitizeDocId(user.uid, 'user');
  const safeUploadId = sanitizeDocId(uploadId, 'upload');

  if (user.emailVerified) {
    try {
      const snap = await getDoc(doc(db, 'users', ownerId, 'privateVaults', safeUploadId));
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        return {
          uploadId: safeUploadId,
          ownerId,
          content: clampStr(d.content, 18000, ''),
          downloadURL: clampStr(d.downloadURL, 1200, ''),
          fileName: clampStr(d.fileName, 160, ''),
        };
      }
    } catch {
      // fall through to RTDB
    }
  }

  try {
    const snap = await rtdbGet(
      rtdbRef(rtdb, `privateVaults/${sanitizeRtdbKey(ownerId)}/${sanitizeRtdbKey(safeUploadId)}`)
    );
    if (snap.exists()) {
      const d = snap.val() as Record<string, unknown> | null;
      if (d) {
        return {
          uploadId: safeUploadId,
          ownerId,
          content: clampStr(d.content, 18000, ''),
          downloadURL: clampStr(d.downloadURL, 1200, ''),
          fileName: clampStr(d.fileName, 160, ''),
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

const APPROVED_UPLOADS_STORAGE_PREFIX = 'focusx-approved-uploads:';

export function readCachedApprovedUploadIds(uid: string): Set<string> {
  if (!uid || typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`${APPROVED_UPLOADS_STORAGE_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export function rememberApprovedUploadId(uid: string, uploadId: string): void {
  if (!uid || !uploadId || typeof window === 'undefined') return;
  try {
    const set = readCachedApprovedUploadIds(uid);
    set.add(uploadId);
    window.localStorage.setItem(
      `${APPROVED_UPLOADS_STORAGE_PREFIX}${uid}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore storage errors
  }
}

export function syncCachedApprovedUploadIds(uid: string, approvedIds: Iterable<string>): Set<string> {
  const merged = readCachedApprovedUploadIds(uid);
  for (const id of approvedIds) {
    if (id) merged.add(id);
  }
  if (uid && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${APPROVED_UPLOADS_STORAGE_PREFIX}${uid}`,
        JSON.stringify(Array.from(merged))
      );
    } catch {
      // ignore storage errors
    }
  }
  return merged;
}

/**
 * Fetches all private upload IDs for which the owner has approved this user's access.
 * Checks Firestore accessRequests, RTDB accessRequestsByRequester, and RTDB approvedPrivateAccess.
 */
export async function fetchApprovedUploadIdsForUser(uid: string): Promise<Set<string>> {
  const safeUid = sanitizeDocId(uid, 'user');
  const uKey = sanitizeRtdbKey(safeUid);
  const found = readCachedApprovedUploadIds(safeUid);

  const [cloudSnap, rtdbReqsSnap, rtdbGrantsSnap] = await Promise.all([
    getDocs(
      query(collection(db, 'accessRequests'), where('requesterId', '==', safeUid), limit(80))
    ).catch(() => null),
    rtdbGet(rtdbRef(rtdb, `accessRequestsByRequester/${uKey}`)).catch(() => null),
    rtdbGet(rtdbRef(rtdb, `approvedPrivateAccess/${uKey}`)).catch(() => null),
  ]);

  if (cloudSnap) {
    cloudSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      if (data.status === 'approved' && typeof data.uploadId === 'string' && data.uploadId) {
        found.add(data.uploadId);
      }
    });
  }

  if (rtdbReqsSnap && rtdbReqsSnap.exists()) {
    const obj = rtdbReqsSnap.val() as Record<string, Record<string, unknown>> | null;
    if (obj && typeof obj === 'object') {
      Object.values(obj).forEach((val) => {
        if (val && val.status === 'approved' && typeof val.uploadId === 'string' && val.uploadId) {
          found.add(val.uploadId);
        }
      });
    }
  }

  if (rtdbGrantsSnap && rtdbGrantsSnap.exists()) {
    const obj = rtdbGrantsSnap.val() as Record<string, Record<string, unknown>> | null;
    if (obj && typeof obj === 'object') {
      Object.entries(obj).forEach(([key, val]) => {
        if (val && typeof val.uploadId === 'string' && val.uploadId) {
          found.add(val.uploadId);
        } else if (key) {
          found.add(key);
        }
      });
    }
  }

  return syncCachedApprovedUploadIds(safeUid, found);
}

/**
 * Loads a private upload's protected content for an approved requester (or its owner).
 * No access codes are used — access is verified strictly by owner approval.
 */
export async function fetchApprovedPrivateUploadContent(
  user: User,
  upload: Pick<PublicUploadItem, 'id' | 'ownerId'>
): Promise<UnlockedPrivatePayload> {
  const viewerId = sanitizeDocId(user.uid, 'user');
  const ownerId = sanitizeDocId(upload.ownerId, 'user');
  const safeUploadId = sanitizeDocId(upload.id, 'upload');

  if (viewerId === ownerId) {
    const vault = await fetchOwnerPrivateVault(user, safeUploadId);
    if (vault) {
      return {
        unlocked: true,
        content: vault.content,
        downloadURL: vault.downloadURL,
        fileName: vault.fileName,
      };
    }
    return { unlocked: true, content: '', downloadURL: '', fileName: '' };
  }

  // 1. Try approved Firestore read on owner's privateVaults (enforced server-side by accessRequests status == 'approved')
  if (user.emailVerified) {
    try {
      const snap = await getDoc(doc(db, 'users', ownerId, 'privateVaults', safeUploadId));
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        rememberApprovedUploadId(viewerId, safeUploadId);
        return {
          unlocked: true,
          content: clampStr(d.content, 18000, ''),
          downloadURL: clampStr(d.downloadURL, 1200, ''),
          fileName: clampStr(d.fileName, 160, ''),
        };
      }
    } catch {
      // fall through to RTDB approved grant
    }
  }

  // 2. Fallback to RTDB owner-granted payload
  try {
    const snap = await rtdbGet(
      rtdbRef(
        rtdb,
        `approvedPrivateAccess/${sanitizeRtdbKey(viewerId)}/${sanitizeRtdbKey(safeUploadId)}`
      )
    );
    if (snap.exists()) {
      const d = snap.val() as Record<string, unknown> | null;
      if (d) {
        rememberApprovedUploadId(viewerId, safeUploadId);
        return {
          unlocked: true,
          content: clampStr(d.content, 18000, ''),
          downloadURL: clampStr(d.downloadURL, 1200, ''),
          fileName: clampStr(d.fileName, 160, ''),
        };
      }
    }
  } catch {
    // ignore
  }

  // 3. Verify directly against accessRequests status (covers binary-only blob uploads where vault doc may be empty/absent)
  try {
    const req = await fetchSingleAccessRequest(safeUploadId, viewerId);
    if (req?.status === 'approved') {
      rememberApprovedUploadId(viewerId, safeUploadId);
      return {
        unlocked: true,
        content: '',
        downloadURL: '',
        fileName: '',
      };
    }
  } catch {
    // ignore
  }

  return { unlocked: false, content: '', downloadURL: '', fileName: '' };
}

/**
 * Deletes an uploaded item owned by the signed-in user (including its private vault).
 */
export async function deletePublicUpload(user: User, uploadId: string): Promise<boolean> {
  const ownerId = sanitizeDocId(user.uid, 'user');
  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  let removed = false;

  try {
    const uKey = sanitizeRtdbKey(ownerId);
    const idKey = sanitizeRtdbKey(safeUploadId);
    await Promise.all([
      rtdbRemove(rtdbRef(rtdb, `publicUploads/${idKey}`)),
      rtdbRemove(rtdbRef(rtdb, `userUploads/${uKey}/${idKey}`)),
      rtdbRemove(rtdbRef(rtdb, `privateVaults/${uKey}/${idKey}`)),
    ]);
    removed = true;
  } catch (err) {
    console.warn('RTDB upload delete skipped:', err);
  }

  if (user.emailVerified) {
    try {
      await Promise.all([
        deleteDoc(doc(db, 'publicUploads', safeUploadId)),
        deleteDoc(doc(db, 'users', ownerId, 'privateVaults', safeUploadId)).catch(() => {}),
        deleteDocumentBlobFromDatabase(safeUploadId).catch(() => {}),
      ]);
      removed = true;
    } catch (err) {
      console.warn('Cloud upload delete skipped:', err);
    }
  } else {
    await deleteDocumentBlobFromDatabase(safeUploadId).catch(() => {});
  }

  return removed;
}

/**
 * Fetches a single upload item by ID from Firestore or Realtime Database.
 */
export async function fetchUploadById(uploadId: string): Promise<PublicUploadItem | null> {
  const safeId = sanitizeDocId(uploadId, 'upload');
  try {
    const snap = await getDoc(doc(db, 'publicUploads', safeId));
    if (snap.exists()) {
      const parsed = normalizeUploadDoc(snap.data() as Record<string, unknown>, safeId);
      if (parsed) return parsed;
    }
  } catch {
    // fallback to RTDB
  }

  try {
    const snap = await rtdbGet(rtdbRef(rtdb, `publicUploads/${sanitizeRtdbKey(safeId)}`));
    if (snap.exists()) {
      const val = snap.val() as Record<string, unknown> | null;
      if (val) return normalizeUploadDoc(val, safeId);
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Searches files, documents, notes, and handwriting sheets uploaded by FocusX users.
 * Always includes the uploader's @username and visibility (public vs private).
 */
export async function searchCommunityUploads(
  rawQuery: string,
  filterKind?: 'all' | PublicUploadKind
): Promise<PublicUploadItem[]> {
  const cleaned = rawQuery.trim().toLowerCase().replace(/^@+/, '');
  const merged = new Map<string, PublicUploadItem>();

  const [cloudItems, rtdbItems] = await Promise.all([
    (async (): Promise<PublicUploadItem[]> => {
      try {
        const q = query(
          collection(db, 'publicUploads'),
          where('isPublic', '==', true),
          limit(100)
        );
        const snap = await getDocs(q);
        const out: PublicUploadItem[] = [];
        snap.docs.forEach((d) => {
          const parsed = normalizeUploadDoc(d.data() as Record<string, unknown>, d.id);
          if (parsed && parsed.isPublic) out.push(parsed);
        });
        return out;
      } catch {
        return [];
      }
    })(),
    (async (): Promise<PublicUploadItem[]> => {
      try {
        const snap = await rtdbGet(rtdbRef(rtdb, 'publicUploads'));
        if (!snap.exists()) return [];
        const obj = snap.val() as Record<string, Record<string, unknown>> | null;
        if (!obj || typeof obj !== 'object') return [];
        const out: PublicUploadItem[] = [];
        Object.entries(obj).forEach(([key, val]) => {
          if (val && typeof val === 'object') {
            const parsed = normalizeUploadDoc(val, key);
            if (parsed && parsed.isPublic) out.push(parsed);
          }
        });
        return out;
      } catch {
        return [];
      }
    })(),
  ]);

  [...cloudItems, ...rtdbItems].forEach((item) => {
    const existing = merged.get(item.id);
    if (
      !existing ||
      (!existing.previewThumb && item.previewThumb) ||
      (!existing.hasBlob && item.hasBlob) ||
      (!existing.downloadURL && item.downloadURL)
    ) {
      merged.set(item.id, {
        ...(existing || item),
        ...item,
        previewThumb: item.previewThumb || existing?.previewThumb || '',
        hasBlob: Boolean(item.hasBlob || existing?.hasBlob),
        downloadURL: item.downloadURL || existing?.downloadURL || '',
      });
    }
  });

  let all = Array.from(merged.values());
  if (filterKind && filterKind !== 'all') {
    all = all.filter((item) => item.kind === filterKind);
  }

  if (!cleaned) {
    return all.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 24);
  }

  const scored = all
    .map((item) => {
      const title = item.title.toLowerCase();
      const fileName = item.fileName.toLowerCase();
      const subject = item.subject.toLowerCase();
      const subtitle = item.subtitle.toLowerCase();
      const content = item.requiresCode ? '' : item.content.toLowerCase();
      const uname = item.ownerUsername.toLowerCase();
      const oname = item.ownerName.toLowerCase();

      let score = 0;
      if (title === cleaned || fileName === cleaned) score = 100;
      else if (title.startsWith(cleaned) || fileName.startsWith(cleaned)) score = 85;
      else if (title.includes(cleaned) || fileName.includes(cleaned)) score = 70;
      else if (subject.includes(cleaned)) score = 55;
      else if (subtitle.includes(cleaned)) score = 45;
      else if (uname.includes(cleaned) || oname.includes(cleaned)) score = 35;
      else if (content && content.includes(cleaned)) score = 25;

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.createdAtMs - a.item.createdAtMs);

  return scored.slice(0, 30).map((entry) => entry.item);
}

/**
 * Fetches all files, documents, notes, and handwriting sheets uploaded by a specific user
 * for display inside Profile > Uploads.
 */
export async function fetchUserUploads(targetUid: string): Promise<PublicUploadItem[]> {
  const safeUid = sanitizeDocId(targetUid, 'user');
  const merged = new Map<string, PublicUploadItem>();

  const [rtdbDirect, cloudAll] = await Promise.all([
    (async (): Promise<PublicUploadItem[]> => {
      try {
        const snap = await rtdbGet(rtdbRef(rtdb, `userUploads/${sanitizeRtdbKey(safeUid)}`));
        if (!snap.exists()) return [];
        const obj = snap.val() as Record<string, Record<string, unknown>> | null;
        if (!obj || typeof obj !== 'object') return [];
        const out: PublicUploadItem[] = [];
        Object.entries(obj).forEach(([key, val]) => {
          if (val && typeof val === 'object') {
            const parsed = normalizeUploadDoc(val, key);
            if (parsed && parsed.ownerId === safeUid) out.push(parsed);
          }
        });
        return out;
      } catch {
        return [];
      }
    })(),
    (async (): Promise<PublicUploadItem[]> => {
      try {
        const q = query(
          collection(db, 'publicUploads'),
          where('isPublic', '==', true),
          limit(100)
        );
        const snap = await getDocs(q);
        const out: PublicUploadItem[] = [];
        snap.docs.forEach((d) => {
          const parsed = normalizeUploadDoc(d.data() as Record<string, unknown>, d.id);
          if (parsed && parsed.ownerId === safeUid) out.push(parsed);
        });
        return out;
      } catch {
        return [];
      }
    })(),
  ]);

  [...cloudAll, ...rtdbDirect].forEach((item) => {
    const existing = merged.get(item.id);
    if (
      !existing ||
      (!existing.previewThumb && item.previewThumb) ||
      (!existing.hasBlob && item.hasBlob) ||
      (!existing.downloadURL && item.downloadURL)
    ) {
      merged.set(item.id, {
        ...(existing || item),
        ...item,
        previewThumb: item.previewThumb || existing?.previewThumb || '',
        hasBlob: Boolean(item.hasBlob || existing?.hasBlob),
        downloadURL: item.downloadURL || existing?.downloadURL || '',
      });
    }
  });

  return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

// ============================================================================
// Private Note Access Requests & Navbar Notifications
// ============================================================================

function normalizeAccessRequestDoc(
  raw: Record<string, unknown>,
  fallbackId?: string
): NoteAccessRequest | null {
  const id = typeof raw.id === 'string' && raw.id ? raw.id : fallbackId || '';
  const uploadId = typeof raw.uploadId === 'string' ? raw.uploadId : '';
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : '';
  const requesterId = typeof raw.requesterId === 'string' ? raw.requesterId : '';
  if (!id || !uploadId || !ownerId || !requesterId) return null;

  const rawKind = typeof raw.uploadKind === 'string' ? raw.uploadKind : 'note';
  const uploadKind: PublicUploadKind =
    rawKind === 'document' || rawKind === 'file' || rawKind === 'handwriting' ? rawKind : 'note';

  const rawStatus = typeof raw.status === 'string' ? raw.status : 'pending';
  const status: AccessRequestStatus =
    rawStatus === 'approved' || rawStatus === 'declined' ? rawStatus : 'pending';

  const createdAtMs = extractTimestampMs(raw.createdAt, raw.createdAtMs);
  const updatedAtMs = extractTimestampMs(raw.updatedAt, raw.updatedAtMs || createdAtMs);

  return {
    id,
    uploadId,
    uploadTitle: clampStr(raw.uploadTitle, 160, 'Private Study Note'),
    uploadKind,
    uploadSubject: clampStr(raw.uploadSubject, 80, 'Study'),
    ownerId,
    ownerUsername: clampStr(raw.ownerUsername, 24, ''),
    ownerName: clampStr(raw.ownerName, 80, 'FocusX Scholar'),
    ownerPhoto: clampStr(raw.ownerPhoto, 500, ''),
    requesterId,
    requesterUsername: clampStr(raw.requesterUsername, 24, ''),
    requesterName: clampStr(raw.requesterName, 80, 'FocusX Scholar'),
    requesterPhoto: clampStr(raw.requesterPhoto, 500, ''),
    message: clampStr(raw.message, 200, ''),
    status,
    ownerRead: Boolean(raw.ownerRead),
    requesterRead: raw.requesterRead !== false,
    createdAtMs,
    updatedAtMs,
  };
}

/**
 * Fetches an existing access request for a given private upload and requester.
 */
export async function fetchSingleAccessRequest(
  uploadId: string,
  requesterId: string
): Promise<NoteAccessRequest | null> {
  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  const safeRequesterId = sanitizeDocId(requesterId, 'user');
  const requestId = `${safeUploadId}_${safeRequesterId}`;

  try {
    const snap = await getDoc(doc(db, 'accessRequests', requestId));
    if (snap.exists()) {
      const parsed = normalizeAccessRequestDoc(snap.data() as Record<string, unknown>, requestId);
      if (parsed) return parsed;
    }
  } catch {
    // fallback to RTDB
  }

  try {
    const snap = await rtdbGet(
      rtdbRef(
        rtdb,
        `accessRequestsByRequester/${sanitizeRtdbKey(safeRequesterId)}/${sanitizeRtdbKey(requestId)}`
      )
    );
    if (snap.exists()) {
      const val = snap.val() as Record<string, unknown> | null;
      if (val) {
        const parsed = normalizeAccessRequestDoc(val, requestId);
        if (parsed) {
          if (parsed.status === 'approved') {
            rememberApprovedUploadId(safeRequesterId, safeUploadId);
          }
          return parsed;
        }
      }
    }
  } catch {
    // ignore
  }

  // Fallback: check direct RTDB approved grant node
  try {
    const grantSnap = await rtdbGet(
      rtdbRef(
        rtdb,
        `approvedPrivateAccess/${sanitizeRtdbKey(safeRequesterId)}/${sanitizeRtdbKey(safeUploadId)}`
      )
    );
    if (grantSnap.exists()) {
      const grant = grantSnap.val() as Record<string, unknown> | null;
      const nowMs = Date.now();
      rememberApprovedUploadId(safeRequesterId, safeUploadId);
      return {
        id: requestId,
        uploadId: safeUploadId,
        uploadTitle: 'Private Study Note',
        uploadKind: 'note',
        uploadSubject: 'Study',
        ownerId: typeof grant?.ownerId === 'string' ? grant.ownerId : '',
        ownerUsername: '',
        ownerName: 'FocusX Scholar',
        ownerPhoto: '',
        requesterId: safeRequesterId,
        requesterUsername: '',
        requesterName: 'FocusX Scholar',
        requesterPhoto: '',
        message: '',
        status: 'approved',
        ownerRead: true,
        requesterRead: true,
        createdAtMs: typeof grant?.grantedAtMs === 'number' ? grant.grantedAtMs : nowMs,
        updatedAtMs: typeof grant?.grantedAtMs === 'number' ? grant.grantedAtMs : nowMs,
      };
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Sends a permission request to the owner of a private note asking for approval to open it.
 */
export async function requestPrivateNoteAccess(
  requesterUser: User,
  requesterPrefs: UserPreferences,
  upload: PublicUploadItem,
  rawMessage = ''
): Promise<NoteAccessRequest | null> {
  const requesterId = sanitizeDocId(requesterUser.uid, 'user');
  const ownerId = sanitizeDocId(upload.ownerId, 'user');
  const uploadId = sanitizeDocId(upload.id, 'upload');
  if (!requesterId || !ownerId || requesterId === ownerId) return null;

  // Never downgrade an already-approved access grant back to pending
  const existing = await fetchSingleAccessRequest(uploadId, requesterId);
  if (existing && existing.status === 'approved') {
    rememberApprovedUploadId(requesterId, uploadId);
    return existing;
  }

  const requestId = `${uploadId}_${requesterId}`;
  const nowMs = Date.now();
  const message = clampStr(rawMessage, 200, '');

  const record: NoteAccessRequest = {
    id: requestId,
    uploadId,
    uploadTitle: clampStr(upload.title, 160, 'Private Study Note'),
    uploadKind: upload.kind,
    uploadSubject: clampStr(upload.subject, 80, 'Study'),
    ownerId,
    ownerUsername: clampStr(upload.ownerUsername, 24, ''),
    ownerName: clampStr(upload.ownerName, 80, 'FocusX Scholar'),
    ownerPhoto: clampStr(upload.ownerPhoto, 500, ''),
    requesterId,
    requesterUsername: normalizeUsername(requesterPrefs.username || ''),
    requesterName: clampStr(requesterPrefs.studentName || requesterUser.displayName, 80, 'FocusX Scholar'),
    requesterPhoto: clampStr(requesterUser.photoURL || '', 500, ''),
    message,
    status: 'pending',
    ownerRead: false,
    requesterRead: true,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const ownerKey = sanitizeRtdbKey(ownerId);
  const reqUserKey = sanitizeRtdbKey(requesterId);
  const reqKey = sanitizeRtdbKey(requestId);

  const rtdbPayload = {
    ...record,
    sharedCode: '',
    createdAt: rtdbServerTimestamp(),
    updatedAt: rtdbServerTimestamp(),
  };

  const writes: Promise<unknown>[] = [
    rtdbSet(rtdbRef(rtdb, `accessRequestsByOwner/${ownerKey}/${reqKey}`), rtdbPayload).catch(
      (err) => console.warn('RTDB owner access request write skipped:', err)
    ),
    rtdbSet(rtdbRef(rtdb, `accessRequestsByRequester/${reqUserKey}/${reqKey}`), rtdbPayload).catch(
      (err) => console.warn('RTDB requester access request write skipped:', err)
    ),
  ];

  if (requesterUser.emailVerified) {
    writes.push(
      (async () => {
        try {
          const ref = doc(db, 'accessRequests', requestId);
          const existingSnap = await getDoc(ref).catch(() => null);
          if (existingSnap && existingSnap.exists()) {
            const existingStatus = existingSnap.data()?.status;
            if (existingStatus === 'declined') {
              await updateDoc(ref, {
                status: 'pending',
                message,
                sharedCode: '',
                ownerRead: false,
                requesterRead: true,
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            await setDoc(ref, {
              id: record.id,
              uploadId: record.uploadId,
              uploadTitle: record.uploadTitle,
              uploadKind: record.uploadKind,
              uploadSubject: record.uploadSubject,
              ownerId: record.ownerId,
              ownerUsername: record.ownerUsername,
              ownerName: record.ownerName,
              ownerPhoto: record.ownerPhoto,
              requesterId: record.requesterId,
              requesterUsername: record.requesterUsername,
              requesterName: record.requesterName,
              requesterPhoto: record.requesterPhoto,
              message: record.message,
              status: 'pending',
              sharedCode: '',
              ownerRead: false,
              requesterRead: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Cloud access request write skipped:', err);
        }
      })()
    );
  }

  await Promise.all(writes);
  return record;
}

/**
 * Owner approves (grants direct permission to open the private note) or declines a request.
 * No access codes are required or sent.
 */
export async function respondToAccessRequest(
  ownerUser: User,
  request: NoteAccessRequest,
  decision: 'approved' | 'declined'
): Promise<{ ok: boolean; reason?: string }> {
  const ownerId = sanitizeDocId(ownerUser.uid, 'user');
  if (ownerId !== request.ownerId) {
    return { ok: false, reason: 'not-owner' };
  }

  const nowMs = Date.now();
  const ownerKey = sanitizeRtdbKey(request.ownerId);
  const reqUserKey = sanitizeRtdbKey(request.requesterId);
  const reqKey = sanitizeRtdbKey(request.id);
  const uploadKey = sanitizeRtdbKey(request.uploadId);

  const rtdbPatch = {
    status: decision,
    sharedCode: '',
    ownerRead: true,
    requesterRead: false,
    updatedAtMs: nowMs,
    updatedAt: rtdbServerTimestamp(),
  };

  const writes: Promise<unknown>[] = [
    rtdbUpdate(rtdbRef(rtdb, `accessRequestsByOwner/${ownerKey}/${reqKey}`), rtdbPatch).catch(
      (err) => console.warn('RTDB owner response update skipped:', err)
    ),
    rtdbUpdate(rtdbRef(rtdb, `accessRequestsByRequester/${reqUserKey}/${reqKey}`), rtdbPatch).catch(
      (err) => console.warn('RTDB requester response update skipped:', err)
    ),
  ];

  if (decision === 'approved') {
    const vault = await fetchOwnerPrivateVault(ownerUser, request.uploadId).catch(() => null);
    writes.push(
      rtdbSet(rtdbRef(rtdb, `approvedPrivateAccess/${reqUserKey}/${uploadKey}`), {
        uploadId: request.uploadId,
        ownerId: request.ownerId,
        content: vault?.content || '',
        downloadURL: vault?.downloadURL || '',
        fileName: vault?.fileName || '',
        grantedAtMs: nowMs,
      }).catch((err) => console.warn('RTDB approved private access grant skipped:', err))
    );
  } else {
    writes.push(
      rtdbRemove(rtdbRef(rtdb, `approvedPrivateAccess/${reqUserKey}/${uploadKey}`)).catch(() => {})
    );
  }

  if (ownerUser.emailVerified) {
    writes.push(
      updateDoc(doc(db, 'accessRequests', request.id), {
        status: decision,
        sharedCode: '',
        ownerRead: true,
        requesterRead: false,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Cloud access request response skipped:', err);
      })
    );
  }

  await Promise.all(writes);
  return { ok: true };
}

/**
 * Marks unread access-request notifications as read for either owner or requester.
 */
export async function markAccessRequestsRead(
  user: User,
  items: NoteAccessRequest[],
  role: 'owner' | 'requester'
): Promise<void> {
  const unread = items.filter((item) =>
    role === 'owner' ? !item.ownerRead : !item.requesterRead
  );
  if (unread.length === 0) return;

  const nowMs = Date.now();
  const writes: Promise<unknown>[] = [];

  unread.forEach((req) => {
    const ownerKey = sanitizeRtdbKey(req.ownerId);
    const reqUserKey = sanitizeRtdbKey(req.requesterId);
    const reqKey = sanitizeRtdbKey(req.id);
    const rtdbPatch =
      role === 'owner'
        ? { ownerRead: true, updatedAtMs: nowMs }
        : { requesterRead: true, updatedAtMs: nowMs };

    writes.push(
      rtdbUpdate(rtdbRef(rtdb, `accessRequestsByOwner/${ownerKey}/${reqKey}`), rtdbPatch).catch(
        () => {}
      ),
      rtdbUpdate(
        rtdbRef(rtdb, `accessRequestsByRequester/${reqUserKey}/${reqKey}`),
        rtdbPatch
      ).catch(() => {})
    );

    if (user.emailVerified) {
      writes.push(
        updateDoc(
          doc(db, 'accessRequests', req.id),
          role === 'owner'
            ? { ownerRead: true, updatedAt: serverTimestamp() }
            : { requesterRead: true, updatedAt: serverTimestamp() }
        ).catch(() => {})
      );
    }
  });

  await Promise.all(writes);
}

/**
 * Subscribes in real time to both incoming code requests (for notes you own)
 * and outgoing code requests / delivered codes (for private notes you requested).
 */
export function subscribeToAccessRequests(
  uid: string,
  onChange: (data: { incoming: NoteAccessRequest[]; outgoing: NoteAccessRequest[] }) => void
): () => void {
  const safeUid = sanitizeDocId(uid, 'user');
  const uKey = sanitizeRtdbKey(safeUid);

  const incomingCloud = new Map<string, NoteAccessRequest>();
  const incomingRtdb = new Map<string, NoteAccessRequest>();
  const outgoingCloud = new Map<string, NoteAccessRequest>();
  const outgoingRtdb = new Map<string, NoteAccessRequest>();

  const emit = () => {
    const mergedIncoming = new Map<string, NoteAccessRequest>();
    incomingRtdb.forEach((v, k) => mergedIncoming.set(k, v));
    incomingCloud.forEach((v, k) => {
      const prev = mergedIncoming.get(k);
      if (!prev || v.updatedAtMs >= prev.updatedAtMs) mergedIncoming.set(k, v);
    });

    const mergedOutgoing = new Map<string, NoteAccessRequest>();
    outgoingRtdb.forEach((v, k) => mergedOutgoing.set(k, v));
    outgoingCloud.forEach((v, k) => {
      const prev = mergedOutgoing.get(k);
      if (!prev || v.updatedAtMs >= prev.updatedAtMs) mergedOutgoing.set(k, v);
    });

    onChange({
      incoming: Array.from(mergedIncoming.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
      outgoing: Array.from(mergedOutgoing.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    });
  };

  let active = true;
  const unsubs: Array<() => void> = [
    () => {
      active = false;
    },
  ];

  // Hydrate access requests once from cloud documents via stateless REST (no WebChannel stream)
  void (async () => {
    try {
      const [inSnap, outSnap] = await Promise.all([
        getDocs(
          query(collection(db, 'accessRequests'), where('ownerId', '==', safeUid), limit(40))
        ).catch(() => null),
        getDocs(
          query(collection(db, 'accessRequests'), where('requesterId', '==', safeUid), limit(40))
        ).catch(() => null),
      ]);
      if (!active) return;

      if (inSnap) {
        incomingCloud.clear();
        inSnap.docs.forEach((d) => {
          const parsed = normalizeAccessRequestDoc(d.data() as Record<string, unknown>, d.id);
          if (parsed) incomingCloud.set(parsed.id, parsed);
        });
      }
      if (outSnap) {
        outgoingCloud.clear();
        outSnap.docs.forEach((d) => {
          const parsed = normalizeAccessRequestDoc(d.data() as Record<string, unknown>, d.id);
          if (parsed) outgoingCloud.set(parsed.id, parsed);
        });
      }
      emit();
    } catch {
      // ignore if unverified or offline; live RTDB listeners remain active
    }
  })();

  try {
    unsubs.push(
      rtdbOnValue(
        rtdbRef(rtdb, `accessRequestsByOwner/${uKey}`),
        (snap) => {
          if (!active) return;
          incomingRtdb.clear();
          if (snap.exists()) {
            const obj = snap.val() as Record<string, Record<string, unknown>> | null;
            if (obj && typeof obj === 'object') {
              Object.entries(obj).forEach(([k, val]) => {
                if (val && typeof val === 'object') {
                  const parsed = normalizeAccessRequestDoc(val, k);
                  if (parsed) incomingRtdb.set(parsed.id, parsed);
                }
              });
            }
          }
          emit();
        },
        () => {}
      )
    );

    unsubs.push(
      rtdbOnValue(
        rtdbRef(rtdb, `accessRequestsByRequester/${uKey}`),
        (snap) => {
          if (!active) return;
          outgoingRtdb.clear();
          if (snap.exists()) {
            const obj = snap.val() as Record<string, Record<string, unknown>> | null;
            if (obj && typeof obj === 'object') {
              Object.entries(obj).forEach(([k, val]) => {
                if (val && typeof val === 'object') {
                  const parsed = normalizeAccessRequestDoc(val, k);
                  if (parsed) outgoingRtdb.set(parsed.id, parsed);
                }
              });
            }
          }
          emit();
        },
        () => {}
      )
    );
  } catch {
    // ignore RTDB listener error
  }

  return () => {
    unsubs.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore cleanup error
      }
    });
  };
}



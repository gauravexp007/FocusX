import { User } from 'firebase/auth';
import {
  get as rtdbGet,
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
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
  where,
} from 'firebase/firestore';
import { db, rtdb } from '../firebase';
import { UserPreferences } from '../types';
import { isValidUsernameFormat, normalizeUsername, sanitizeDocId } from './firebaseSync';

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
// Public Uploads (Notes, Documents, Uploaded Files & Handwriting Sheets)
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
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

  let createdAtMs = Date.now();
  if (typeof raw.createdAtMs === 'number' && Number.isFinite(raw.createdAtMs)) {
    createdAtMs = raw.createdAtMs;
  } else if (typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)) {
    createdAtMs = raw.createdAt;
  } else if (
    raw.createdAt &&
    typeof raw.createdAt === 'object' &&
    'toMillis' in raw.createdAt &&
    typeof (raw.createdAt as { toMillis?: unknown }).toMillis === 'function'
  ) {
    createdAtMs = (raw.createdAt as { toMillis: () => number }).toMillis();
  }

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
    sizeBytes: clampNum(raw.sizeBytes, 0, 104857600, 0),
    pages: clampNum(raw.pages, 1, 5000, 1),
    content: clampStr(raw.content, 18000, ''),
    downloadURL: clampStr(raw.downloadURL, 1200, ''),
    isPublic: raw.isPublic !== false,
    createdAtMs,
  };
}

/**
 * Publishes a user's note, document, file, or handwriting sheet into the shared
 * searchable uploads directory and the user's Profile > Uploads tab.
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
    fileName: clampStr(input.fileName || '', 160, ''),
    mimeType: clampStr(input.mimeType || '', 100, ''),
    sizeBytes: clampNum(input.sizeBytes, 0, 104857600, 0),
    pages: clampNum(input.pages, 1, 5000, 1),
    content: clampStr(input.content || '', 18000, ''),
    downloadURL: clampStr(input.downloadURL || '', 1200, ''),
    isPublic: true,
    createdAtMs: nowMs,
  };

  const rtdbPayload = {
    ...item,
    createdAt: rtdbServerTimestamp(),
  };

  try {
    const uKey = sanitizeRtdbKey(ownerId);
    const idKey = sanitizeRtdbKey(uploadId);
    await Promise.all([
      rtdbSet(rtdbRef(rtdb, `publicUploads/${idKey}`), rtdbPayload),
      rtdbSet(rtdbRef(rtdb, `userUploads/${uKey}/${idKey}`), rtdbPayload),
    ]);
  } catch (err) {
    console.warn('RTDB public upload sync skipped:', err);
  }

  if (user.emailVerified) {
    try {
      await setDoc(doc(db, 'publicUploads', uploadId), {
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
        isPublic: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Cloud public upload sync skipped:', err);
    }
  }

  return item;
}

/**
 * Deletes an uploaded item owned by the signed-in user.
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
    ]);
    removed = true;
  } catch (err) {
    console.warn('RTDB upload delete skipped:', err);
  }

  if (user.emailVerified) {
    try {
      await deleteDoc(doc(db, 'publicUploads', safeUploadId));
      removed = true;
    } catch (err) {
      console.warn('Cloud upload delete skipped:', err);
    }
  }

  return removed;
}

/**
 * Searches files, documents, notes, and handwriting sheets uploaded by FocusX users.
 * Always includes the uploader's @username and display name on every returned item.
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
    if (!existing || (!existing.downloadURL && item.downloadURL)) {
      merged.set(item.id, item);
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
      const content = item.content.toLowerCase();
      const uname = item.ownerUsername.toLowerCase();
      const oname = item.ownerName.toLowerCase();

      let score = 0;
      if (title === cleaned || fileName === cleaned) score = 100;
      else if (title.startsWith(cleaned) || fileName.startsWith(cleaned)) score = 85;
      else if (title.includes(cleaned) || fileName.includes(cleaned)) score = 70;
      else if (subject.includes(cleaned)) score = 55;
      else if (subtitle.includes(cleaned)) score = 45;
      else if (uname.includes(cleaned) || oname.includes(cleaned)) score = 35;
      else if (content.includes(cleaned)) score = 25;

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.createdAtMs - a.item.createdAtMs);

  return scored.slice(0, 30).map((entry) => entry.item);
}

/**
 * Fetches all public files, documents, notes, and handwriting sheets uploaded by a specific user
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
    if (!existing || (!existing.downloadURL && item.downloadURL)) {
      merged.set(item.id, item);
    }
  });

  return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}


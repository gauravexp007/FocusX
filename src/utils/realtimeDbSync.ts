import { User } from 'firebase/auth';
import {
  get,
  increment,
  push,
  ref as dbRef,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { rtdb, storage } from '../firebase';
import {
  AcademicTask,
  BookHighlight,
  BookItem,
  FocusSessionLog,
  GameScores,
  HandwritingArtifact,
  StudyNote,
  UserPreferences,
} from '../types';

export interface UploadedFileRecord {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: 'book' | 'note';
  relatedItemId: string;
  storagePath: string;
  downloadURL: string;
  textExcerpt?: string;
  uploadedAt: number;
}

export interface HydratedRTDBWorkspace {
  profile?: Partial<UserPreferences>;
  tasks?: AcademicTask[];
  focusLogs?: FocusSessionLog[];
  books?: BookItem[];
  highlights?: BookHighlight[];
  notes?: StudyNote[];
  artifacts?: HandwritingArtifact[];
  gameScores?: Partial<GameScores>;
  deletedIds?: string[];
}

function sanitizeKey(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[.#$/[\]\s]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallback}_${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Records every login, signup, and logout event plus updates the user's account directory entry
 * inside Firebase Realtime Database (`focusx-6ff09-default-rtdb.firebaseio.com`).
 */
export async function recordAuthEventInRTDB(
  user: User,
  eventType: 'login' | 'signup' | 'logout',
  method: 'google' | 'email',
  overrideName?: string
): Promise<void> {
  try {
    const uid = sanitizeKey(user.uid, 'user');
    const displayName = (overrideName || user.displayName || '').trim() || 'FocusX Scholar';
    const nowIso = new Date().toISOString();

    // 1. Append to /authEvents/{uid} audit history
    const eventRef = push(dbRef(rtdb, `authEvents/${uid}`));
    await set(
      eventRef,
      stripUndefinedDeep({
        uid,
        type: eventType,
        method,
        email: user.email || '',
        displayName,
        emailVerified: Boolean(user.emailVerified),
        timestamp: serverTimestamp(),
        timestampIso: nowIso,
      })
    );

    // 2. Maintain /users/{uid}/account summary record
    const accountUpdate: Record<string, unknown> = {
      uid,
      email: user.email || '',
      displayName,
      photoURL: user.photoURL || '',
      provider: method,
      emailVerified: Boolean(user.emailVerified),
      lastEvent: eventType,
      updatedAt: serverTimestamp(),
      updatedAtIso: nowIso,
    };

    if (eventType === 'signup') {
      accountUpdate.createdAt = serverTimestamp();
      accountUpdate.createdAtIso = nowIso;
      accountUpdate.lastLoginAt = serverTimestamp();
      accountUpdate.loginCount = increment(1);
    } else if (eventType === 'login') {
      accountUpdate.lastLoginAt = serverTimestamp();
      accountUpdate.loginCount = increment(1);
    } else if (eventType === 'logout') {
      accountUpdate.lastLogoutAt = serverTimestamp();
    }

    await update(dbRef(rtdb, `users/${uid}/account`), stripUndefinedDeep(accountUpdate));
  } catch (err) {
    console.warn('RTDB auth event sync skipped:', err);
  }
}

/**
 * Checks username availability in Realtime Database `/usernames/{username}`.
 */
export async function checkUsernameInRTDB(
  normalizedUsername: string,
  currentUid?: string | null
): Promise<'available' | 'owned' | 'taken' | 'unknown'> {
  if (!normalizedUsername) return 'unknown';
  try {
    const snap = await get(dbRef(rtdb, `usernames/${sanitizeKey(normalizedUsername)}`));
    if (!snap.exists()) return 'available';
    const data = snap.val() as { uid?: string } | null;
    if (currentUid && data?.uid === currentUid) return 'owned';
    return 'taken';
  } catch {
    return 'unknown';
  }
}

/**
 * Saves user profile and reserves/updates unique username inside Realtime Database.
 */
export async function saveProfileToRTDB(
  user: User,
  prefs: UserPreferences,
  previousUsername?: string
): Promise<{ ok: boolean; reason?: 'username-taken' | 'error' }> {
  try {
    const uid = sanitizeKey(user.uid, 'user');
    const desiredUsername = (prefs.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 24);

    if (desiredUsername) {
      const check = await checkUsernameInRTDB(desiredUsername, uid);
      if (check === 'taken') {
        return { ok: false, reason: 'username-taken' };
      }
      await set(dbRef(rtdb, `usernames/${desiredUsername}`), {
        uid,
        username: desiredUsername,
        updatedAt: serverTimestamp(),
      });
    }

    const prevClean = (previousUsername || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_]/g, '');
    if (prevClean && prevClean !== desiredUsername) {
      const prevSnap = await get(dbRef(rtdb, `usernames/${prevClean}`));
      if (prevSnap.exists() && (prevSnap.val() as { uid?: string })?.uid === uid) {
        await remove(dbRef(rtdb, `usernames/${prevClean}`));
      }
    }

    const profileData = stripUndefinedDeep({
      uid,
      email: user.email || '',
      photoURL: user.photoURL || '',
      studentName: prefs.studentName,
      username: desiredUsername,
      handle: desiredUsername ? `@${desiredUsername}` : prefs.handle,
      phoneNumber: prefs.phoneNumber || '',
      showPhonePublicly: Boolean(prefs.showPhonePublicly),
      bio: prefs.bio || '',
      institution: prefs.institution || '',
      major: prefs.major || '',
      location: prefs.location || '',
      website: prefs.website || '',
      studyInterests: prefs.studyInterests || '',
      publicDossier: prefs.publicDossier !== false,
      dailyGoalHours: prefs.dailyGoalHours,
      defaultFocusMinutes: prefs.defaultFocusMinutes,
      defaultBreakMinutes: prefs.defaultBreakMinutes,
      readingGoalBooks: prefs.readingGoalBooks,
      autoSyncOcr: Boolean(prefs.autoSyncOcr),
      weeklyDigest: Boolean(prefs.weeklyDigest),
      updatedAt: serverTimestamp(),
      updatedAtIso: new Date().toISOString(),
    });

    await update(dbRef(rtdb, `users/${uid}/profile`), profileData);
    await update(dbRef(rtdb, `users/${uid}/account`), {
      displayName: prefs.studentName,
      username: desiredUsername,
      updatedAt: serverTimestamp(),
    });

    return { ok: true };
  } catch (err) {
    console.warn('RTDB profile save skipped:', err);
    return { ok: false, reason: 'error' };
  }
}

export async function saveTaskToRTDB(uid: string, task: AcademicTask): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(task.id, 'task');
    await set(
      dbRef(rtdb, `users/${safeUid}/tasks/${safeId}`),
      stripUndefinedDeep({
        ...task,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB task save skipped:', err);
  }
}

export async function markItemDeletedInRTDB(uid: string, itemId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(itemId, 'deleted');
    await set(dbRef(rtdb, `users/${safeUid}/deletedIds/${safeId}`), Date.now());
  } catch (err) {
    console.warn('RTDB deletedId mark skipped:', err);
  }
}

export async function deleteTaskFromRTDB(uid: string, taskId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(taskId, 'task');
    await Promise.all([
      remove(dbRef(rtdb, `users/${safeUid}/tasks/${safeId}`)),
      markItemDeletedInRTDB(uid, taskId),
    ]);
  } catch (err) {
    console.warn('RTDB task delete skipped:', err);
  }
}

export async function saveFocusLogToRTDB(uid: string, log: FocusSessionLog): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(log.id, 'focus');
    await set(
      dbRef(rtdb, `users/${safeUid}/focusLogs/${safeId}`),
      stripUndefinedDeep({
        ...log,
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB focus log save skipped:', err);
  }
}

export async function saveBookToRTDB(uid: string, book: BookItem): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(book.id, 'book');
    // Keep RTDB lightweight: skip huge inline base64 cover strings (> 80KB) while retaining normal URLs
    const safeCover =
      book.coverImageUrl && book.coverImageUrl.length < 80000 ? book.coverImageUrl : undefined;
    await set(
      dbRef(rtdb, `users/${safeUid}/books/${safeId}`),
      stripUndefinedDeep({
        ...book,
        coverImageUrl: safeCover,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB book save skipped:', err);
  }
}

export async function deleteBookFromRTDB(uid: string, bookId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(bookId, 'book');
    await Promise.all([
      remove(dbRef(rtdb, `users/${safeUid}/books/${safeId}`)),
      markItemDeletedInRTDB(uid, bookId),
    ]);
  } catch (err) {
    console.warn('RTDB book delete skipped:', err);
  }
}

export async function saveHighlightToRTDB(uid: string, highlight: BookHighlight): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(highlight.id, 'hl');
    await set(
      dbRef(rtdb, `users/${safeUid}/highlights/${safeId}`),
      stripUndefinedDeep({
        ...highlight,
        savedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB highlight save skipped:', err);
  }
}

export async function deleteHighlightFromRTDB(uid: string, highlightId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(highlightId, 'hl');
    await Promise.all([
      remove(dbRef(rtdb, `users/${safeUid}/highlights/${safeId}`)),
      markItemDeletedInRTDB(uid, highlightId),
    ]);
  } catch (err) {
    console.warn('RTDB highlight delete skipped:', err);
  }
}

export async function saveNoteToRTDB(uid: string, note: StudyNote): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(note.id, 'note');
    // Keep RTDB note lightweight so oversized thumbnails never cause silent write rejection
    const safeThumb =
      note.previewThumb && note.previewThumb.length <= 160000 ? note.previewThumb : undefined;
    await set(
      dbRef(rtdb, `users/${safeUid}/notes/${safeId}`),
      stripUndefinedDeep({
        ...note,
        previewThumb: safeThumb,
        savedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB note save skipped:', err);
  }
}

export async function deleteNoteFromRTDB(uid: string, noteId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(noteId, 'note');
    await Promise.all([
      remove(dbRef(rtdb, `users/${safeUid}/notes/${safeId}`)),
      markItemDeletedInRTDB(uid, noteId),
    ]);
  } catch (err) {
    console.warn('RTDB note delete skipped:', err);
  }
}

export async function saveArtifactToRTDB(uid: string, artifact: HandwritingArtifact): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(artifact.id, 'art');
    await set(
      dbRef(rtdb, `users/${safeUid}/artifacts/${safeId}`),
      stripUndefinedDeep({
        ...artifact,
        savedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB artifact save skipped:', err);
  }
}

export async function deleteArtifactFromRTDB(uid: string, artifactId: string): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const safeId = sanitizeKey(artifactId, 'art');
    await Promise.all([
      remove(dbRef(rtdb, `users/${safeUid}/artifacts/${safeId}`)),
      markItemDeletedInRTDB(uid, artifactId),
    ]);
  } catch (err) {
    console.warn('RTDB artifact delete skipped:', err);
  }
}

export async function saveGameScoresToRTDB(uid: string, scores: GameScores): Promise<void> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    await set(
      dbRef(rtdb, `users/${safeUid}/gameScores`),
      stripUndefinedDeep({
        ...scores,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('RTDB game scores save skipped:', err);
  }
}

/**
 * Uploads any user-uploaded file (PDF/TXT/MD book or imported study note) to Firebase Cloud Storage
 * and stores its full metadata & downloadURL in Firebase Realtime Database (`/users/{uid}/uploadedFiles`).
 */
export async function uploadUserFileToFirebase(
  uid: string,
  file: File,
  category: 'book' | 'note',
  relatedItemId: string
): Promise<UploadedFileRecord | null> {
  const safeUid = sanitizeKey(uid, 'user');
  const fileId = sanitizeKey(`${category}_${Date.now()}_${file.name}`, 'file');
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const pathInStorage = `users/${safeUid}/uploads/${category}/${fileId}_${safeFileName}`;

  let downloadURL = '';
  try {
    const fileRef = storageRef(storage, pathInStorage);
    const snapshot = await uploadBytes(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
      customMetadata: {
        ownerId: safeUid,
        category,
        relatedItemId,
      },
    });
    downloadURL = await getDownloadURL(snapshot.ref);
  } catch (storageErr) {
    console.warn('Firebase Storage binary upload skipped (saving metadata to RTDB):', storageErr);
  }

  let textExcerpt: string | undefined;
  const isTextLike = /\.(txt|md|markdown|html|htm)$/i.test(file.name);
  if (isTextLike && file.size <= 120_000) {
    try {
      textExcerpt = (await file.text()).slice(0, 20_000);
    } catch {
      // ignore read failure
    }
  }

  const record: UploadedFileRecord = {
    id: fileId,
    ownerId: safeUid,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    category,
    relatedItemId,
    storagePath: pathInStorage,
    downloadURL,
    textExcerpt,
    uploadedAt: Date.now(),
  };

  try {
    await set(
      dbRef(rtdb, `users/${safeUid}/uploadedFiles/${fileId}`),
      stripUndefinedDeep({
        ...record,
        uploadedAtServer: serverTimestamp(),
      })
    );
    return record;
  } catch (err) {
    console.warn('RTDB uploaded file metadata save skipped:', err);
    return record;
  }
}

const UID_USERNAME_CACHE_PREFIX = 'focusx_uid_uname_';

export function getCachedUsernameForUid(uid: string): string {
  if (typeof window === 'undefined' || !uid) return '';
  try {
    const val = window.localStorage.getItem(`${UID_USERNAME_CACHE_PREFIX}${uid}`) || '';
    return /^[a-z0-9_]{3,24}$/.test(val) ? val : '';
  } catch {
    return '';
  }
}

export function setCachedUsernameForUid(uid: string, username: string): void {
  if (typeof window === 'undefined' || !uid) return;
  const cleaned = username.trim().toLowerCase().replace(/^@+/, '');
  if (!/^[a-z0-9_]{3,24}$/.test(cleaned)) return;
  try {
    window.localStorage.setItem(`${UID_USERNAME_CACHE_PREFIX}${uid}`, cleaned);
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Ultra-fast ~20-byte username lookup from RTDB without downloading the full workspace tree.
 */
export async function fetchUsernameFastFromRTDB(uid: string): Promise<string> {
  const safeUid = sanitizeKey(uid, 'user');
  const readNode = async (path: string): Promise<string> => {
    try {
      const snap = await get(dbRef(rtdb, path));
      if (!snap.exists()) return '';
      const raw = String(snap.val() || '')
        .trim()
        .toLowerCase()
        .replace(/^@+/, '');
      return /^[a-z0-9_]{3,24}$/.test(raw) ? raw : '';
    } catch {
      return '';
    }
  };

  // Resolve as soon as either tiny node yields a valid username
  return new Promise<string>((resolve) => {
    let settled = false;
    let remaining = 2;
    const paths = [
      `users/${safeUid}/profile/username`,
      `publicProfiles/${safeUid}/username`,
    ];
    for (const p of paths) {
      readNode(p).then((uname) => {
        if (settled) return;
        if (uname) {
          settled = true;
          setCachedUsernameForUid(uid, uname);
          resolve(uname);
          return;
        }
        remaining -= 1;
        if (remaining === 0) {
          settled = true;
          resolve('');
        }
      });
    }
  });
}

/**
 * Hydrates a returning user's saved profile, tasks, focus logs, books, highlights,
 * notes, handwriting artifacts, and brain game scores in parallel (skipping heavy uploadedFiles blobs).
 */
export async function loadUserWorkspaceFromRTDB(uid: string): Promise<HydratedRTDBWorkspace | null> {
  try {
    const safeUid = sanitizeKey(uid, 'user');
    const keys = [
      'profile',
      'tasks',
      'focusLogs',
      'books',
      'highlights',
      'notes',
      'artifacts',
      'gameScores',
      'deletedIds',
    ] as const;

    const snapshots = await Promise.all(
      keys.map((k) => get(dbRef(rtdb, `users/${safeUid}/${k}`)).catch(() => null))
    );

    const byKey: Record<string, unknown> = {};
    let hasAny = false;
    keys.forEach((k, idx) => {
      const snap = snapshots[idx];
      if (snap && snap.exists()) {
        byKey[k] = snap.val();
        hasAny = true;
      }
    });

    if (!hasAny) return null;

    const toArray = <T,>(obj: unknown): T[] | undefined => {
      if (!obj || typeof obj !== 'object') return undefined;
      const values = Object.values(obj as Record<string, T>);
      return values.length > 0 ? values : undefined;
    };

    const result: HydratedRTDBWorkspace = {};

    if (byKey.profile && typeof byKey.profile === 'object') {
      const prof = byKey.profile as Partial<UserPreferences>;
      result.profile = prof;
      if (typeof prof.username === 'string' && prof.username) {
        setCachedUsernameForUid(uid, prof.username);
      }
    }
    const tasks = toArray<AcademicTask>(byKey.tasks);
    if (tasks) result.tasks = tasks;

    const focusLogs = toArray<FocusSessionLog>(byKey.focusLogs);
    if (focusLogs) result.focusLogs = focusLogs;

    const books = toArray<BookItem>(byKey.books);
    if (books) result.books = books;

    const highlights = toArray<BookHighlight>(byKey.highlights);
    if (highlights) result.highlights = highlights;

    const notes = toArray<StudyNote>(byKey.notes);
    if (notes) result.notes = notes;

    const artifacts = toArray<HandwritingArtifact>(byKey.artifacts);
    if (artifacts) result.artifacts = artifacts;

    if (byKey.gameScores && typeof byKey.gameScores === 'object') {
      result.gameScores = byKey.gameScores as Partial<GameScores>;
    }

    if (byKey.deletedIds && typeof byKey.deletedIds === 'object') {
      result.deletedIds = Object.keys(byKey.deletedIds as Record<string, unknown>);
    }

    return result;
  } catch (err) {
    console.warn('RTDB workspace hydration skipped:', err);
    return null;
  }
}

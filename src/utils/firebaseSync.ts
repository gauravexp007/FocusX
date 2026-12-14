import { updateProfile, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore/lite';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AcademicTask, FocusSessionLog, TaskStatus, UserPreferences } from '../types';
import { checkUsernameInRTDB } from './realtimeDbSync';

const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
const VALID_STATUSES = new Set(['todo', 'in-progress', 'done']);
const VALID_DAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

function clampString(val: unknown, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = typeof val === 'string' ? val.trim() : '';
  const safe = trimmed.length >= minLen ? trimmed : fallback;
  return safe.slice(0, maxLen);
}

function clampOptionalString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function isValidUsernameFormat(raw: string): boolean {
  return USERNAME_REGEX.test(normalizeUsername(raw));
}

export function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 110);
  return cleaned.length > 0 ? cleaned : `${prefix}-${Date.now()}`;
}

export interface CloudUserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  username: string;
  handle: string;
  phoneNumber: string;
  showPhonePublicly: boolean;
  bio: string;
  major: string;
  institution: string;
  location: string;
  website: string;
  studyInterests: string;
  publicDossier: boolean;
  dailyGoalHours: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  readingGoalBooks: number;
  autoSyncOcr: boolean;
  weeklyDigest: boolean;
}

function buildSanitizedProfilePayload(user: User, prefs: UserPreferences): CloudUserProfileDoc {
  const normalizedUser = normalizeUsername(prefs.username || '');
  const validUsername = isValidUsernameFormat(normalizedUser) ? normalizedUser : '';
  const defaultHandle = validUsername
    ? `@${validUsername}`
    : user.email
      ? `@${user.email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32)}`
      : '@focusx_student';

  return {
    uid: sanitizeDocId(user.uid, 'user'),
    email: clampString(user.email, 'user@focusx.app', 3, 254),
    displayName: clampString(prefs.studentName || user.displayName, 'FocusX Scholar', 1, 80),
    photoURL: typeof user.photoURL === 'string' ? user.photoURL.slice(0, 500) : '',
    username: validUsername,
    handle: clampString(validUsername ? `@${validUsername}` : prefs.handle, defaultHandle, 1, 40),
    phoneNumber: clampOptionalString(prefs.phoneNumber, 24),
    showPhonePublicly: Boolean(prefs.showPhonePublicly),
    bio: clampOptionalString(prefs.bio, 260),
    major: clampString(prefs.major, 'Independent Study', 1, 80),
    institution: clampString(prefs.institution, 'FocusX Workspace', 1, 100),
    location: clampOptionalString(prefs.location, 80),
    website: clampOptionalString(prefs.website, 200),
    studyInterests: clampOptionalString(prefs.studyInterests, 160),
    publicDossier: prefs.publicDossier !== false,
    dailyGoalHours: clampNumber(prefs.dailyGoalHours, 5, 1, 16),
    defaultFocusMinutes: clampNumber(prefs.defaultFocusMinutes, 25, 5, 120),
    defaultBreakMinutes: clampNumber(prefs.defaultBreakMinutes, 5, 1, 60),
    readingGoalBooks: clampNumber(prefs.readingGoalBooks, 18, 1, 200),
    autoSyncOcr: Boolean(prefs.autoSyncOcr),
    weeklyDigest: Boolean(prefs.weeklyDigest),
  };
}

export type UsernameAvailability = 'idle' | 'invalid' | 'checking' | 'available' | 'owned' | 'taken';

/**
 * Checks whether a normalized lowercase username is free or already owned by the current user.
 */
export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string | null
): Promise<UsernameAvailability> {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized) return 'idle';
  if (!USERNAME_REGEX.test(normalized)) return 'invalid';

  const [firestoreStatus, rtdbStatus] = await Promise.all([
    (async (): Promise<UsernameAvailability> => {
      try {
        const snap = await getDoc(doc(db, 'usernames', normalized));
        if (!snap.exists()) return 'available';
        const data = snap.data() as { uid?: string };
        if (currentUid && data.uid === currentUid) return 'owned';
        return 'taken';
      } catch {
        return 'idle';
      }
    })(),
    checkUsernameInRTDB(normalized, currentUid),
  ]);

  if (firestoreStatus === 'taken' || rtdbStatus === 'taken') return 'taken';
  if (firestoreStatus === 'owned' || rtdbStatus === 'owned') return 'owned';
  if (firestoreStatus === 'available' || rtdbStatus === 'available') return 'available';
  return 'idle';
}

export async function ensureAndLoadUserProfile(
  user: User,
  fallbackPrefs: UserPreferences
): Promise<UserPreferences> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<CloudUserProfileDoc>;
      const resolvedUsername = typeof data.username === 'string' ? data.username : fallbackPrefs.username;
      const merged: UserPreferences = {
        ...fallbackPrefs,
        studentName: data.displayName || user.displayName || fallbackPrefs.studentName,
        username: resolvedUsername,
        handle: resolvedUsername ? `@${resolvedUsername}` : data.handle || fallbackPrefs.handle,
        phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : fallbackPrefs.phoneNumber,
        showPhonePublicly:
          typeof data.showPhonePublicly === 'boolean'
            ? data.showPhonePublicly
            : fallbackPrefs.showPhonePublicly,
        bio: typeof data.bio === 'string' ? data.bio : fallbackPrefs.bio,
        major: data.major || fallbackPrefs.major,
        institution: data.institution || fallbackPrefs.institution,
        location: typeof data.location === 'string' ? data.location : fallbackPrefs.location,
        website: typeof data.website === 'string' ? data.website : fallbackPrefs.website,
        studyInterests:
          typeof data.studyInterests === 'string' ? data.studyInterests : fallbackPrefs.studyInterests,
        publicDossier:
          typeof data.publicDossier === 'boolean' ? data.publicDossier : fallbackPrefs.publicDossier,
        dailyGoalHours: typeof data.dailyGoalHours === 'number' ? data.dailyGoalHours : fallbackPrefs.dailyGoalHours,
        defaultFocusMinutes:
          typeof data.defaultFocusMinutes === 'number'
            ? data.defaultFocusMinutes
            : fallbackPrefs.defaultFocusMinutes,
        defaultBreakMinutes:
          typeof data.defaultBreakMinutes === 'number'
            ? data.defaultBreakMinutes
            : fallbackPrefs.defaultBreakMinutes,
        readingGoalBooks:
          typeof data.readingGoalBooks === 'number'
            ? data.readingGoalBooks
            : fallbackPrefs.readingGoalBooks,
        autoSyncOcr: typeof data.autoSyncOcr === 'boolean' ? data.autoSyncOcr : fallbackPrefs.autoSyncOcr,
        weeklyDigest: typeof data.weeklyDigest === 'boolean' ? data.weeklyDigest : fallbackPrefs.weeklyDigest,
      };
      return merged;
    }

    const seededPrefs: UserPreferences = {
      ...fallbackPrefs,
      studentName: user.displayName?.trim() || fallbackPrefs.studentName,
      handle: user.email
        ? `@${user.email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32)}`
        : fallbackPrefs.handle,
    };
    const payload = buildSanitizedProfilePayload(user, seededPrefs);
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return seededPrefs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SaveProfileResult {
  ok: boolean;
  reason?: 'username-taken' | 'invalid-username' | 'error';
  savedUsername?: string;
}

/**
 * Atomically reserves/updates the user's unique username in /usernames/{username}
 * and saves their complete FocusX profile in /users/{userId}.
 */
export async function saveUserProfileToCloud(
  user: User,
  prefs: UserPreferences
): Promise<SaveProfileResult> {
  const rawUsername = prefs.username.trim();
  const desiredUsername = normalizeUsername(rawUsername);

  if (rawUsername.length > 0 && !USERNAME_REGEX.test(desiredUsername)) {
    return { ok: false, reason: 'invalid-username' };
  }

  const userRef = doc(db, 'users', user.uid);
  const payload = buildSanitizedProfilePayload(user, {
    ...prefs,
    username: desiredUsername,
    handle: desiredUsername ? `@${desiredUsername}` : prefs.handle,
  });

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const existingData = userSnap.exists() ? (userSnap.data() as Partial<CloudUserProfileDoc>) : null;
      const previousUsername =
        existingData && typeof existingData.username === 'string'
          ? normalizeUsername(existingData.username)
          : '';

      if (desiredUsername && desiredUsername !== previousUsername) {
        const nextUsernameRef = doc(db, 'usernames', desiredUsername);
        const nextUsernameSnap = await tx.get(nextUsernameRef);
        if (nextUsernameSnap.exists()) {
          const holder = nextUsernameSnap.data() as { uid?: string };
          if (holder.uid !== user.uid) {
            throw new Error('USERNAME_TAKEN');
          }
        } else {
          tx.set(nextUsernameRef, {
            uid: user.uid,
            username: desiredUsername,
            createdAt: serverTimestamp(),
          });
        }

        if (previousUsername && USERNAME_REGEX.test(previousUsername)) {
          const prevUsernameRef = doc(db, 'usernames', previousUsername);
          const prevSnap = await tx.get(prevUsernameRef);
          if (prevSnap.exists() && (prevSnap.data() as { uid?: string }).uid === user.uid) {
            tx.delete(prevUsernameRef);
          }
        }
      } else if (!desiredUsername && previousUsername && USERNAME_REGEX.test(previousUsername)) {
        const prevUsernameRef = doc(db, 'usernames', previousUsername);
        const prevSnap = await tx.get(prevUsernameRef);
        if (prevSnap.exists() && (prevSnap.data() as { uid?: string }).uid === user.uid) {
          tx.delete(prevUsernameRef);
        }
      }

      if (userSnap.exists()) {
        tx.update(userRef, {
          displayName: payload.displayName,
          photoURL: payload.photoURL,
          username: payload.username,
          handle: payload.handle,
          phoneNumber: payload.phoneNumber,
          showPhonePublicly: payload.showPhonePublicly,
          bio: payload.bio,
          major: payload.major,
          institution: payload.institution,
          location: payload.location,
          website: payload.website,
          studyInterests: payload.studyInterests,
          publicDossier: payload.publicDossier,
          dailyGoalHours: payload.dailyGoalHours,
          defaultFocusMinutes: payload.defaultFocusMinutes,
          defaultBreakMinutes: payload.defaultBreakMinutes,
          readingGoalBooks: payload.readingGoalBooks,
          autoSyncOcr: payload.autoSyncOcr,
          weeklyDigest: payload.weeklyDigest,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(userRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (payload.displayName && user.displayName !== payload.displayName) {
      try {
        await updateProfile(user, { displayName: payload.displayName });
      } catch {
        // Non-blocking Auth profile displayName sync
      }
    }

    return { ok: true, savedUsername: desiredUsername };
  } catch (err) {
    if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
      return { ok: false, reason: 'username-taken' };
    }
    console.error('Failed to save profile to Firestore:', err);
    return { ok: false, reason: 'error' };
  }
}

export async function loadCloudTasks(uid: string): Promise<AcademicTask[]> {
  const path = `users/${uid}/tasks`;
  try {
    const q = query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'Untitled Task',
        subject: typeof data.subject === 'string' ? data.subject : 'General',
        dueDate: typeof data.dueDate === 'string' ? data.dueDate : 'Today',
        priority: VALID_PRIORITIES.has(data.priority) ? data.priority : 'medium',
        status: VALID_STATUSES.has(data.status) ? data.status : 'todo',
        estimatedBlocks: typeof data.estimatedBlocks === 'number' ? data.estimatedBlocks : 2,
        completedBlocks: typeof data.completedBlocks === 'number' ? data.completedBlocks : 0,
      } as AcademicTask;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudTask(uid: string, task: AcademicTask): Promise<void> {
  const safeId = sanitizeDocId(task.id, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  const ref = doc(db, 'users', uid, 'tasks', safeId);
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: clampString(task.title, 'Study Task', 1, 160),
      subject: clampString(task.subject, 'General', 1, 60),
      dueDate: clampString(task.dueDate, 'Today', 1, 40),
      priority: VALID_PRIORITIES.has(task.priority) ? task.priority : 'medium',
      status: VALID_STATUSES.has(task.status) ? task.status : 'todo',
      estimatedBlocks: clampNumber(task.estimatedBlocks, 2, 1, 20),
      completedBlocks: clampNumber(task.completedBlocks, 0, 0, 25),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudTaskStatus(
  uid: string,
  taskId: string,
  status: TaskStatus
): Promise<void> {
  const safeId = sanitizeDocId(taskId, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  const ref = doc(db, 'users', uid, 'tasks', safeId);
  try {
    await updateDoc(ref, {
      status: VALID_STATUSES.has(status) ? status : 'todo',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudTaskBlocks(
  uid: string,
  taskId: string,
  completedBlocks: number
): Promise<void> {
  const safeId = sanitizeDocId(taskId, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  const ref = doc(db, 'users', uid, 'tasks', safeId);
  try {
    await updateDoc(ref, {
      completedBlocks: clampNumber(completedBlocks, 0, 0, 25),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudTask(uid: string, taskId: string): Promise<void> {
  const safeId = sanitizeDocId(taskId, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const WEEKDAY_SHORTS: readonly FocusSessionLog['dayShort'][] = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

function toLocalIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveFocusLogDate(docId: string, createdAt: unknown): Date {
  if (
    createdAt &&
    typeof createdAt === 'object' &&
    'toDate' in createdAt &&
    typeof (createdAt as { toDate?: unknown }).toDate === 'function'
  ) {
    const dt = (createdAt as { toDate: () => Date }).toDate();
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  const match = docId.match(/(\d{12,14})/);
  if (match) {
    const parsed = new Date(Number(match[1]));
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export async function loadCloudFocusLogs(uid: string): Promise<FocusSessionLog[]> {
  const path = `users/${uid}/focusLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'focusLogs'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const resolvedDate = resolveFocusLogDate(d.id, data.createdAt);
      const fallbackDay = WEEKDAY_SHORTS[resolvedDate.getDay()] || 'Mon';
      const isoDate =
        typeof data.isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.isoDate)
          ? data.isoDate
          : toLocalIsoDate(resolvedDate);
      return {
        id: d.id,
        subject: typeof data.subject === 'string' ? data.subject : 'Deep Focus',
        durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 25,
        completedAt: typeof data.completedAt === 'string' ? data.completedAt : 'Today',
        dayShort: VALID_DAYS.has(data.dayShort) ? data.dayShort : fallbackDay,
        isoDate,
        taskTitle: typeof data.taskTitle === 'string' && data.taskTitle ? data.taskTitle : undefined,
      } as FocusSessionLog;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudFocusLog(uid: string, log: FocusSessionLog): Promise<void> {
  const safeId = sanitizeDocId(log.id, 'focus');
  const path = `users/${uid}/focusLogs/${safeId}`;
  const ref = doc(db, 'users', uid, 'focusLogs', safeId);
  const todayShort = WEEKDAY_SHORTS[new Date().getDay()] || 'Mon';
  try {
    await setDoc(ref, {
      ownerId: uid,
      subject: clampString(log.subject, 'Deep Focus', 1, 60),
      durationMinutes: clampNumber(log.durationMinutes, 25, 1, 240),
      completedAt: clampString(log.completedAt, 'Today', 1, 40),
      dayShort: VALID_DAYS.has(log.dayShort) ? log.dayShort : todayShort,
      taskTitle: typeof log.taskTitle === 'string' ? log.taskTitle.trim().slice(0, 160) : '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

import { User } from 'firebase/auth';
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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AcademicTask, FocusSessionLog, TaskStatus, UserPreferences } from '../types';

const VALID_PRIORITIES = new Set(['high', 'medium', 'low']);
const VALID_STATUSES = new Set(['todo', 'in-progress', 'done']);
const VALID_DAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

function clampString(val: unknown, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = typeof val === 'string' ? val.trim() : '';
  const safe = trimmed.length >= minLen ? trimmed : fallback;
  return safe.slice(0, maxLen);
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, num));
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
  handle: string;
  major: string;
  institution: string;
  dailyGoalHours: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  readingGoalBooks: number;
  autoSyncOcr: boolean;
  weeklyDigest: boolean;
}

function buildSanitizedProfilePayload(user: User, prefs: UserPreferences): CloudUserProfileDoc {
  const defaultHandle = user.email
    ? `@${user.email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32)}`
    : '@focusx_student';

  return {
    uid: sanitizeDocId(user.uid, 'user'),
    email: clampString(user.email, 'user@focusx.app', 3, 254),
    displayName: clampString(prefs.studentName || user.displayName, 'FocusX Scholar', 1, 80),
    photoURL: typeof user.photoURL === 'string' ? user.photoURL.slice(0, 500) : '',
    handle: clampString(prefs.handle, defaultHandle, 1, 40),
    major: clampString(prefs.major, 'Independent Study', 1, 80),
    institution: clampString(prefs.institution, 'FocusX Workspace', 1, 100),
    dailyGoalHours: clampNumber(prefs.dailyGoalHours, 5, 1, 16),
    defaultFocusMinutes: clampNumber(prefs.defaultFocusMinutes, 25, 5, 120),
    defaultBreakMinutes: clampNumber(prefs.defaultBreakMinutes, 5, 1, 60),
    readingGoalBooks: clampNumber(prefs.readingGoalBooks, 18, 1, 200),
    autoSyncOcr: Boolean(prefs.autoSyncOcr),
    weeklyDigest: Boolean(prefs.weeklyDigest),
  };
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
      const merged: UserPreferences = {
        ...fallbackPrefs,
        studentName: data.displayName || user.displayName || fallbackPrefs.studentName,
        handle: data.handle || fallbackPrefs.handle,
        major: data.major || fallbackPrefs.major,
        institution: data.institution || fallbackPrefs.institution,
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

export async function saveUserProfileToCloud(user: User, prefs: UserPreferences): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const payload = buildSanitizedProfilePayload(user, prefs);
  try {
    await updateDoc(ref, {
      displayName: payload.displayName,
      photoURL: payload.photoURL,
      handle: payload.handle,
      major: payload.major,
      institution: payload.institution,
      dailyGoalHours: payload.dailyGoalHours,
      defaultFocusMinutes: payload.defaultFocusMinutes,
      defaultBreakMinutes: payload.defaultBreakMinutes,
      readingGoalBooks: payload.readingGoalBooks,
      autoSyncOcr: payload.autoSyncOcr,
      weeklyDigest: payload.weeklyDigest,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
      return {
        id: d.id,
        subject: typeof data.subject === 'string' ? data.subject : 'Deep Focus',
        durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : 25,
        completedAt: typeof data.completedAt === 'string' ? data.completedAt : 'Today',
        dayShort: VALID_DAYS.has(data.dayShort) ? data.dayShort : 'Thu',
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
  try {
    await setDoc(ref, {
      ownerId: uid,
      subject: clampString(log.subject, 'Deep Focus', 1, 60),
      durationMinutes: clampNumber(log.durationMinutes, 25, 1, 240),
      completedAt: clampString(log.completedAt, 'Today', 1, 40),
      dayShort: VALID_DAYS.has(log.dayShort) ? log.dayShort : 'Thu',
      taskTitle: typeof log.taskTitle === 'string' ? log.taskTitle.trim().slice(0, 160) : '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

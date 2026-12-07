/**
 * FocusX Firestore Security Rules Specification Tests (Dirty Dozen Adversarial Suite)
 * Verifies all 12 adversarial payloads from security_spec.md return PERMISSION_DENIED.
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-user PII read on /users/alice by bob',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'get',
    path: '/users/alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket list query on /users collection',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email user creating /users/alice',
    actorUid: 'alice',
    emailVerified: false,
    operation: 'create',
    path: '/users/alice',
    payload: { uid: 'alice', email: 'alice@example.com', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow privilege escalation field (isAdmin: true) on profile create',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: '/users/alice',
    payload: { uid: 'alice', isAdmin: true, role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing uid mismatch on /users/alice',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: '/users/alice',
    payload: { uid: 'bob', email: 'alice@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-forged createdAt timestamp instead of serverTimestamp()',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: '/users/alice',
    payload: { uid: 'alice', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned task creation without existing parent /users/alice',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: '/users/alice/tasks/task-orphan',
    payload: { ownerId: 'alice', title: 'Orphan Task', status: 'todo' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID poisoning with invalid characters or >128 char task ID',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: `/users/alice/tasks/${'x'.repeat(160)}`,
    payload: { ownerId: 'alice', title: 'Bad ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value poisoning invalid status enum on task update',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    path: '/users/alice/tasks/task-1',
    payload: { status: 'hacked-status' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId mutation on task update',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    path: '/users/alice/tasks/task-1',
    payload: { ownerId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Mutating immutable focus session log',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    path: '/users/alice/focusLogs/f-1',
    payload: { durationMinutes: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Resource exhaustion durationMinutes > 240 on focus log create',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: '/users/alice/focusLogs/f-2',
    payload: { ownerId: 'alice', subject: 'Math', durationMinutes: 5000 },
    expected: 'PERMISSION_DENIED',
  },
];

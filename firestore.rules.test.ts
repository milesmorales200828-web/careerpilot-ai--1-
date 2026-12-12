/**
 * Firestore Security Rules Verification Suite (Phase 0 TDD)
 * Run against Firebase Emulator Suite when configured with @firebase/rules-unit-testing.
 * Validates that all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const dirtyDozenCases: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    collectionPath: 'users/alice',
    operation: 'get',
    actorUid: null,
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    collectionPath: 'users/alice',
    operation: 'get',
    actorUid: 'bob',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'User Collection Enumeration',
    collectionPath: 'users',
    operation: 'list',
    actorUid: 'bob',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Create',
    collectionPath: 'users/bob',
    operation: 'create',
    actorUid: 'bob',
    emailVerified: true,
    payload: { userId: 'alice', fullName: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Email Mutation',
    collectionPath: 'users/bob',
    operation: 'create',
    actorUid: 'bob',
    emailVerified: false,
    payload: { userId: 'bob', fullName: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection',
    collectionPath: 'users/bob',
    operation: 'update',
    actorUid: 'bob',
    emailVerified: true,
    payload: { fullName: 'Bob', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp Forgery on Create',
    collectionPath: 'users/bob',
    operation: 'create',
    actorUid: 'bob',
    emailVerified: true,
    payload: { userId: 'bob', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable Field Tampering',
    collectionPath: 'users/bob',
    operation: 'update',
    actorUid: 'bob',
    emailVerified: true,
    payload: { userId: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning',
    collectionPath: `users/bob/savedJobs/${'a'.repeat(200)}`,
    operation: 'create',
    actorUid: 'bob',
    emailVerified: true,
    payload: { id: 'a'.repeat(200), userId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Denial of Wallet Oversized String',
    collectionPath: 'users/bob/savedJobs/job1',
    operation: 'create',
    actorUid: 'bob',
    emailVerified: true,
    payload: { id: 'job1', userId: 'bob', description: 'x'.repeat(10000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded Array Poisoning',
    collectionPath: 'users/bob',
    operation: 'update',
    actorUid: 'bob',
    emailVerified: true,
    payload: {
      skills: Array.from({ length: 150 }, (_, idx) => ({
        id: `s${idx}`,
        name: `Skill ${idx}`,
        category: 'technical',
        proficiency: 'beginner',
      })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Subcollection Write',
    collectionPath: 'users/bob/roadmaps/r1',
    operation: 'create',
    actorUid: 'bob',
    emailVerified: true,
    payload: { id: 'r1', userId: 'bob', targetRole: 'Data Analyst' },
    expected: 'PERMISSION_DENIED',
  },
];

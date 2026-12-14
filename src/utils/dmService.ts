import { User } from 'firebase/auth';
import {
  get as rtdbGet,
  onValue as rtdbOnValue,
  ref as rtdbRef,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import {
  collection,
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
import { UserPreferences } from '../types';
import { normalizeUsername, sanitizeDocId } from './firebaseSync';

export interface DMPartner {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
}

export interface DirectConversationThread {
  conversationId: string;
  partnerId: string;
  partnerUsername: string;
  partnerName: string;
  partnerPhoto: string;
  lastMessage: string;
  lastSenderId: string;
  lastMessageAtMs: number;
  unreadCount: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  senderName: string;
  senderPhoto: string;
  recipientId: string;
  text: string;
  createdAtMs: number;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function sanitizeRtdbKey(raw: string): string {
  return raw.replace(/[.#$/[\]\s]/g, '_').slice(0, 120);
}

function parseTimestampMs(val: unknown, fallbackMs = 0): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (val && typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return fallbackMs;
}

export function buildConversationParticipants(uid1: string, uid2: string): {
  conversationId: string;
  participantA: string;
  participantB: string;
} {
  const a = sanitizeDocId(uid1, 'user');
  const b = sanitizeDocId(uid2, 'user');
  const [participantA, participantB] = a < b ? [a, b] : [b, a];
  return {
    conversationId: `${participantA}_${participantB}`,
    participantA,
    participantB,
  };
}

export function formatDMTimestamp(ms: number): string {
  if (!ms) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * Sends a direct message in real time to another FocusX user.
 * Writes to Realtime Database for instant WebSocket delivery and mirrors to Cloud Firestore.
 */
export async function sendDirectMessage(
  senderUser: User,
  senderPrefs: UserPreferences,
  partner: DMPartner,
  rawText: string
): Promise<DirectMessage | null> {
  const text = clampStr(rawText, 1000, '');
  if (!text) return null;

  const senderId = sanitizeDocId(senderUser.uid, 'user');
  const recipientId = sanitizeDocId(partner.uid, 'user');
  if (!senderId || !recipientId || senderId === recipientId) return null;

  const { conversationId, participantA, participantB } = buildConversationParticipants(
    senderId,
    recipientId
  );

  const nowMs = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const messageId = `msg_${nowMs}_${rand}`;

  const senderUsername = normalizeUsername(senderPrefs.username || '');
  const senderName = clampStr(
    senderPrefs.studentName || senderUser.displayName,
    80,
    'FocusX Scholar'
  );
  const senderPhoto = clampStr(senderUser.photoURL || '', 500, '');

  const partnerUsername = normalizeUsername(partner.username || '');
  const partnerName = clampStr(partner.displayName, 80, partnerUsername || 'FocusX Scholar');
  const partnerPhoto = clampStr(partner.photoURL || '', 500, '');

  const message: DirectMessage = {
    id: messageId,
    conversationId,
    senderId,
    senderUsername,
    senderName,
    senderPhoto,
    recipientId,
    text,
    createdAtMs: nowMs,
  };

  const convKey = sanitizeRtdbKey(conversationId);
  const msgKey = sanitizeRtdbKey(messageId);
  const senderKey = sanitizeRtdbKey(senderId);
  const recipientKey = sanitizeRtdbKey(recipientId);

  // Read recipient's existing unread count so we can increment cleanly
  let nextRecipientUnread = 1;
  try {
    const existingSnap = await rtdbGet(rtdbRef(rtdb, `dmThreads/${recipientKey}/${senderKey}`));
    if (existingSnap.exists()) {
      const val = existingSnap.val() as Record<string, unknown> | null;
      const cur = typeof val?.unreadCount === 'number' ? val.unreadCount : 0;
      nextRecipientUnread = Math.min(99, Math.max(0, cur) + 1);
    }
  } catch {
    // default to 1
  }

  const lastPreview = text.slice(0, 200);

  const writes: Promise<unknown>[] = [
    rtdbSet(rtdbRef(rtdb, `dmMessages/${convKey}/${msgKey}`), {
      ...message,
      createdAt: rtdbServerTimestamp(),
    }).catch((err) => console.warn('RTDB DM message write skipped:', err)),
    rtdbSet(rtdbRef(rtdb, `dmThreads/${senderKey}/${recipientKey}`), {
      conversationId,
      partnerId: recipientId,
      partnerUsername,
      partnerName,
      partnerPhoto,
      lastMessage: lastPreview,
      lastSenderId: senderId,
      lastMessageAtMs: nowMs,
      unreadCount: 0,
      updatedAt: rtdbServerTimestamp(),
    }).catch((err) => console.warn('RTDB sender thread write skipped:', err)),
    rtdbSet(rtdbRef(rtdb, `dmThreads/${recipientKey}/${senderKey}`), {
      conversationId,
      partnerId: senderId,
      partnerUsername: senderUsername,
      partnerName: senderName,
      partnerPhoto: senderPhoto,
      lastMessage: lastPreview,
      lastSenderId: senderId,
      lastMessageAtMs: nowMs,
      unreadCount: nextRecipientUnread,
      updatedAt: rtdbServerTimestamp(),
    }).catch((err) => console.warn('RTDB recipient thread write skipped:', err)),
  ];

  if (senderUser.emailVerified) {
    writes.push(
      (async () => {
        try {
          const convRef = doc(db, 'directConversations', conversationId);
          const isSenderA = senderId === participantA;
          const existingConv = await getDoc(convRef).catch(() => null);

          const participantAName = isSenderA ? senderName : partnerName;
          const participantAUsername = isSenderA ? senderUsername : partnerUsername;
          const participantAPhoto = isSenderA ? senderPhoto : partnerPhoto;
          const participantBName = isSenderA ? partnerName : senderName;
          const participantBUsername = isSenderA ? partnerUsername : senderUsername;
          const participantBPhoto = isSenderA ? partnerPhoto : senderPhoto;

          if (!existingConv || !existingConv.exists()) {
            await setDoc(convRef, {
              id: conversationId,
              participantA,
              participantB,
              participantAName,
              participantAUsername,
              participantAPhoto,
              participantBName,
              participantBUsername,
              participantBPhoto,
              lastMessage: lastPreview,
              lastSenderId: senderId,
              unreadByA: isSenderA ? 0 : 1,
              unreadByB: isSenderA ? 1 : 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const d = existingConv.data() as Record<string, unknown>;
            const prevUnreadA = typeof d.unreadByA === 'number' ? d.unreadByA : 0;
            const prevUnreadB = typeof d.unreadByB === 'number' ? d.unreadByB : 0;
            await updateDoc(convRef, {
              participantAName,
              participantAUsername,
              participantAPhoto,
              participantBName,
              participantBUsername,
              participantBPhoto,
              lastMessage: lastPreview,
              lastSenderId: senderId,
              unreadByA: isSenderA ? 0 : Math.min(999, prevUnreadA + 1),
              unreadByB: isSenderA ? Math.min(999, prevUnreadB + 1) : 0,
              updatedAt: serverTimestamp(),
            });
          }

          await setDoc(doc(db, 'directConversations', conversationId, 'messages', messageId), {
            id: messageId,
            conversationId,
            senderId,
            senderUsername,
            senderName,
            senderPhoto,
            recipientId,
            text,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Cloud DM mirror skipped:', err);
        }
      })()
    );
  }

  await Promise.all(writes);
  return message;
}

/**
 * Marks a conversation as read for the signed-in user.
 */
export async function markConversationRead(
  currentUser: User,
  partnerUid: string
): Promise<void> {
  const myUid = sanitizeDocId(currentUser.uid, 'user');
  const otherUid = sanitizeDocId(partnerUid, 'user');
  if (!myUid || !otherUid || myUid === otherUid) return;

  const { conversationId, participantA } = buildConversationParticipants(myUid, otherUid);
  const myKey = sanitizeRtdbKey(myUid);
  const otherKey = sanitizeRtdbKey(otherUid);

  const writes: Promise<unknown>[] = [
    rtdbUpdate(rtdbRef(rtdb, `dmThreads/${myKey}/${otherKey}`), {
      unreadCount: 0,
    }).catch(() => {}),
  ];

  if (currentUser.emailVerified) {
    const isA = myUid === participantA;
    writes.push(
      updateDoc(
        doc(db, 'directConversations', conversationId),
        isA
          ? { unreadByA: 0, updatedAt: serverTimestamp() }
          : { unreadByB: 0, updatedAt: serverTimestamp() }
      ).catch(() => {})
    );
  }

  await Promise.all(writes);
}

/**
 * Subscribes in real time to all DM threads for a user.
 */
export function subscribeToDMThreads(
  uid: string,
  onChange: (threads: DirectConversationThread[]) => void
): () => void {
  const safeUid = sanitizeDocId(uid, 'user');
  const uKey = sanitizeRtdbKey(safeUid);

  const rtdbMap = new Map<string, DirectConversationThread>();
  const cloudMap = new Map<string, DirectConversationThread>();

  const emit = () => {
    const merged = new Map<string, DirectConversationThread>();
    cloudMap.forEach((v, k) => merged.set(k, v));
    rtdbMap.forEach((v, k) => {
      const existing = merged.get(k);
      if (!existing || v.lastMessageAtMs >= existing.lastMessageAtMs) {
        merged.set(k, v);
      }
    });
    const list = Array.from(merged.values()).sort(
      (a, b) => b.lastMessageAtMs - a.lastMessageAtMs
    );
    onChange(list);
  };

  let unsubRtdb: (() => void) | null = null;
  try {
    unsubRtdb = rtdbOnValue(
      rtdbRef(rtdb, `dmThreads/${uKey}`),
      (snap) => {
        rtdbMap.clear();
        if (snap.exists()) {
          const obj = snap.val() as Record<string, Record<string, unknown>> | null;
          if (obj && typeof obj === 'object') {
            Object.entries(obj).forEach(([partnerKey, raw]) => {
              if (!raw || typeof raw !== 'object') return;
              const partnerId = clampStr(raw.partnerId, 128, partnerKey);
              const { conversationId } = buildConversationParticipants(safeUid, partnerId);
              const thread: DirectConversationThread = {
                conversationId: clampStr(raw.conversationId, 260, conversationId),
                partnerId,
                partnerUsername: normalizeUsername(
                  typeof raw.partnerUsername === 'string' ? raw.partnerUsername : ''
                ),
                partnerName: clampStr(raw.partnerName, 80, 'FocusX Scholar'),
                partnerPhoto: clampStr(raw.partnerPhoto, 500, ''),
                lastMessage: clampStr(raw.lastMessage, 200, ''),
                lastSenderId: clampStr(raw.lastSenderId, 128, ''),
                lastMessageAtMs: parseTimestampMs(raw.lastMessageAtMs ?? raw.updatedAt, 0),
                unreadCount:
                  typeof raw.unreadCount === 'number' && Number.isFinite(raw.unreadCount)
                    ? Math.max(0, Math.round(raw.unreadCount))
                    : 0,
              };
              rtdbMap.set(thread.conversationId, thread);
            });
          }
        }
        emit();
      },
      () => {}
    );
  } catch {
    // ignore RTDB subscription failure
  }

  let cancelled = false;
  (async () => {
    try {
      const [snapA, snapB] = await Promise.all([
        getDocs(
          query(
            collection(db, 'directConversations'),
            where('participantA', '==', safeUid),
            limit(40)
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'directConversations'),
            where('participantB', '==', safeUid),
            limit(40)
          )
        ).catch(() => null),
      ]);
      if (cancelled) return;
      cloudMap.clear();
      const ingestDoc = (d: Record<string, unknown>, id: string) => {
        const isA = d.participantA === safeUid;
        const partnerId = clampStr(isA ? d.participantB : d.participantA, 128, '');
        if (!partnerId) return;
        const thread: DirectConversationThread = {
          conversationId: clampStr(d.id, 260, id),
          partnerId,
          partnerUsername: normalizeUsername(
            typeof (isA ? d.participantBUsername : d.participantAUsername) === 'string'
              ? String(isA ? d.participantBUsername : d.participantAUsername)
              : ''
          ),
          partnerName: clampStr(
            isA ? d.participantBName : d.participantAName,
            80,
            'FocusX Scholar'
          ),
          partnerPhoto: clampStr(isA ? d.participantBPhoto : d.participantAPhoto, 500, ''),
          lastMessage: clampStr(d.lastMessage, 200, ''),
          lastSenderId: clampStr(d.lastSenderId, 128, ''),
          lastMessageAtMs: parseTimestampMs(d.updatedAt ?? d.createdAt, 0),
          unreadCount:
            typeof (isA ? d.unreadByA : d.unreadByB) === 'number'
              ? Math.max(0, Math.round(Number(isA ? d.unreadByA : d.unreadByB)))
              : 0,
        };
        cloudMap.set(thread.conversationId, thread);
      };
      snapA?.docs.forEach((docSnap) =>
        ingestDoc(docSnap.data() as Record<string, unknown>, docSnap.id)
      );
      snapB?.docs.forEach((docSnap) =>
        ingestDoc(docSnap.data() as Record<string, unknown>, docSnap.id)
      );
      emit();
    } catch {
      // ignore cloud hydration error
    }
  })();

  return () => {
    cancelled = true;
    unsubRtdb?.();
  };
}

/**
 * Subscribes in real time to messages within a 1-on-1 conversation.
 * Idempotently merges messages by unique ID so reconnects never duplicate bubbles.
 */
export function subscribeToDMMessages(
  currentUid: string,
  partnerUid: string,
  onChange: (messages: DirectMessage[]) => void
): () => void {
  const { conversationId } = buildConversationParticipants(currentUid, partnerUid);
  const convKey = sanitizeRtdbKey(conversationId);

  const rtdbMap = new Map<string, DirectMessage>();
  const cloudMap = new Map<string, DirectMessage>();

  const emit = () => {
    const merged = new Map<string, DirectMessage>();
    cloudMap.forEach((v, k) => merged.set(k, v));
    rtdbMap.forEach((v, k) => merged.set(k, v));
    const ordered = Array.from(merged.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
    onChange(ordered);
  };

  let unsubRtdb: (() => void) | null = null;
  try {
    unsubRtdb = rtdbOnValue(
      rtdbRef(rtdb, `dmMessages/${convKey}`),
      (snap) => {
        rtdbMap.clear();
        if (snap.exists()) {
          const obj = snap.val() as Record<string, Record<string, unknown>> | null;
          if (obj && typeof obj === 'object') {
            Object.entries(obj).forEach(([key, raw]) => {
              if (!raw || typeof raw !== 'object') return;
              const id = clampStr(raw.id, 128, key);
              const text = clampStr(raw.text, 1000, '');
              if (!text) return;
              rtdbMap.set(id, {
                id,
                conversationId,
                senderId: clampStr(raw.senderId, 128, ''),
                senderUsername: normalizeUsername(
                  typeof raw.senderUsername === 'string' ? raw.senderUsername : ''
                ),
                senderName: clampStr(raw.senderName, 80, 'FocusX Scholar'),
                senderPhoto: clampStr(raw.senderPhoto, 500, ''),
                recipientId: clampStr(raw.recipientId, 128, ''),
                text,
                createdAtMs: parseTimestampMs(raw.createdAtMs ?? raw.createdAt, 0),
              });
            });
          }
        }
        emit();
      },
      () => {}
    );
  } catch {
    // ignore
  }

  let cancelled = false;
  (async () => {
    try {
      const q = query(
        collection(db, 'directConversations', conversationId, 'messages'),
        limit(100)
      );
      const snap = await getDocs(q);
      if (cancelled) return;
      cloudMap.clear();
      snap.docs.forEach((d) => {
        const raw = d.data() as Record<string, unknown>;
        const text = clampStr(raw.text, 1000, '');
        if (!text) return;
        const id = clampStr(raw.id, 128, d.id);
        cloudMap.set(id, {
          id,
          conversationId,
          senderId: clampStr(raw.senderId, 128, ''),
          senderUsername: normalizeUsername(
            typeof raw.senderUsername === 'string' ? raw.senderUsername : ''
          ),
          senderName: clampStr(raw.senderName, 80, 'FocusX Scholar'),
          senderPhoto: clampStr(raw.senderPhoto, 500, ''),
          recipientId: clampStr(raw.recipientId, 128, ''),
          text,
          createdAtMs: parseTimestampMs(raw.createdAt, 0),
        });
      });
      emit();
    } catch {
      // ignore
    }
  })();

  return () => {
    cancelled = true;
    unsubRtdb?.();
  };
}

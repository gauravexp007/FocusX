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
  where,
} from 'firebase/firestore/lite';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { NoteVisibility, StudyNote } from '../types';
import { openPdfDocumentFromBuffer, renderPdfPageToDataUrl } from './bookStorage';
import { sanitizeDocId } from './firebaseSync';
import type { PublicUploadItem } from './socialService';

// Upload & per-user Firebase Firestore database storage limits
export const MAX_SINGLE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB max per uploaded file
export const USER_STORAGE_QUOTA_BYTES = 50 * 1024 * 1024; // 50 MB per user (Firebase Firestore Spark-safe budget)
export const BLOB_CHUNK_RAW_BYTES = 500 * 1024; // 500 KB raw -> ~683 KB base64 (< 1 MiB Firestore doc limit)
export const MAX_PREVIEW_THUMB_CHARS = 62000;

export interface StoredDocumentBlob {
  uploadId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
}

export interface UploadPreviewMeta {
  previewThumb: string;
  pages: number;
  textExcerpt: string;
}

export interface QuotaValidationResult {
  ok: boolean;
  reason?: 'too-large' | 'quota-exceeded' | 'empty';
  message?: string;
}

export interface UserStorageSummary {
  usedBytes: number;
  availableBytes: number;
  quotaBytes: number;
  maxFileSizeBytes: number;
  percentUsed: number;
  documentsBytes: number;
  notesBytes: number;
  filesBytes: number;
  fileCount: number;
  status: 'healthy' | 'warning' | 'critical';
}

const IDB_NAME = 'focusx_doc_blobs_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'blobs';

const memoryBlobCache = new Map<string, StoredDocumentBlob>();
const inflightBlobLoads = new Map<string, Promise<StoredDocumentBlob | null>>();

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateFileUploadQuota(
  file: File,
  currentUsedBytes: number
): QuotaValidationResult {
  if (!file || file.size <= 0) {
    return {
      ok: false,
      reason: 'empty',
      message: 'This file appears to be empty and cannot be uploaded.',
    };
  }
  if (file.size > MAX_SINGLE_UPLOAD_BYTES) {
    return {
      ok: false,
      reason: 'too-large',
      message: `"${file.name}" is ${formatStorageBytes(file.size)}. Maximum allowed file size is 10 MB.`,
    };
  }
  const safeUsed = Math.max(0, Number.isFinite(currentUsedBytes) ? currentUsedBytes : 0);
  const remaining = Math.max(0, USER_STORAGE_QUOTA_BYTES - safeUsed);
  if (safeUsed + file.size > USER_STORAGE_QUOTA_BYTES) {
    return {
      ok: false,
      reason: 'quota-exceeded',
      message: `Not enough storage space (${formatStorageBytes(remaining)} available of 50 MB). Delete older uploads in your Profile to free space.`,
    };
  }
  return { ok: true };
}

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE, { keyPath: 'uploadId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function cacheBlobLocally(record: StoredDocumentBlob): Promise<void> {
  memoryBlobCache.set(record.uploadId, record);
  try {
    const idb = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Memory cache remains active even if IndexedDB is restricted
  }
}

async function readBlobFromLocalCache(uploadId: string): Promise<StoredDocumentBlob | null> {
  const inMem = memoryBlobCache.get(uploadId);
  if (inMem) return inMem;
  try {
    const idb = await openBlobDb();
    const rec = await new Promise<StoredDocumentBlob | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(uploadId);
      req.onsuccess = () => resolve((req.result as StoredDocumentBlob) || null);
      req.onerror = () => reject(req.error);
    });
    if (rec && rec.buffer) {
      memoryBlobCache.set(uploadId, rec);
      return rec;
    }
  } catch {
    // Ignore local cache miss
  }
  return null;
}

async function removeBlobFromLocalCache(uploadId: string): Promise<void> {
  memoryBlobCache.delete(uploadId);
  try {
    const idb = await openBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(uploadId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function downscaleImageToThumb(sourceDataUrl: string, maxWidth = 420): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.72;
        let out = canvas.toDataURL('image/jpeg', quality);
        while (out.length > MAX_PREVIEW_THUMB_CHARS && quality > 0.35) {
          quality -= 0.12;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        if (out.length > MAX_PREVIEW_THUMB_CHARS) {
          const smallerCanvas = document.createElement('canvas');
          smallerCanvas.width = Math.max(1, Math.round(width * 0.7));
          smallerCanvas.height = Math.max(1, Math.round(height * 0.7));
          const sCtx = smallerCanvas.getContext('2d');
          if (sCtx) {
            sCtx.fillStyle = '#FFFFFF';
            sCtx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
            sCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
            out = smallerCanvas.toDataURL('image/jpeg', 0.6);
          }
        }
        resolve(out.length <= MAX_PREVIEW_THUMB_CHARS ? out : '');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = sourceDataUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Generates an authentic Page-1 / image preview thumbnail, exact page count,
 * and readable text excerpt for uploaded PDFs, images, or text/Markdown notes.
 */
export async function generateUploadPreviewMeta(file: File): Promise<UploadPreviewMeta> {
  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower);
  const isTextLike =
    file.type.startsWith('text/') || /\.(md|markdown|txt|csv|json|rtf)$/i.test(lower);

  if (isPdf) {
    try {
      const buffer = await file.arrayBuffer();
      const pdfDoc = await openPdfDocumentFromBuffer(buffer);
      const pages = Math.max(1, Math.min(5000, pdfDoc.numPages || 1));
      let previewThumb = '';
      let textExcerpt = '';

      try {
        const page1Raw = await renderPdfPageToDataUrl(pdfDoc, 1, 0.85);
        if (page1Raw) {
          previewThumb = await downscaleImageToThumb(page1Raw, 420);
        }
      } catch {
        previewThumb = '';
      }

      try {
        const page1 = await pdfDoc.getPage(1);
        const content = await page1.getTextContent();
        const extracted = content.items
          .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (extracted.length > 0) {
          textExcerpt = extracted.slice(0, 6000);
        }
      } catch {
        textExcerpt = '';
      }

      try {
        await pdfDoc.cleanup();
      } catch {
        // ignore pdf cleanup errors
      }

      return { previewThumb, pages, textExcerpt };
    } catch {
      return { previewThumb: '', pages: 1, textExcerpt: '' };
    }
  }

  if (isImage) {
    try {
      const rawUrl = await readFileAsDataUrl(file);
      const previewThumb = rawUrl ? await downscaleImageToThumb(rawUrl, 440) : '';
      return { previewThumb, pages: 1, textExcerpt: '' };
    } catch {
      return { previewThumb: '', pages: 1, textExcerpt: '' };
    }
  }

  if (isTextLike) {
    try {
      const raw = await file.text();
      const textExcerpt = raw.slice(0, 18000);
      const pages = Math.max(1, Math.ceil(Math.max(1, raw.length) / 650));
      return { previewThumb: '', pages, textExcerpt };
    } catch {
      return { previewThumb: '', pages: 1, textExcerpt: '' };
    }
  }

  return { previewThumb: '', pages: 1, textExcerpt: '' };
}

/**
 * Stores an uploaded document/note binary directly inside Firebase Firestore as
 * chunked documents under /uploadBlobs/{uploadId} and /uploadBlobs/{uploadId}/chunks/{i}.
 * Works for all PDFs, images, and files up to 10 MB with zero Cloud Storage dependency.
 */
export async function saveDocumentBlobToDatabase(
  user: User,
  uploadId: string,
  file: File,
  visibility: NoteVisibility
): Promise<{ ok: boolean; chunkCount: number; error?: string }> {
  if (file.size <= 0) {
    return { ok: false, chunkCount: 0, error: 'File is empty.' };
  }
  if (file.size > MAX_SINGLE_UPLOAD_BYTES) {
    return { ok: false, chunkCount: 0, error: 'File exceeds the 10 MB upload limit.' };
  }

  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  const ownerId = sanitizeDocId(user.uid, 'user');
  const safeFileName = (file.name || 'document').trim().slice(0, 160);
  const safeMimeType = (file.type || 'application/octet-stream').trim().slice(0, 100);
  const isPublic = visibility !== 'private';

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkCount = Math.max(1, Math.ceil(bytes.length / BLOB_CHUNK_RAW_BYTES));

  // Always cache locally right away so the uploader can open it instantaneously
  await cacheBlobLocally({
    uploadId: safeUploadId,
    fileName: safeFileName,
    mimeType: safeMimeType,
    sizeBytes: bytes.length,
    buffer: buffer.slice(0),
  });

  if (!user.emailVerified) {
    return {
      ok: false,
      chunkCount: 0,
      error: 'Please verify your email to save files to the database.',
    };
  }

  const manifestPath = `uploadBlobs/${safeUploadId}`;
  try {
    // 1. Write manifest doc first so chunk security rules can validate parent ownership
    await setDoc(doc(db, 'uploadBlobs', safeUploadId), {
      uploadId: safeUploadId,
      ownerId,
      fileName: safeFileName,
      mimeType: safeMimeType,
      sizeBytes: bytes.length,
      chunkCount,
      visibility: isPublic ? 'public' : 'private',
      isPublic,
      createdAt: serverTimestamp(),
    });

    // 2. Write chunks in controlled parallel batches of 4
    const BATCH_SIZE = 4;
    for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
      const batchPromises: Promise<void>[] = [];
      for (let i = start; i < Math.min(start + BATCH_SIZE, chunkCount); i += 1) {
        const sliceStart = i * BLOB_CHUNK_RAW_BYTES;
        const sliceEnd = Math.min(sliceStart + BLOB_CHUNK_RAW_BYTES, bytes.length);
        const chunkBytes = bytes.subarray(sliceStart, sliceEnd);
        const encoded = uint8ToBase64(chunkBytes);

        batchPromises.push(
          setDoc(doc(db, 'uploadBlobs', safeUploadId, 'chunks', String(i)), {
            uploadId: safeUploadId,
            ownerId,
            chunkIndex: i,
            data: encoded,
            createdAt: serverTimestamp(),
          })
        );
      }
      await Promise.all(batchPromises);
    }

    return { ok: true, chunkCount };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, manifestPath);
    } catch {
      // Logged via structured Firestore error handler; clean up partial manifest below
    }
    try {
      await deleteDocumentBlobFromDatabase(safeUploadId);
    } catch {
      // ignore cleanup error
    }
    return {
      ok: false,
      chunkCount: 0,
      error: 'Could not save file to the database. Please try again.',
    };
  }
}

/**
 * Loads a stored document binary from memory cache, IndexedDB cache, or Firebase Firestore
 * (/uploadBlobs/{uploadId} + chunks/{0..N-1}) and returns its exact ArrayBuffer.
 */
export async function loadDocumentBlobFromDatabase(
  uploadId: string
): Promise<StoredDocumentBlob | null> {
  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  if (!safeUploadId) return null;

  const cached = await readBlobFromLocalCache(safeUploadId);
  if (cached && cached.buffer.byteLength > 0) {
    return cached;
  }

  const inflight = inflightBlobLoads.get(safeUploadId);
  if (inflight) return inflight;

  const loadPromise = (async (): Promise<StoredDocumentBlob | null> => {
    try {
      const manifestSnap = await getDoc(doc(db, 'uploadBlobs', safeUploadId));
      if (!manifestSnap.exists()) return null;

      const manifest = manifestSnap.data() as Record<string, unknown>;
      const chunkCount =
        typeof manifest.chunkCount === 'number' && manifest.chunkCount >= 1
          ? Math.min(24, Math.floor(manifest.chunkCount))
          : 0;
      if (chunkCount <= 0) return null;

      const fileName =
        typeof manifest.fileName === 'string' && manifest.fileName
          ? manifest.fileName
          : 'document';
      const mimeType =
        typeof manifest.mimeType === 'string' && manifest.mimeType
          ? manifest.mimeType
          : 'application/octet-stream';

      const chunkArrays: Uint8Array[] = new Array(chunkCount);
      const BATCH_SIZE = 6;
      for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
        const indices: number[] = [];
        for (let i = start; i < Math.min(start + BATCH_SIZE, chunkCount); i += 1) {
          indices.push(i);
        }
        const snaps = await Promise.all(
          indices.map((idx) =>
            getDoc(doc(db, 'uploadBlobs', safeUploadId, 'chunks', String(idx)))
          )
        );
        for (let j = 0; j < snaps.length; j += 1) {
          const snap = snaps[j];
          if (!snap.exists()) return null;
          const rawData = snap.data()?.data;
          if (typeof rawData !== 'string' || !rawData) return null;
          chunkArrays[indices[j]] = base64ToUint8(rawData);
        }
      }

      const totalLength = chunkArrays.reduce((sum, arr) => sum + arr.byteLength, 0);
      const merged = new Uint8Array(totalLength);
      let offset = 0;
      for (const arr of chunkArrays) {
        merged.set(arr, offset);
        offset += arr.byteLength;
      }

      const result: StoredDocumentBlob = {
        uploadId: safeUploadId,
        fileName,
        mimeType,
        sizeBytes: totalLength,
        buffer: merged.buffer,
      };
      await cacheBlobLocally(result);
      return result;
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.GET, `uploadBlobs/${safeUploadId}`);
      } catch {
        // Return null gracefully so UI shows clean message instead of crashing
      }
      return null;
    } finally {
      inflightBlobLoads.delete(safeUploadId);
    }
  })();

  inflightBlobLoads.set(safeUploadId, loadPromise);
  return loadPromise;
}

/**
 * Deletes a stored document blob (all chunk documents + manifest) from Firestore
 * and evicts it from local caches so the user's storage quota is reclaimed immediately.
 */
export async function deleteDocumentBlobFromDatabase(uploadId: string): Promise<void> {
  const safeUploadId = sanitizeDocId(uploadId, 'upload');
  if (!safeUploadId) return;

  await removeBlobFromLocalCache(safeUploadId);

  try {
    const manifestRef = doc(db, 'uploadBlobs', safeUploadId);
    const snap = await getDoc(manifestRef);
    if (!snap.exists()) return;
    const data = snap.data() as Record<string, unknown>;
    const chunkCount =
      typeof data.chunkCount === 'number' && data.chunkCount >= 1
        ? Math.min(24, Math.floor(data.chunkCount))
        : 0;

    if (chunkCount > 0) {
      await Promise.all(
        Array.from({ length: chunkCount }, (_, i) =>
          deleteDoc(doc(db, 'uploadBlobs', safeUploadId, 'chunks', String(i))).catch(() => {})
        )
      );
    }
    await deleteDoc(manifestRef);
  } catch {
    // Graceful no-op if blob did not exist or was already deleted
  }
}

/**
 * Queries Firestore for the signed-in user's actual stored document blob bytes
 * (plus any note text sizes passed in) to enforce per-user database storage limits.
 */
export async function fetchUserDatabaseStorageUsedBytes(uid: string): Promise<number> {
  const safeUid = sanitizeDocId(uid, 'user');
  if (!safeUid) return 0;

  let blobBytes = 0;
  const seenIds = new Set<string>();

  try {
    const q = query(
      collection(db, 'uploadBlobs'),
      where('ownerId', '==', safeUid),
      limit(100)
    );
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const sz = typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes) ? data.sizeBytes : 0;
      if (sz > 0) {
        blobBytes += sz;
        seenIds.add(d.id);
      }
    });
  } catch {
    // Fallback if offline or unverified
  }

  try {
    const qUploads = query(
      collection(db, 'publicUploads'),
      where('isPublic', '==', true),
      limit(100)
    );
    const snap = await getDocs(qUploads);
    snap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      if (data.ownerId !== safeUid) return;
      if (seenIds.has(d.id)) return;
      const sz = typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes) ? data.sizeBytes : 0;
      const contentLen = typeof data.content === 'string' ? data.content.length : 0;
      const thumbLen = typeof data.previewThumb === 'string' ? data.previewThumb.length : 0;
      blobBytes += Math.max(sz, contentLen + thumbLen);
      seenIds.add(d.id);
    });
  } catch {
    // ignore fallback error
  }

  return blobBytes;
}

/**
 * Computes a clean breakdown of the user's database storage usage & remaining space
 * for the graphical Storage Meter inside the Profile.
 */
export function computeUserStorageSummary(
  uploads: PublicUploadItem[],
  localNotes: StudyNote[] = [],
  ownerUid?: string | null
): UserStorageSummary {
  const byId = new Map<string, { kind: 'document' | 'note' | 'file'; bytes: number }>();

  uploads.forEach((item) => {
    if (ownerUid && item.ownerId && item.ownerId !== ownerUid) return;
    const rawSize =
      typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) && item.sizeBytes > 0
        ? item.sizeBytes
        : (item.content?.length || 0) + (item.previewThumb?.length || 0);
    const kind: 'document' | 'note' | 'file' =
      item.kind === 'document'
        ? 'document'
        : item.kind === 'note' || item.kind === 'handwriting'
          ? 'note'
          : 'file';

    const existing = byId.get(item.id);
    if (!existing || rawSize > existing.bytes) {
      byId.set(item.id, { kind, bytes: Math.max(0, rawSize) });
    }
  });

  localNotes.forEach((note) => {
    // Only count notes authored by this user (not saved community notes from others)
    if (ownerUid && note.ownerId && note.ownerId !== ownerUid) return;
    if (note.sourceUploadId && note.ownerId && ownerUid && note.ownerId !== ownerUid) return;
    if (byId.has(note.id) || (note.sourceUploadId && byId.has(note.sourceUploadId))) return;

    const noteBytes =
      typeof note.sizeBytes === 'number' && note.sizeBytes > 0
        ? note.sizeBytes
        : (note.content?.length || 0) + (note.previewThumb?.length || 0);

    if (noteBytes > 0) {
      byId.set(note.id, {
        kind: note.fileName ? 'document' : 'note',
        bytes: noteBytes,
      });
    }
  });

  let documentsBytes = 0;
  let notesBytes = 0;
  let filesBytes = 0;

  byId.forEach((entry) => {
    if (entry.kind === 'document') documentsBytes += entry.bytes;
    else if (entry.kind === 'note') notesBytes += entry.bytes;
    else filesBytes += entry.bytes;
  });

  const usedBytes = documentsBytes + notesBytes + filesBytes;
  const availableBytes = Math.max(0, USER_STORAGE_QUOTA_BYTES - usedBytes);
  const percentUsed = Math.min(100, (usedBytes / USER_STORAGE_QUOTA_BYTES) * 100);
  const status: 'healthy' | 'warning' | 'critical' =
    percentUsed >= 95 ? 'critical' : percentUsed >= 80 ? 'warning' : 'healthy';

  return {
    usedBytes,
    availableBytes,
    quotaBytes: USER_STORAGE_QUOTA_BYTES,
    maxFileSizeBytes: MAX_SINGLE_UPLOAD_BYTES,
    percentUsed,
    documentsBytes,
    notesBytes,
    filesBytes,
    fileCount: byId.size,
    status,
  };
}

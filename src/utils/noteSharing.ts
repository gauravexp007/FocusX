import { StudyNote } from '../types';

interface SharedNotePayload {
  t: string; // title
  s: string; // subtitle
  f: StudyNote['field'];
  m: StudyNote['format'];
  a: string; // author
  i: string; // institution
  c: string; // content
  v: StudyNote['previewVariant'];
  d?: boolean; // allowDownload
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Generates a real, self-contained shareable FocusX URL for any uploaded or curated study note.
 * Opening the link in any browser automatically opens the exact note in FocusX Notes Explorer.
 */
export function buildShareableNoteUrl(note: StudyNote): string {
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://focusx.app/';

  const payload: SharedNotePayload = {
    t: note.title.slice(0, 120),
    s: note.subtitle.slice(0, 180),
    f: note.field,
    m: note.format,
    a: note.author.slice(0, 60),
    i: note.institution.slice(0, 60),
    v: note.previewVariant,
    c: note.content.slice(0, 6000),
    d: note.allowDownload !== false,
  };

  try {
    const encoded = toBase64Url(JSON.stringify(payload));
    const url = new URL(base);
    url.searchParams.set('sharedNote', encoded);
    return url.toString();
  } catch {
    const url = new URL(base);
    url.searchParams.set('noteId', note.id);
    return url.toString();
  }
}

export function parseSharedNoteFromUrl(): { sharedNote?: StudyNote; noteId?: string } | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const encoded = params.get('sharedNote');
  const noteId = params.get('noteId');

  if (encoded) {
    try {
      const parsed = JSON.parse(fromBase64Url(encoded)) as SharedNotePayload;
      if (parsed && parsed.t && parsed.c) {
        const shared: StudyNote = {
          id: `shared-${Date.now()}`,
          title: parsed.t,
          subtitle: parsed.s || 'Shared via FocusX Study Link',
          field: parsed.f || 'STEM',
          format: parsed.m || 'Cornell Format',
          pages: Math.max(1, Math.ceil(parsed.c.length / 600)),
          author: parsed.a || 'FocusX Scholar',
          institution: parsed.i || 'FocusX',
          rating: 5.0,
          ratingCount: 1,
          downloads: 1,
          upvotes: 1,
          saved: false,
          collection: 'Shared With Me',
          updatedAt: 'Shared link',
          previewVariant: parsed.v || 'chem',
          content: parsed.c,
          allowDownload: parsed.d !== false,
        };
        return { sharedNote: shared };
      }
    } catch {
      // ignore malformed shared link
    }
  }

  if (noteId) {
    return { noteId };
  }
  return null;
}

export function clearSharedNoteQueryParam() {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('sharedNote') || url.searchParams.has('noteId')) {
    url.searchParams.delete('sharedNote');
    url.searchParams.delete('noteId');
    window.history.replaceState({}, '', url.toString());
  }
}

function sanitizeFileName(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'focusx-study-note'
  );
}

/**
 * Downloads any uploaded or curated study note as Markdown (.md) or Plain Text (.txt).
 */
export function downloadStudyNote(note: StudyNote, format: 'md' | 'txt' = 'md') {
  const safeBase = sanitizeFileName(note.title);
  const header =
    format === 'md'
      ? `# ${note.title}\n\n> ${note.subtitle}\n\n- **Field:** ${note.field}\n- **Format:** ${note.format}\n- **Author:** ${note.author} (${note.institution})\n- **Exported from:** FocusX Notes Explorer\n\n---\n\n`
      : `${note.title.toUpperCase()}\n${note.subtitle}\nField: ${note.field} | Format: ${note.format} | Author: ${note.author} (${note.institution})\n${'='.repeat(64)}\n\n`;

  const body = `${header}${note.content}\n`;
  const blob = new Blob([body], {
    type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

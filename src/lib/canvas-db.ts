/**
 * IndexedDB persistence layer for /virtual-graph-paper/
 * Implemented from Sprint 1 per V1.2 specification to avoid future data migration.
 */

export interface CanvasLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
}

export interface CanvasStroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

export interface CanvasDocument {
  id: string;
  name: string;
  updatedAt: string;
  cols: number;
  rows: number;
  showAxes: boolean;
  showNumbers: boolean;
  filledCells: Record<string, string>;
  lines: CanvasLine[];
  strokes: CanvasStroke[];
}

const DB_NAME = 'gridsheet_virtual_canvas_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCanvasProjects(): Promise<CanvasDocument[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as CanvasDocument[]) || [];
        items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCanvasProject(doc: CanvasDocument): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        ...doc,
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op in private mode if storage is restricted
  }
}

export async function deleteCanvasProject(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function createBlankCanvasProject(name = 'Untitled Grid Sketch'): CanvasDocument {
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    updatedAt: new Date().toISOString(),
    cols: 36,
    rows: 24,
    showAxes: true,
    showNumbers: true,
    filledCells: {},
    lines: [],
    strokes: [],
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64ToBytes(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeCanvasToHash(doc: CanvasDocument): string {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const compact = {
    n: doc.name,
    c: doc.cols,
    r: doc.rows,
    a: doc.showAxes ? 1 : 0,
    num: doc.showNumbers ? 1 : 0,
    f: doc.filledCells,
    l: doc.lines,
    s: doc.strokes.map((st) => ({
      color: st.color,
      width: st.width,
      points: st.points.map((pt) => ({ x: round2(pt.x), y: round2(pt.y) })),
    })),
  };
  const json = JSON.stringify(compact);
  const encoded = bytesToBase64Url(new TextEncoder().encode(json));
  return `#canvas=${encoded}`;
}

export function decodeCanvasFromHash(hash: string): CanvasDocument | null {
  if (!hash || !hash.includes('canvas=')) return null;
  try {
    const raw = hash.split('canvas=')[1].split('&')[0];
    const json = new TextDecoder().decode(base64ToBytes(raw));
    const p = JSON.parse(json);
    if (!p || typeof p.c !== 'number' || typeof p.r !== 'number') return null;
    return {
      id: `shared_${Date.now()}`,
      name: typeof p.n === 'string' ? p.n : 'Shared Grid Sketch',
      updatedAt: new Date().toISOString(),
      cols: Math.max(8, Math.min(80, p.c)),
      rows: Math.max(8, Math.min(80, p.r)),
      showAxes: Boolean(p.a),
      showNumbers: Boolean(p.num),
      filledCells: p.f && typeof p.f === 'object' ? p.f : {},
      lines: Array.isArray(p.l) ? p.l : [],
      strokes: Array.isArray(p.s) ? p.s : [],
    };
  } catch {
    return null;
  }
}

import type { LibraryDocument, OpenHistoryEntry } from '../types/pdf';

const DB_NAME = 'mojpdf_personal_db';
const DB_VERSION = 1;
const STORE_NAME = 'documents';
const SEED_FLAG = 'tincekov_starter_seeded_v2';
const HISTORY_STORAGE_KEY = 'tincekov_pdf_open_history_v1';
const MAX_HISTORY_ITEMS = 40;

const memoryDocs = new Map<string, LibraryDocument>();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB nije dostupan.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Greška pri otvaranju lokalne baze.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('IndexedDB nije dostupan.'));
    }
  });
}

export async function getAllLibraryDocuments(): Promise<LibraryDocument[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    return await new Promise<LibraryDocument[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as LibraryDocument[]).map((item) => ({
          ...item,
          bytes: item.bytes instanceof Uint8Array ? item.bytes : new Uint8Array(item.bytes),
        }));
        items.sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error ?? new Error('Greška pri čitanju biblioteke.'));
    });
  } catch {
    return [...memoryDocs.values()].sort(
      (a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt
    );
  } finally {
    db?.close();
  }
}

export async function saveLibraryDocument(doc: LibraryDocument): Promise<boolean> {
  const normalized: LibraryDocument = {
    ...doc,
    bytes: doc.bytes instanceof Uint8Array ? doc.bytes : new Uint8Array(doc.bytes),
  };
  memoryDocs.set(normalized.id, normalized);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(normalized);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju dokumenta.'));
    });
    return true;
  } catch {
    // Keep document in memoryDocs fallback when IndexedDB is restricted
    return false;
  } finally {
    db?.close();
  }
}

export async function updateLibraryDocumentMeta(
  id: string,
  patch: Partial<Pick<LibraryDocument, 'name' | 'favorite' | 'updatedAt' | 'lastOpenedAt'>>
): Promise<void> {
  const existingMem = memoryDocs.get(id);
  if (existingMem) {
    memoryDocs.set(id, { ...existingMem, ...patch });
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as LibraryDocument | undefined;
        if (existing) {
          store.put({ ...existing, ...patch });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri ažuriranju dokumenta.'));
    });
  } catch {
    // Fallback already updated
  } finally {
    db?.close();
  }
}

export async function deleteLibraryDocument(id: string): Promise<void> {
  memoryDocs.delete(id);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju dokumenta.'));
    });
  } catch {
    // Fallback already updated
  } finally {
    db?.close();
  }
}

export async function loadOrSeedLibrary(
  createStarterBytes: () => Promise<Uint8Array>,
  countPages: (bytes: Uint8Array) => Promise<number>
): Promise<LibraryDocument[]> {
  const existing = await getAllLibraryDocuments();
  let alreadySeeded = false;
  try {
    alreadySeeded = typeof localStorage !== 'undefined' && localStorage.getItem(SEED_FLAG) === '1';
  } catch {
    alreadySeeded = false;
  }

  if (existing.length > 0 || alreadySeeded) {
    return existing;
  }

  const starterBytes = await createStarterBytes();
  const pageCount = await countPages(starterBytes);
  const now = Date.now();
  const starterDoc: LibraryDocument = {
    id: 'starter-tincekov-pdf-prirucnik',
    name: 'Tinčekov_PDF_Priručnik.pdf',
    bytes: starterBytes,
    pageCount,
    sizeBytes: starterBytes.byteLength,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    favorite: true,
    sourceType: 'created',
  };

  const persisted = await saveLibraryDocument(starterDoc);
  if (persisted) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SEED_FLAG, '1');
      }
    } catch {
      // Ignore restricted storage errors
    }
  }
  return [starterDoc];
}

export function getOpenHistory(): OpenHistoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OpenHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveOpenHistory(entries: OpenHistoryEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function appendOpenHistory(doc: Pick<LibraryDocument, 'id' | 'name' | 'pageCount'>): OpenHistoryEntry[] {
  const current = getOpenHistory();
  const entry: OpenHistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docId: doc.id,
    name: doc.name,
    pageCount: doc.pageCount,
    openedAt: Date.now(),
  };
  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
  saveOpenHistory(next);
  return next;
}

export function clearOpenHistory(): OpenHistoryEntry[] {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage errors
  }
  return [];
}

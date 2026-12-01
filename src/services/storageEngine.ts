import type {StoreDatabase} from '../types/inventory';
import {createSeedDatabase} from '../data/seedData';
import {mergeDatabases} from '../utils/inventoryLogic';

const IDB_NAME = 'khoviet_offline_db';
const IDB_VERSION = 1;
const STORE_KV = 'kv';
const KEY_DB = 'store_database_v1';
const KEY_FILE_HANDLE = 'linked_file_handle_v1';
const LOCAL_STORAGE_FALLBACK_KEY = 'khoviet_db_fallback_v1';

interface FileSystemWritableFileStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStreamLike>;
  queryPermission?: (descriptor: {mode: 'read' | 'readwrite'}) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: {mode: 'read' | 'readwrite'}) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{description?: string; accept: Record<string, string[]>}>;
  }) => Promise<FileSystemFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{description?: string; accept: Record<string, string[]>}>;
  }) => Promise<FileSystemFileHandleLike>;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openIdb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback handled by caller when appropriate
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function isValidStoreDatabase(candidate: unknown): candidate is StoreDatabase {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return (
    typeof obj.schemaVersion === 'number' &&
    Array.isArray(obj.categories) &&
    Array.isArray(obj.products) &&
    Array.isArray(obj.stockImports) &&
    Array.isArray(obj.salesOrders) &&
    Boolean(obj.settings && typeof obj.settings === 'object')
  );
}

function normalizeDatabase(raw: StoreDatabase): StoreDatabase {
  return {
    ...raw,
    changeHistory: Array.isArray(raw.changeHistory) ? raw.changeHistory : [],
  };
}

export async function loadLocalDatabase(): Promise<StoreDatabase> {
  const fromIdb = await idbGet<StoreDatabase>(KEY_DB);
  if (fromIdb && isValidStoreDatabase(fromIdb)) {
    return normalizeDatabase(fromIdb);
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidStoreDatabase(parsed)) {
        const normalized = normalizeDatabase(parsed);
        await idbSet(KEY_DB, normalized);
        return normalized;
      }
    }
  } catch {
    // ignore corrupted localStorage
  }

  const seed = createSeedDatabase();
  await saveLocalDatabase(seed);
  return seed;
}

export async function saveLocalDatabase(db: StoreDatabase): Promise<void> {
  await idbSet(KEY_DB, db);
  try {
    localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(db));
  } catch {
    // Quota exceeded on localStorage (IndexedDB still holds full data)
  }
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as PickerWindow;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function getStoredFileHandle(): Promise<FileSystemFileHandleLike | null> {
  return idbGet<FileSystemFileHandleLike>(KEY_FILE_HANDLE);
}

export async function unlinkDataFile(): Promise<void> {
  await idbDelete(KEY_FILE_HANDLE);
}

async function ensureWritePermission(handle: FileSystemFileHandleLike): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const current = await handle.queryPermission({mode: 'readwrite'});
  if (current === 'granted') return true;
  const requested = await handle.requestPermission({mode: 'readwrite'});
  return requested === 'granted';
}

export async function createAndLinkDataFile(
  db: StoreDatabase,
): Promise<{handle: FileSystemFileHandleLike; syncedAt: string}> {
  const w = window as PickerWindow;
  if (!w.showSaveFilePicker) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ File System Access API. Hãy dùng tính năng Tải tệp JSON.');
  }

  const handle = await w.showSaveFilePicker({
    suggestedName: 'khoviet-data.json',
    types: [
      {
        description: 'Tệp dữ liệu Điện Máy Kho Việt (.json)',
        accept: {'application/json': ['.json']},
      },
    ],
  });

  const syncedAt = new Date().toISOString();
  const payload: StoreDatabase = {...db, lastSyncedAt: syncedAt};
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();

  await idbSet(KEY_FILE_HANDLE, handle);
  await saveLocalDatabase(payload);

  return {handle, syncedAt};
}

export async function linkExistingDataFile(
  currentDb: StoreDatabase,
): Promise<{
  handle: FileSystemFileHandleLike;
  mergedDb: StoreDatabase;
  stats: {productsUpdated: number; importsAdded: number; ordersAdded: number};
}> {
  const w = window as PickerWindow;
  if (!w.showOpenFilePicker) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ gắn tệp trực tiếp. Hãy dùng Nhập & Hợp nhất JSON.');
  }

  const [handle] = await w.showOpenFilePicker({
    multiple: false,
    types: [
      {
        description: 'Tệp dữ liệu Điện Máy Kho Việt (.json)',
        accept: {'application/json': ['.json']},
      },
    ],
  });

  const granted = await ensureWritePermission(handle);
  if (!granted) {
    throw new Error('Chưa được cấp quyền đọc/ghi tệp dữ liệu.');
  }

  const file = await handle.getFile();
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!isValidStoreDatabase(parsed)) {
    throw new Error('Tệp JSON không đúng định dạng dữ liệu của Điện Máy Kho Việt.');
  }

  const {merged, stats} = mergeDatabases(currentDb, parsed);
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(merged, null, 2));
  await writable.close();

  await idbSet(KEY_FILE_HANDLE, handle);
  await saveLocalDatabase(merged);

  return {handle, mergedDb: merged, stats};
}

export async function writeDatabaseToLinkedFile(
  handle: FileSystemFileHandleLike,
  db: StoreDatabase,
): Promise<{syncedAt: string}> {
  const granted = await ensureWritePermission(handle);
  if (!granted) {
    throw new Error('Cần cấp lại quyền ghi tệp để đồng bộ lên đĩa.');
  }
  const syncedAt = new Date().toISOString();
  const payload: StoreDatabase = {...db, lastSyncedAt: syncedAt};
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();
  return {syncedAt};
}

export async function readAndMergeFromLinkedFile(
  handle: FileSystemFileHandleLike,
  currentDb: StoreDatabase,
): Promise<{
  mergedDb: StoreDatabase;
  stats: {productsUpdated: number; importsAdded: number; ordersAdded: number};
}> {
  const granted = await ensureWritePermission(handle);
  if (!granted) {
    throw new Error('Cần cấp quyền truy cập tệp để đọc dữ liệu đồng bộ.');
  }
  const file = await handle.getFile();
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!isValidStoreDatabase(parsed)) {
    throw new Error('Nội dung tệp liên kết không hợp lệ.');
  }

  const {merged, stats} = mergeDatabases(currentDb, parsed);
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(merged, null, 2));
  await writable.close();

  await saveLocalDatabase(merged);
  return {mergedDb: merged, stats};
}

export async function parseImportedJsonFile(file: File): Promise<StoreDatabase> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!isValidStoreDatabase(parsed)) {
    throw new Error('Tệp JSON không đúng cấu trúc dữ liệu của hệ thống.');
  }
  return parsed;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

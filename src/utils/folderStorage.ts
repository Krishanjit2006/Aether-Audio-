import { isSupportedAudioFilename } from './playerLogic';

const FOLDER_DB = 'aether-music-library';
const STORE_NAME = 'settings';
const FOLDER_KEY = 'musicFolder';

function openFolderDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(FOLDER_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveFolderHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    const db = await openFolderDB();
    if (!db) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, FOLDER_KEY);
  } catch {
    // Ignore storage quota or private mode issues
  }
}

export async function getSavedFolderHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openFolderDB();
    if (!db) return null;
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).get(FOLDER_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function scanDirectoryHandle(
  directoryHandle: FileSystemDirectoryHandle
): Promise<File[]> {
  const found: File[] = [];

  async function walk(dir: FileSystemDirectoryHandle): Promise<void> {
    const entries = (
      dir as unknown as {
        values: () => AsyncIterable<FileSystemHandle>;
      }
    ).values();

    for await (const entry of entries) {
      if (entry.kind === 'directory') {
        await walk(entry as FileSystemDirectoryHandle);
      } else if (entry.kind === 'file') {
        const file = await (entry as FileSystemFileHandle).getFile();
        if (isSupportedAudioFilename(file.name, file.type || '')) {
          found.push(file);
        }
      }
    }
  }

  await walk(directoryHandle);
  return found;
}

export const DELETED_SCANNED_KEYS_STORAGE = 'aether_deleted_scanned_keys_v1';

export interface FileKeyMetadata {
  name: string;
  size: number;
  lastModified: number;
}

export function buildLocalFileKey(file: FileKeyMetadata): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function filterOutDeletedScannedFiles<T extends FileKeyMetadata>(
  files: T[],
  deletedKeys: Set<string>
): T[] {
  if (deletedKeys.size === 0) return files;
  return files.filter((file) => !deletedKeys.has(buildLocalFileKey(file)));
}

export function addDeletedScannedKeys(existing: Set<string>, keys: string[]): Set<string> {
  const next = new Set(existing);
  for (const key of keys) {
    if (key) next.add(key);
  }
  return next;
}

export function removeDeletedScannedKeys(existing: Set<string>, keys: string[]): Set<string> {
  const next = new Set(existing);
  for (const key of keys) {
    next.delete(key);
  }
  return next;
}

export function loadDeletedScannedKeys(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DELETED_SCANNED_KEYS_STORAGE);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0));
  } catch {
    return new Set();
  }
}

export function persistDeletedScannedKeys(keys: Set<string>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DELETED_SCANNED_KEYS_STORAGE, JSON.stringify([...keys]));
  } catch {
    // Ignore storage quota or private mode errors
  }
}


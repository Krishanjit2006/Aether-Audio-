import { Track } from '../types/player';

const LOCAL_AUDIO_DB_NAME = 'aether-local-audio-v1';
const LOCAL_AUDIO_DB_VERSION = 1;
const BLOB_STORE = 'blobs';
const META_STORE = 'meta';

export interface StoredLocalTrackMeta extends Track {
  sourceKey: string;
  addedAt: number;
}

function openLocalAudioDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(LOCAL_AUDIO_DB_NAME, LOCAL_AUDIO_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function stripTransientUrl(track: Track, sourceKey: string, addedAt = Date.now()): StoredLocalTrackMeta {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    collection: track.collection || 'Device Audio',
    duration: Number.isFinite(track.duration) && track.duration >= 0 ? Math.floor(track.duration) : 0,
    cover: typeof track.cover === 'string' ? track.cover : '',
    userAdded: true,
    isOnline: false,
    liked: Boolean(track.liked),
    sampleRate: track.sampleRate || '44.1 kHz',
    sourceKey,
    addedAt,
  };
}

export async function saveLocalAudioTrack(track: Track, file: Blob): Promise<boolean> {
  const sourceKey = track.sourceKey;
  if (!sourceKey) return false;
  const db = await openLocalAudioDB();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([BLOB_STORE, META_STORE], 'readwrite');
      tx.objectStore(BLOB_STORE).put(file, sourceKey);
      tx.objectStore(META_STORE).put(stripTransientUrl(track, sourceKey));
      tx.oncomplete = () => {
        if (typeof navigator !== 'undefined' && typeof navigator.storage?.persist === 'function') {
          navigator.storage.persist().catch(() => {});
        }
        resolve(true);
      };
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getLocalAudioBlob(sourceKey: string): Promise<Blob | null> {
  if (!sourceKey) return null;
  const db = await openLocalAudioDB();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const req = db.transaction(BLOB_STORE, 'readonly').objectStore(BLOB_STORE).get(sourceKey);
      req.onsuccess = () => {
        const result = req.result;
        resolve(result instanceof Blob ? result : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllLocalAudioTracks(): Promise<StoredLocalTrackMeta[]> {
  const db = await openLocalAudioDB();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const req = db.transaction(META_STORE, 'readonly').objectStore(META_STORE).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredLocalTrackMeta[]) : [];
        rows.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        resolve(rows.filter((r) => Boolean(r && r.id && r.sourceKey && r.title)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function updateLocalAudioTrackMeta(track: Track): Promise<void> {
  if (!track.sourceKey) return;
  const db = await openLocalAudioDB();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(META_STORE, 'readwrite');
      const store = tx.objectStore(META_STORE);
      const getReq = store.get(track.id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredLocalTrackMeta | undefined;
        store.put(
          stripTransientUrl(track, track.sourceKey!, existing?.addedAt || Date.now())
        );
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteLocalAudioTrack(trackId: string, sourceKey?: string): Promise<void> {
  const db = await openLocalAudioDB();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([BLOB_STORE, META_STORE], 'readwrite');
      tx.objectStore(META_STORE).delete(trackId);
      if (sourceKey) {
        tx.objectStore(BLOB_STORE).delete(sourceKey);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllLocalAudioTracks(): Promise<void> {
  const db = await openLocalAudioDB();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([BLOB_STORE, META_STORE], 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.objectStore(META_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

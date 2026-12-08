import { LocalLeaderboardEntry, SaveData, SyncQueueTask } from './types';

const DB_NAME = 'bike_rush_3d_db';
const DB_VERSION = 1;
const STORE_SAVES = 'saves';
const STORE_LOCAL_LB = 'leaderboard_local';
const STORE_SYNC_QUEUE = 'sync_queue';
const FALLBACK_QUEUE_KEY = 'bike_rush_3d_sync_queue_v1';

interface StoredSaveEnvelope {
  id: 'primary' | 'backup';
  checksum: string;
  updatedAt: string;
  data: SaveData;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SAVES)) {
          db.createObjectStore(STORE_SAVES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_LOCAL_LB)) {
          db.createObjectStore(STORE_LOCAL_LB, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalQueueFallback(): SyncQueueTask[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalQueueFallback(tasks: SyncQueueTask[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
}

export async function writeSaveToIndexedDb(
  data: SaveData,
  checksum: string
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_SAVES, STORE_LOCAL_LB], 'readwrite');
      const saveStore = tx.objectStore(STORE_SAVES);
      const now = new Date().toISOString();
      const primary: StoredSaveEnvelope = {
        id: 'primary',
        checksum,
        updatedAt: now,
        data,
      };
      const backup: StoredSaveEnvelope = {
        id: 'backup',
        checksum,
        updatedAt: now,
        data,
      };
      saveStore.put(primary);
      saveStore.put(backup);

      const lbStore = tx.objectStore(STORE_LOCAL_LB);
      for (const entry of data.localLeaderboard) {
        lbStore.put(entry);
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readSaveFromIndexedDb(): Promise<{
  data: SaveData;
  checksum: string;
} | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_SAVES], 'readonly');
      const store = tx.objectStore(STORE_SAVES);
      const reqPrimary = store.get('primary');
      reqPrimary.onsuccess = () => {
        const res = reqPrimary.result as StoredSaveEnvelope | undefined;
        if (res && res.data) {
          resolve({ data: res.data, checksum: res.checksum });
          return;
        }
        const reqBackup = store.get('backup');
        reqBackup.onsuccess = () => {
          const bak = reqBackup.result as StoredSaveEnvelope | undefined;
          resolve(bak && bak.data ? { data: bak.data, checksum: bak.checksum } : null);
        };
        reqBackup.onerror = () => resolve(null);
      };
      reqPrimary.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readLocalLeaderboardFromDb(): Promise<LocalLeaderboardEntry[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_LOCAL_LB], 'readonly');
      const req = tx.objectStore(STORE_LOCAL_LB).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as LocalLeaderboardEntry[])
          : [];
        resolve(rows.sort((a, b) => a.finishTimeSec - b.finishTimeSec));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function enqueueSyncTask(task: SyncQueueTask): Promise<SyncQueueTask[]> {
  const db = await openDb();
  if (!db) {
    const existing = readLocalQueueFallback().filter((t) => t.id !== task.id);
    const next = [...existing, task];
    writeLocalQueueFallback(next);
    return next;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_SYNC_QUEUE], 'readwrite');
      tx.objectStore(STORE_SYNC_QUEUE).put(task);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return listSyncQueueTasks();
}

export async function listSyncQueueTasks(): Promise<SyncQueueTask[]> {
  const db = await openDb();
  if (!db) {
    return readLocalQueueFallback();
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_SYNC_QUEUE], 'readonly');
      const req = tx.objectStore(STORE_SYNC_QUEUE).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as SyncQueueTask[])
          : [];
        resolve(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      };
      req.onerror = () => resolve(readLocalQueueFallback());
    } catch {
      resolve(readLocalQueueFallback());
    }
  });
}

export async function removeSyncTask(taskId: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    const next = readLocalQueueFallback().filter((t) => t.id !== taskId);
    writeLocalQueueFallback(next);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_SYNC_QUEUE], 'readwrite');
      tx.objectStore(STORE_SYNC_QUEUE).delete(taskId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearOfflineDbStores(): Promise<void> {
  writeLocalQueueFallback([]);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(
        [STORE_SAVES, STORE_LOCAL_LB, STORE_SYNC_QUEUE],
        'readwrite'
      );
      tx.objectStore(STORE_SAVES).clear();
      tx.objectStore(STORE_LOCAL_LB).clear();
      tx.objectStore(STORE_SYNC_QUEUE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

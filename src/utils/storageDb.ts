import type {
  CachedVoiceSample,
  CustomMusicMeta,
  TakeRecord,
} from '../types/studio';

const DB_NAME = 'tamil-ad-voice-studio-db';
const DB_VERSION = 1;

const STORE_TAKES = 'takes';
const STORE_SAMPLES = 'samples';
const STORE_MUSIC = 'customMusic';

export interface StoredMusicEntry extends CustomMusicMeta {
  data: ArrayBuffer;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TAKES)) {
        const takesStore = db.createObjectStore(STORE_TAKES, { keyPath: 'id' });
        takesStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SAMPLES)) {
        db.createObjectStore(STORE_SAMPLES, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORE_MUSIC)) {
        db.createObjectStore(STORE_MUSIC, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllTakesFromDb(): Promise<TakeRecord[]> {
  try {
    const db = await openDatabase();
    if (!db) return [];
    const tx = db.transaction(STORE_TAKES, 'readonly');
    const store = tx.objectStore(STORE_TAKES);
    const items = (await requestToPromise(store.getAll())) as TakeRecord[];
    db.close();
    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export async function saveTakeToDb(take: TakeRecord): Promise<void> {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(STORE_TAKES, 'readwrite');
    tx.objectStore(STORE_TAKES).put(take);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore quota / private browsing errors gracefully
  }
}

export async function deleteTakeFromDb(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(STORE_TAKES, 'readwrite');
    tx.objectStore(STORE_TAKES).delete(id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function loadVoiceSampleFromDb(
  cacheKey: string
): Promise<CachedVoiceSample | null> {
  try {
    const db = await openDatabase();
    if (!db) return null;
    const tx = db.transaction(STORE_SAMPLES, 'readonly');
    const item = (await requestToPromise(
      tx.objectStore(STORE_SAMPLES).get(cacheKey)
    )) as CachedVoiceSample | undefined;
    db.close();
    return item ?? null;
  } catch {
    return null;
  }
}

export async function saveVoiceSampleToDb(
  sample: CachedVoiceSample
): Promise<void> {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(STORE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_SAMPLES).put(sample);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function loadAllCustomMusicMetaFromDb(): Promise<CustomMusicMeta[]> {
  try {
    const db = await openDatabase();
    if (!db) return [];
    const tx = db.transaction(STORE_MUSIC, 'readonly');
    const entries = (await requestToPromise(
      tx.objectStore(STORE_MUSIC).getAll()
    )) as StoredMusicEntry[];
    db.close();
    return entries.map(({ id, name, mimeType, durationSeconds, byteLength }) => ({
      id,
      name,
      mimeType,
      durationSeconds,
      byteLength,
    }));
  } catch {
    return [];
  }
}

export async function loadCustomMusicFromDb(
  id: string
): Promise<StoredMusicEntry | null> {
  try {
    const db = await openDatabase();
    if (!db) return null;
    const tx = db.transaction(STORE_MUSIC, 'readonly');
    const entry = (await requestToPromise(
      tx.objectStore(STORE_MUSIC).get(id)
    )) as StoredMusicEntry | undefined;
    db.close();
    return entry ?? null;
  } catch {
    return null;
  }
}

export async function saveCustomMusicToDb(
  entry: StoredMusicEntry
): Promise<void> {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(STORE_MUSIC, 'readwrite');
    tx.objectStore(STORE_MUSIC).put(entry);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function deleteCustomMusicFromDb(id: string): Promise<void> {
  try {
    const db = await openDatabase();
    if (!db) return;
    const tx = db.transaction(STORE_MUSIC, 'readwrite');
    tx.objectStore(STORE_MUSIC).delete(id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

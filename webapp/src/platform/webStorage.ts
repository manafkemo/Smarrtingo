import type { AppState } from '@smarttingo/app/types';

const DB_NAME = 'smarttingo_web_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const RECORD_KEY = 'singleton_v1';
const LS_FALLBACK_KEY = 'smarttingo_webapp_state_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadPersistedState(): Promise<AppState | null> {
  try {
    const db = await openDatabase();
    const record = await new Promise<AppState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(RECORD_KEY);
      getReq.onsuccess = () => resolve((getReq.result as AppState | undefined) ?? null);
      getReq.onerror = () => reject(getReq.error ?? new Error('IndexedDB read failed'));
    });
    db.close();
    if (record) return record;
  } catch {
    // Fall back cleanly to localStorage
  }

  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      void savePersistedState(parsed);
      return parsed;
    }
  } catch {
    // Ignore parse/storage errors
  }

  return null;
}

export async function savePersistedState(state: AppState): Promise<AppState> {
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Large attachments may exceed 5MB localStorage quota; IndexedDB handles full size
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const putReq = store.put(state, RECORD_KEY);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error ?? new Error('IndexedDB write failed'));
    });
    db.close();
  } catch {
    // localStorage fallback already executed above
  }

  return state;
}

export async function clearPersistedState(): Promise<void> {
  try {
    window.localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // Ignore
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore
  }
}

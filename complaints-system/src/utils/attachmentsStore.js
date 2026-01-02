import { sanitizeInput } from './security';

const DB_NAME = 'complaints_system_db';
const DB_VERSION = 1;
const STORE_NAME = 'attachments';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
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

function randomId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function storeFiles(files) {
  const list = Array.isArray(files) ? files : [];
  if (list.length === 0) return [];

  const db = await openDb();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    const metas = list.map((file) => {
      const id = randomId('att');
      const name = sanitizeInput(file?.name || 'attachment');
      const type = file?.type || 'application/octet-stream';
      const size = typeof file?.size === 'number' ? file.size : 0;
      store.put({ id, name, type, size, blob: file, createdAt: new Date().toISOString() });
      return { id, name, type, size };
    });

    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return metas;
  } finally {
    db.close();
  }
}

export async function getAttachmentBlob(id) {
  if (!id) return null;
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    const record = await new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return record?.blob || null;
  } finally {
    db.close();
  }
}

export async function createAttachmentUrl(id) {
  const blob = await getAttachmentBlob(id);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function deleteAttachment(id) {
  if (!id) return;
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function revokeAttachmentUrl(url) {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {}
}


// Saving the student's progress and challenge photos on this device (IndexedDB), with an in-memory
// fallback when storage is blocked (some private windows). Nothing is sent anywhere.
export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export class MemoryKV implements KV {
  private m = new Map<string, unknown>();
  async get<T>(key: string) { return this.m.get(key) as T | undefined; }
  async set(key: string, value: unknown) { this.m.set(key, value); }
  async del(key: string) { this.m.delete(key); }
  async keys() { return [...this.m.keys()]; }
}

const DB = 'motion-lab-classroom', STORE = 'kv';

export class IdbKV implements KV {
  private db: Promise<IDBDatabase>;
  constructor() {
    this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  get<T>(key: string) { return this.run<T | undefined>('readonly', (s) => s.get(key)); }
  async set(key: string, value: unknown) { await this.run('readwrite', (s) => s.put(value, key)); }
  async del(key: string) { await this.run('readwrite', (s) => s.delete(key)); }
  async keys() { return (await this.run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())).map(String); }
}

/** IndexedDB if it works here, otherwise memory only (progress is then lost when the tab closes). */
export async function openKV(): Promise<{ kv: KV; persistent: boolean }> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    const kv = new IdbKV();
    await kv.set('probe', 1);
    return { kv, persistent: true };
  } catch {
    return { kv: new MemoryKV(), persistent: false };
  }
}

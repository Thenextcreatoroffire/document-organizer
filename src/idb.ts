/**
 * IndexedDB для веб-версии: карточки, настройки и сами файлы.
 * С экрана «Домой» на iPhone эти данные Safari не стирает.
 */
export type StoreName = 'docs' | 'kv' | 'files';

let opened: Promise<IDBDatabase> | null = null;

function db() {
  opened ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('document-organizer', 1);
    r.onupgradeneeded = () => {
      for (const s of ['docs', 'kv', 'files']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => {
      // Если вкладку с новой версией открыли рядом, старое соединение уступает
      r.result.onversionchange = () => { r.result.close(); opened = null; };
      ok(r.result);
    };
    r.onerror = () => { opened = null; no(r.error); };
    r.onblocked = () => no(new Error('blocked'));
  });
  return opened;
}

const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function idbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  return done((await db()).transaction(store).objectStore(store).get(key)) as Promise<T | undefined>;
}

export async function idbPut(store: StoreName, key: string, value: unknown) {
  const t = (await db()).transaction(store, 'readwrite');
  t.objectStore(store).put(value, key);
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}

export async function idbDelete(store: StoreName, key: string) {
  const t = (await db()).transaction(store, 'readwrite');
  t.objectStore(store).delete(key);
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = () => no(t.error); });
}

export async function idbKeys(store: StoreName): Promise<string[]> {
  return done((await db()).transaction(store).objectStore(store).getAllKeys()) as Promise<string[]>;
}

/** Все пары ключ–значение хранилища */
export async function idbAll<T>(store: StoreName): Promise<[string, T][]> {
  const s = (await db()).transaction(store).objectStore(store);
  const [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
  return keys.map((k, i) => [String(k), values[i] as T]);
}

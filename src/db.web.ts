import { idbAll, idbDelete, idbPut } from './idb';
import { DEFAULT_SETTINGS, type Doc, type Settings } from './types';

/**
 * Веб-версия базы. Всё лежит в IndexedDB, а копия в памяти позволяет читать сразу, без ожидания.
 * Записи идут по очереди, чтобы порядок изменений не перепутался.
 */
const docs = new Map<string, Doc>();
const kv = new Map<string, unknown>();
let queue: Promise<unknown> = Promise.resolve();
const later = (job: () => Promise<unknown>) => { queue = queue.then(job).catch(() => {}); };

export async function initDb() {
  // Просим браузер не стирать данные, когда мало места. Safari на iPhone даёт это сайтам с экрана «Домой».
  try { await navigator.storage?.persist?.(); } catch { /* не страшно */ }
  const [d, k] = await Promise.all([idbAll<Doc>('docs'), idbAll<unknown>('kv')]);
  d.forEach(([id, doc]) => docs.set(id, doc));
  k.forEach(([key, value]) => kv.set(key, value));
}

export const loadDocs = (): Doc[] => [...docs.values()];

export function putDoc(d: Doc) {
  docs.set(d.id, d);
  later(() => idbPut('docs', d.id, d));
}

export function dropDoc(id: string) {
  docs.delete(id);
  later(() => idbDelete('docs', id));
}

export const loadSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...((kv.get('settings') as Partial<Settings>) ?? {}) });
export const saveSettings = (s: Settings) => setKv('settings', s);

export function getKv<T>(key: string, fallback: T): T {
  // Копия, как и на телефоне: правка результата не меняет базу без setKv
  return kv.has(key) ? (structuredClone(kv.get(key)) as T) : fallback;
}

export function setKv(key: string, value: unknown) {
  if (value === undefined) {
    kv.delete(key);
    later(() => idbDelete('kv', key));
  } else {
    kv.set(key, value);
    later(() => idbPut('kv', key, value));
  }
}

import { openDatabaseSync } from 'expo-sqlite';
import { DEFAULT_SETTINGS, type Doc, type Settings } from './types';

const db = openDatabaseSync('organizer.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
`);

export function loadDocs(): Doc[] {
  return db.getAllSync<{ data: string }>('SELECT data FROM docs').map((r) => JSON.parse(r.data));
}

export function putDoc(d: Doc) {
  db.runSync('INSERT OR REPLACE INTO docs (id, data) VALUES (?, ?)', [d.id, JSON.stringify(d)]);
}

export function dropDoc(id: string) {
  db.runSync('DELETE FROM docs WHERE id = ?', [id]);
}

export function loadSettings(): Settings {
  const row = db.getFirstSync<{ value: string }>("SELECT value FROM kv WHERE key = 'settings'");
  return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.value) : {}) };
}

export function saveSettings(s: Settings) {
  db.runSync("INSERT OR REPLACE INTO kv (key, value) VALUES ('settings', ?)", [JSON.stringify(s)]);
}

/** На телефоне база открывается сразу, ждать нечего */
export const initDb = async () => {};

export function getKv<T>(key: string, fallback: T): T {
  const row = db.getFirstSync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : fallback;
}

export function setKv(key: string, value: unknown) {
  if (value === undefined) db.runSync('DELETE FROM kv WHERE key = ?', [key]);
  else db.runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
}

import { useSyncExternalStore } from 'react';
import { dropDoc, initDb, loadDocs, loadSettings, putDoc, saveSettings } from './db';
import { run } from './engine';
import { cleanInbox, deleteFile, hasLocal, readText, saveThumb } from './files';
import { isImage, isOffice, isPdf, isText } from './format';
import { reschedule } from './notify';
import type { Doc, FileRef, Picked, Settings } from './types';

type State = { docs: Doc[]; settings: Settings };

let state: State = { docs: loadDocs(), settings: loadSettings() };
const listeners = new Set<() => void>();

/** В браузере база открывается не сразу: экран ждёт, пока данные загрузятся */
let ready = false;
export const storeReady = initDb().then(() => {
  ready = true;
  set({ docs: loadDocs(), settings: loadSettings() });
});
export const useReady = () => useSyncExternalStore(subscribe, () => ready, () => ready);

/** Облако узнаёт, какие карточки поменялись на этом устройстве */
const changeSubs = new Set<(ids: string[]) => void>();
export const onLocalChange = (f: (ids: string[]) => void) => {
  changeSubs.add(f);
  return () => { changeSubs.delete(f); };
};
const changed = (ids: string[]) => changeSubs.forEach((f) => f(ids));

/** Записывает исправленную карточку, отмечая время правки */
function update(next: Doc) {
  const doc = { ...next, updated: Math.max(Date.now(), next.updated + 1) };
  putDoc(doc);
  set({ docs: state.docs.map((d) => (d.id === doc.id ? doc : d)) });
  changed([doc.id]);
}

function set(part: Partial<State>) {
  state = { ...state, ...part };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export const getState = () => state;
export const useDocs = () => useSyncExternalStore(subscribe, () => state.docs, () => state.docs);
export const useSettings = () => useSyncExternalStore(subscribe, () => state.settings, () => state.settings);
export const useDoc = (id?: string) => useDocs().find((d) => d.id === id);

export function changeSettings(part: Partial<Settings>) {
  const settings = { ...state.settings, ...part };
  saveSettings(settings);
  set({ settings });
  if ('reminders' in part || 'hour' in part) reschedule(state.docs, settings);
}

export function saveDocs(list: Doc[]) {
  const ids = new Set(list.map((d) => d.id));
  list.forEach(putDoc);
  set({ docs: [...state.docs.filter((d) => !ids.has(d.id)), ...list] });
  reschedule(state.docs, state.settings);
  changed([...ids]);
  list.forEach((d) => d.files.forEach((f) => { void readFile(d.id, f); }));
}

/** Изменения из облака. Сами они в облако обратно не отправляются. */
export function applyRemote(put: Doc[], drop: string[]) {
  if (!put.length && !drop.length) return;
  const gone = new Set(drop);
  const incoming = new Map(put.map((d) => [d.id, d]));
  for (const d of state.docs) {
    if (gone.has(d.id)) {
      dropDoc(d.id);
      d.files.forEach(deleteFile);
    } else {
      const next = incoming.get(d.id);
      // Файлы, которые убрали на другом устройстве
      next && d.files.filter((f) => !next.files.some((n) => n.id === f.id)).forEach(deleteFile);
    }
  }
  put.forEach(putDoc);
  set({ docs: [...state.docs.filter((d) => !gone.has(d.id) && !incoming.has(d.id)), ...put] });
  reschedule(state.docs, state.settings);
  put.forEach((d) => d.files.forEach((f) => { void readFile(d.id, f); }));
}

/** Файл докачался из облака: можно делать картинку и читать текст */
export function fileArrived(docId: string, fileId: string) {
  const f = state.docs.find((d) => d.id === docId)?.files.find((x) => x.id === fileId);
  if (f) void readFile(docId, f);
}

export function removeDoc(id: string) {
  const doc = state.docs.find((d) => d.id === id);
  if (!doc) return;
  dropDoc(id);
  set({ docs: state.docs.filter((d) => d.id !== id) });
  doc.files.forEach(deleteFile);
  reschedule(state.docs, state.settings);
  changed([id]);
}

function patchFile(docId: string, fileId: string, part: Partial<FileRef>) {
  const doc = state.docs.find((d) => d.id === docId);
  if (!doc?.files.some((f) => f.id === fileId)) return;
  update({ ...doc, files: doc.files.map((f) => (f.id === fileId ? { ...f, ...part } : f)) });
}

const reading = new Set<string>();

/** Готовит файл к поиску: достаёт текст и делает маленькую картинку */
async function readFile(docId: string, f: FileRef) {
  // У скана текст бывает готов раньше, чем картинка первой страницы
  if ((f.text !== undefined && (!isPdf(f) || f.thumb)) || reading.has(f.id)) return;
  reading.add(f.id);
  try {
    // Файл из облака ещё не скачан: прочитаем, когда придёт
    if (!(await hasLocal(f.path))) return;
    if (isText(f)) patchFile(docId, f.id, { text: (await readText(f)).slice(0, 200000) });
    else if (isOffice(f)) patchFile(docId, f.id, { text: (await run('office', f)).text ?? '' });
    else if (isPdf(f) && !f.thumb) {
      const r = await run('pdf', f);
      const thumb = r.thumb ? await saveThumb(f, r.thumb) : undefined;
      // Пустой текст значит, что внутри скан: его можно распознать отдельно
      patchFile(docId, f.id, { thumb, pages: r.pages, text: r.text || f.text });
      if (!r.text && f.text === undefined && state.settings.readPhotos) await recognize(docId, f);
    } else if (isImage(f) && state.settings.readPhotos) await recognize(docId, f);
  } catch {
    // файл остаётся в архиве, просто без поиска по тексту
  } finally {
    reading.delete(f.id);
  }
}

export async function recognize(docId: string, f: FileRef, progress?: (p: number) => void) {
  const { text = '' } = await run('ocr', f, progress);
  patchFile(docId, f.id, { text });
  return text;
}

/** Файлы, выбранные кнопкой «+», ждут здесь, пока открывается форма */
export const inbox: { files: Picked[] } = { files: [] };

/** Разрешение на уведомления могли дать только что */
export const refreshReminders = () => reschedule(state.docs, state.settings);

/** Модель закончила уже после сохранения: дописываем краткое содержание */
export function addSummary(docId: string, summary: string) {
  const now = state.docs.find((d) => d.id === docId);
  if (!now || now.summary || !summary) return;
  update({ ...now, summary });
}

/** Краткий пересказ уже сохранённого документа */
export async function summarize(docId: string) {
  const doc = state.docs.find((d) => d.id === docId);
  const text = doc?.files.map((f) => f.text ?? '').join('\n').trim() ?? '';
  if (!doc || text.length < 30) return '';
  const { askLocal } = await import('./llm');
  const r = await askLocal(state.settings.llmModel, doc.files[0]?.name ?? doc.title, text);
  const now = state.docs.find((d) => d.id === docId);
  if (!r?.summary || !now) return '';
  update({ ...now, summary: r.summary });
  return r.summary;
}

export function startStore() {
  cleanInbox();
  // Дочитываем файлы, если приложение закрыли раньше времени
  state.docs.forEach((d) => d.files.filter((f) => !isImage(f)).forEach((f) => { void readFile(d.id, f); }));
  reschedule(state.docs, state.settings);
}

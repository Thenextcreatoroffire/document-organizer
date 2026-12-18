import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { shareAsync } from 'expo-sharing';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { guessMime, newId } from './format';
import { pauseLock } from './lock';
import type { FileRef, Picked } from './types';

// Все файлы лежат в личной папке приложения: другие программы её не видят.
const dir = new Directory(Paths.document, 'files');
if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
const inboxDir = new Directory(Paths.cache, 'inbox');

export const stored = (path: string) => new File(dir, path);
export const uriOf = (path: string) => stored(path).uri;

/* ---------- для облака ---------- */
let tick = 0;
const tickSubs = new Set<() => void>();
const bump = () => { tick++; tickSubs.forEach((f) => f()); };
const useTick = () => useSyncExternalStore((f) => { tickSubs.add(f); return () => { tickSubs.delete(f); }; }, () => tick);

/** Адрес картинки. Пока файл не докачался из облака, его нет. */
export function useUri(path?: string) {
  useTick();
  if (!path) return undefined;
  try {
    return stored(path).exists ? uriOf(path) : undefined;
  } catch {
    return undefined;
  }
}

export const hasLocal = async (path: string) => {
  try { return stored(path).exists; } catch { return false; }
};

/** Имена всех файлов архива на этом устройстве */
export async function localPaths() {
  return new Set(dir.list().filter((x) => x instanceof File).map((x) => x.name));
}

export const readBytes = (path: string) => stored(path).bytes();

/** Скачивает файл из облака по временной ссылке */
export async function fetchInto(path: string, url: string) {
  // Файл появляется на месте только после полной загрузки
  await File.downloadFileAsync(url, stored(path), { idempotent: true });
  bump();
}

export class PermissionError extends Error {}

// Expo Go не даёт читать временную папку, куда окно выбора кладёт копии.
// Поэтому на Android берём ссылку на сам файл и копируем его к себе.
const copyByPicker = Platform.OS !== 'android';

/** Открывает окно выбора файлов. Возвращает то, что выбрали, без копирования. */
export async function openPicker(type: string | string[], multiple: boolean) {
  const r = await pauseLock(() => DocumentPicker.getDocumentAsync({ type, multiple, copyToCacheDirectory: copyByPicker }));
  return r.canceled ? [] : r.assets;
}

/** Сразу копирует выбранный файл во временную папку приложения */
export async function stage(uri: string, name: string): Promise<File> {
  if (!inboxDir.exists) inboxDir.create({ intermediates: true, idempotent: true });
  const ext = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase();
  const to = new File(inboxDir, ext ? `${newId()}.${ext}` : newId());
  try {
    await new File(uri).copy(to);
  } catch (first) {
    // Запасной путь для файлов из облака и мессенджеров
    try {
      const data = new Uint8Array(await (await fetch(uri)).arrayBuffer());
      if (!data.length) throw first;
      if (to.exists) to.delete();
      await to.write(data);
    } catch {
      throw first;
    }
  }
  if (!to.exists || !to.size) throw new Error('Файл пустой или недоступен');
  return to;
}

async function stageAll(list: Omit<Picked, 'size'>[]) {
  const out: Picked[] = [];
  for (const f of list) {
    const copy = await stage(f.uri, f.name);
    out.push({ ...f, uri: copy.uri, size: copy.size });
  }
  return out;
}

export async function pickDocuments(): Promise<Picked[]> {
  const list = await openPicker('*/*', true);
  return stageAll(list.map((a) => ({ uri: a.uri, name: a.name, mime: guessMime(a.name, a.mimeType) })));
}

/** Удаляет временные файлы, которые не сохранили */
export function dropPicked(files: Picked[]) {
  for (const f of files) {
    try { new File(f.uri).delete(); } catch { /* уже нет */ }
  }
}

export function cleanInbox() {
  try { if (inboxDir.exists) inboxDir.delete(); } catch { /* не страшно */ }
}

function fromImages(r: ImagePicker.ImagePickerResult) {
  if (r.canceled) return [];
  return stageAll(r.assets.map((a, i) => {
    const name = a.fileName || `Фото ${i + 1}.jpg`;
    return { uri: a.uri, name, mime: a.mimeType || guessMime(name, 'image/jpeg') };
  }));
}

export async function pickPhotos() {
  return fromImages(
    await pauseLock(() =>
      ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.9 })
    )
  );
}

export async function takePhoto() {
  return pauseLock(async () => {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) throw new PermissionError('camera');
    return fromImages(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 }));
  });
}

/** Переносит выбранный файл из временной папки в архив */
export async function keepFile(p: Picked): Promise<FileRef> {
  const id = newId();
  const from = new File(p.uri);
  const name = `${id}${from.extension}`;
  const to = stored(name);
  await from.copy(to);
  return { id, name: p.name, mime: p.mime, size: to.size || p.size, path: name };
}

export function deleteFile(f: FileRef) {
  for (const path of [f.path, f.thumb]) {
    if (!path) continue;
    try {
      const file = stored(path);
      if (file.exists) file.delete();
    } catch {
      // файла уже нет
    }
  }
  bump();
}

export async function saveThumb(f: FileRef, base64: string) {
  const name = `${f.id}.thumb.jpg`;
  await stored(name).write(base64, { encoding: 'base64' });
  bump();
  return name;
}

const open = (f: FileRef | Picked) => ('path' in f ? stored(f.path) : new File(f.uri));
export const readText = (f: FileRef | Picked) => open(f).text();
export const readBase64 = (f: FileRef | Picked) => open(f).base64();

/** Файлы для отправки получают понятное имя вместо служебного */
async function named(f: FileRef) {
  const out = new Directory(Paths.cache, 'share', f.id);
  if (!out.exists) out.create({ intermediates: true, idempotent: true });
  const copy = new File(out, f.name.replace(/[\\/:*?"<>|%#]/g, '_'));
  if (!copy.exists) await stored(f.path).copy(copy);
  return copy;
}

export async function shareFile(f: FileRef) {
  const copy = await named(f);
  await pauseLock(() => shareAsync(copy.uri, { mimeType: f.mime, dialogTitle: f.name }));
}

export async function openElsewhere(f: FileRef) {
  const copy = await named(f);
  await pauseLock(() => copy.preview({ mimeType: f.mime, title: f.name }));
}

export function storageUsed() {
  return dir.size ?? 0;
}

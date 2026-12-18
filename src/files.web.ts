import { useEffect, useState, useSyncExternalStore } from 'react';
import { guessMime, newId } from './format';
import { idbDelete, idbGet, idbKeys, idbPut } from './idb';
import type { FileRef, Picked } from './types';

/**
 * Файлы в веб-версии. Сами файлы лежат в IndexedDB, а выбранные, но не сохранённые — в памяти.
 * Адреса картинок — временные ссылки blob:, их делаем по требованию.
 */

export class PermissionError extends Error {}

const inbox = new Map<string, Blob>();
const urls = new Map<string, string>();

let tick = 0;
const tickSubs = new Set<() => void>();
const bump = () => { tick++; tickSubs.forEach((f) => f()); };
const useTick = () => useSyncExternalStore((f) => { tickSubs.add(f); return () => { tickSubs.delete(f); }; }, () => tick);

const extOf = (name: string) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase();

async function blobOf(f: FileRef | Picked | string): Promise<Blob> {
  if (typeof f !== 'string' && !('path' in f)) {
    const b = inbox.get(f.uri);
    if (b) return b;
    throw new Error('Файл не найден');
  }
  const b = await idbGet<Blob>('files', typeof f === 'string' ? f : f.path);
  if (!b) throw new Error('Файл ещё не скачан');
  return b;
}

/* ---------- выбор файлов ---------- */

/** Окно выбора браузера. Открывается сразу по нажатию, иначе Safari его не покажет. */
function choose(accept: string, multiple: boolean, capture?: boolean) {
  return new Promise<File[]>((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    if (capture) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      ok(files);
    };
    input.addEventListener('change', () => finish([...(input.files ?? [])]));
    input.addEventListener('cancel', () => finish([]));
    document.body.appendChild(input);
    input.click();
  });
}

function stageAll(files: File[]): Picked[] {
  return files.map((f, i) => {
    const uri = `inbox:${newId()}`;
    inbox.set(uri, f);
    const name = f.name || `Фото ${i + 1}.jpg`;
    return { uri, name, mime: guessMime(name, f.type), size: f.size };
  });
}

export const pickDocuments = async () => stageAll(await choose('*/*', true));
export const pickPhotos = async () => stageAll(await choose('image/*', true));
export const takePhoto = async () => stageAll(await choose('image/*', false, true));
/** Нужен только телефонной резервной копии */
export const openPicker = async (type: string, multiple: boolean) => (await choose(type === '*/*' ? '' : type, multiple)).map((f) => ({ uri: URL.createObjectURL(f), name: f.name, file: f }));

export function dropPicked(files: Picked[]) {
  files.forEach((f) => inbox.delete(f.uri));
}

export const cleanInbox = () => inbox.clear();

/* ---------- архив ---------- */

export async function keepFile(p: Picked): Promise<FileRef> {
  const blob = await blobOf(p);
  const id = newId();
  const ext = extOf(p.name);
  const path = ext ? `${id}.${ext}` : id;
  await idbPut('files', path, blob);
  bump();
  return { id, name: p.name, mime: p.mime, size: blob.size || p.size, path };
}

export function deleteFile(f: FileRef) {
  for (const path of [f.path, f.thumb]) {
    if (!path) continue;
    const u = urls.get(path);
    if (u) URL.revokeObjectURL(u);
    urls.delete(path);
    void idbDelete('files', path).catch(() => {});
  }
  bump();
}

const fromBase64 = (b64: string, type: string) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type });
};

export async function saveThumb(f: FileRef, base64: string) {
  const name = `${f.id}.thumb.jpg`;
  await idbPut('files', name, fromBase64(base64, 'image/jpeg'));
  bump();
  return name;
}

export const readText = async (f: FileRef | Picked) => (await blobOf(f)).text();

export async function readBase64(f: FileRef | Picked) {
  const bytes = new Uint8Array(await (await blobOf(f)).arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(out);
}

/* ---------- картинки ---------- */

/** Временная ссылка на картинку из архива. Пока файл не скачан, её нет. */
export function useUri(path?: string) {
  const t = useTick();
  const [uri, setUri] = useState(() => (path ? urls.get(path) : undefined));
  useEffect(() => {
    let alive = true;
    if (!path) { setUri(undefined); return; }
    const known = urls.get(path);
    if (known) { setUri(known); return; }
    idbGet<Blob>('files', path).then((b) => {
      if (!alive) return;
      if (!b) return setUri(undefined);
      const u = urls.get(path) ?? URL.createObjectURL(b);
      urls.set(path, u);
      setUri(u);
    }, () => {});
    return () => { alive = false; };
  }, [path, t]);
  return uri;
}

/** Для совместимости с телефонной версией */
export const uriOf = (path: string) => urls.get(path) ?? '';

/* ---------- отправить и открыть ---------- */

async function asFile(f: FileRef) {
  return new File([await blobOf(f)], f.name, { type: f.mime });
}

function download(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** iPhone и Android открывают меню «Поделиться», компьютер скачивает файл */
export async function shareFile(f: FileRef) {
  const file = await asFile(f);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: f.name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  download(file);
}

export async function openElsewhere(f: FileRef) {
  const file = await asFile(f);
  const url = URL.createObjectURL(file);
  const w = window.open(url, '_blank');
  if (!w) download(file);
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

/* ---------- место и облако ---------- */

let used = 0;
export function storageUsed() {
  navigator.storage?.estimate?.().then((e) => { used = e.usage ?? used; }, () => {});
  return used;
}

export async function hasLocal(path: string) {
  return (await idbKeys('files')).includes(path);
}

export async function localPaths() {
  return new Set(await idbKeys('files'));
}

export const readBytes = async (path: string) => new Uint8Array(await (await blobOf(path)).arrayBuffer());

export async function fetchInto(path: string, url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  await idbPut('files', path, await r.blob());
  bump();
}

/** Нужен только телефонной резервной копии */
export const stage = async () => { throw new Error('web'); };

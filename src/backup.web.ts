import { deleteFile, localPaths, readBytes } from './files';
import { toIso } from './format';
import { idbPut } from './idb';
import { getState, saveDocs } from './store';
import { FOLDERS, type Doc } from './types';
import { readEntry, readZip, ZipWriter, type Source } from './zip';

/** Тот же ZIP, что и в приложении для телефона: копии подходят друг другу */
type Manifest = { app: 'document-organizer'; version: 1; docs: Doc[]; paths: Record<string, string> };

const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 80) || 'Без названия';

export async function makeBackup(progress: (done: number, total: number) => void) {
  const { docs } = getState();
  const parts: Uint8Array[] = [];
  const zip = new ZipWriter({ write: async (b) => { parts.push(b.slice()); } });
  const paths: Manifest['paths'] = {};
  const used = new Set<string>();
  const here = await localPaths();
  const total = docs.reduce((n, d) => n + d.files.length, 0);
  let done = 0;
  for (const d of docs) {
    const folder = FOLDERS.find((f) => f.id === d.folder)?.name ?? 'Другое';
    for (const f of d.files) {
      progress(done++, total);
      if (!here.has(f.path)) continue;
      let name = `${folder}/${clean(d.title)}/${clean(f.name)}`;
      if (used.has(name.toLowerCase())) name = `${folder}/${clean(d.title)}/${f.id} ${clean(f.name)}`;
      used.add(name.toLowerCase());
      await zip.add(name, await readBytes(f.path));
      paths[f.path] = name;
      if (f.thumb && here.has(f.thumb)) {
        paths[f.thumb] = `.thumbs/${f.thumb}`;
        await zip.add(`.thumbs/${f.thumb}`, await readBytes(f.thumb));
      }
    }
  }
  const manifest: Manifest = { app: 'document-organizer', version: 1, docs, paths };
  await zip.add('archive.json', new TextEncoder().encode(JSON.stringify(manifest)));
  await zip.end();
  const file = new File(parts as BlobPart[], `Documents ${toIso(new Date())}.zip`, { type: 'application/zip' });
  // На iPhone меню «Поделиться» позволяет сохранить в «Файлы» или iCloud
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function pickZip() {
  return new Promise<File | null>((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.style.display = 'none';
    let settled = false;
    const finish = (f: File | null) => { if (!settled) { settled = true; input.remove(); ok(f); } };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

export async function restoreBackup(progress: (done: number, total: number) => void) {
  const file = await pickZip();
  if (!file) return null;
  const src: Source = {
    size: file.size,
    read: async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
  };
  const zip = await readZip(src);
  const entry = zip.get('archive.json');
  if (!entry) throw new Error('not_backup');
  const m: Manifest = JSON.parse(new TextDecoder().decode(await readEntry(src, entry)));
  if (m.app !== 'document-organizer' || !Array.isArray(m.docs)) throw new Error('not_backup');
  const here = await localPaths();
  const mime = new Map(m.docs.flatMap((d) => d.files.map((f) => [f.path, f.mime] as const)));
  const all = Object.entries(m.paths);
  for (let i = 0; i < all.length; i++) {
    const [path, name] = all[i];
    progress(i, all.length);
    const e = zip.get(name);
    if (!/^[\w.-]+$/.test(path) || path.includes('..') || !e || here.has(path)) continue;
    await idbPut('files', path, new Blob([(await readEntry(src, e)) as BlobPart], { type: mime.get(path) ?? 'image/jpeg' }));
  }
  const incoming = new Map(m.docs.map((d) => [d.id, d]));
  const stale = getState().docs.flatMap((d) => {
    const next = incoming.get(d.id);
    return next ? d.files.filter((f) => !next.files.some((n) => n.id === f.id)) : [];
  });
  saveDocs(m.docs);
  stale.forEach(deleteFile);
  return m.docs.length;
}

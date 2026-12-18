import { File, FileMode, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { deleteFile, openPicker, stage, stored } from './files';
import { toIso } from './format';
import { pauseLock } from './lock';
import { getState, saveDocs } from './store';
import { FOLDERS, type Doc } from './types';
import { readEntry, readZip, ZipWriter, type Source } from './zip';

type Manifest = { app: 'document-organizer'; version: 1; docs: Doc[]; paths: Record<string, string> };

const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 80) || 'Без названия';

/** Собирает ZIP: внутри обычные папки «Сертификаты / Название / файл», их можно открыть на компьютере */
export async function makeBackup(progress: (done: number, total: number) => void) {
  const { docs } = getState();
  const out = new File(Paths.cache, `Documents ${toIso(new Date())}.zip`);
  if (out.exists) out.delete();
  out.create();
  const h = out.open(FileMode.ReadWrite);
  try {
    const zip = new ZipWriter({ write: (b) => h.writeBytes(b) });
    const paths: Manifest['paths'] = {};
    const used = new Set<string>();
    const total = docs.reduce((n, d) => n + d.files.length, 0);
    let done = 0;
    for (const d of docs) {
      const folder = FOLDERS.find((f) => f.id === d.folder)?.name ?? 'Другое';
      for (const f of d.files) {
        progress(done++, total);
        const src = stored(f.path);
        if (!src.exists) continue;
        let name = `${folder}/${clean(d.title)}/${clean(f.name)}`;
        if (used.has(name.toLowerCase())) name = `${folder}/${clean(d.title)}/${f.id} ${clean(f.name)}`;
        used.add(name.toLowerCase());
        await zip.add(name, await src.bytes());
        paths[f.path] = name;
        const thumb = f.thumb ? stored(f.thumb) : null;
        if (thumb?.exists) {
          paths[f.thumb!] = `.thumbs/${f.thumb}`;
          await zip.add(`.thumbs/${f.thumb}`, await thumb.bytes());
        }
      }
    }
    const manifest: Manifest = { app: 'document-organizer', version: 1, docs, paths };
    await zip.add('archive.json', new TextEncoder().encode(JSON.stringify(manifest)));
    await zip.end();
  } finally {
    h.close();
  }
  await pauseLock(() => shareAsync(out.uri, { mimeType: 'application/zip', dialogTitle: 'Сохранить копию' }));
}

/** Возвращает число восстановленных карточек или null, если файл не выбрали */
export async function restoreBackup(progress: (done: number, total: number) => void) {
  const [picked] = await openPicker('*/*', false);
  if (!picked) return null;
  const file = await stage(picked.uri, picked.name);
  const h = file.open(FileMode.ReadOnly);
  const written: string[] = [];
  try {
    const src: Source = {
      size: h.size ?? file.size,
      read: async (offset, length) => {
        h.offset = offset;
        const out = new Uint8Array(length);
        for (let at = 0; at < length; ) {
          const part = await h.readBytes(length - at);
          if (!part.length) throw new Error('not_zip');
          out.set(part, at);
          at += part.length;
        }
        return out;
      },
    };
    const zip = await readZip(src);
    const entry = zip.get('archive.json');
    if (!entry) throw new Error('not_backup');
    const m: Manifest = JSON.parse(new TextDecoder().decode(await readEntry(src, entry)));
    if (m.app !== 'document-organizer' || !Array.isArray(m.docs)) throw new Error('not_backup');

    const all = Object.entries(m.paths);
    for (let i = 0; i < all.length; i++) {
      const [path, name] = all[i];
      progress(i, all.length);
      const e = zip.get(name);
      const to = stored(path);
      if (!/^[\w.-]+$/.test(path) || path.includes('..') || !e || to.exists) continue;
      written.push(path);
      await to.write(await readEntry(src, e));
    }
    // Если у карточки были другие файлы, чем в копии, старые больше не нужны
    const incoming = new Map(m.docs.map((d) => [d.id, d]));
    const stale = getState().docs.flatMap((d) => {
      const next = incoming.get(d.id);
      return next ? d.files.filter((f) => !next.files.some((n) => n.id === f.id)) : [];
    });
    saveDocs(m.docs);
    stale.forEach(deleteFile);
    return m.docs.length;
  } catch (e) {
    written.forEach((p) => { try { stored(p).delete(); } catch { /* уже нет */ } });
    throw e;
  } finally {
    h.close();
    try { file.delete(); } catch { /* временный файл */ }
  }
}

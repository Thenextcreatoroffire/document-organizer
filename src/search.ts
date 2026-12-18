import { daysLeft, fold } from './format';
import { FOLDERS, type Doc, type Settings } from './types';

const cache = new WeakMap<Doc, string>();

function haystack(d: Doc) {
  let s = cache.get(d);
  if (s === undefined) {
    s = fold(
      [
        d.title, FOLDERS.find((f) => f.id === d.folder)?.name, ...d.tags, d.subject, d.result, d.year, d.note, d.summary,
        ...d.files.flatMap((f) => [f.name, f.text]),
      ].filter(Boolean).join(' ')
    );
    cache.set(d, s);
  }
  return s;
}

export function searchDocs(docs: Doc[], query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return words.length ? docs.filter((d) => words.every((w) => haystack(d).includes(w))) : docs;
}

/** Кусочек текста из файла вокруг найденного слова */
export function snippet(d: Doc, query: string): { before: string; hit: string; after: string } | null {
  const word = fold(query).split(/\s+/).filter(Boolean)[0];
  if (!word) return null;
  for (const f of d.files) {
    const i = f.text ? fold(f.text).indexOf(word) : -1;
    if (i >= 0) {
      const flat = (s: string) => s.replace(/\s+/g, ' ');
      return {
        before: (i > 24 ? '…' : '') + flat(f.text!.slice(Math.max(0, i - 24), i)),
        hit: f.text!.slice(i, i + word.length),
        after: flat(f.text!.slice(i + word.length, i + 80)),
      };
    }
  }
  return null;
}

export function sortDocs(docs: Doc[], by: Settings['sort']) {
  const list = [...docs];
  if (by === 'name') return list.sort((a, b) => fold(a.title).localeCompare(fold(b.title)));
  if (by === 'expires') return list.sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  return list.sort((a, b) => b.created - a.created);
}

export function groupDeadlines(docs: Doc[]) {
  const dated = docs.filter((d) => daysLeft(d.expires) !== null).sort((a, b) => a.expires.localeCompare(b.expires));
  const pick = (test: (n: number) => boolean) => dated.filter((d) => test(daysLeft(d.expires)!));
  return [
    { title: 'Просрочено', data: pick((n) => n < 0).reverse() },
    { title: 'Ближайшие 30 дней', data: pick((n) => n >= 0 && n <= 30) },
    { title: 'Позже', data: pick((n) => n > 30) },
  ].filter((s) => s.data.length);
}

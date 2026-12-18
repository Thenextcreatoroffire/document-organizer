/**
 * Превращает текст в числа для нейросети. Этот же файл используется при обучении
 * (ml/train.mjs), поэтому на телефоне модель видит ровно то, чему училась.
 */
export const BUCKETS = 32768; // должно быть степенью двойки
const MAX_CHARS = 3000;

export function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е').replace(/[éèêë]/g, 'e').replace(/[ôö]/g, 'o').replace(/[àâä]/g, 'a').replace(/[ùûü]/g, 'u').replace(/ç/g, 'c').replace(/[îï]/g, 'i')
    .replace(/\d/g, '0')
    .replace(/[^\p{L}0]+/gu, ' ')
    .trim();
}

function hash(s: string, from: number, to: number, seed: number) {
  let h = seed;
  for (let i = from; i < to; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return h & (BUCKETS - 1);
}

function add(out: number[], text: string, base: number) {
  let prev = '';
  for (const word of normalize(text.slice(0, MAX_CHARS)).split(' ')) {
    if (!word) continue;
    const w = `<${word.slice(0, 24)}>`;
    out.push(hash(w, 0, w.length, base));
    // Кусочки слов: так модель узнаёт слово в любом падеже и с опечатками распознавания
    for (let n = 4; n <= 5; n++) for (let i = 0; i + n <= w.length; i++) if (n < w.length) out.push(hash(w, i, i + n, base + 7));
    if (prev) {
      const pair = `${prev} ${w}`;
      out.push(hash(pair, 0, pair.length, base + 13));
    }
    prev = w;
  }
}

/** Признаки документа: название файла считается отдельно от содержимого */
export function docFeatures(fileName: string, text: string) {
  const out: number[] = [];
  const name = fileName.replace(/\.[^.]+$/, '');
  for (let i = 0; i < 2; i++) add(out, name, 40503);
  add(out, text, 2166136261 | 0);
  return out;
}

/** Признаки одной строки или кусочка вокруг даты */
export function lineFeatures(text: string, kind: 'line' | 'date') {
  const out: number[] = [];
  add(out, text, kind === 'line' ? 97531 : 24681357);
  const size = `len${Math.min(12, normalize(text).split(' ').length)}`;
  out.push(hash(size, 0, size.length, kind === 'line' ? 555 : 777));
  return out;
}

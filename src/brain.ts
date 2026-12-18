import { BUCKETS, docFeatures, lineFeatures } from './features.ts';

/** Маленькая нейросеть: таблица векторов слов и четыре «головы» над ней */
export type Weights = {
  dim: number;
  scale: number;
  table: Int8Array;
  heads: Record<'folder' | 'subject' | 'title' | 'date', { classes: string[]; w: number[]; b: number[] }>;
};

/** Складывает векторы всех признаков в один */
export function embed(m: Weights, features: number[]) {
  const v = new Float32Array(m.dim);
  for (const f of features) {
    const at = (f & (BUCKETS - 1)) * m.dim;
    for (let i = 0; i < m.dim; i++) v[i] += m.table[at + i];
  }
  const k = m.scale / Math.sqrt(features.length || 1);
  for (let i = 0; i < m.dim; i++) v[i] *= k;
  return v;
}

export type Guess = { name: string; p: number };

export function classify(m: Weights, head: keyof Weights['heads'], v: Float32Array): Guess[] {
  const { classes, w, b } = m.heads[head];
  const z = classes.map((_, c) => {
    let s = b[c];
    for (let i = 0; i < m.dim; i++) s += w[c * m.dim + i] * v[i];
    return s;
  });
  const top = Math.max(...z);
  const e = z.map((x) => Math.exp(x - top));
  const sum = e.reduce((a, x) => a + x, 0);
  return classes.map((name, i) => ({ name, p: e[i] / sum })).sort((a, x) => x.p - a.p);
}

export const readDoc = (m: Weights, fileName: string, text: string) => embed(m, docFeatures(fileName, text));
export const titleScore = (m: Weights, line: string) => classify(m, 'title', embed(m, lineFeatures(line, 'line'))).find((g) => g.name === 'title')!.p;
/** Роль даты по словам вокруг неё. На месте самой даты стоит слово-заглушка. */
export const dateRole = (m: Weights, before: string, after: string) => classify(m, 'date', embed(m, lineFeatures(`${before} датаздесь ${after}`, 'date')))[0];

/** Насколько похожи два документа, от -1 до 1 */
export function similarity(a: Float32Array, b: Float32Array) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** Строка, которая лучше всего подходит на роль названия. Обычно она ближе к началу. */
export function pickTitle(m: Weights, text: string): { line: string; p: number } {
  let best = { line: '', p: 0 };
  text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 3 && l.length < 160).slice(0, 25).forEach((line, i) => {
    const p = titleScore(m, line) * Math.max(0.4, 1 - i * 0.05);
    if (p > best.p) best = { line, p };
  });
  return best;
}

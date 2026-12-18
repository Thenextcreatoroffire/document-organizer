import { toIso } from './format';

const MONTHS = [
  'январ|қаңтар|january|jan|janvier', 'феврал|ақпан|february|feb|février|fevrier', 'март|наурыз|march|mar|mars', 'апрел|сәуір|april|apr|avril',
  'ма[йя]|мамыр|may|mai', 'июн|маусым|june|jun|juin', 'июл|шілде|july|jul|juillet', 'август|тамыз|august|aug|août|aout',
  'сентябр|қыркүйек|september|sept|sep|septembre', 'октябр|қазан|october|oct|octobre', 'ноябр|қараша|november|nov|novembre', 'декабр|желтоқсан|december|dec|décembre|decembre',
];
const M = MONTHS.join('|');
const Y = '((?:19|20)\\d\\d)';
const NUMERIC = `(?<!\\d)(\\d{1,2})[./-](\\d{1,2})[./-]${Y}(?!\\d)`;
const ISO = `(?<!\\d)${Y}-(\\d\\d)-(\\d\\d)(?!\\d)`;
const DMY = `(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(${M})\\p{L}*\\.?,?\\s+${Y}`;
const MDY = `(?<!\\p{L})(${M})\\p{L}*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+${Y}`;
const YDM = `${Y}\\s*(?:ж\\.?|жыл\\p{L}*)\\s+(\\d{1,2})\\s+(${M})\\p{L}*`;
const ALL = new RegExp([NUMERIC, ISO, DMY, MDY, YDM].join('|'), 'giu');

const month = (s: string) => MONTHS.findIndex((m) => new RegExp(`^(?:${m})$`, 'iu').test(s)) + 1;

/** Находит в тексте все даты вместе со словами вокруг них */
export function findDates(text: string) {
  const out: { iso: string; before: string; after: string }[] = [];
  for (const m of text.matchAll(ALL)) {
    const g = m.slice(1);
    const [d, mo, y] = g[0] ? [+g[0], +g[1], +g[2]] : g[3] ? [+g[5], +g[4], +g[3]] : g[6] ? [+g[6], month(g[7]), +g[8]] : g[9] ? [+g[10], month(g[9]), +g[11]] : [+g[13], month(g[14]), +g[12]];
    const date = new Date(y, mo - 1, d);
    if (date.getMonth() !== mo - 1 || date.getDate() !== d) continue;
    const at = m.index!;
    const end = at + m[0].length;
    // Роль даты подсказывают слова в той же строке, а если их нет — строка выше
    const line = text.lastIndexOf('\n', at - 1) + 1;
    let before = text.slice(Math.max(line, at - 45), at);
    if ((before.match(/\p{L}/gu)?.length ?? 0) < 3 && line > 0) before = `${text.slice(Math.max(text.lastIndexOf('\n', line - 2) + 1, line - 45), line)}${before}`;
    const stop = text.indexOf('\n', end);
    out.push({ iso: toIso(date), before, after: text.slice(end, Math.min(stop < 0 ? text.length : stop, end + 25)) });
    if (out.length === 20) break;
  }
  return out;
}

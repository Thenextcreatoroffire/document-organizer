import { classify, dateRole, pickTitle, readDoc, similarity, type Weights } from './brain.ts';
import * as data from './brain.data';
import { findDates } from './dates';
import { nameOf } from './format';
import { check, guess, type Suggestion } from './guess';
import type { LlmAnswer } from './llm';
import { FOLDERS, type Doc, type FolderId } from './types';

/** Названия предметов, как их видит человек */
const SUBJECT: Record<string, string> = {
  french: 'Французский язык', english: 'Английский язык', kazakh: 'Казахский язык', russian: 'Русский язык', math: 'Математика', physics: 'Физика',
  chem: 'Химия', bio: 'Биология', history: 'История', geo: 'География', it: 'Информатика', lit: 'Литература', sport: 'Спорт', debate: 'Дебаты',
  mun: 'MUN', eco: 'Экология', robot: 'Робототехника', music: 'Музыка', art: 'Искусство', econ: 'Экономика', law: 'Право',
};
/** Как этот же предмет могут называть твои теги */
const TAGS: Record<string, string[]> = { french: ['French'], english: ['English'], mun: ['MUN'], math: ['Math'], it: ['IT'] };

const SURE = 0.5; // ниже этого порога модель честно говорит, что не уверена

let model: Weights | null = null;
function load(): Weights {
  if (!model) {
    const s = atob(data.table);
    const table = new Int8Array(s.length);
    for (let i = 0; i < s.length; i++) table[i] = (s.charCodeAt(i) << 24) >> 24;
    model = { dim: data.dim, scale: data.scale, table, heads: data.heads };
  }
  return model;
}

const vectors = new WeakMap<Doc, Float32Array>();
function vectorOf(m: Weights, d: Doc) {
  let v = vectors.get(d);
  if (!v) vectors.set(d, (v = readDoc(m, d.files[0]?.name ?? d.title, d.files.map((f) => f.text ?? '').join('\n'))));
  return v;
}

/**
 * Решение о папке: мнение нейросети плюс похожие документы, которые уже лежат в архиве.
 * Поэтому если человек переложил документ в другую папку, следующий похожий попадёт туда же.
 */
export function chooseFolder(fileName: string, text: string, docs: Doc[]) {
  const m = load();
  const v = readDoc(m, fileName, text);
  const votes = new Map<FolderId, number>(classify(m, 'folder', v).map((g) => [g.name as FolderId, g.p]));
  const near = docs
    .filter((d) => d.files.some((f) => (f.text ?? '').length > 20))
    .map((d) => ({ d, s: similarity(v, vectorOf(m, d)) }))
    .filter((x) => x.s > 0.85)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3);
  for (const { d, s } of near) votes.set(d.folder, (votes.get(d.folder) ?? 0) + ((s - 0.85) / 0.15) * 1.5);
  const total = [...votes.values()].reduce((a, b) => a + b, 0);
  const [folder, p] = [...votes].sort((a, b) => b[1] - a[1])[0];
  const share = new Map([...votes].map(([k, x]) => [k, x / total]));
  return { folder, p: p / total, v, near: near.map((x) => x.d), votes: share };
}

/** «в областной олимпиаде» → «областная олимпиада» */
const nominative = (s: string) => s
  .replace(/^(?:за победу |за участие |призер |призёр |занявш\p{L}+ .*? место )?(?:в|на) (?=\p{L}+(?:ой|ом|ем|ых|их) )/iu, '')
  .replace(/(\p{L}+)(?:ой|ей) (олимпиад|конференци|школ)(?:е|и)(?!\p{L})/giu, (_, a, n) => `${a}ая ${n}${/конференци/i.test(n) ? 'я' : 'а'}`)
  .replace(/(\p{L}+)(?:ом|ем) (конкурс|турнир|чемпионат|фестивал|хакатон)е(?!\p{L})/giu, (_, a, n) => `${a}${/(к|г|х)$/i.test(a) ? 'ий' : 'ой'} ${n}${/фестивал/i.test(n) ? 'ь' : ''}`.replace(/(республиканск|городск|международн|районн|областн|школьн|всероссийск)(ий|ой)/i, (_m, r) => r + (/(городск|областн)/i.test(r) ? 'ой' : /к$/i.test(r) ? 'ий' : 'ый')))
  .replace(/(\p{L}+)ых соревнованиях/giu, '$1ые соревнования');

const tidy = (raw: string) => {
  const s = nominative(raw);
  const t = s.replace(/^[\s"«»*•|:.,–-]+|[\s"«|:.,–-]+$/g, '');
  const calm = t === t.toUpperCase() && t.length > 6 ? t.toLowerCase() : t;
  return calm.charAt(0).toUpperCase() + calm.slice(1);
};

export type Local = { data: Suggestion; sure: boolean; votes: Map<FolderId, number> };

/** Полный разбор документа на телефоне, без интернета */
export function readLocally(fileName: string, text: string, docs: Doc[]): Local {
  const m = load();
  const { folder, p, v, near, votes } = chooseFolder(fileName, text, docs);
  const sure = p >= SURE;
  const base = guess(fileName, text); // результат и год надёжнее искать по точным правилам
  const achievement = sure && folder === 'certs';

  let issued = '';
  let expires = '';
  const dates = findDates(text);
  for (const d of dates) {
    const role = dateRole(m, d.before, d.after);
    if (role.p < 0.6) continue;
    if (role.name === 'expires' && !expires) expires = d.iso;
    // У конспектов и чеков дата в тексте ничего не говорит о выдаче документа
    if (role.name === 'issued' && !issued && folder !== 'other') issued = d.iso;
  }

  // На дипломе дата часто стоит одна, без слов рядом
  if (achievement && !issued) issued = dates.find((d) => d.iso !== expires && (`${d.before}${d.after}`.match(/\p{L}/gu)?.length ?? 0) < 12 && dateRole(m, d.before, d.after).name !== 'expires')?.iso ?? '';

  const subject = classify(m, 'subject', v)[0];
  const known = subject.name && subject.p >= 0.5 ? subject.name : '';
  const title = pickTitle(m, text);
  const used = new Map(docs.flatMap((d) => d.tags).map((t) => [t.toLowerCase(), t]));
  const tags = new Set<string>();
  if (known) for (const t of [SUBJECT[known], ...(TAGS[known] ?? [])]) if (used.has(t.toLowerCase())) tags.add(used.get(t.toLowerCase())!);
  if (known === 'french' || known === 'mun') tags.add(TAGS[known][0]);
  if (sure && folder === 'apps' && /стипенди|шәкіртақы|scholarship|грант|\bgrant\b|bourse/i.test(`${fileName} ${text}`)) tags.add('Scholarships');
  // Тег, который стоит у всех похожих документов, скорее всего подойдёт и этому
  if (near.length) near[0].tags.filter((t) => near.every((d) => d.tags.includes(t))).forEach((t) => tags.add(t));

  return {
    sure,
    votes,
    data: check({
      title: !nameOf(fileName) && title.p >= 0.6 ? tidy(title.line) : '',
      folder: sure ? folder : null,
      tags: [...tags],
      achievement,
      subject: known ? SUBJECT[known] : '',
      result: findResult(text) || base.result,
      year: (issued || '').slice(0, 4) || base.year || (/(?<!\d)20[0-4]\d(?!\d)/.exec(text)?.[0] ?? ''),
      issued,
      expires,
    }),
  };
}

export const isPersonal = (fileName: string, text: string) => {
  const r = chooseFolder(fileName, text, []);
  return r.folder === 'personal' && r.p > 0.35;
};

/** Результат: место, степень или звание */
export function findResult(text: string): string {
  const t = text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
    // Распознавание часто путает римские цифры с буквами: «П степени», «Il место»
    .replace(/(?<![\p{L}\d])([|!lі1i]{1,3}|[пиh]|[шт]|н)(?=[\s-]*(?:степени|дәрежел))/gu, (x) => (/[шт]/.test(x) ? 'iii' : /[пинh]/.test(x) ? 'ii' : 'i'.repeat(x.length)))
    .replace(/(?<![\p{L}\d])([|!lіi]{1,3}|п|ш)(?=[\s-]*(?:место|орын)(?!\p{L}))/gu, (x) => (x === 'ш' ? 'iii' : x === 'п' ? 'ii' : 'i'.repeat(x.length)));
  const n: Record<string, string> = { i: 'I', ii: 'II', iii: 'III', і: 'I', іі: 'II', ііі: 'III', '1': 'I', '2': 'II', '3': 'III' };
  const degree = /(?<![\p{L}\d])(iii|ii|i|ііі|іі|і|[123])[\s-]*(?:ой|й|я)?\s*(степени|дәрежел)/u.exec(t);
  if (degree) return /лауреат/.test(t) ? `Лауреат ${n[degree[1]]} степени` : `Диплом ${n[degree[1]]} степени`;
  const place = /(?<![\p{L}\d])(iii|ii|i|ііі|іі|і|[123])[\s-]*(?:е|ое|ші|st|nd|rd)?\s*(место|орын|place)(?!\p{L})/u.exec(t);
  if (place) return `${n[place[1]].length} место`;
  const word = /(?<!\p{L})(first|second|third) place/u.exec(t);
  if (word) return `${{ first: 1, second: 2, third: 3 }[word[1]]} место`;
  if (/гран.?при|grand prix|бас жүлде/u.test(t)) return 'Гран-при';
  if (/best delegate/.test(t)) return 'Best Delegate';
  if (/бронзов\p{L}* призер|bronze medal/u.test(t)) return 'Бронзовый призёр';
  if (/серебрян\p{L}* призер|silver medal/u.test(t)) return 'Серебряный призёр';
  if (/золот\p{L}* медал|gold medal/u.test(t)) return 'Золотая медаль';
  if (/(?<!\p{L})(победител|жеңімпаз|winner)/u.test(t)) return 'Победитель';
  if (/(?<!\p{L})(призер|жүлдегер|finalist)/u.test(t)) return 'Призёр';
  if (/лауреат/.test(t)) return 'Лауреат';
  if (/благодарственн|благодарность|алғыс/u.test(t)) return 'Благодарность';
  if (/участник|принял\p{L}* участие|қатысушы|қатысқан|participa/u.test(t)) return 'Участник';
  return '';
}

/**
 * Соединяет быструю сеть и языковую модель. Папку решают обе вместе,
 * а даты от модели принимаются, только если они правда написаны в тексте.
 */
export function mergeWithModel(local: Local, llm: LlmAnswer, text: string, docs: Doc[]): Local {
  const votes = new Map(local.votes);
  if (FOLDERS.some((f) => f.id === llm.folder)) votes.set(llm.folder as FolderId, (votes.get(llm.folder as FolderId) ?? 0) + 0.35);
  const total = [...votes.values()].reduce((a, b) => a + b, 0) || 1;
  let [folder, top] = [...votes].sort((a, b) => b[1] - a[1])[0];
  let sure = top / total >= SURE;
  // Быстрая сеть сомневается: решает языковая модель, если её ответ не совсем невероятен
  const said = llm.folder as FolderId;
  if (!local.sure && FOLDERS.some((f) => f.id === said) && (local.votes.get(said) ?? 0) >= 0.03) [folder, sure] = [said, true];
  const written = new Set(findDates(text).map((d) => d.iso));
  const real = (d: string) => (written.has(d) ? d : '');
  const achievement = sure && folder === 'certs';
  const used = new Map(docs.flatMap((d) => d.tags).map((t) => [t.toLowerCase(), t]));
  const tags = [...new Set([...local.data.tags, ...llm.tags.map((t) => used.get(t.toLowerCase()) ?? t)])].slice(0, 3);
  return {
    sure,
    votes: new Map([...votes].map(([k, x]) => [k, x / total])),
    data: check({
      title: tidy(llm.title) || local.data.title,
      folder: sure ? folder : null,
      tags,
      achievement,
      subject: local.data.subject || llm.subject,
      result: local.data.result || (achievement ? llm.result : ''),
      year: local.data.year || real(llm.issued).slice(0, 4),
      issued: local.data.issued || real(llm.issued),
      expires: local.data.expires || real(llm.expires),
      summary: llm.summary,
    }),
  };
}

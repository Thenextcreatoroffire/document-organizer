import { fold, fromIso, toIso } from './format';
import type { FolderId } from './types';

/** Что удалось понять о документе. Пустая строка или null — не определено. */
export type Suggestion = {
  title: string;
  folder: FolderId | null;
  tags: string[];
  achievement: boolean;
  subject: string;
  result: string;
  year: string;
  issued: string;
  expires: string;
  /** Краткое содержание от языковой модели */
  summary?: string;
};

/** Слова-подсказки на русском, казахском, английском и французском. Число — насколько слово важно. */
const WORDS: Record<Exclude<FolderId, 'other'>, [RegExp, number][]> = {
  personal: [
    [/удостоверени[ея] личности|жеке куәлі|паспорт|passport|identity card|carte d.identite/, 6],
    [/свидетельств\S* о рождении|туу туралы|birth certificate/, 6],
    [/адресн\S* справк|медицинск|медсправк|полис|вид на жительство|\bснилс\b/, 4],
    [/\bиин\b|\bжсн\b/, 1],
  ],
  certs: [
    [/диплом|diploma|diplome/, 4],
    [/сертификат|certificate|certificat|грамот|мақтау қағаз|алғыс/, 4],
    [/награжда|марапатта|is awarded|is presented|призер|лауреат|победител/, 4],
    [/олимпиад|olympiad|olympiade|конкурс|турнир|хакатон|hackathon/, 2],
  ],
  apps: [
    [/заявк|заявлени|өтініш|application form|application for/, 4],
    [/мотивационн|motivation letter|cover letter|personal statement|lettre de motivation/, 5],
    [/рекомендательн|recommendation letter|letter of recommendation/, 5],
    [/стипенди|шәкіртақы|scholarship|\bгрант|\bgrant\b|анкет|bourse/, 3],
  ],
  education: [
    [/аттестат|табел|транскрипт|transcript|зачетн/, 5],
    [/справк\S* с места учебы|оценк|бағалау|домашн\S* задани|үй тапсырмасы/, 4],
    [/конспект|учебник|оқулық|упражнени|\bурок|\bсабақ|лекци|контрольн|экзамен|емтихан|\bент\b|\bұбт\b|\bielts\b|\bсоч\b|\bсор\b/, 3],
    [/русский язык|қазақ тілі|алгебр|геометр|физик|химия|биологи|история|тарих|информатик|математик|english|grammar|литератур/, 2],
    [/\bкласс\b|сынып|четверт|тоқсан|\bтест/, 1],
  ],
  projects: [
    [/\bпроект|\bжоба|\bproject\b|projet/, 3],
    [/исследовани|зерттеу|research|гипотез|аннотаци|abstract|презентаци|presentation|\bпитч|pitch/, 3],
  ],
};

const RU_MONTHS = ['январ', 'феврал', 'март', 'апрел', 'ма[йя]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
const DATE = `(\\d{1,2})[.\\/](\\d{1,2})[.\\/]((?:19|20)\\d\\d)|(\\d{1,2})\\s+(${RU_MONTHS.join('|')})[а-я]*\\s+((?:19|20)\\d\\d)|((?:19|20)\\d\\d)-(\\d\\d)-(\\d\\d)`;

/** JavaScript не считает русские буквы частью слова, поэтому границы слов проверяем сами */
const ru = (re: RegExp) => new RegExp(re.source.replace(/\\b/g, '(?:(?<![\\p{L}\\d])(?=[\\p{L}\\d])|(?<=[\\p{L}\\d])(?![\\p{L}\\d]))').replace(/\\S/g, '\\p{L}'), 'u');

function readDate(m: RegExpExecArray | null, from = 1): string {
  if (!m) return '';
  const g = m.slice(from);
  let y = 0, mo = 0, d = 0;
  if (g[0]) [d, mo, y] = [+g[0], +g[1], +g[2]];
  else if (g[3]) [d, mo, y] = [+g[3], RU_MONTHS.findIndex((x) => new RegExp(`^${x}`).test(g[4])) + 1, +g[5]];
  else if (g[6]) [y, mo, d] = [+g[6], +g[7], +g[8]];
  const date = new Date(y, mo - 1, d);
  return date.getMonth() === mo - 1 && date.getDate() === d ? toIso(date) : '';
}

const ROMAN: Record<string, string> = { i: '1', ii: '2', iii: '3' };

const plain = (t: string) => fold(t).replace(/[éèêë]/g, 'e').replace(/[ôö]/g, 'o').replace(/[àâ]/g, 'a');

/** Быстрый разбор прямо на телефоне: без интернета и без ключа */
export function guess(fileName: string, text: string): Suggestion {
  const name = plain(fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  const body = plain(text.slice(0, 12000)).replace(/\s+/g, ' ');
  const head = body.slice(0, 1200);

  let folder: FolderId | null = null;
  let best = 0;
  for (const [id, words] of Object.entries(WORDS) as [FolderId, [RegExp, number][]][]) {
    let score = 0;
    for (const [re, w] of words) {
      const r = ru(re);
      if (r.test(name)) score += w * 2;
      if (r.test(head)) score += w;
      else if (r.test(body)) score += w / 3;
    }
    if (score > best) [best, folder] = [score, id];
  }
  if (best < 2) folder = null;

  const all = `${name} ${body}`;
  const achievement = folder === 'certs';
  let result = '';
  if (achievement) {
    const place = /(?<![\p{L}\d])(iii|ii|i|[123])[\s-]*(?:е|ое|ші|шi|st|nd|rd)?\s*(место|орын|степени|дәрежел|place|degree)/u.exec(all);
    if (place) {
      const n = ROMAN[place[1]] ?? place[1];
      result = /степени|дәрежел|degree/.test(place[2]) ? `Диплом ${'I'.repeat(+n)} степени` : `${n} место`;
    } else if (ru(/гран.?при|grand prix/).test(all)) result = 'Гран-при';
    else if (ru(/победител/).test(all)) result = 'Победитель';
    else if (ru(/призер/).test(all)) result = 'Призёр';
  }

  const until = new RegExp(`(?:действ\\p{L}* до|срок действия[^\\d]{0,20}|valid until|expir\\p{L}*[^\\d]{0,12}|дедлайн[^\\d]{0,12}|deadline[^\\d]{0,12}|прием\\p{L}* (?:заявок|документов) до)\\s*:?\\s*(?:${DATE})`, 'u').exec(all);
  const expires = readDate(until);
  const first = readDate(new RegExp(DATE, 'u').exec(all));
  const issued = folder && folder !== 'education' && first !== expires ? first : '';
  const year = achievement ? issued.slice(0, 4) || /(?<!\d)20[0-4]\d(?!\d)/.exec(all)?.[0] || '' : '';

  return check({ title: '', folder, tags: ru(/\bmun\b|model united nations/).test(all) ? ['MUN'] : [], achievement, subject: '', result, year, issued, expires });
}

/** Похоже на удостоверение или паспорт: такое в интернет не отправляем */
export const looksPersonal = (fileName: string, text: string) => guess(fileName, text).folder === 'personal';

/** Убирает невозможные значения, откуда бы они ни пришли */
export function check(x: Suggestion): Suggestion {
  const date = (v: string) => {
    const d = fromIso(v);
    return d && toIso(d) === v && d.getFullYear() >= 1950 && d.getFullYear() <= 2080 ? v : '';
  };
  const line = (v: string, n: number) => v.replace(/\s+/g, ' ').trim().slice(0, n);
  const issued = date(x.issued);
  let expires = date(x.expires);
  if (issued && expires && expires < issued) expires = '';
  return {
    title: line(x.title, 200),
    folder: x.folder,
    tags: [...new Set(x.tags.map((t) => line(t.replace(/,/g, ' '), 30)).filter(Boolean))].slice(0, 4),
    achievement: x.achievement,
    subject: x.achievement ? line(x.subject, 80) : '',
    result: x.achievement ? line(x.result, 80) : '',
    year: x.achievement && /^(19|20)\d\d$/.test(x.year) ? x.year : '',
    issued,
    expires,
    summary: line(x.summary ?? '', 400),
  };
}

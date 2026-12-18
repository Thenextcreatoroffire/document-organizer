import type { Doc, FileRef } from './types';

export function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a > 1 && a < 5 && (b < 12 || b > 14)) return few;
  return many;
}

export const days = (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;

export function toIso(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromIso(s: string): Date | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

export const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

/** Дата через несколько месяцев, для быстрых кнопок в календаре */
export function addMonths(iso: string, n: number) {
  const d = fromIso(iso) ?? new Date();
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return toIso(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}

const MONTHS = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];

export function showDate(s: string) {
  const d = fromIso(s);
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '';
}

/** Сколько дней осталось до даты. Отрицательное число — дата прошла. */
export function daysLeft(s: string): number | null {
  const d = fromIso(s);
  if (!d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function leftText(n: number) {
  if (n === 0) return 'Сегодня';
  if (n === 1) return 'Завтра';
  return n < 0 ? `${days(-n)} назад` : `Через ${days(n)}`;
}

export function showSize(n: number) {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1).replace('.', ',')} МБ`;
  return `${Math.max(1, Math.round(n / 1024))} КБ`;
}

export const fold = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

export const isImage = (f: { mime: string }) => f.mime.startsWith('image/');
export const isPdf = (f: { mime: string }) => f.mime === 'application/pdf';
export const isText = (f: { mime: string }) => f.mime.startsWith('text/');
export const isOffice = (f: { mime: string }) => f.mime.includes('openxmlformats');
/** Форматы, которые приложение показывает само. Остальные открывает другая программа. */
export const canView = (f: { mime: string }) => isImage(f) || isPdf(f) || isText(f);

export function badge(f?: FileRef) {
  if (!f) return '';
  const ext = f.name.includes('.') ? f.name.split('.').pop()! : '';
  return (ext || 'файл').slice(0, 4).toUpperCase();
}

const MIMES: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
};

export function guessMime(name: string, given?: string | null) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return MIMES[ext] || given || 'application/octet-stream';
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Имена вроде IMG_2034 или scan1 ничего не говорят о документе */
export const nameOf = (file: string) =>
  /^((img|image|dsc|pxl|photo|фото|screenshot|whatsapp|scan|скан|camscanner|document|документ|file|doc|new|новый)[\s_\-().\d]*(\D{0,3})?|[0-9a-f\-_ ]{6,}|.{1,2})(\.[^.]+)?$|^whatsapp|^screenshot/i.test(file)
    ? '' : file.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim();

/** Одна строка о достижении: для заявок и резюме */
export function achievementLine(d: Doc) {
  return [d.title, d.subject, d.result, d.year].filter(Boolean).join(', ');
}

/** Тип файла в облаке по его имени внутри приложения */
export function mimeOfPath(doc: Doc, path: string) {
  const f = doc.files.find((x) => x.path === path);
  return f ? f.mime || 'application/octet-stream' : 'image/jpeg';
}

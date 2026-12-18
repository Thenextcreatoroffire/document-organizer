import { readBase64 } from './files';
import type { FileRef, Picked } from './types';

type AnyFile = FileRef | Picked;

/**
 * Очередь заданий для невидимой страницы (assets/engine.html),
 * которая читает PDF и распознаёт текст. Сама страница живёт в EngineHost.
 */
export type Op = 'pdf' | 'ocr' | 'view' | 'prep' | 'office';
export type EngineError = { code: 'password' | 'network' | 'failed' | 'too_big' };
export type Result = { text?: string; thumb?: string; pages?: number; images?: string[] };
type Job = { id: number; op: Op; file: AnyFile; ok: (r: Result) => void; no: (e: EngineError) => void; progress?: (p: number) => void };

const MAX = 40 * 1048576;
const CHUNK = 786432; // делится на 4, поэтому каждый кусок base64 читается отдельно

let seq = 1;
const queue: Job[] = [];
let active: Job | null = null;
let send: ((js: string) => void) | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let wake = () => {};

export const onNeedEngine = (f: () => void) => { wake = f; };

export function run(op: Exclude<Op, 'view'>, file: AnyFile, progress?: (p: number) => void) {
  return new Promise<Result>((ok, no) => {
    if (file.size > MAX) return no({ code: 'too_big' });
    queue.push({ id: seq++, op, file, ok, no, progress });
    wake();
    next();
  });
}

/** Передаёт файл странице по частям, чтобы не перегружать память */
export async function feed(inject: (js: string) => void, id: number, op: Op, file: AnyFile) {
  const data = await readBase64(file);
  const post = (m: object) => inject(`window.rx(${JSON.stringify(m)});true;`);
  for (let i = 0; i < data.length; i += CHUNK) post({ op: 'chunk', id, data: data.slice(i, i + CHUNK) });
  post({ op, id, mime: file.mime });
}

function finish(call: (j: Job) => void) {
  const job = active;
  active = null;
  clearTimeout(timer);
  if (job) call(job);
  next();
}

function arm() {
  clearTimeout(timer);
  timer = setTimeout(() => finish((j) => j.no({ code: 'failed' })), 300000);
}

function next() {
  if (active || !send || !queue.length) return;
  active = queue.shift()!;
  const job = active;
  arm();
  feed(send, job.id, job.op, job.file).catch(() => {
    if (active === job) finish((j) => j.no({ code: 'failed' }));
  });
}

export function engineReady(inject: (js: string) => void) {
  send = inject;
  next();
}

export function engineLost() {
  send = null;
  if (active) finish((j) => j.no({ code: 'failed' }));
}

export function engineMessage(raw: string) {
  const m = JSON.parse(raw);
  if (!active || m.id !== active.id) return;
  if (m.progress !== undefined) {
    arm();
    active.progress?.(m.progress);
  } else if (m.ok) finish((j) => j.ok(m.result));
  else finish((j) => j.no({ code: m.error }));
}

export const ENGINE_ERRORS: Record<EngineError['code'], string> = {
  password: 'PDF закрыт паролем.',
  network: 'Для первого распознавания нужен интернет: приложение скачает языки, около 13 МБ. Дальше работает без сети.',
  failed: 'Не получилось прочитать файл.',
  too_big: 'Файл больше 40 МБ, прочитать текст не получится.',
};

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { BUCKET, CLOUD_KEY, CLOUD_URL } from './cloudConfig';
import { getKv, setKv } from './db';
import { mimeOfPath } from './format';
import { fetchInto, localPaths, readBytes } from './files';
import { applyRemote, fileArrived, getState, onLocalChange } from './store';
import type { Doc } from './types';

/**
 * Облако: копия архива в Supabase.
 * Каждая карточка — строка в таблице docs, каждый файл — объект в закрытом хранилище files/<id пользователя>/.
 * Побеждает более поздняя правка. Карточки «только на этом устройстве» в облако не уходят.
 */

export type CloudState = {
  email: string;
  phase: 'off' | 'idle' | 'sync' | 'error';
  last: number;
  error: string;
  /** Сколько файлов ещё скачивается */
  waiting: number;
};

let state: CloudState = { email: '', phase: 'off', last: getKv('cloud-last', 0), error: '', waiting: 0 };
const subs = new Set<() => void>();
const put = (p: Partial<CloudState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useCloud = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
export const cloudState = () => state;

/* ---------- клиент и вход ---------- */

// Вход хранится в базе приложения, рядом с документами
const authStorage = {
  getItem: (k: string) => getKv<string | null>(`auth:${k}`, null),
  setItem: (k: string, v: string) => setKv(`auth:${k}`, v),
  removeItem: (k: string) => setKv(`auth:${k}`, undefined),
};

let sb: SupabaseClient | null = null;
function client() {
  sb ??= createClient(CLOUD_URL, CLOUD_KEY, {
    auth: {
      storage: authStorage,
      persistSession: true,
      autoRefreshToken: true,
      // В браузере ссылка из письма открывает сайт уже со входом
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'implicit',
    },
  });
  return sb;
}

async function userId() {
  const { data } = await client().auth.getSession();
  return data.session?.user.id ?? null;
}

export class CloudError extends Error {}

/** Понятный текст вместо ответа сервера */
function explain(e: unknown): string {
  const m = (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)).toLowerCase();
  if (m.includes('invalid login credentials')) return 'Неверная почта или пароль.';
  if (m.includes('email not confirmed')) return 'Почта ещё не подтверждена. Открой письмо от Supabase и нажми ссылку, потом войди снова.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Такой аккаунт уже есть. Нажми «Войти».';
  if (m.includes('rate limit') || m.includes('too many')) return 'Слишком много писем подряд. Подожди около часа и попробуй снова.';
  if (m.includes('not authorized') || m.includes('address not authorized')) return 'Без своей почтовой службы Supabase отправляет письма только на почту владельца проекта. Зарегистрируйся с той почтой, с которой входишь на supabase.com.';
  if (m.includes('password') && (m.includes('at least') || m.includes('weak') || m.includes('short'))) return 'Пароль слишком простой: нужно хотя бы 8 символов.';
  if (m.includes('invalid') && m.includes('email')) return 'Проверь адрес почты.';
  if (m.includes('payload too large') || m.includes('maximum allowed size') || m.includes('exceeded the maximum')) return 'Файл больше 50 МБ: такой в облако не помещается, он остался только на этом устройстве.';
  if (m.includes('quota') || m.includes('storage limit')) return 'Место в облаке закончилось (бесплатно 1 ГБ).';
  if (m.includes('fetch') || m.includes('network') || m.includes('timeout') || m.includes('load failed') || m.includes('503') || m.includes('540'))
    return 'Нет связи с облаком. Проверь интернет. Если долго не заходил, бесплатный проект Supabase мог уснуть: открой supabase.com, выбери проект и нажми Restore.';
  if (m.includes('jwt') || m.includes('session')) return 'Вход устарел. Выйди и войди снова.';
  return 'Облако ответило ошибкой. Попробуй ещё раз позже.';
}

const webHome = () => (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin + (location.pathname.replace(/\/[^/]*$/, '/') || '/') : undefined);

/** Создаёт аккаунт. Возвращает true, если нужно подтвердить почту. */
export async function signUp(email: string, password: string) {
  const { data, error } = await client().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: webHome() } });
  if (error) throw new CloudError(explain(error));
  // Supabase не говорит прямо, что почта уже занята: у такого ответа нет ни одного способа входа
  if (data.user && !data.session && data.user.identities?.length === 0) throw new CloudError(explain('already registered'));
  return !data.session;
}

export async function signIn(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new CloudError(explain(error));
}

export async function resetPassword(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: webHome() });
  if (error) throw new CloudError(explain(error));
}

export async function setPassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw new CloudError(explain(error));
}

/** Выход. Документы на этом устройстве остаются. */
export async function signOut() {
  await client().auth.signOut({ scope: 'local' }).catch(() => {});
  for (const k of ['cloud-cursor', 'cloud-dirty', 'cloud-paths', 'cloud-last', 'cloud-email']) setKv(k, undefined);
  put({ email: '', phase: 'off', error: '', last: 0, waiting: 0 });
}

/* ---------- что где лежит ---------- */

type Row = { id: string; data: Doc | null; updated: number; deleted: boolean; synced_at: string };

const pathsOf = (d: Doc) => d.files.flatMap((f) => [f.path, f.thumb]).filter((p): p is string => !!p);
const dirty = () => new Set(getKv<string[]>('cloud-dirty', []));
const saveDirty = (s: Set<string>) => setKv('cloud-dirty', [...s]);
/** Какие файлы каждой карточки уже лежат в облаке */
const cloudPaths = () => getKv<Record<string, string[]>>('cloud-paths', {});

function markDirty(ids: string[]) {
  const s = dirty();
  ids.forEach((id) => s.add(id));
  saveDirty(s);
}

/** Сколько места архив занимает в облаке */
export function cloudUsage() {
  const known = cloudPaths();
  const docs = getState().docs.filter((d) => known[d.id]);
  return { docs: docs.length, bytes: docs.reduce((n, d) => n + d.files.reduce((m, f) => m + f.size, 0), 0) };
}

/* ---------- синхронизация ---------- */

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const soon = (ms = 3000) => {
  clearTimeout(timer);
  timer = setTimeout(() => { void syncNow(); }, ms);
};

async function syncOnce() {
  const uid = await userId();
  if (!uid) return put({ phase: 'off' });
  put({ phase: 'sync', error: '' });
  const problems: string[] = [];
  try {
    await pull();
    await push(uid, problems);
    put({ phase: problems.length ? 'error' : 'idle', error: problems[0] ?? '', last: Date.now() });
    setKv('cloud-last', Date.now());
  } catch (e) {
    put({ phase: 'error', error: explain(e) });
    return;
  }
  await downloads(uid);
}

/** Забирает всё, что поменялось в облаке с прошлого раза */
async function pull() {
  const cursor = getKv('cloud-cursor', '1970-01-01T00:00:00.000Z');
  // Небольшой запас по времени: строки, записанные в ту же секунду, не потеряются
  const since = new Date(Date.parse(cursor) - 5000).toISOString();
  const rows: Row[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await client().from('docs').select('id,data,updated,deleted,synced_at')
      .gt('synced_at', since).order('synced_at').order('id').range(from, from + 499);
    if (error) throw error;
    rows.push(...(data as Row[]));
    if (data.length < 500) break;
  }
  if (!rows.length) return;

  const local = new Map(getState().docs.map((d) => [d.id, d]));
  const changed = dirty();
  const known = cloudPaths();
  const take: Doc[] = [];
  const drop: string[] = [];
  let last = cursor;
  for (const r of rows) {
    if (r.synced_at > last) last = r.synced_at;
    const mine = local.get(r.id);
    if (mine?.localOnly) continue;
    if (r.deleted || !r.data) {
      delete known[r.id];
      if (!mine) continue;
      // Карточку поправили здесь уже после удаления на другом устройстве: она остаётся
      if (mine.updated > r.updated) changed.add(r.id);
      else { drop.push(r.id); changed.delete(r.id); }
      continue;
    }
    known[r.id] = pathsOf(r.data);
    // Карточку удалили здесь, удаление ещё не отправлено
    if (!mine && changed.has(r.id)) continue;
    if (!mine || r.updated > mine.updated) {
      take.push({ ...r.data, localOnly: undefined });
      changed.delete(r.id);
    } else if (mine.updated > r.updated) changed.add(r.id);
  }
  setKv('cloud-paths', known);
  saveDirty(changed);
  applyRemote(take, drop);
  setKv('cloud-cursor', last);
}

/** Отправляет в облако то, что поменялось на этом устройстве */
async function push(uid: string, problems: string[]) {
  const todo = dirty();
  if (!todo.size) return;
  const files = client().storage.from(BUCKET);
  const here = await localPaths();
  for (const id of todo) {
    const known = cloudPaths();
    const doc = getState().docs.find((d) => d.id === id);
    const before = known[id];
    try {
      if (!doc || doc.localOnly) {
        // Удалили здесь или убрали из облака: стираем и там
        if (before) {
          const { error } = await client().from('docs').upsert({ user_id: uid, id, data: null, updated: Date.now(), deleted: true }, { onConflict: 'user_id,id' });
          if (error) throw error;
          if (before.length) await files.remove(before.map((p) => `${uid}/${p}`));
          delete known[id];
          setKv('cloud-paths', known);
        }
      } else {
        const prev = new Set(before ?? []);
        const now = pathsOf(doc);
        const sent: string[] = [];
        let skipped = false;
        for (const p of now) {
          if (prev.has(p)) { sent.push(p); continue; }
          if (!here.has(p)) { skipped = true; continue; }
          const bytes = await readBytes(p);
          const { error } = await files.upload(`${uid}/${p}`, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, {
            contentType: mimeOfPath(doc, p), upsert: true,
          });
          if (error) { problems.push(explain(error)); skipped = true; continue; }
          sent.push(p);
        }
        const { error } = await client().from('docs').upsert({ user_id: uid, id, data: { ...doc, localOnly: undefined }, updated: doc.updated, deleted: false }, { onConflict: 'user_id,id' });
        if (error) throw error;
        const stale = [...prev].filter((p) => !now.includes(p));
        if (stale.length) await files.remove(stale.map((p) => `${uid}/${p}`));
        known[id] = sent;
        setKv('cloud-paths', known);
        // Файл не отправился: попробуем в следующий раз
        if (skipped) continue;
      }
      // Пока отправляли, карточку могли снова поменять
      const left = dirty();
      const fresh = getState().docs.find((d) => d.id === id);
      if (!fresh || fresh.updated === doc?.updated || !doc) left.delete(id);
      saveDirty(left);
    } catch (e) {
      problems.push(explain(e));
    }
  }
}

/** Докачивает файлы, которых ещё нет на этом устройстве */
async function downloads(uid: string) {
  const here = await localPaths();
  const known = cloudPaths();
  const need: { doc: string; file: string; path: string }[] = [];
  for (const d of getState().docs) {
    if (d.localOnly || !known[d.id]) continue;
    for (const f of d.files) {
      for (const p of [f.path, f.thumb]) {
        if (p && !here.has(p) && known[d.id].includes(p)) need.push({ doc: d.id, file: f.id, path: p });
      }
    }
  }
  put({ waiting: need.length });
  const files = client().storage.from(BUCKET);
  let failed = 0;
  for (let i = 0; i < need.length; i++) {
    const n = need[i];
    // Карточку могли удалить, пока качались другие файлы
    if (getState().docs.some((d) => d.id === n.doc)) {
      try {
        const { data, error } = await files.createSignedUrl(`${uid}/${n.path}`, 600);
        if (error || !data) throw error ?? new Error('network');
        await fetchInto(n.path, data.signedUrl);
        fileArrived(n.doc, n.file);
      } catch {
        // Файл ещё не дошёл до облака с другого устройства: попробуем в следующий раз
        failed++;
      }
    }
    put({ waiting: need.length - i - 1 });
  }
  if (failed) put({ waiting: failed });
}

/* ---------- запуск ---------- */

let started = false;

export function startCloud() {
  if (started) return;
  started = true;
  const auth = client().auth;
  onLocalChange((ids) => {
    markDirty(ids);
    if (state.email) soon();
  });
  auth.onAuthStateChange((event, session) => {
    const email = session?.user.email ?? '';
    if (!email) return put({ email: '', phase: 'off' });
    const fresh = !getKv('cloud-email', '') || getKv('cloud-email', '') !== email;
    put({ email, phase: state.phase === 'off' ? 'idle' : state.phase });
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
      if (fresh) {
        // Новый вход: всё, что уже есть на устройстве, отправляем в облако
        setKv('cloud-email', email);
        setKv('cloud-cursor', undefined);
        setKv('cloud-paths', {});
        markDirty(getState().docs.map((d) => d.id));
      }
      soon(300);
    }
  });
  AppState.addEventListener('change', (s) => {
    if (Platform.OS !== 'web') {
      if (s === 'active') auth.startAutoRefresh(); else auth.stopAutoRefresh();
    }
    if (s === 'active' && state.email) soon(500);
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('online', () => { if (state.email) soon(500); });
  }
  setInterval(() => { if (state.email && AppState.currentState === 'active') void syncNow(); }, 5 * 60000);
}

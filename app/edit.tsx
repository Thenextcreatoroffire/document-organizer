import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { analyze, modelReady, type Analysis } from '../src/analyze';
import { warmUp } from '../src/llm';
import { AttachSheet } from '../src/AttachSheet';
import { DateField } from '../src/DateField';
import { deleteFile, dropPicked, keepFile } from '../src/files';
import { addMonths, days, daysLeft, isImage, isPdf, nameOf, newId, plural, showDate, toIso } from '../src/format';
import { FormScreen } from '../src/FormScreen';
import { askPermission } from '../src/notify';
import { addSummary, changeSettings, getState, inbox, refreshReminders, saveDocs, useDocs, useSettings } from '../src/store';
import { useColors } from '../src/theme';
import { FOLDERS, type Doc, type FileRef, type FolderId, type Picked } from '../src/types';
import { Button, Chip, Field, IconButton, Row, Toggle } from '../src/ui';

const REMIND = [0, 1, 3, 7, 14, 30, 60];
const remindName = (n: number) => (n === 0 ? 'В этот день' : `За ${days(n)}`);
const baseName = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
const suggest = (p: Picked) => nameOf(p.name);
const splitTags = (s: string) => [...new Set(s.split(',').map((t) => t.trim()).filter(Boolean))];

type Form = {
  title: string; folder: FolderId; tags: string; issued: string; expires: string; remind: number[];
  achievement: boolean; subject: string; result: string; year: string; link: string; note: string;
  /** null — решить по папке: личные документы в облако не уходят */
  localOnly: boolean | null;
};

export default function Edit() {
  const c = useColors();
  const navigation = useNavigation();
  const p = useLocalSearchParams<{ id?: string; folder?: FolderId; achievement?: string }>();
  const docs = useDocs();
  const settings = useSettings();
  const old = useMemo(() => getState().docs.find((d) => d.id === p.id), [p.id]);

  const [added, setAdded] = useState<Picked[]>(old ? [] : inbox.files);
  useEffect(() => { inbox.files = []; }, []);
  const [kept, setKept] = useState<FileRef[]>(old?.files ?? []);
  const [form, setForm] = useState<Form>(() => ({
    title: old?.title ?? (added.length === 1 ? suggest(added[0]) : ''),
    folder: old?.folder ?? p.folder ?? (p.achievement ? 'certs' : 'other'),
    tags: old?.tags.join(', ') ?? '',
    issued: old?.issued ?? '', expires: old?.expires ?? '', remind: old?.remind ?? [7, 1],
    achievement: old?.achievement ?? !!p.achievement,
    subject: old?.subject ?? '', result: old?.result ?? '', year: old?.year ?? '',
    link: old?.link ?? '', note: old?.note ?? '',
    localOnly: old ? !!old.localOnly : null,
  }));
  const [split, setSplit] = useState(false);
  const [more, setMore] = useState(!!(old?.link || old?.note));
  const [days_, setDays] = useState(false);
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<Record<string, Analysis>>({});
  const [reading, setReading] = useState<string | null>(null);
  const [percent, setPercent] = useState(0);
  const [thinkingN, setThinkingN] = useState(0);
  const thinking = useRef(new Set<string>());
  const later = useRef<Record<string, Promise<Analysis | null>>>({});
  useEffect(() => { if (modelReady()) warmUp(getState().settings.llmModel); }, []);
  const [before, setBefore] = useState<Form | null>(null);

  const touched = useRef(new Set<keyof Form>(old ? (Object.keys(old) as (keyof Form)[]) : p.folder ? ['folder'] : []));
  const formRef = useRef(form);
  formRef.current = form;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /** Изменение руками: такое поле автозаполнение больше не трогает */
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    touched.current.add(key);
    setError('');
    setForm((f) => ({ ...f, [key]: value }));
  };

  const canSplit = !old && added.length > 1;
  const separate = canSplit && split;

  /* ---------- автозаполнение ---------- */
  const apply = useCallback((a: Analysis) => {
    const f = formRef.current;
    const free = (k: keyof Form) => !touched.current.has(k);
    const d = a.data;
    const next = { ...f };
    if (d.title && free('title')) next.title = d.title;
    if (d.folder && free('folder')) next.folder = d.folder;
    if (d.tags.length && free('tags')) next.tags = d.tags.join(', ');
    if (d.achievement && free('achievement')) next.achievement = true;
    for (const k of ['subject', 'result', 'year', 'issued', 'expires'] as const) if (d[k] && free(k)) next[k] = d[k];
    if (next.issued && next.expires && next.expires < next.issued) {
      next.issued = f.issued;
      next.expires = f.expires;
    }
    if (JSON.stringify(next) === JSON.stringify(f)) return;
    setBefore((b) => b ?? f);
    setForm(next);
  }, []);

  const read = useCallback(async (list: Picked[], manual: boolean, fill: boolean) => {
    for (const f of list) {
      setReading(f.uri);
      setPercent(0);
      const a = await analyze(f, manual, (x) => { if (alive.current) setPercent(x < 0 ? -1 : Math.round(x * 100)); }).catch(() => null);
      if (!alive.current) return;
      if (a) {
        setFound((x) => ({ ...x, [f.uri]: a }));
        const first = fill;
        if (fill) {
          apply(a);
          fill = false;
        }
        if (a.later) {
          thinking.current.add(f.uri);
          setThinkingN(thinking.current.size);
          later.current[f.uri] = a.later;
          a.later.then((m) => {
            thinking.current.delete(f.uri);
            if (!alive.current) return;
            setThinkingN(thinking.current.size);
            if (!m) return;
            setFound((x) => ({ ...x, [f.uri]: m }));
            // Поля, которые человек уже поправил, модель не трогает
            if (first) apply(m);
          });
        }
      }
    }
    setReading(null);
  }, [apply]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !added.length) return;
    started.current = true;
    read(added, false, true);
  }, [added, read]);

  const addFiles = (files: Picked[]) => {
    const first = !added.length && !kept.length;
    started.current = true;
    setError('');
    setAdded((a) => [...a, ...files]);
    if (first && files.length === 1 && !form.title) setForm((f) => ({ ...f, title: suggest(files[0]) }));
    read(files, false, first);
  };

  /* ---------- выход ---------- */
  const now = JSON.stringify([form, kept.length, added.length]);
  const start = useRef(now);
  const dirty = now !== start.current || (!old && added.length > 0);
  const leave = () => { dropPicked(added); router.back(); };
  const close = () => {
    if (busy) return;
    if (!dirty) return leave();
    Alert.alert('Выйти без сохранения?', 'Изменения пропадут.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: leave },
    ]);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [navigation]);

  const popular = useMemo(() => {
    const count = new Map<string, number>();
    docs.forEach((d) => d.tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)));
    const own = [...count].sort((a, b) => b[1] - a[1]).map(([t]) => t);
    return [...new Set([...own, 'MUN', 'French', 'Scholarships'])].slice(0, 8);
  }, [docs]);
  const current = splitTags(form.tags);

  /* ---------- сохранение ---------- */
  const save = async () => {
    setError('');
    const raw = form.link.trim();
    const url = raw && !/^https?:\/\//i.test(raw) ? `https://${raw}` : raw;
    if (!separate && !form.title.trim()) return setError('Впиши название документа.');
    if (form.achievement && form.year && !/^\d{4}$/.test(form.year)) return setError('Год нужен из четырёх цифр, например 2026.');
    setBusy(true);
    const made: FileRef[] = [];
    try {
      for (const f of added) {
        const kept = await keepFile(f);
        // Фото уже прочитано при разборе: сохраняем текст, чтобы работал поиск
        const scanned = found[f.uri]?.scanned;
        made.push(scanned !== undefined ? { ...kept, text: scanned } : kept);
      }
      const t = Date.now();
      const base: Doc = {
        id: old?.id ?? newId(), title: form.title.trim(), folder: form.folder, tags: current,
        issued: form.issued, expires: form.expires, remind: form.remind, link: url, note: form.note.trim(),
        achievement: form.achievement,
        subject: form.achievement ? form.subject.trim() : '', result: form.achievement ? form.result.trim() : '',
        year: form.achievement ? form.year || form.issued.slice(0, 4) : '',
        files: [...kept, ...made], created: old?.created ?? t, updated: t,
        localOnly: (form.localOnly ?? form.folder === 'personal') || undefined,
        summary: (added[0] && found[added[0].uri]?.data.summary) || old?.summary,
      };
      // Текст мог распознаться, пока форма была открыта
      const fresh = getState().docs.find((d) => d.id === old?.id);
      if (fresh) base.files = base.files.map((f) => fresh.files.find((x) => x.id === f.id) ?? f);
      const list: Doc[] = separate ? made.map((f, i) => {
        const d = found[added[i].uri]?.data;
        const free = (k: keyof Form) => !touched.current.has(k);
        const achievement = free('achievement') ? !!d?.achievement : base.achievement;
        return {
          ...base, id: newId(), files: [f], created: t + made.length - i, achievement,
          summary: d?.summary,
          title: d?.title || suggest(added[i]) || baseName(f.name) || `Документ ${i + 1}`,
          folder: (free('folder') && d?.folder) || (free('folder') ? 'other' : base.folder),
          localOnly: (form.localOnly ?? ((free('folder') && d?.folder) || base.folder) === 'personal') || undefined,
          tags: free('tags') ? d?.tags ?? [] : base.tags,
          issued: free('issued') && free('expires') ? d?.issued ?? '' : base.issued,
          expires: free('issued') && free('expires') ? d?.expires ?? '' : base.expires,
          subject: achievement ? (free('subject') ? d?.subject ?? '' : base.subject) : '',
          result: achievement ? (free('result') ? d?.result ?? '' : base.result) : '',
          year: achievement ? (free('year') ? d?.year ?? '' : base.year) : '',
        };
      }) : [base];
      saveDocs(list);
      // Модель ещё думает: краткое содержание допишется само, когда она закончит
      added.forEach((f, n) => {
        const id = separate ? list[n]?.id : list[0].id;
        if (!id || (!separate && n > 0)) return;
        later.current[f.uri]?.then((m) => { if (m?.data.summary) addSummary(id, m.data.summary); });
      });
    } catch (e) {
      made.forEach(deleteFile);
      setBusy(false);
      return setError(`Не получилось сохранить файл. ${e instanceof Error ? e.message : String(e)}`.slice(0, 300));
    }
    // Документ уже сохранён: дальше ошибки не должны ему мешать
    dropPicked(added);
    old?.files.filter((f) => !kept.some((k) => k.id === f.id)).forEach(deleteFile);
    router.back();
    if (form.expires && form.remind.length && settings.reminders) {
      if (await askPermission().catch(() => false)) refreshReminders();
    }
  };

  /* ---------- вид ---------- */
  const today = toIso(new Date());
  const left = daysLeft(form.expires);
  const options = REMIND.filter((n) => left !== null && n <= left);
  const chosen = options.filter((n) => form.remind.includes(n));
  const remindOn = chosen.length > 0 && settings.reminders;
  const main = added[0] && found[added[0].uri];
  const fileNote = (f: Picked) => {
    if (reading === f.uri) return percent < 0 ? 'Модель читает документ…' : percent ? `Читаю: ${percent} %` : isImage(f) || isPdf(f) ? 'Читаю файл… В первый раз до минуты' : 'Читаю файл…';
    const d = separate ? found[f.uri]?.data : null;
    return d ? [d.title || suggest(f), FOLDERS.find((x) => x.id === (d.folder ?? 'other'))?.name].filter(Boolean).join(' · ') : undefined;
  };
  const fileRow = (key: string, name: string, remove: () => void, note?: string, wait?: boolean) => (
    <Row key={key} icon="document-outline" title={name} note={note} right={
      <View style={s.side}>
        {wait ? <ActivityIndicator color={c.dim} /> : null}
        <IconButton icon="close" size={20} color={c.dim} label={`Убрать ${name}`} onPress={remove} />
      </View>
    } />
  );

  return (
    <>
      <Stack.Screen options={{
        headerTitle: old ? 'Изменить' : 'Новый документ',
        headerBackVisible: false,
        headerLeft: () => <IconButton icon="close" label="Закрыть" onPress={close} />,
      }} />
      <FormScreen footer={
        <>
          {error ? <Text accessibilityLiveRegion="assertive" style={[s.error, { color: c.danger }]}>{error}</Text> : null}
          <Button title={busy ? 'Сохраняю…' : separate ? `Сохранить ${added.length} ${plural(added.length, 'карточку', 'карточки', 'карточек')}` : 'Сохранить'} busy={busy} onPress={save} />
        </>
      }>
        {kept.map((f) => fileRow(f.id, f.name, () => setKept(kept.filter((x) => x.id !== f.id))))}
        {added.map((f) => fileRow(f.uri, f.name, () => { dropPicked([f]); setAdded(added.filter((x) => x.uri !== f.uri)); }, fileNote(f), reading === f.uri))}
        <Row icon="attach" title={kept.length + added.length ? 'Добавить ещё файл' : 'Прикрепить файл'} onPress={() => setAttach(true)} />
        {canSplit ? (
          <Row title="Отдельная карточка для каждого файла" note="Название и папка подберутся для каждого" right={<Toggle value={split} onChange={setSplit} label="Отдельная карточка для каждого файла" />} />
        ) : null}

        {added.length && !reading && !separate ? (
          <View style={s.auto}>
            <Text style={[s.small, { color: c.dim }]}>
              {[thinkingN ? 'Модель дочитывает документ и допишет «Кратко». Можно сохранять, не дожидаясь.' : '', before ? (main?.by === 'model' ? 'Модель на телефоне заполнила поля. Проверь их перед сохранением.' : main?.by === 'cloud' ? 'Облачный ИИ заполнил поля. Проверь их перед сохранением.' : 'Быстрая сеть заполнила поля. Проверь их перед сохранением.') : '', main?.note].filter(Boolean).join(' ') || 'ИИ не нашёл, что заполнить.'}
            </Text>
            <View style={s.wrap}>
              {before ? <Chip title="Вернуть как было" onPress={() => { setForm(before); setBefore(null); }} /> : null}
              <Chip title="Прочитать ещё раз" onPress={() => read([added[0]], true, true)} />
            </View>
          </View>
        ) : null}

        {!separate && main?.data.summary ? (
          <View style={[s.card, { backgroundColor: c.soft, marginHorizontal: 20, marginTop: 14 }]}>
            <Text style={[s.small, { color: c.dim }]}>Кратко</Text>
            <Text style={[s.text, { color: c.text, lineHeight: 22 }]}>{main.data.summary}</Text>
          </View>
        ) : null}

        <View style={s.part}>
          {separate ? null : <Field label="Название" value={form.title} onChangeText={(v) => set('title', v)} placeholder="Например, диплом олимпиады" maxLength={200} />}
          <View style={s.gap}>
            <Text style={[s.small, { color: c.dim }]}>Папка</Text>
            <View style={s.wrap}>{FOLDERS.map((f) => <Chip key={f.id} title={f.name} on={form.folder === f.id && !(separate && !touched.current.has('folder'))} onPress={() => set('folder', f.id)} />)}</View>
          </View>
        </View>

        <Row title="Это достижение" note="Диплом, сертификат или награда" right={<Toggle value={form.achievement} onChange={(v) => set('achievement', v)} label="Это достижение" />} />
        {form.achievement && !separate ? (
          <View style={s.part}>
            <Field label="Результат" value={form.result} onChangeText={(v) => set('result', v)} placeholder="2 место" maxLength={80} />
            <View style={s.pair}>
              <View style={s.fill}><Field label="Направление" value={form.subject} onChangeText={(v) => set('subject', v)} placeholder="French" maxLength={80} /></View>
              <View style={s.year}><Field label="Год" value={form.year} onChangeText={(v) => set('year', v.replace(/\D/g, ''))} placeholder="2026" keyboardType="number-pad" maxLength={4} /></View>
            </View>
          </View>
        ) : null}

        <View style={s.part}>
          <DateField label="Дата выдачи" value={form.issued} max={form.expires} onChange={(v) => set('issued', v)}
            hint={form.expires ? `Не позже срока: ${showDate(form.expires)}` : undefined}
            quick={[{ name: 'Сегодня', date: today }]} />
          <DateField label="Действует до или дедлайн" value={form.expires} min={form.issued} onChange={(v) => set('expires', v)}
            hint={form.issued ? `Не раньше даты выдачи: ${showDate(form.issued)}` : undefined}
            quick={[{ name: 'Через месяц', date: addMonths(form.issued || today, 1) }, { name: 'Через год', date: addMonths(form.issued || today, 12) }, { name: 'Через 3 года', date: addMonths(form.issued || today, 36) }]} />
          {form.expires ? (
            left !== null && left < 0 ? <Text style={[s.small, { color: c.dim }]}>Срок уже прошёл, уведомлений не будет.</Text> : (
              <View style={[s.card, { backgroundColor: c.soft }]}>
                <View style={s.line}>
                  <View style={s.fill}>
                    <Text style={[s.text, { color: c.text }]}>Уведомить о сроке</Text>
                    <Text style={[s.small, { color: c.dim }]}>
                      {remindOn ? `Телефон напомнит: ${[...chosen].sort((a, b) => b - a).map((n) => remindName(n).toLowerCase()).join(', ')}, в ${settings.hour}:00` : 'Уведомления не придут'}
                    </Text>
                  </View>
                  <Toggle value={remindOn} label="Уведомить о сроке" onChange={(v) => {
                    if (v && !settings.reminders) changeSettings({ reminders: true });
                    const soon = [7, 1].filter((n) => options.includes(n));
                    set('remind', v ? (chosen.length ? chosen : soon.length ? soon : [0]) : []);
                  }} />
                </View>
                {remindOn ? (
                  days_ ? (
                    <View style={s.wrap}>{options.map((n) => {
                      const on = form.remind.includes(n);
                      return <Pressable key={n} onPress={() => set('remind', on ? form.remind.filter((x) => x !== n) : [...form.remind, n])} accessibilityRole="button" accessibilityState={{ selected: on }}
                        style={[s.pick, { borderColor: on ? c.button : c.off, backgroundColor: on ? c.button : 'transparent' }]}><Text style={{ fontSize: 15, color: on ? c.onButton : c.text }}>{remindName(n)}</Text></Pressable>;
                    })}</View>
                  ) : (
                    <Pressable onPress={() => setDays(true)} accessibilityRole="button" hitSlop={8}><Text style={[s.small, s.under, { color: c.text }]}>Выбрать другие дни</Text></Pressable>
                  )
                ) : null}
              </View>
            )
          ) : null}
          <Field label="Теги через запятую" value={form.tags} onChangeText={(v) => set('tags', v)} placeholder="MUN, French" autoCorrect={false} />
          <View style={s.wrap}>
            {popular.map((t) => <Chip key={t} title={t} on={current.includes(t)} onPress={() => set('tags', (current.includes(t) ? current.filter((x) => x !== t) : [...current, t]).join(', '))} />)}
          </View>
          {more ? (
            <>
              <Field label="Ссылка на оригинал" value={form.link} onChangeText={(v) => set('link', v)} placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
              <Field label="Заметка" value={form.note} onChangeText={(v) => set('note', v)} multiline maxLength={2000} />
            </>
          ) : <Button kind="soft" icon="add" title="Ссылка и заметка" onPress={() => setMore(true)} />}
        </View>
        <Row title="Только на этом устройстве" note={(form.localOnly ?? form.folder === 'personal') ? 'Не отправляется в облако. Для паспорта и удостоверения.' : 'Копия хранится в облаке, если оно подключено'}
          right={<Toggle value={form.localOnly ?? form.folder === 'personal'} label="Только на этом устройстве" onChange={(v) => set('localOnly', v)} />} />
      </FormScreen>
      <AttachSheet open={attach} onClose={() => setAttach(false)} onPick={addFiles} />
    </>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  side: { flexDirection: 'row', alignItems: 'center' },
  auto: { paddingHorizontal: 20, paddingTop: 14, gap: 10 },
  part: { paddingHorizontal: 20, paddingVertical: 16, gap: 16 },
  gap: { gap: 8 },
  small: { fontSize: 14, lineHeight: 20 },
  under: { textDecorationLine: 'underline' },
  text: { fontSize: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 12 },
  year: { width: 96 },
  card: { borderRadius: 12, padding: 14, gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pick: { minHeight: 40, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: 'center' },
  error: { fontSize: 15 },
});

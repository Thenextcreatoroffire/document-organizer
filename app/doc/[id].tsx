import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirmDelete, editDoc, share } from '../../src/actions';
import { ENGINE_ERRORS, type EngineError } from '../../src/engine';
import { hasLocal, openElsewhere, useUri } from '../../src/files';
import { canView, daysLeft, isImage, isPdf, leftText, plural, showDate, showSize } from '../../src/format';
import { modelReady } from '../../src/analyze';
import { recognize, summarize, useDoc } from '../../src/store';
import { useColors } from '../../src/theme';
import { FOLDERS, type FileRef } from '../../src/types';
import { Button, Empty, IconButton, Thumb } from '../../src/ui';

export default function DocScreen() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const doc = useDoc(id);
  const main = doc?.files[0];
  const cover = useUri(main && (isImage(main) ? main.path : main.thumb));
  const [progress, setProgress] = useState<{ file: string; value: number } | null>(null);
  const [openText, setOpenText] = useState<string | null>(null);
  const [telling, setTelling] = useState(false);

  if (!doc) return <Empty icon="document-outline" title="Документ удалён" text="Его больше нет в архиве." />;

  const left = daysLeft(doc.expires);
  const tell = async () => {
    setTelling(true);
    const r = await summarize(doc.id).catch(() => '');
    setTelling(false);
    if (!r) Alert.alert('Не получилось', 'Модель не смогла пересказать этот документ.');
  };
  const open = async (f: FileRef) => {
    if (!(await hasLocal(f.path))) return Alert.alert('Файл ещё загружается', 'Он скачивается из облака. Подожди немного и открой снова.');
    if (canView(f)) return router.push({ pathname: '/view', params: { doc: doc.id, file: f.id } });
    try {
      await openElsewhere(f);
    } catch {
      Alert.alert('Нечем открыть файл', 'Установи программу для этого формата или отправь файл кнопкой «Поделиться».');
    }
  };
  const read = async (f: FileRef) => {
    setProgress({ file: f.id, value: 0 });
    try {
      const text = await recognize(doc.id, f, (value) => setProgress({ file: f.id, value }));
      if (text) setOpenText(f.id);
      else Alert.alert('Текст не найден', 'На изображении не видно букв. Попробуй снять ближе и ровнее.');
    } catch (e) {
      Alert.alert('Не распознано', ENGINE_ERRORS[(e as EngineError).code] ?? ENGINE_ERRORS.failed);
    } finally {
      setProgress(null);
    }
  };
  const info = (label: string, value: ReactNode) => value ? (
    <View key={label} style={[s.info, { borderBottomColor: c.line }]}>
      <Text style={[s.label, { color: c.dim }]}>{label}</Text>
      <Text selectable style={[s.value, { color: c.text }]}>{value}</Text>
    </View>
  ) : null;

  return (
    <>
      <Stack.Screen options={{
        headerRight: () => (
          <View style={s.row}>
            {main ? <IconButton icon="share-outline" label="Поделиться" onPress={() => share(main)} /> : null}
            <IconButton icon="create-outline" label="Изменить" onPress={() => editDoc(doc.id)} />
          </View>
        ),
      }} />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 32 }}>
        {cover && main ? (
          <Pressable onPress={() => open(main)} accessibilityRole="imagebutton" accessibilityLabel="Открыть файл на весь экран">
            <Image source={{ uri: cover }} style={[s.cover, { backgroundColor: c.soft }]} contentFit="contain" />
          </Pressable>
        ) : null}
        <View style={s.head}>
          {doc.achievement ? <Text style={[s.result, { color: c.text }]}>{doc.result || 'Сертификат'}</Text> : null}
          <Text selectable accessibilityRole="header" style={[doc.achievement ? s.name : s.result, { color: c.text }]}>{doc.title}</Text>
        </View>
        {doc.summary ? (
          <Text selectable style={[s.summary, { color: c.text, backgroundColor: c.soft }]}>{doc.summary}</Text>
        ) : modelReady() && doc.files.some((f) => (f.text ?? '').length > 30) ? (
          <View style={s.sumBtn}>
            <Button kind="soft" icon="sparkles-outline" busy={telling} disabled={telling} title={telling ? 'Модель читает…' : 'Кратко пересказать'} onPress={tell} />
          </View>
        ) : null}

        {doc.files.map((f) => {
          const running = progress?.file === f.id;
          const scan = isImage(f) || isPdf(f);
          return (
            <View key={f.id} style={[s.file, { borderColor: c.line }]}>
              <Pressable onPress={() => open(f)} accessibilityRole="button" accessibilityLabel={`Открыть ${f.name}`} style={({ pressed }) => [s.fileTop, pressed && s.pressed]}>
                <Thumb file={f} size={44} />
                <View style={s.grow}>
                  <Text numberOfLines={2} style={[s.fileName, { color: c.text }]}>{f.name}</Text>
                  <Text style={[s.small, { color: c.dim }]}>{[showSize(f.size), f.pages && `${f.pages} ${plural(f.pages, 'страница', 'страницы', 'страниц')}`].filter(Boolean).join(' · ')}</Text>
                  <Waiting path={f.path} />
                </View>
                {doc.files.length > 1 ? <IconButton icon="share-outline" size={20} label={`Поделиться: ${f.name}`} onPress={() => share(f)} /> : null}
              </Pressable>
              {f.text ? (
                <>
                  <Pressable onPress={() => setOpenText(openText === f.id ? null : f.id)} accessibilityRole="button" style={s.textBtn}>
                    <Text style={[s.small, { color: c.text, fontWeight: '600' }]}>{openText === f.id ? 'Скрыть текст' : 'Показать текст из файла'}</Text>
                  </Pressable>
                  {openText === f.id ? (
                    <View style={s.textBox}>
                      <Text selectable style={[s.small, s.body, { color: c.text }]}>{f.text.slice(0, 6000)}{f.text.length > 6000 ? '…' : ''}</Text>
                      <Button kind="soft" icon="copy-outline" title="Скопировать весь текст" onPress={async () => { await Clipboard.setStringAsync(f.text!); Alert.alert('Текст скопирован'); }} />
                    </View>
                  ) : null}
                </>
              ) : scan ? (
                <View style={s.textBox}>
                  <Button kind="soft" icon="scan-outline" busy={running} disabled={!!progress} onPress={() => read(f)}
                    title={running ? (progress.value ? `Распознаю: ${Math.round(progress.value * 100)} %` : 'Готовлю распознавание…') : 'Распознать текст для поиска'} />
                </View>
              ) : null}
            </View>
          );
        })}

        <View style={s.list}>
          {info('Папка', FOLDERS.find((f) => f.id === doc.folder)?.name)}
          {info('Направление', doc.subject)}
          {info('Год', doc.year)}
          {info('Теги', doc.tags.join(', '))}
          {info('Дата выдачи', showDate(doc.issued))}
          {info('Срок', doc.expires && left !== null ? <>{showDate(doc.expires)}{'\n'}<Text style={{ color: left < 0 ? c.danger : c.dim }}>{leftText(left)}</Text></> : null)}
          {info('Заметка', doc.note)}
          {info('Хранится', doc.localOnly ? 'Только на этом устройстве' : null)}
        </View>
        <View style={s.actions}>
          {doc.link ? <Button kind="soft" icon="open-outline" title="Открыть оригинал по ссылке" onPress={() => Linking.openURL(doc.link).catch(() => Alert.alert('Ссылка не открылась'))} /> : null}
          <Button kind="danger" icon="trash-outline" title="Удалить" onPress={() => confirmDelete(doc, () => router.back())} />
        </View>
      </ScrollView>
    </>
  );
}

/** Подпись у файла, который ещё скачивается из облака */
function Waiting({ path }: { path: string }) {
  const c = useColors();
  return useUri(path) ? null : <Text style={[s.small, { color: c.dim }]}>Загружается из облака…</Text>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row' },
  grow: { flex: 1 },
  cover: { height: 260, width: '100%' },
  head: { padding: 20, paddingBottom: 14, gap: 4 },
  summary: { marginHorizontal: 20, marginBottom: 14, padding: 14, borderRadius: 12, fontSize: 15, lineHeight: 22 },
  sumBtn: { paddingHorizontal: 20, paddingBottom: 14 },
  result: { fontSize: 26, fontWeight: '700', lineHeight: 32 },
  name: { fontSize: 18, lineHeight: 24 },
  file: { marginHorizontal: 20, marginBottom: 10, borderWidth: 1, borderRadius: 14 },
  fileTop: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  pressed: { opacity: 0.5 },
  fileName: { fontSize: 15, fontWeight: '500' },
  small: { fontSize: 14 },
  textBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  textBox: { paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  body: { lineHeight: 21 },
  list: { paddingHorizontal: 20, paddingTop: 8 },
  info: { flexDirection: 'row', gap: 16, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { width: 112, fontSize: 15, lineHeight: 21 },
  value: { flex: 1, fontSize: 15, lineHeight: 21 },
  actions: { padding: 20, gap: 10 },
});

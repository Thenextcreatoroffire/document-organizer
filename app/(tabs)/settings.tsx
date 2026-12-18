import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { providerName } from '../../src/ai';
import { useCloud } from '../../src/cloud';
import { setKv } from '../../src/db';
import { installed, modelById } from '../../src/llm';
import { makeBackup, restoreBackup } from '../../src/backup';
import { storageUsed } from '../../src/files';
import { plural, showSize } from '../../src/format';
import { canLock, unlock } from '../../src/lock';
import { askPermission } from '../../src/notify';
import { changeSettings, getState, useDocs, useSettings } from '../../src/store';
import { useColors } from '../../src/theme';
import type { Settings } from '../../src/types';
import { Chip, Row, Title, Toggle } from '../../src/ui';

const THEMES: { id: Settings['theme']; name: string }[] = [
  { id: 'system', name: 'Как в телефоне' },
  { id: 'light', name: 'Светлая' },
  { id: 'dark', name: 'Тёмная' },
];

export default function SettingsScreen() {
  const c = useColors();
  const st = useSettings();
  const docs = useDocs();
  const cloud = useCloud();
  const web = Platform.OS === 'web';
  const [busy, setBusy] = useState('');
  const [used, setUsed] = useState(0);
  useFocusEffect(useCallback(() => { setUsed(storageUsed()); }, [docs]));

  const toggle = (value: boolean, label: string, onChange: (v: boolean) => void) => <Toggle value={value} onChange={onChange} label={label} />;

  const setReminders = async (on: boolean) => {
    if (on && !(await askPermission())) {
      Alert.alert('Уведомления выключены', 'Разреши их в настройках телефона, чтобы получать напоминания.', [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Настройки', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    changeSettings({ reminders: on });
  };

  const setLock = async (on: boolean) => {
    if (on && !(await canLock())) {
      Alert.alert('Нет блокировки экрана', 'Сначала включи PIN-код или отпечаток в настройках телефона.');
      return;
    }
    if (await unlock()) changeSettings({ lock: on });
  };

  const backup = async () => {
    if (!docs.length) return Alert.alert('Архив пуст', 'Сначала добавь хотя бы один документ.');
    setBusy('Собираю копию…');
    try {
      await makeBackup((a, b) => setBusy(`Собираю копию: ${a + 1} из ${b}`));
      setKv('last-backup', Date.now());
    } catch {
      Alert.alert('Копия не создана', 'Проверь, хватает ли на телефоне свободного места.');
    } finally {
      setBusy('');
    }
  };

  const restore = async () => {
    setBusy('Восстанавливаю…');
    try {
      const n = await restoreBackup((a, b) => setBusy(`Восстанавливаю: ${a + 1} из ${b}`));
      if (n !== null) {
        if (getState().settings.reminders) await askPermission();
        Alert.alert('Готово', `Восстановлено: ${n} ${plural(n, 'карточка', 'карточки', 'карточек')}.`);
      }
    } catch {
      Alert.alert('Не получилось восстановить', 'Выбери ZIP, который создало это приложение. Если архив пересобрали на компьютере, он не подойдёт.');
    } finally {
      setBusy('');
    }
  };

  const head = (t: string) => <Text accessibilityRole="header" style={[s.head, { color: c.dim }]}>{t}</Text>;

  return (
    <View style={s.fill}>
      <Title>Настройки</Title>
      <ScrollView contentContainerStyle={s.list}>
        {head('Оформление')}
        <View style={s.chips}>{THEMES.map((t) => <Chip key={t.id} title={t.name} on={st.theme === t.id} onPress={() => changeSettings({ theme: t.id })} />)}</View>

        {head('Облако')}
        <Row icon={cloud.email ? 'cloud-done-outline' : 'cloud-outline'} title={cloud.email ? 'Облако подключено' : 'Подключить облако'}
          note={cloud.email ? (cloud.phase === 'error' ? 'Есть проблема, нажми, чтобы посмотреть' : cloud.email) : 'Копия архива и один архив на Android и iPhone'}
          onPress={() => router.push('/cloud')} />

        {head('Напоминания')}
        {web ? (
          <Text style={[s.help, { color: c.dim }]}>В браузере напоминания не приходят. Ближайшие сроки видны во вкладке «Сроки», а уведомления присылает приложение на Android.</Text>
        ) : <Row title="Напоминать о сроках" right={toggle(st.reminders, 'Напоминать о сроках', setReminders)} />}
        {st.reminders && !web ? (
          <View style={s.hours}>
            <Text style={[s.text, { color: c.text }]}>Время</Text>
            <View style={s.wrap}>{[8, 10, 13, 18, 21].map((h) => <Chip key={h} title={`${h}:00`} on={st.hour === h} onPress={() => changeSettings({ hour: h })} />)}</View>
          </View>
        ) : null}

        {web ? null : (
          <>
            {head('Защита')}
            <Row title="Открывать по отпечатку, лицу или PIN" right={toggle(st.lock, 'Блокировка приложения', setLock)} />
          </>
        )}

        {head('Автозаполнение')}
        <Row icon="sparkles-outline" title="ИИ-помощник" note={[st.llmModel && installed(st.llmModel) ? `Модель «${modelById(st.llmModel)?.name}» на телефоне${st.llmOn ? '' : ', выключена'}` : 'Быстрая сеть на телефоне', st.aiModel ? `облако ${providerName(st.aiModel)}` : ''].filter(Boolean).join(', ')} onPress={() => router.push('/ai')} />

        {head('Поиск')}
        <Row title="Читать фото и сканы сразу" note="Текст читается на телефоне. Для первого раза нужен интернет: скачаются языки, около 13 МБ." right={toggle(st.readPhotos, 'Читать фото и сканы сразу', (v) => changeSettings({ readPhotos: v }))} />

        {head('Резервная копия')}
        <Text style={[s.help, { color: c.dim }]}>{cloud.email
          ? 'Документы копируются в облако. ZIP пригодится как запасной вариант, его можно открыть на компьютере.'
          : web ? 'Документы хранятся только в этом браузере. Подключи облако или иногда сохраняй копию в «Файлы» или iCloud.'
          : 'Документы хранятся только на этом телефоне. Если удалить приложение, они пропадут: подключи облако или иногда сохраняй копию.'}</Text>
        <Row icon="archive-outline" title="Сохранить копию" note="ZIP с обычными папками и файлами. Он не зашифрован." onPress={busy ? undefined : backup} />
        <Row icon="refresh-outline" title="Восстановить из копии" onPress={busy ? undefined : restore} />
        {busy ? <Text accessibilityLiveRegion="polite" style={[s.help, { color: c.text }]}>{busy}</Text> : null}

        <Text style={[s.help, { color: c.dim, marginTop: 20 }]}>{`${docs.length} ${plural(docs.length, 'карточка', 'карточки', 'карточек')}, файлы занимают ${showSize(used)}`}</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingBottom: 40 },
  head: { fontSize: 15, fontWeight: '600', paddingHorizontal: 20, marginTop: 22, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 4 },
  hours: { paddingHorizontal: 20, paddingVertical: 12, gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 16 },
  help: { fontSize: 14, lineHeight: 20, paddingHorizontal: 20, paddingVertical: 4 },
});

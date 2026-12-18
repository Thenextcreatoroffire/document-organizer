import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { shareAchievements } from '../../src/actions';
import { AchievementCard } from '../../src/AchievementCard';
import { AttachSheet } from '../../src/AttachSheet';
import { inbox, useDocs } from '../../src/store';
import { useColors } from '../../src/theme';
import type { Picked } from '../../src/types';
import { Button, Chip, Empty, IconButton, Title } from '../../src/ui';

export default function Achievements() {
  const c = useColors();
  const docs = useDocs();
  const [subject, setSubject] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const all = useMemo(() => docs.filter((d) => d.achievement), [docs]);
  const subjects = useMemo(() => [...new Set(all.map((d) => d.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [all]);
  const active = subject && subjects.includes(subject) ? subject : null;
  const sections = useMemo(() => {
    const shown = all.filter((d) => !active || d.subject === active);
    return [...new Set(shown.map((d) => d.year))].sort((a, b) => b.localeCompare(a)).map((year) => ({
      title: year || 'Без года',
      data: shown.filter((d) => d.year === year).sort((a, b) => b.created - a.created),
    }));
  }, [all, active]);

  const create = (files: Picked[]) => {
    inbox.files = files;
    router.push({ pathname: '/edit', params: { achievement: '1' } });
  };

  return (
    <View style={s.fill}>
      <Title right={
        <View style={s.row}>
          {all.length ? <IconButton icon="share-outline" label="Поделиться списком достижений" onPress={() => shareAchievements(sections.flatMap((x) => x.data))} /> : null}
          {all.length ? <IconButton icon="add" size={28} label="Добавить достижение" onPress={() => setAdding(true)} /> : null}
        </View>
      }>Достижения</Title>
      <SectionList
        sections={sections}
        keyExtractor={(d) => d.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={s.list}
        ListHeaderComponent={subjects.length > 1 ? (
          <View style={s.chips}>
            <Chip title="Все" on={!active} onPress={() => setSubject(null)} />
            {subjects.map((x) => <Chip key={x} title={x} on={x === active} onPress={() => setSubject(x === active ? null : x)} />)}
          </View>
        ) : undefined}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[s.year, { color: c.dim }]}>{section.title}</Text>}
        renderItem={({ item }) => <AchievementCard doc={item} />}
        ListEmptyComponent={
          <Empty icon="ribbon-outline" title="Пока нет достижений" text="Добавь диплом или сертификат, и здесь появится карточка с результатом и годом.">
            <Button title="Добавить достижение" onPress={() => setAdding(true)} />
          </Empty>
        }
      />
      <AttachSheet open={adding} onClose={() => setAdding(false)} onPick={create} onSkip={() => create([])} />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  list: { paddingHorizontal: 20, paddingBottom: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  year: { fontSize: 15, fontWeight: '600', marginTop: 14, marginBottom: 8 },
});

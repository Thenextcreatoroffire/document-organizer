import { useMemo } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { DocRow } from '../../src/DocRow';
import { groupDeadlines } from '../../src/search';
import { useDocs } from '../../src/store';
import { useColors } from '../../src/theme';
import { Empty, Title } from '../../src/ui';

export default function Deadlines() {
  const c = useColors();
  const docs = useDocs();
  const sections = useMemo(() => groupDeadlines(docs), [docs]);
  return (
    <View style={s.fill}>
      <Title>Сроки</Title>
      <SectionList
        sections={sections}
        keyExtractor={(d) => d.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={s.list}
        renderSectionHeader={({ section }) => <Text accessibilityRole="header" style={[s.head, { color: c.dim }]}>{section.title}</Text>}
        renderItem={({ item }) => <DocRow doc={item} deadline />}
        ListEmptyComponent={<Empty icon="time-outline" title="Сроков пока нет" text="Укажи у документа дату «Действует до» или дедлайн заявки, и приложение напомнит заранее." />}
      />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingBottom: 32 },
  head: { fontSize: 15, fontWeight: '600', paddingHorizontal: 20, marginTop: 12, marginBottom: 2 },
});

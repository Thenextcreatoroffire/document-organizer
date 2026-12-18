import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { openDoc } from './actions';
import { daysLeft, leftText, showDate } from './format';
import { snippet } from './search';
import { useColors } from './theme';
import { FOLDERS, type Doc } from './types';
import { Thumb } from './ui';

export const DocRow = memo(function DocRow({ doc, query = '', deadline, onMenu }: {
  doc: Doc; query?: string; deadline?: boolean; onMenu?: (d: Doc) => void;
}) {
  const c = useColors();
  const left = daysLeft(doc.expires);
  const folder = FOLDERS.find((f) => f.id === doc.folder)?.name;
  const info = deadline
    ? `${leftText(left ?? 0)} · ${showDate(doc.expires)}`
    : [folder, doc.achievement && doc.result, ...doc.tags].filter(Boolean).join(' · ');
  const hit = query ? snippet(doc, query) : null;
  const soon = !deadline && left !== null && left <= 30;
  return (
    <Pressable
      onPress={() => openDoc(doc.id)}
      onLongPress={onMenu && (() => onMenu(doc))}
      accessibilityRole="button"
      accessibilityHint={onMenu ? 'Удерживай, чтобы открыть меню' : undefined}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: c.soft }]}>
      <Thumb file={doc.files[0]} />
      <View style={s.grow}>
        <Text numberOfLines={2} style={[s.title, { color: c.text }]}>{doc.title}</Text>
        <Text numberOfLines={1} style={[s.sub, { color: deadline && left! < 0 ? c.danger : c.dim }]}>{info}</Text>
        {hit ? (
          <Text numberOfLines={1} style={[s.sub, { color: c.dim }]}>
            {hit.before}<Text style={{ color: c.text, fontWeight: '600' }}>{hit.hit}</Text>{hit.after}
          </Text>
        ) : null}
        {soon ? <Text style={[s.sub, { color: left < 0 ? c.danger : c.text }]}>{left < 0 ? `Истёк ${leftText(left)}` : `Срок: ${leftText(left).toLowerCase()}`}</Text> : null}
      </View>
    </Pressable>
  );
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10, minHeight: 68 },
  grow: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '600', lineHeight: 21 },
  sub: { fontSize: 14, lineHeight: 19 },
});

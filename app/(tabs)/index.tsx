import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { confirmDelete, editDoc, share } from '../../src/actions';
import { AttachSheet } from '../../src/AttachSheet';
import { DocRow } from '../../src/DocRow';
import { Notice } from '../../src/Notice';
import { searchDocs, sortDocs } from '../../src/search';
import { changeSettings, inbox, useDocs, useSettings } from '../../src/store';
import { useColors } from '../../src/theme';
import { FOLDERS, type Doc, type FolderId, type Picked, type Settings } from '../../src/types';
import { Button, Chip, Empty, IconButton, Row, Sheet, Title } from '../../src/ui';

const SORTS: { id: Settings['sort']; name: string }[] = [
  { id: 'new', name: 'Сначала новые' },
  { id: 'name', name: 'По названию' },
  { id: 'expires', name: 'По сроку' },
];

export default function Documents() {
  const c = useColors();
  const docs = useDocs();
  const { sort } = useSettings();
  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim());
  const [folder, setFolder] = useState<FolderId | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [filters, setFilters] = useState(false);
  const [menu, setMenu] = useState<Doc | null>(null);

  const tags = useMemo(() => [...new Set(docs.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b)), [docs]);
  const activeTag = tag && tags.includes(tag) ? tag : null;
  const list = useMemo(
    () => sortDocs(searchDocs(docs, query).filter((d) => (!folder || d.folder === folder) && (!activeTag || d.tags.includes(activeTag))), sort),
    [docs, query, folder, activeTag, sort]
  );

  const create = (files: Picked[]) => {
    inbox.files = files;
    router.push({ pathname: '/edit', params: folder ? { folder } : {} });
  };
  const reset = () => { setText(''); setFolder(null); setTag(null); };

  return (
    <View style={s.fill}>
      <Title right={docs.length ? <IconButton icon={activeTag ? 'funnel' : 'funnel-outline'} label="Теги и порядок" size={22} onPress={() => setFilters(true)} /> : null}>Документы</Title>
      {docs.length ? (
        <>
          <View style={[s.search, { backgroundColor: c.soft }]}>
            <Ionicons name="search" size={18} color={c.dim} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Название, тег или текст в файле"
              placeholderTextColor={c.dim}
              selectionColor={c.text}
              accessibilityLabel="Поиск"
              returnKeyType="search"
              autoCorrect={false}
              style={[s.input, { color: c.text }]}
            />
            {text ? <IconButton icon="close-circle" label="Очистить поиск" size={18} color={c.dim} onPress={() => setText('')} /> : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.noGrow} contentContainerStyle={s.chips}>
            <Chip title="Все" on={!folder} onPress={() => setFolder(null)} />
            {FOLDERS.map((f) => <Chip key={f.id} title={f.name} on={folder === f.id} onPress={() => setFolder(folder === f.id ? null : f.id)} />)}
          </ScrollView>
          {activeTag ? (
            <Pressable onPress={() => setTag(null)} accessibilityRole="button" accessibilityLabel={`Убрать тег ${activeTag}`} style={s.tagLine}>
              <Text style={[s.dim, { color: c.dim }]}>Тег: <Text style={{ color: c.text }}>{activeTag}</Text></Text>
              <Ionicons name="close" size={16} color={c.dim} />
            </Pressable>
          ) : null}
        </>
      ) : null}
      <FlatList
        data={list}
        keyExtractor={(d) => d.id}
        renderItem={({ item }) => <DocRow doc={item} query={query} onMenu={setMenu} />}
        ListHeaderComponent={<Notice />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={s.list}
        ListEmptyComponent={
          docs.length ? (
            <Empty icon="search-outline" title="Ничего не нашлось" text={query ? 'Чтобы искать по тексту фото или скана, сначала распознай его в карточке документа.' : 'В этой папке пока пусто.'}>
              <Button kind="soft" title="Показать все" onPress={reset} />
            </Empty>
          ) : (
            <Empty icon="folder-open-outline" title="Здесь будут твои документы" text="Дипломы, справки, заявки. Если подключить облако в настройках, у архива будет копия.">
              <Button title="Добавить документ" onPress={() => setAdding(true)} />
            </Empty>
          )
        }
      />
      {docs.length ? (
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel="Добавить документ" style={({ pressed }) => [s.fab, { backgroundColor: c.button }, pressed && s.pressed]}>
          <Ionicons name="add" size={30} color={c.onButton} />
        </Pressable>
      ) : null}

      <AttachSheet open={adding} onClose={() => setAdding(false)} onPick={create} onSkip={() => create([])} />
      <Sheet open={filters} onClose={() => setFilters(false)} title="Порядок">
        {SORTS.map((o) => (
          <Row key={o.id} title={o.name} right={sort === o.id ? <Ionicons name="checkmark" size={22} color={c.text} /> : null} onPress={() => { changeSettings({ sort: o.id }); setFilters(false); }} />
        ))}
        {tags.length ? (
          <View style={s.tags}>
            <Text style={[s.dim, { color: c.dim }]}>Теги</Text>
            <View style={s.wrap}>{tags.map((t) => <Chip key={t} title={t} on={t === activeTag} onPress={() => { setTag(t === activeTag ? null : t); setFilters(false); }} />)}</View>
          </View>
        ) : null}
      </Sheet>
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu?.files[0] ? <Row icon="share-outline" title="Поделиться файлом" onPress={() => { const f = menu.files[0]; setMenu(null); setTimeout(() => share(f), 350); }} /> : null}
        <Row icon="create-outline" title="Изменить" onPress={() => { const id = menu!.id; setMenu(null); editDoc(id); }} />
        <Row icon="trash-outline" title="Удалить" danger onPress={() => { const d = menu!; setMenu(null); setTimeout(() => confirmDelete(d), 350); }} />
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  noGrow: { flexGrow: 0 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, paddingLeft: 14, borderRadius: 12, minHeight: 46 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  chips: { gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  tagLine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, minHeight: 36 },
  dim: { fontSize: 14 },
  list: { paddingBottom: 96 },
  fab: { position: 'absolute', right: 20, bottom: 20, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  tags: { padding: 20, gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { cancelDownload, download, installed, llmSupported, MODELS, removeModel, useDownload, type ModelId } from './llm';
import { changeSettings, useSettings } from './store';
import { useColors } from './theme';
import { Button, Row, Toggle } from './ui';

const gb = (n: number) => `${(n / 1e9).toFixed(n < 1e9 ? 2 : 1).replace('.', ',')} ГБ`;

/** Языковая модель на телефоне: выбор, загрузка, удаление */
export function ModelSection() {
  const c = useColors();
  const { llmModel, llmOn } = useSettings();
  const dl = useDownload();
  const p = (t: string) => <Text style={[s.text, { color: c.dim }]}>{t}</Text>;

  if (!llmSupported()) {
    return (
      <View style={s.part}>
        {p(Platform.OS === 'web'
          ? 'Языковая модель понимает документ целиком и пишет краткое содержание. Она работает только в приложении для телефона, а на сайте поля заполняет быстрая сеть.'
          : 'Языковая модель понимает документ целиком: пишет краткое содержание, точнее ставит название, результат и даты. Она работает только в собранном приложении (APK или сборка для iPhone), а сейчас приложение открыто в Expo Go.')}
      </View>
    );
  }

  const get = async (id: ModelId) => {
    if (await download(id)) changeSettings({ llmModel: id, llmOn: true });
  };
  const drop = (id: ModelId, name: string) => Alert.alert(`Удалить модель «${name}»?`, 'Освободится место на телефоне. Документы останутся, а модель можно скачать снова.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: () => { void removeModel(id); if (llmModel === id) changeSettings({ llmModel: '' }); } },
  ]);

  return (
    <>
      <View style={s.part}>
        {p('Понимает документ целиком: пишет краткое содержание, точнее ставит название, результат и даты. Работает на телефоне без интернета, файлы никуда не уходят. Интернет нужен один раз, чтобы скачать модель.')}
      </View>
      {MODELS.map((m) => {
        const has = installed(m.id);
        const busy = dl.busy === m.id;
        const chosen = has && llmModel === m.id;
        return (
          <View key={m.id} style={[s.model, { borderColor: chosen ? c.text : c.line }]}>
            <View style={s.line}>
              <View style={s.grow}>
                <Text style={[s.name, { color: c.text }]}>{`${m.name} · ${gb(m.size)}`}</Text>
                <Text style={[s.text, { color: c.dim }]}>{m.about}</Text>
              </View>
              {chosen ? <Ionicons name="checkmark-circle" size={26} color={c.on} accessibilityLabel="Выбрана" /> : null}
            </View>
            {busy ? (
              <View style={s.gap}>
                <View style={[s.bar, { backgroundColor: c.soft }]}>
                  <View style={[s.fill, { backgroundColor: c.on, width: `${Math.min(100, (dl.done / (dl.total || m.size)) * 100)}%` }]} />
                </View>
                <Text accessibilityLiveRegion="polite" style={[s.text, { color: c.text }]}>{`Скачано ${gb(dl.done)} из ${gb(dl.total || m.size)}. Не закрывай приложение.`}</Text>
                <Button kind="soft" title="Отменить" onPress={cancelDownload} />
              </View>
            ) : has ? (
              <View style={s.pair}>
                {chosen ? null : <View style={s.grow}><Button kind="soft" title="Выбрать" onPress={() => changeSettings({ llmModel: m.id, llmOn: true })} /></View>}
                <View style={s.grow}><Button kind="danger" title="Удалить" onPress={() => drop(m.id, m.name)} /></View>
              </View>
            ) : (
              <Button kind={dl.busy ? 'soft' : 'main'} disabled={!!dl.busy} icon="download-outline" title={`Скачать ${gb(m.size)}`} onPress={() => get(m.id)} />
            )}
          </View>
        );
      })}
      {dl.error ? <Text accessibilityLiveRegion="assertive" style={[s.text, s.pad, { color: c.danger }]}>{dl.error}</Text> : null}
      {llmModel && installed(llmModel) ? (
        <Row title="Читать новые документы моделью" note={llmOn ? 'Добавление файла займёт на 5–30 секунд дольше' : 'Поля заполняет только быстрая сеть'} right={<Toggle value={llmOn} label="Читать новые документы моделью" onChange={(v) => changeSettings({ llmOn: v })} />} />
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  part: { paddingHorizontal: 20, paddingVertical: 14, gap: 12 },
  pad: { paddingHorizontal: 20, paddingBottom: 8 },
  text: { fontSize: 15, lineHeight: 22 },
  name: { fontSize: 17, fontWeight: '600' },
  model: { marginHorizontal: 20, marginBottom: 12, padding: 16, borderRadius: 14, borderWidth: 1.5, gap: 12 },
  line: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  grow: { flex: 1 },
  gap: { gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});

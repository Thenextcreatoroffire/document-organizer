import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { AI_ERRORS, AiError, connect, disconnect, providerName } from '../src/ai';
import { FormScreen } from '../src/FormScreen';
import { ModelSection } from '../src/ModelSection';
import { changeSettings, useSettings } from '../src/store';
import { useColors } from '../src/theme';
import { Button, Field, Row, Toggle } from '../src/ui';

export default function AiScreen() {
  const c = useColors();
  const { aiModel, aiAuto } = useSettings();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const model = await connect(key);
      changeSettings({ aiModel: model });
      setKey('');
    } catch (e) {
      setError(e instanceof AiError ? AI_ERRORS[e.code] : 'Не получилось сохранить ключ.');
    } finally {
      setBusy(false);
    }
  };
  const remove = () => Alert.alert('Отключить облачный ИИ?', 'Ключ удалится с телефона. Документы останутся на месте.', [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Отключить', style: 'destructive', onPress: () => { disconnect().catch(() => {}); changeSettings({ aiModel: '' }); } },
  ]);

  const p = (t: string) => <Text style={[s.text, { color: c.dim }]}>{t}</Text>;

  return (
    <>
      <Stack.Screen options={{ headerTitle: 'ИИ-помощник' }} />
      <FormScreen footer={aiModel
        ? <Button kind="danger" title="Отключить облачный ИИ" onPress={remove} />
        : (
          <>
            {error ? <Text accessibilityLiveRegion="assertive" style={[s.error, { color: c.danger }]}>{error}</Text> : null}
            <Button kind={key.trim() ? 'main' : 'soft'} title={busy ? 'Проверяю ключ…' : 'Подключить облачный ИИ'} busy={busy} disabled={!key.trim()} onPress={save} />
          </>
        )}>
        <Text style={[s.big, { color: c.text }]}>Быстрая сеть</Text>
        <View style={s.part}>
          {p('Всегда включена. За доли секунды ставит папку, предмет, результат и даты. Работает на телефоне без интернета.')}
          {p('Она учится на твоём архиве. Если переложить документ в другую папку, похожие попадут туда же.')}
          {p('Когда нейросеть не уверена, она не угадывает, а просит выбрать папку.')}
        </View>
        <View style={[s.rule, { backgroundColor: c.line }]} />
        <Text style={[s.sub, s.pad, { color: c.text }]}>Модель на телефоне</Text>
        <ModelSection />
        <View style={[s.rule, { backgroundColor: c.line }]} />
        <Text style={[s.sub, s.pad, { color: c.text }]}>{aiModel ? `Подключён ${providerName(aiModel)}` : 'Облачный ИИ, по желанию'}</Text>
        {aiModel ? (
          <>
            <View style={s.part}>{p(`Модель ${aiModel}. Лучше понимает сложные и необычные документы.`)}</View>
            <Row title="Спрашивать сразу" note={aiAuto ? 'Каждый новый файл отправляется в облако' : 'Только по кнопке «Прочитать ещё раз»'} right={<Toggle value={aiAuto} label="Спрашивать сразу" onChange={(v) => changeSettings({ aiAuto: v })} />} />
          </>
        ) : (
          <>
            <View style={s.part}>
              {p('Можно подключить Gemini или Claude своим ключом. Они лучше понимают сложные документы, но файл уходит в интернет.')}
              <Field label="Ключ" value={key} onChangeText={setKey} placeholder="Вставь ключ сюда" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" />
            </View>
            <Row icon="open-outline" title="Получить ключ Gemini" note="Есть бесплатный лимит. По правилам Google — с 18 лет." onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} />
            <Row icon="open-outline" title="Получить ключ Claude" note="Платно, по количеству запросов" onPress={() => Linking.openURL('https://platform.claude.com/settings/keys')} />
          </>
        )}
        <View style={s.part}>
          {p('В облако уходит текст файла, а для фото и сканов — картинка первых страниц. На бесплатном лимите Google может использовать присланное для улучшения своих сервисов и просит не отправлять личные данные.')}
          {p('Паспорт или удостоверение в текстовом файле приложение старается узнать и не отправляет. По фотографии оно этого понять не может.')}
        </View>
      </FormScreen>
    </>
  );
}

const s = StyleSheet.create({
  part: { paddingHorizontal: 20, paddingVertical: 14, gap: 12 },
  text: { fontSize: 15, lineHeight: 22 },
  sub: { fontSize: 16, fontWeight: '600' },
  big: { fontSize: 22, fontWeight: '700', paddingHorizontal: 20, paddingTop: 12 },
  pad: { paddingHorizontal: 20, paddingTop: 18 },
  rule: { height: StyleSheet.hairlineWidth, marginHorizontal: 20 },
  error: { fontSize: 15 },
});

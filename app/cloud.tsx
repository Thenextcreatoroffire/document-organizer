import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { CloudError, cloudUsage, resetPassword, setPassword, signIn, signOut, signUp, syncNow, useCloud } from '../src/cloud';
import { CLOUD_LIMIT } from '../src/cloudConfig';
import { plural, showSize } from '../src/format';
import { FormScreen } from '../src/FormScreen';
import { useDocs } from '../src/store';
import { useColors } from '../src/theme';
import { Button, Chip, Field, Row } from '../src/ui';

type Mode = 'in' | 'up' | 'reset';

const when = (t: number) => {
  const d = new Date(t);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString() ? `сегодня в ${time}` : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} в ${time}`;
};

export default function CloudScreen() {
  const c = useColors();
  const cloud = useCloud();
  const docs = useDocs();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [newPass, setNewPass] = useState('');

  const p = (t: string) => <Text style={[s.text, { color: c.dim }]}>{t}</Text>;
  const device = Platform.OS === 'web' ? 'этом устройстве' : 'этом телефоне';

  const go = async () => {
    setError('');
    setInfo('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Впиши почту.');
    if (mode !== 'reset' && pass.length < 8) return setError('Пароль нужен хотя бы из 8 символов.');
    setBusy(true);
    try {
      if (mode === 'in') await signIn(email, pass);
      else if (mode === 'up') {
        if (await signUp(email, pass)) {
          setMode('in');
          setInfo(`Письмо отправлено на ${email.trim()}. Открой его и нажми ссылку, потом вернись сюда и нажми «Войти».`);
        }
      } else {
        await resetPassword(email);
        setMode('in');
        setInfo('Письмо со ссылкой отправлено. Ссылка откроет сайт архива уже со входом: там можно задать новый пароль.');
      }
    } catch (e) {
      setError(e instanceof CloudError ? e.message : 'Не получилось. Проверь интернет.');
    } finally {
      setBusy(false);
    }
  };

  const leave = () => Alert.alert('Выйти из облака?', `Документы останутся на ${device}, но перестанут копироваться.`, [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Выйти', style: 'destructive', onPress: () => { void signOut(); } },
  ]);

  const changePass = async () => {
    if (newPass.length < 8) return Alert.alert('Слишком короткий', 'Нужно хотя бы 8 символов.');
    try {
      await setPassword(newPass);
      setNewPass('');
      Alert.alert('Пароль изменён');
    } catch (e) {
      Alert.alert('Не получилось', e instanceof CloudError ? e.message : 'Проверь интернет.');
    }
  };

  /* ---------- уже вошёл ---------- */
  if (cloud.email) {
    const use = cloudUsage();
    const local = docs.filter((d) => d.localOnly).length;
    const status = cloud.phase === 'sync' ? 'Синхронизирую…'
      : cloud.phase === 'error' ? cloud.error
      : cloud.waiting ? `Скачиваю файлы: ${cloud.waiting}`
      : cloud.last ? `Всё сохранено, ${when(cloud.last)}` : 'Ждёт синхронизации';
    return (
      <>
        <Stack.Screen options={{ headerTitle: 'Облако' }} />
        <FormScreen footer={<Button kind="soft" icon="sync-outline" busy={cloud.phase === 'sync'} disabled={cloud.phase === 'sync'} title="Синхронизировать сейчас" onPress={() => { void syncNow(); }} />}>
          <View style={s.part}>
            <Text style={[s.big, { color: c.text }]}>{cloud.email}</Text>
            <Text accessibilityLiveRegion="polite" style={[s.text, { color: cloud.phase === 'error' ? c.danger : c.text }]}>{status}</Text>
          </View>
          <Row icon="cloud-done-outline" title={`В облаке ${use.docs} ${plural(use.docs, 'карточка', 'карточки', 'карточек')}`}
            note={`Файлы занимают ${showSize(use.bytes)} из 1 ГБ бесплатных${use.bytes > CLOUD_LIMIT * 0.9 ? '. Место почти закончилось' : ''}`} />
          {local ? <Row icon="phone-portrait-outline" title={`Только на ${device}: ${local}`} note="Эти карточки в облако не отправляются" /> : null}
          <View style={s.part}>
            {p('Каждый документ хранится здесь и в облаке. Если телефон потеряется или браузер на iPhone сотрёт данные, войди этой почтой, и архив скачается обратно.')}
            {p('Войди той же почтой на другом телефоне или на сайте, и там появятся те же документы.')}
            {p('Бесплатный проект Supabase засыпает, если неделю никто не заходил. Документы при этом не пропадают: открой supabase.com, выбери проект document-organizer и нажми Restore.')}
          </View>
          <View style={s.part}>
            <Field label="Новый пароль" value={newPass} onChangeText={setNewPass} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
            {newPass ? <Button kind="soft" title="Сменить пароль" onPress={changePass} /> : null}
          </View>
          <View style={s.part}>
            <Button kind="danger" icon="log-out-outline" title="Выйти из облака" onPress={leave} />
          </View>
        </FormScreen>
      </>
    );
  }

  /* ---------- вход и регистрация ---------- */
  return (
    <>
      <Stack.Screen options={{ headerTitle: 'Облако' }} />
      <FormScreen footer={
        <>
          {error ? <Text accessibilityLiveRegion="assertive" style={[s.text, { color: c.danger }]}>{error}</Text> : null}
          <Button busy={busy} disabled={busy} onPress={go}
            title={busy ? 'Подожди…' : mode === 'in' ? 'Войти' : mode === 'up' ? 'Создать аккаунт' : 'Прислать ссылку'} />
        </>
      }>
        <View style={s.part}>
          {p('Облако хранит копию архива. Документы не пропадут, даже если сменить телефон или iPhone очистит данные сайта. И один архив будет и на Android, и на iPhone.')}
        </View>
        <View style={[s.chips, { paddingHorizontal: 20 }]}>
          <Chip title="Вход" on={mode === 'in'} onPress={() => { setMode('in'); setError(''); }} />
          <Chip title="Новый аккаунт" on={mode === 'up'} onPress={() => { setMode('up'); setError(''); setInfo(''); }} />
        </View>
        <View style={s.part}>
          {info ? <Text accessibilityLiveRegion="polite" style={[s.text, { color: c.text }]}>{info}</Text> : null}
          <Field label="Почта" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
          {mode === 'reset' ? null : (
            <Field label="Пароль" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" autoCorrect={false}
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'} textContentType={mode === 'up' ? 'newPassword' : 'password'}
              placeholder={mode === 'up' ? 'Хотя бы 8 символов' : undefined} />
          )}
          {mode === 'in' ? <Chip title="Забыл пароль" onPress={() => { setMode('reset'); setError(''); setInfo(''); }} /> : null}
          {mode === 'up' ? p('Supabase пришлёт письмо для подтверждения почты. Пока своя почтовая служба не настроена, письма приходят только на почту, с которой ты входишь на supabase.com.') : null}
        </View>
        <View style={s.part}>
          {p('Файлы лежат в закрытом хранилище: открыть их можно только с твоим паролем. Карточки с пометкой «Только на этом устройстве» в облако не уходят. Так удобно хранить паспорт.')}
        </View>
      </FormScreen>
    </>
  );
}

const s = StyleSheet.create({
  part: { paddingHorizontal: 20, paddingVertical: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 15, lineHeight: 22 },
  big: { fontSize: 22, fontWeight: '700' },
});

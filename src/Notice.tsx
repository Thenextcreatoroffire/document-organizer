import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useCloud } from './cloud';
import { getKv, setKv } from './db';
import { useDocs } from './store';
import { useColors } from './theme';
import { IconButton } from './ui';

const MONTH = 30 * 86400000;

/** Сайт на iPhone открыт в Safari, а не с экрана «Домой» */
export function inSafariTab() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const home = (navigator as { standalone?: boolean }).standalone || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !home;
}

/** Подсказки над списком: установить сайт, подключить облако, сохранить копию */
export function Notice() {
  const c = useColors();
  const cloud = useCloud();
  const docs = useDocs();
  const [, redraw] = useState(0);
  const hide = (key: string, value: unknown) => { setKv(key, value); redraw((n) => n + 1); };

  const now = Date.now();
  if (!getKv('first-use', 0)) setKv('first-use', now);

  let icon: 'phone-portrait-outline' | 'cloud-offline-outline' | 'alert-circle-outline' = 'phone-portrait-outline';
  let text = '';
  let onPress: (() => void) | undefined;
  let close: (() => void) | undefined;

  if (inSafariTab() && !getKv('hide-install', false)) {
    text = 'Добавь архив на экран «Домой»: кнопка «Поделиться», затем «На экран „Домой“». Оттуда Safari не стирает документы, и архив работает без интернета.';
    close = () => hide('hide-install', true);
  } else if (cloud.email && cloud.phase === 'error') {
    icon = 'alert-circle-outline';
    text = `Облако: ${cloud.error}`;
    onPress = () => router.push('/cloud');
  } else if (!cloud.email && docs.length && now - Math.max(getKv('last-backup', 0), getKv('first-use', now), getKv('hide-backup', 0)) > MONTH) {
    icon = 'cloud-offline-outline';
    text = 'Копии архива больше месяца нет. Подключи облако или сохрани ZIP в настройках.';
    onPress = () => router.push('/cloud');
    close = () => hide('hide-backup', now);
  }
  if (!text) return null;

  return (
    <View style={[s.box, { backgroundColor: c.soft }]}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} style={s.body}>
        <Ionicons name={icon} size={22} color={c.text} />
        <Text style={[s.text, { color: c.text }]}>{text}</Text>
      </Pressable>
      {close ? <IconButton icon="close" size={20} color={c.dim} label="Скрыть подсказку" onPress={close} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', marginHorizontal: 20, marginBottom: 12, borderRadius: 12, paddingLeft: 14, paddingVertical: 4 },
  body: { flex: 1, flexDirection: 'row', gap: 10, paddingVertical: 10, paddingRight: 4 },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
});

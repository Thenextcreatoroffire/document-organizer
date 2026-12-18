import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { openDoc } from './actions';
import { useUri } from './files';
import { isImage } from './format';
import type { Doc } from './types';

/** Карточка достижения: на весь фон фото диплома, поверх него результат и предмет */
export const AchievementCard = memo(function AchievementCard({ doc }: { doc: Doc }) {
  const photo = useUri(doc.files.map((f) => (isImage(f) ? f.path : f.thumb)).find(Boolean));
  const result = doc.result || 'Сертификат';
  return (
    <Pressable
      onPress={() => openDoc(doc.id)}
      accessibilityRole="button"
      accessibilityLabel={[result, doc.subject, doc.title, doc.year].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.card, pressed && s.pressed]}>
      {photo ? <Image source={{ uri: photo }} style={s.fill} contentFit="cover" contentPosition={{ top: '15%', left: '50%' }} recyclingKey={photo} transition={150} /> : null}
      {/* Затемнение держит белый текст читаемым даже на белом бланке */}
      <LinearGradient colors={photo ? ['rgba(16,17,22,0.12)', 'rgba(16,17,22,0.42)', 'rgba(16,17,22,0.9)', 'rgba(16,17,22,0.97)'] : ['#3A3D47', '#33363F', '#2B2D35', '#1F2026']} locations={[0, 0.3, 0.56, 1]} style={s.fill} />
      {photo ? null : <Ionicons name="ribbon" size={150} color="rgba(255,255,255,0.07)" style={s.mark} />}
      <View style={s.text}>
        <Text numberOfLines={2} style={s.result}>{result}</Text>
        {doc.subject ? <Text numberOfLines={1} style={s.subject}>{doc.subject}</Text> : null}
        <Text numberOfLines={doc.subject ? 1 : 2} style={s.title}>{doc.title}</Text>
      </View>
    </Pressable>
  );
});

const s = StyleSheet.create({
  card: { height: 216, borderRadius: 20, overflow: 'hidden', marginBottom: 12, backgroundColor: '#1F2026', justifyContent: 'flex-end' },
  pressed: { opacity: 0.8 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  mark: { position: 'absolute', right: -18, top: -6 },
  text: { padding: 18, gap: 2 },
  result: { color: '#FFFFFF', fontSize: 28, lineHeight: 33, fontWeight: '800' },
  subject: { color: '#FFFFFF', fontSize: 18, lineHeight: 24, fontWeight: '600' },
  title: { color: '#E2E3E8', fontSize: 14, lineHeight: 20, marginTop: 2 },
});

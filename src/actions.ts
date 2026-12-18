import { router } from 'expo-router';
import { Alert, Share } from 'react-native';
import { shareFile } from './files';
import { achievementLine } from './format';
import { pauseLock } from './lock';
import { removeDoc } from './store';
import type { Doc, FileRef } from './types';

export const openDoc = (id: string) => router.push({ pathname: '/doc/[id]', params: { id } });
export const editDoc = (id: string) => router.push({ pathname: '/edit', params: { id } });

export async function share(f: FileRef) {
  try {
    await shareFile(f);
  } catch {
    Alert.alert('Не получилось поделиться', 'Попробуй ещё раз.');
  }
}

export function shareText(message: string) {
  pauseLock(() => Share.share({ message })).catch(() => {});
}

export const shareAchievements = (docs: Doc[]) => shareText(docs.map((d) => `• ${achievementLine(d)}`).join('\n'));

export function confirmDelete(d: Doc, after?: () => void) {
  Alert.alert('Удалить документ?', `«${d.title}» и прикреплённые файлы удалятся без возможности вернуть.`, [
    { text: 'Отмена', style: 'cancel' },
    { text: 'Удалить', style: 'destructive', onPress: () => { after?.(); removeDoc(d.id); } },
  ]);
}

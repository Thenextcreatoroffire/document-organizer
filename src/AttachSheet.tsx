import { Alert, Linking, Platform } from 'react-native';
import { PermissionError, pickDocuments, pickPhotos, takePhoto } from './files';
import type { Picked } from './types';
import { Row, Sheet } from './ui';

export function AttachSheet({ open, onClose, onPick, onSkip }: {
  open: boolean; onClose: () => void; onPick: (files: Picked[]) => void; onSkip?: () => void;
}) {
  // Окно выбора открывается после того, как меню закрылось, иначе iPhone его не покажет
  const start = (pick: () => Promise<Picked[]>) => {
    onClose();
    const go = async () => {
      try {
        const files = await pick();
        if (files.length) onPick(files);
      } catch (e) {
        if (e instanceof PermissionError) {
          Alert.alert('Нет доступа к камере', 'Разреши камеру в настройках телефона, чтобы фотографировать документы.', [
            { text: 'Отмена', style: 'cancel' },
            { text: 'Настройки', onPress: () => Linking.openSettings() },
          ]);
        } else Alert.alert('Не получилось прочитать файл', `Если он лежит в облаке, сначала скачай его на телефон.\n\n${e instanceof Error ? e.message : ''}`);
      }
    };
    // Браузер открывает окно выбора только прямо по нажатию
    if (Platform.OS === 'web') void go();
    else setTimeout(go, 350);
  };
  return (
    <Sheet open={open} onClose={onClose}>
      <Row icon="camera-outline" title="Сфотографировать" onPress={() => start(takePhoto)} />
      <Row icon="images-outline" title="Выбрать из галереи" onPress={() => start(pickPhotos)} />
      <Row icon="document-attach-outline" title="Выбрать файл" note="PDF, Word, Excel и другие" onPress={() => start(pickDocuments)} />
      {onSkip ? <Row icon="create-outline" title="Добавить без файла" onPress={() => { onClose(); onSkip(); }} /> : null}
    </Sheet>
  );
}

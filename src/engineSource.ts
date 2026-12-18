import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

let html: Promise<string> | null = null;

/** Загружает страницу просмотра из самого приложения, интернет не нужен */
export function engineHtml() {
  html ??= (async () => {
    const a = Asset.fromModule(require('../assets/engine.html'));
    await a.downloadAsync();
    return new File(a.localUri!).text();
  })().catch((e) => {
    html = null;
    throw e;
  });
  return html;
}

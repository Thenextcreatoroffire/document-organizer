import { Asset } from 'expo-asset';

let html: Promise<string> | null = null;

/** Та же страница, что и в приложении: PDF, распознавание текста, Word и Excel */
export function engineHtml() {
  html ??= fetch(Asset.fromModule(require('../assets/engine.html')).uri)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .catch((e) => { html = null; throw e; });
  return html;
}

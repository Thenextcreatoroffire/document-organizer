import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { share } from '../src/actions';
import { feed } from '../src/engine';
import { engineHtml } from '../src/engineSource';
import { openElsewhere } from '../src/files';
import { useDoc } from '../src/store';
import { useColors } from '../src/theme';
import { Button, Empty, IconButton } from '../src/ui';

/** Просмотр PDF, фото и текста на весь экран. Увеличение двумя пальцами. */
export default function Viewer() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const p = useLocalSearchParams<{ doc: string; file: string }>();
  const file = useDoc(p.doc)?.files.find((f) => f.id === p.file);
  const [html, setHtml] = useState('');
  const [state, setState] = useState<'loading' | 'ok' | 'password' | 'failed'>('loading');
  const ref = useRef<WebView<object>>(null);

  useEffect(() => { engineHtml().then(setHtml, () => setState('failed')); }, []);

  if (!file) return <Empty icon="document-outline" title="Файл удалён" text="Его больше нет в архиве." />;

  const onMessage = (raw: string) => {
    const m = JSON.parse(raw);
    if (m.ready) feed((js) => ref.current?.injectJavaScript(js), 1, 'view', file).catch(() => setState('failed'));
    else if (m.ok) setState('ok');
    else if (m.ok === false) setState(m.error === 'password' ? 'password' : 'failed');
  };

  return (
    <View style={[s.fill, { paddingBottom: bottom }]}>
      <Stack.Screen options={{ headerTitle: file.name, headerTitleStyle: { fontSize: 16 }, headerRight: () => <IconButton icon="share-outline" label="Поделиться" onPress={() => share(file)} /> }} />
      {state === 'password' || state === 'failed' ? (
        <Empty icon="alert-circle-outline" title={state === 'password' ? 'PDF закрыт паролем' : 'Не получилось показать файл'} text="Попробуй открыть его в другой программе.">
          <Button title="Открыть в другой программе" onPress={() => { openElsewhere(file).catch(() => share(file)); }} />
        </Empty>
      ) : html ? (
        <WebView<object>
          ref={ref}
          originWhitelist={['*']}
          source={{ html, baseUrl: 'https://localhost/' }}
          onMessage={(e) => onMessage(e.nativeEvent.data)}
          onContentProcessDidTerminate={() => setState('failed')}
          onRenderProcessGone={() => setState('failed')}
          setDisplayZoomControls={false}
          style={{ backgroundColor: c.soft }}
        />
      ) : null}
      {state === 'loading' ? <View style={s.wait} pointerEvents="none"><ActivityIndicator size="large" color={c.text} /></View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  wait: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});

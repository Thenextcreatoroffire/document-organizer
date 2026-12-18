import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { engineLost, engineMessage, engineReady, onNeedEngine } from './engine';
import { engineHtml } from './engineSource';

/** Невидимая страница. Появляется, только когда нужно прочитать файл. */
export function EngineHost() {
  const [html, setHtml] = useState('');
  const [run, setRun] = useState(0);
  const ref = useRef<WebView<object>>(null);

  useEffect(() => {
    onNeedEngine(() => { engineHtml().then(setHtml, () => {}); });
    return () => onNeedEngine(() => {});
  }, []);

  if (!html) return null;
  const restart = () => {
    engineLost();
    setRun((n) => n + 1);
  };
  return (
    <View style={s.box} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView<object>
        key={run}
        ref={ref}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://localhost/' }}
        onMessage={(e) => {
          const raw = e.nativeEvent.data;
          if (raw === '{"ready":true}') engineReady((js) => ref.current?.injectJavaScript(js));
          else engineMessage(raw);
        }}
        onContentProcessDidTerminate={restart}
        onRenderProcessGone={restart}
      />
    </View>
  );
}

const s = StyleSheet.create({ box: { position: 'absolute', width: 2, height: 2, opacity: 0.01, left: 0, bottom: 0 } });

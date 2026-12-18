import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { lockPaused, unlock } from './lock';
import { getState, useSettings } from './store';
import { useColors } from './theme';
import { Button } from './ui';

const GRACE = 30000; // можно ненадолго выйти из приложения и вернуться без проверки

export function LockGate({ children }: { children: ReactNode }) {
  const c = useColors();
  const { lock } = useSettings();
  const [locked, setLocked] = useState(() => getState().settings.lock);
  const [covered, setCovered] = useState(false);
  const left = useRef(0);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (await unlock()) setLocked(false);
    } catch {
      // остаётся кнопка «Открыть»
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    if (getState().settings.lock) ask();
    const sub = AppState.addEventListener('change', (st) => {
      const on = getState().settings.lock;
      if (st === 'active') {
        setCovered(false);
        if (on && left.current && Date.now() - left.current > GRACE) {
          setLocked(true);
          ask();
        }
        left.current = 0;
      } else if (on && !lockPaused()) {
        setCovered(true);
        if (st === 'background') left.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [ask]);

  const hidden = lock && (locked || covered);
  return (
    <View style={s.fill}>
      <View style={s.fill} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>{children}</View>
      {hidden ? (
        <View style={[s.cover, { backgroundColor: c.bg }]}>
          <Ionicons name="lock-closed-outline" size={44} color={c.text} />
          {locked ? (
            <>
              <Text style={[s.text, { color: c.text }]}>Документы закрыты</Text>
              <Button title="Открыть" onPress={ask} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 16 },
  text: { fontSize: 20, fontWeight: '600' },
});

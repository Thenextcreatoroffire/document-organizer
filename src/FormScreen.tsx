import { createContext, useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from './theme';

export type Box = ComponentRef<typeof View>;

/** Поле ввода сообщает форме, что его выбрали, и форма прокручивается к нему */
export const FormContext = createContext<(field: Box | null) => void>(() => {});

/**
 * Форма, которая дружит с клавиатурой: пока человек печатает, кнопка снизу прячется,
 * а выбранное поле стоит на виду. Высота считается по реальному положению на экране,
 * поэтому неважно, сжал ли Android окно сам.
 */
export function FormScreen({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const root = useRef<Box>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const field = useRef<Box | null>(null);
  const offset = useRef(0);
  const keyTop = useRef<number | null>(null);
  const [typing, setTyping] = useState(false);
  const [gap, setGap] = useState(0);

  const show = useCallback(() => {
    const top = keyTop.current;
    if (top === null || !root.current || !field.current) return;
    root.current.measureInWindow((_x, y, _w, h) => {
      const end = Math.min(y + h, top);
      field.current?.measureInWindow((_fx, fy, _fw, fh) => {
        const room = end - y;
        const hidden = fy < y + 12 || fy + fh > end - 16;
        // Ставим поле в верхнюю треть свободного места: так видно и его, и соседей
        if (hidden) scroll.current?.scrollTo({ y: Math.max(0, offset.current + fy - y - Math.max(12, Math.min(room / 3, room - fh - 24))), animated: true });
      });
    });
  }, []);

  const settle = useCallback(() => {
    if (keyTop.current === null) return setGap(0);
    root.current?.measureInWindow((_x, y, _w, h) => {
      if (keyTop.current !== null) setGap(Math.max(0, Math.round(y + h - keyTop.current)));
      show();
    });
  }, [show]);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    let timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
        keyTop.current = e.endCoordinates.screenY;
        setTyping(true);
        stop();
        timers = [0, 120, 320].map((t) => setTimeout(settle, t)); // окно может сжаться с задержкой
      }),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
        stop();
        keyTop.current = null;
        field.current = null;
        setTyping(false);
        setGap(0);
      }),
    ];
    return () => { stop(); subs.forEach((x) => x.remove()); };
  }, [settle]);

  const focus = useCallback((v: Box | null) => {
    field.current = v;
    if (keyTop.current !== null) setTimeout(show, 60);
  }, [show]);

  return (
    <FormContext.Provider value={focus}>
      <View ref={root} collapsable={false} onLayout={settle} style={[s.fill, { paddingBottom: gap }]}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
          contentContainerStyle={{ paddingBottom: typing ? 160 : 24 }}>
          {children}
        </ScrollView>
        {typing ? null : <View style={[s.foot, { paddingBottom: bottom + 12, backgroundColor: c.bg, borderTopColor: c.line }]}>{footer}</View>}
      </View>
    </FormContext.Provider>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  foot: { paddingHorizontal: 20, paddingTop: 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
});

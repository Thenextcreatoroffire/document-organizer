import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUri } from './files';
import { badge, isImage } from './format';
import { FormContext, type Box } from './FormScreen';
import { useColors } from './theme';
import type { FileRef } from './types';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Title({ children, right }: { children: string; right?: ReactNode }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.title, { paddingTop: top + 12 }]}>
      <Text style={[s.titleText, { color: c.text }]} accessibilityRole="header">{children}</Text>
      {right}
    </View>
  );
}

export function IconButton({ icon, label, onPress, color, size = 24 }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}>
      <Ionicons name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  );
}

export function Button({ title, onPress, kind = 'main', icon, busy, disabled }: {
  title: string; onPress: () => void; kind?: 'main' | 'soft' | 'danger'; icon?: IconName; busy?: boolean; disabled?: boolean;
}) {
  const c = useColors();
  const fg = kind === 'main' ? c.onButton : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(busy || disabled), busy: !!busy }}
      style={({ pressed }) => [s.btn, { backgroundColor: kind === 'main' ? c.button : c.soft }, (pressed || disabled) && s.pressed]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={[s.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ title, on, onPress }: { title: string; on?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[s.chip, { backgroundColor: on ? c.button : c.soft }]}>
      <Text style={[s.chipText, { color: on ? c.onButton : c.text }]}>{title}</Text>
    </Pressable>
  );
}

/** Переключатель. Белый кружок хорошо виден на обоих фонах и в обеих темах. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [value, x]);
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} hitSlop={10}
      style={[s.track, { backgroundColor: value ? c.on : c.off }]}>
      <Animated.View style={[s.knob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }) }] }]} />
    </Pressable>
  );
}

export function Field({ label, onFocus, ...p }: { label?: string } & TextInputProps) {
  const c = useColors();
  const box = useRef<Box>(null);
  const reveal = useContext(FormContext);
  return (
    <View ref={box} collapsable={false} style={s.field}>
      {label ? <Text style={[s.label, { color: c.dim }]}>{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.dim}
        selectionColor={c.dim}
        cursorColor={c.text}
        {...p}
        onFocus={(e) => { reveal(box.current); onFocus?.(e); }}
        style={[s.input, { backgroundColor: c.soft, color: c.text }, p.multiline && s.multi, p.style]}
      />
    </View>
  );
}

export function Row({ title, note, icon, right, onPress, danger }: {
  title: string; note?: string; icon?: IconName; right?: ReactNode; onPress?: () => void; danger?: boolean;
}) {
  const c = useColors();
  const body = (
    <>
      {icon ? <Ionicons name={icon} size={22} color={danger ? c.danger : c.text} /> : null}
      <View style={s.grow}>
        <Text style={[s.rowText, { color: danger ? c.danger : c.text }]}>{title}</Text>
        {note ? <Text style={[s.small, { color: c.dim }]}>{note}</Text> : null}
      </View>
      {right}
    </>
  );
  const line = { borderBottomColor: c.line };
  if (!onPress) return <View style={[s.row, line]}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, line, pressed && s.pressed]}>{body}</Pressable>
  );
}

/** Меню снизу экрана */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={s.sheetWrap}>
        <Pressable style={s.shade} onPress={onClose} accessibilityRole="button" accessibilityLabel="Закрыть" />
        <View style={[s.sheet, { backgroundColor: c.bg, paddingBottom: bottom + 12 }]}>
          {title ? <Text numberOfLines={1} style={[s.sheetTitle, { color: c.dim }]}>{title}</Text> : null}
          <ScrollView bounces={false}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={s.empty}>
      <Ionicons name={icon} size={44} color={c.dim} />
      <Text style={[s.emptyTitle, { color: c.text }]}>{title}</Text>
      <Text style={[s.emptyText, { color: c.dim }]}>{text}</Text>
      {children}
    </View>
  );
}

export function Thumb({ file, size = 48 }: { file?: FileRef; size?: number }) {
  const c = useColors();
  const box = { width: size, height: size, borderRadius: 8, backgroundColor: c.soft, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line };
  const path = file && (file.thumb ?? (isImage(file) ? file.path : undefined));
  const uri = useUri(path);
  if (uri) return <Image source={{ uri }} style={box} contentFit="cover" contentPosition="top" recyclingKey={path} transition={100} />;
  return (
    <View style={[box, s.center]}>
      {file ? <Text style={[s.badge, { color: c.dim }]}>{badge(file)}</Text> : <Ionicons name="document-outline" size={size * 0.45} color={c.dim} />}
    </View>
  );
}

const s = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12, minHeight: 56 },
  titleText: { fontSize: 30, fontWeight: '700', flexShrink: 1 },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  btn: { minHeight: 50, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '500' },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' },
  field: { gap: 6 },
  label: { fontSize: 14 },
  input: { minHeight: 48, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  multi: { minHeight: 88, textAlignVertical: 'top' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { fontSize: 16 },
  small: { fontSize: 14, marginTop: 2 },
  grow: { flex: 1 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 12, maxHeight: '80%' },
  sheetTitle: { fontSize: 14, paddingHorizontal: 20, paddingVertical: 8 },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 56, gap: 8 },
  emptyTitle: { fontSize: 20, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  emptyText: { fontSize: 16, lineHeight: 23, textAlign: 'center', marginBottom: 12 },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { fontSize: 12, fontWeight: '700' },
});

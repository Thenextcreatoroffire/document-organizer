import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { fromIso, MONTH_NAMES, showDate, toIso } from './format';
import { useColors } from './theme';
import { Chip, IconButton, Sheet } from './ui';

export type Quick = { name: string; date: string };

const WEEK = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const FIRST = 1950;
const YEARS = Array.from({ length: 131 }, (_, i) => FIRST + i);

/** 6 недель по 7 дней, начиная с понедельника */
function grid(year: number, month: number) {
  const shift = (new Date(year, month, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - shift + i));
}

export function DateField({ label, value, onChange, min, max, hint, quick = [] }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; max?: string; hint?: string; quick?: Quick[];
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [years, setYears] = useState(false);
  const [at, setAt] = useState({ y: 2026, m: 0 });

  const ok = (iso: string) => (!min || iso >= min) && (!max || iso <= max);
  const show = () => {
    Keyboard.dismiss();
    const today = toIso(new Date());
    const start = fromIso(value) ?? fromIso(ok(today) ? today : min || max || today)!;
    setAt({ y: start.getFullYear(), m: start.getMonth() });
    setYears(false);
    setOpen(true);
  };
  const pick = (iso: string) => { onChange(iso); setOpen(false); };

  const step = (n: number) => {
    const d = new Date(at.y, at.m + n, 1);
    setAt({ y: d.getFullYear(), m: d.getMonth() });
  };
  const prevOk = at.y > FIRST && (!min || toIso(new Date(at.y, at.m, 0)) >= min);
  const nextOk = at.y < YEARS[YEARS.length - 1] && (!max || toIso(new Date(at.y, at.m + 1, 1)) <= max);
  const today = toIso(new Date());
  // Годы, которые выбрать нельзя, не показываем совсем
  const shown = YEARS.filter((y) => (!min || y >= +min.slice(0, 4)) && (!max || y <= +max.slice(0, 4)));
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  return (
    <View style={s.wrap}>
      <Text style={[s.label, { color: c.dim }]}>{label}</Text>
      <View style={[s.box, { backgroundColor: c.soft }]}>
        <Pressable style={s.tap} onPress={show} accessibilityRole="button" accessibilityLabel={`${label}: ${showDate(value) || 'не указано'}`}>
          <Text style={[s.text, { color: value ? c.text : c.dim }]}>{showDate(value) || 'Не указано'}</Text>
        </Pressable>
        {value
          ? <IconButton icon="close" label={`Убрать: ${label}`} size={20} color={c.dim} onPress={() => onChange('')} />
          : <IconButton icon="calendar-outline" label={`Выбрать: ${label}`} size={20} color={c.dim} onPress={show} />}
      </View>

      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={s.cal}>
          <View style={s.head}>
            <IconButton icon="chevron-back" label="Предыдущий месяц" color={prevOk && !years ? c.text : c.line} onPress={() => { if (prevOk && !years) step(-1); }} />
            <Pressable onPress={() => setYears(!years)} accessibilityRole="button" accessibilityHint="Выбрать год" style={s.month}>
              <Text style={[s.monthText, { color: c.text }]}>{`${MONTH_NAMES[at.m]} ${at.y}`}</Text>
              <Text style={[s.change, { color: c.dim }]}>{years ? 'Вернуться к дням' : 'Изменить год'}</Text>
            </Pressable>
            <IconButton icon="chevron-forward" label="Следующий месяц" color={nextOk && !years ? c.text : c.line} onPress={() => { if (nextOk && !years) step(1); }} />
          </View>

          {years ? (
            <ScrollView style={s.years} nestedScrollEnabled ref={list} onContentSizeChange={() => list.current?.scrollTo({ y: Math.max(0, Math.floor((at.y - shown[0]) / 4) - 2) * 52, animated: false })} contentContainerStyle={s.yearGrid}>
              {shown.map((item) => {
                const on = item === at.y;
                return (
                  <Pressable key={item} onPress={() => {
                    let m = at.m;
                    if (min && toIso(new Date(item, m + 1, 0)) < min) m = fromIso(min)!.getMonth();
                    if (max && toIso(new Date(item, m, 1)) > max) m = fromIso(max)!.getMonth();
                    setAt({ y: item, m });
                    setYears(false);
                  }} accessibilityRole="button" accessibilityState={{ selected: on }} style={s.yearCell}>
                    <View style={[s.year, on && { backgroundColor: c.button }]}>
                      <Text style={[s.text, { color: on ? c.onButton : c.text }]}>{item}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View>
              <View style={s.week}>{WEEK.map((w) => <Text key={w} style={[s.weekText, { color: c.dim }]}>{w}</Text>)}</View>
              <View style={s.days}>
                {grid(at.y, at.m).map((d) => {
                  const iso = toIso(d);
                  const inside = d.getMonth() === at.m;
                  const on = iso === value;
                  const off = !ok(iso);
                  if (!inside) return <View key={iso} style={s.cell} />;
                  return (
                    <Pressable key={iso} disabled={off} onPress={() => pick(iso)} accessibilityRole="button" accessibilityLabel={showDate(iso)} accessibilityState={{ selected: on, disabled: off }} style={s.cell}>
                      <View style={[s.day, on && { backgroundColor: c.button }, iso === today && !on && { borderWidth: 1.5, borderColor: c.dim }]}>
                        <Text style={[s.dayText, { color: off ? c.off : on ? c.onButton : c.text }]}>{d.getDate()}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          {hint ? <Text style={[s.hint, { color: c.dim }]}>{hint}</Text> : null}
          <View style={s.quick}>{quick.filter((q) => ok(q.date)).map((q) => <Chip key={q.name} title={q.name} on={q.date === value} onPress={() => pick(q.date)} />)}</View>
        </View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 14 },
  box: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  tap: { flex: 1, minHeight: 48, justifyContent: 'center', paddingLeft: 14 },
  text: { fontSize: 16 },
  cal: { paddingHorizontal: 16, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { alignItems: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  monthText: { fontSize: 18, fontWeight: '600' },
  change: { fontSize: 13, marginTop: 1 },
  week: { flexDirection: 'row', marginTop: 8 },
  weekText: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 13 },
  days: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 16, fontVariant: ['tabular-nums'] },
  years: { height: 300, marginTop: 8 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  yearCell: { width: '25%', height: 52, padding: 2 },
  year: { flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 14, textAlign: 'center', marginTop: 8 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 12 },
});

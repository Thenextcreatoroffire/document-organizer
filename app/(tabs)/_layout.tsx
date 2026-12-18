import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { daysLeft } from '../../src/format';
import { useDocs } from '../../src/store';
import { useColors } from '../../src/theme';
import type { IconName } from '../../src/ui';

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ focused, color }: { focused: boolean; color: any }) {
    return <Ionicons name={focused ? on : off} size={24} color={color} />;
  };

export default function TabsLayout() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const soon = useDocs().filter((d) => {
    const n = daysLeft(d.expires);
    return n !== null && n >= 0 && n <= 7;
  }).length;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.dim,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.line, height: 58 + bottom, paddingTop: 4 },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15 },
        tabBarBadgeStyle: { backgroundColor: c.danger, color: c.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Документы', tabBarIcon: icon('folder', 'folder-outline') }} />
      <Tabs.Screen name="achievements" options={{ title: 'Достижения', tabBarIcon: icon('ribbon', 'ribbon-outline') }} />
      <Tabs.Screen name="deadlines" options={{ title: 'Сроки', tabBarBadge: soon || undefined, tabBarIcon: icon('time', 'time-outline') }} />
      <Tabs.Screen name="settings" options={{ title: 'Настройки', tabBarIcon: icon('settings', 'settings-outline') }} />
    </Tabs>
  );
}

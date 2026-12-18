import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EngineHost } from '../src/EngineHost';
import { LockGate } from '../src/LockGate';
import { onOpen } from '../src/notify';
import { startCloud } from '../src/cloud';
import { getState, startStore, storeReady, useReady } from '../src/store';
import { WebSetup } from '../src/WebSetup';
import { useColors, useScheme } from '../src/theme';

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const c = useColors();
  const scheme = useScheme();

  const ready = useReady();
  useEffect(() => {
    storeReady.then(() => { startStore(); startCloud(); }, () => {});
    return onOpen((id) => {
      if (getState().docs.some((d) => d.id === id)) router.push({ pathname: '/doc/[id]', params: { id } });
    });
  }, []);

  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);

  const theme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.line, primary: c.text } };
  }, [scheme, c]);

  // В браузере база открывается доли секунды
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <LockGate>
          <Stack screenOptions={{ headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal', headerTitle: '', contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="doc/[id]" />
            <Stack.Screen name="view" />
            <Stack.Screen name="ai" />
            <Stack.Screen name="cloud" />
            <Stack.Screen name="edit" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
          </Stack>
          <EngineHost />
          <WebSetup />
        </LockGate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

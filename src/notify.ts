import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { fromIso, showDate } from './format';
import type { Doc, Settings } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

const CHANNEL = 'deadlines';
const LIMIT = 60; // iPhone хранит не больше 64 будущих уведомлений

async function channel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Сроки документов',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

const allowed = (p: Notifications.NotificationPermissionsStatus) =>
  p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;

export async function askPermission() {
  await channel();
  if (allowed(await Notifications.getPermissionsAsync())) return true;
  return allowed(await Notifications.requestPermissionsAsync());
}

export function plan(docs: Doc[], hour: number, now = Date.now()) {
  const out: { docId: string; title: string; body: string; at: number }[] = [];
  for (const d of docs) {
    const end = fromIso(d.expires);
    if (!end) continue;
    for (const n of new Set(d.remind)) {
      const at = new Date(end.getFullYear(), end.getMonth(), end.getDate() - n, hour).getTime();
      if (at <= now) continue;
      const when = n === 0 ? 'Срок сегодня' : n === 1 ? 'Срок завтра' : `Срок ${showDate(d.expires)}`;
      out.push({ docId: d.id, title: d.title, body: when, at });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, LIMIT);
}

let chain: Promise<void> = Promise.resolve();

/** Пересчитывает все напоминания. Вызывается после каждого изменения. */
export function reschedule(docs: Doc[], s: Settings) {
  chain = chain.then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!s.reminders || !allowed(await Notifications.getPermissionsAsync())) return;
    await channel();
    for (const n of plan(docs, s.hour)) {
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body, data: { docId: n.docId } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL },
      });
    }
  }).catch(() => {});
  return chain;
}

/** Нажатие на уведомление открывает карточку */
export function onOpen(open: (docId: string) => void) {
  const use = (r: Notifications.NotificationResponse | null) => {
    const id = r?.notification.request.content.data?.docId;
    if (typeof id === 'string') open(id);
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) {
    use(last);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    use(r);
    Notifications.clearLastNotificationResponse();
  });
  return () => sub.remove();
}

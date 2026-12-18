import type { Doc, Settings } from './types';

/** Safari не умеет показывать уведомления в заданное время, поэтому в браузере их нет */
export const askPermission = async () => false;
export const plan = (_docs: Doc[], _hour: number, _now = Date.now()) => [] as { docId: string; title: string; body: string; at: number }[];
export const reschedule = (_docs: Doc[], _s: Settings) => {};
export const onOpen = (_open: (docId: string) => void) => () => {};

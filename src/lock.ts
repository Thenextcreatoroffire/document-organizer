import * as LocalAuthentication from 'expo-local-authentication';

let paused = 0;

/** Пока открыта камера, галерея или окно «Поделиться», приложение не блокируется */
export async function pauseLock<T>(job: () => Promise<T>): Promise<T> {
  paused++;
  try {
    return await job();
  } finally {
    setTimeout(() => paused--, 1500);
  }
}

export const lockPaused = () => paused > 0;

export async function canLock() {
  return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
}

export async function unlock() {
  return (
    await LocalAuthentication.authenticateAsync({ promptMessage: 'Открыть документы', cancelLabel: 'Отмена' })
  ).success;
}

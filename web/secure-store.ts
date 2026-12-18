/**
 * Замена expo-secure-store для браузера. Защищённого хранилища у сайтов нет,
 * поэтому ключ облачного ИИ лежит в памяти сайта на этом устройстве.
 */
const prefix = 'secure:';
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 0;
export async function getItemAsync(key: string) { return localStorage.getItem(prefix + key); }
export async function setItemAsync(key: string, value: string, _options?: unknown) { localStorage.setItem(prefix + key, value); }
export async function deleteItemAsync(key: string) { localStorage.removeItem(prefix + key); }

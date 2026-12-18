/**
 * Адрес облака и публичный ключ Supabase.
 * Ключ публичный: он только открывает дверь, а чужие документы закрыты правилами базы (RLS).
 * Секретный ключ (service_role) сюда класть нельзя.
 */
export const CLOUD_URL = 'https://wqwhyamcekwamihmlwxo.supabase.co';
export const CLOUD_KEY = 'sb_publishable_tas2khd1e7i6tzuF6V0q2g_mCnJmGRV';
export const BUCKET = 'files';
/** Бесплатный тариф Supabase: 1 ГБ на файлы */
export const CLOUD_LIMIT = 1024 ** 3;

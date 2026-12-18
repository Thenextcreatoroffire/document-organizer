/** В браузере нет отпечатка и Face ID для сайтов, поэтому блокировки нет */
export const pauseLock = <T,>(job: () => Promise<T>) => job();
export const lockPaused = () => false;
export const canLock = async () => false;
export const unlock = async () => true;

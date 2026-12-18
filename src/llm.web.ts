import { useSyncExternalStore } from 'react';
import type { ModelId } from './llmModels';
export { MODELS, modelById, type ModelId } from './llmModels';

/** В браузере модели на устройстве нет: она работает только в приложении для телефона */
export type LlmAnswer = {
  title: string; folder: string; summary: string; subject: string; result: string;
  issued: string; expires: string; tags: string[];
};

const idle = { busy: '', done: 0, total: 0, error: '' };
export const llmSupported = () => false;
export const useDownload = () => useSyncExternalStore(() => () => {}, () => idle, () => idle);
export const cancelDownload = () => {};
export const installed = (_id: string) => false;
export async function download(_id: ModelId): Promise<boolean> { return false; }
export async function removeModel(_id: string) {}
export function warmUp(_id: string) {}
export async function askLocal(_id: string, _fileName: string, _text: string, _onToken?: (n: number) => void): Promise<LlmAnswer | null> { return null; }
export const parse = (_raw: string): LlmAnswer | null => null;

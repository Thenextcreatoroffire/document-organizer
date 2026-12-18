import { AI_ERRORS, AiError, askAi } from './ai';
import { run } from './engine';
import { readText } from './files';
import { isImage, isOffice, isPdf, isText } from './format';
import type { Suggestion } from './guess';
import { askLocal, installed, llmSupported } from './llm';
import { isPersonal, mergeWithModel, readLocally } from './local';
import { getState } from './store';
import type { Picked } from './types';

export type Analysis = {
  data: Suggestion;
  by: 'cloud' | 'model' | 'phone';
  note: string;
  /** Текст, прочитанный с фото: сохраняется вместе с документом, чтобы не читать дважды */
  scanned?: string;
  /** Ответ модели на телефоне: приходит позже, когда поля уже заполнены */
  later?: Promise<Analysis | null>;
};

/** Включена ли языковая модель на телефоне */
export const modelReady = () => {
  const { llmModel, llmOn } = getState().settings;
  return !!llmModel && llmOn && llmSupported() && installed(llmModel);
};

/**
 * Разбирает файл до сохранения: читает текст, отдаёт его быстрой сети,
 * а если скачана языковая модель — ещё и ей. Облачный ИИ — только если подключён.
 * progress: от 0 до 1 пока читается фото, -1 когда думает модель.
 */
export async function analyze(f: Picked, manual: boolean, progress?: (p: number) => void): Promise<Analysis> {
  const { settings, docs } = getState();
  const cloud = !!settings.aiModel && (manual || settings.aiAuto);
  let text = '';
  let images: string[] = [];
  try {
    if (isText(f)) text = (await readText(f)).slice(0, 12000);
    else if (isPdf(f) || isOffice(f) || (isImage(f) && cloud)) {
      const r = await run('prep', f);
      text = r.text ?? '';
      images = r.images ?? [];
    }
  } catch {
    // Файл под паролем или повреждён: остаётся название
  }

  let note = '';
  if (cloud && isPersonal(f.name, text)) note = 'Похоже на личный документ, поэтому в облако он не отправлен.';
  else if (cloud && (text || images.length)) {
    try {
      return { data: await askAi(settings.aiModel, f.name, text, images, [...new Set(docs.flatMap((d) => d.tags))]), by: 'cloud', note: '' };
    } catch (e) {
      note = `${AI_ERRORS[e instanceof AiError ? e.code : 'answer']} Разобрал телефон.`;
    }
  }

  let scanned: string | undefined;
  if (text.trim().length < 20 && (isImage(f) || isPdf(f)) && (manual || settings.readPhotos)) {
    try {
      scanned = (await run('ocr', f, progress)).text ?? '';
      text = scanned;
    } catch {
      note ||= 'Прочитать фото не получилось. В первый раз нужен интернет, чтобы скачать языки.';
    }
  }

  const local = readLocally(f.name, text, docs);
  if (!local.sure) note ||= 'Не уверен, какая папка подходит. Выбери сам, и похожие документы я запомню.';
  // Модель думает дольше, поэтому её ответ не ждём: поля уже можно смотреть и править
  const later = modelReady() && text.trim().length >= 30
    ? askLocal(settings.llmModel, f.name, text).then((llm): Analysis | null => {
        if (!llm) return null;
        const m = mergeWithModel(local, llm, text, getState().docs);
        return { data: m.data, by: 'model', note: m.sure ? '' : note, scanned };
      })
    : undefined;
  return { data: local.data, by: 'phone', note, scanned, later };
}

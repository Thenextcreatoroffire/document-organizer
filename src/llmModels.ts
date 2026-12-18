/** Список моделей для телефона. Отдельно, чтобы веб-версия могла показать его без llama.rn. */
export const MODELS = [
  {
    id: 'qwen35-0.8b', name: 'Быстрая', about: 'Qwen3.5 0.8B. Рекомендуем: отвечает в 2–3 раза быстрее и подходит любому телефону.',
    file: 'Qwen3.5-0.8B-Q4_K_M.gguf', size: 533e6,
    url: 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf',
  },
  {
    id: 'qwen35-2b', name: 'Точная', about: 'Qwen3.5 2B. Чуть лучше понимает сложные документы, но на Android думает 15–40 секунд.',
    file: 'Qwen3.5-2B-Q4_K_M.gguf', size: 1.28e9,
    url: 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf',
  },
] as const;
export type ModelId = (typeof MODELS)[number]['id'];
export const modelById = (id: string) => MODELS.find((m) => m.id === id);

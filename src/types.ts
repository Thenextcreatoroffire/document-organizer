export type FolderId = 'personal' | 'education' | 'certs' | 'apps' | 'projects' | 'other';

export const FOLDERS: { id: FolderId; name: string }[] = [
  { id: 'personal', name: 'Личные' },
  { id: 'education', name: 'Учёба' },
  { id: 'certs', name: 'Сертификаты' },
  { id: 'apps', name: 'Заявки' },
  { id: 'projects', name: 'Проекты' },
  { id: 'other', name: 'Другое' },
];

/** Файл, прикреплённый к карточке. path и thumb — имена файлов внутри папки приложения. */
export type FileRef = {
  id: string;
  name: string;
  mime: string;
  size: number;
  path: string;
  thumb?: string;
  pages?: number;
  /** undefined — текст ещё не читали, '' — текста внутри нет */
  text?: string;
};

export type Doc = {
  id: string;
  title: string;
  folder: FolderId;
  tags: string[];
  /** Даты в виде ГГГГ-ММ-ДД, пустая строка — не указана */
  issued: string;
  expires: string;
  /** За сколько дней до даты напомнить */
  remind: number[];
  link: string;
  note: string;
  achievement: boolean;
  subject: string;
  result: string;
  year: string;
  files: FileRef[];
  /** Краткое содержание, его пишет модель на телефоне */
  summary?: string;
  /** Не отправлять в облако: карточка и файлы есть только на этом устройстве */
  localOnly?: boolean;
  created: number;
  updated: number;
};

export type Settings = {
  theme: 'system' | 'light' | 'dark';
  reminders: boolean;
  hour: number;
  lock: boolean;
  /** Читать текст с фото и сканов сразу после добавления */
  readPhotos: boolean;
  /** Какая модель ИИ подключена. Пусто — ИИ выключен. Сам ключ лежит в защищённом хранилище. */
  aiModel: string;
  aiAuto: boolean;
  /** Скачанная языковая модель на телефоне и включена ли она */
  llmModel: string;
  llmOn: boolean;
  sort: 'new' | 'name' | 'expires';
};

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  reminders: true,
  hour: 10,
  lock: false,
  readPhotos: true,
  aiModel: '',
  aiAuto: true,
  llmModel: '',
  llmOn: true,
  sort: 'new',
};

/** Файл, который выбрали, но ещё не сохранили. Копия уже лежит во временной папке приложения. */
export type Picked = { uri: string; name: string; mime: string; size: number };

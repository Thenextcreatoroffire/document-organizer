/**
 * Генератор обучающих документов. Реальных документов тут нет: всё собирается из шаблонов
 * на русском, казахском, английском и французском, плюс «помехи», как у распознавания фото.
 * Хочешь улучшить модель — добавь сюда свои формулировки и запусти: npm run train
 */
let seed = 7;
export const setSeed = (n) => { seed = n; };
export const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const some = (a, min, max) => { const c = [...a]; const n = min + Math.floor(rnd() * (max - min + 1)); const o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return o; };
const maybe = (p, f) => (rnd() < p ? [typeof f === 'function' ? f() : f] : []);
const W = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);

/* ---------- предметы: формы «по чему», «чего» ---------- */
export const SUBJECTS = ['', 'french', 'english', 'kazakh', 'russian', 'math', 'physics', 'chem', 'bio', 'history', 'geo', 'it', 'lit', 'sport', 'debate', 'mun', 'eco', 'robot', 'music', 'art', 'econ', 'law'];
const S = {
  french: { ru: W('французскому языку|французскому языку'), kk: W('француз тілі'), en: W('French|French language'), fr: W('langue française|français'), t: W('passé composé et imparfait|les verbes du premier groupe|conjuguez les verbes|complétez avec les articles|спряжение глаголов avoir и être|грамматика французского языка|vocabulaire de la famille|lisez le texte et répondez aux questions|compréhension orale|exercices de grammaire') },
  english: { ru: W('английскому языку|английскому'), kk: W('ағылшын тілі'), en: W('English|English language|IELTS|TOEFL|Spelling Bee'), fr: W('anglais'), t: W('present perfect and past simple|fill in the gaps with the correct form|reading comprehension|listening writing speaking reading band score|grammar in use unit|irregular verbs|времена английского глагола|write an essay of 250 words|vocabulary words and translation|phrasal verbs') },
  kazakh: { ru: W('казахскому языку|государственному языку'), kk: W('қазақ тілі|мемлекеттік тіл'), en: W('Kazakh language'), fr: W('langue kazakhe'), t: W('септік жалғаулары|етістіктің шақтары|сөйлем мүшелері|мәтінді оқып сұрақтарға жауап бер|жұрнақ пен жалғау|диктант мәтіні|синтаксис және пунктуация|қазтест') },
  russian: { ru: W('русскому языку|орфографии'), kk: W('орыс тілі'), en: W('Russian language'), fr: W('russe'), t: W('правописание приставок|спряжение глаголов|вставьте пропущенные буквы|расставьте знаки препинания|однородные члены предложения|падежные окончания|словарный диктант|причастный оборот|безударные гласные|части речи|синтаксический разбор предложения') },
  math: { ru: W('математике|алгебре|геометрии'), kk: W('математика|алгебра|геометрия'), en: W('Mathematics|Math|Algebra|Calculus'), fr: W('mathématiques'), t: W('решите уравнение|найдите производную функции|квадратные уравнения|площадь треугольника|теорема Пифагора|solve the equation|find the derivative|evaluate the integral|prove that|теңдеуді шеш|туындысын тап|векторы и координаты|тригонометрия|интеграл|матрицы и определители|probability and statistics|логарифмы|функция графигі|limits and sequences') },
  physics: { ru: W('физике|астрономии'), kk: W('физика|астрономия'), en: W('Physics|Astronomy'), fr: W('physique'), t: W('законы Ньютона|закон Ома|сила тока и напряжение|термодинамика|энтропия и цикл Карно|кинетическая энергия|электромагнитная индукция|оптика и линзы|Ньютон заңдары|ток күші|velocity and acceleration|колебания и волны|ядерная физика|тело движется равноускоренно') },
  chem: { ru: W('химии'), kk: W('химия'), en: W('Chemistry'), fr: W('chimie'), t: W('периодическая таблица|окислительно-восстановительные реакции|молярная масса|кислоты и основания|химиялық реакция теңдеуі|моль саны|органическая химия алканы|chemical equilibrium|электролитическая диссоциация|ерітінді концентрациясы') },
  bio: { ru: W('биологии'), kk: W('биология'), en: W('Biology'), fr: W('biologie'), t: W('строение клетки|фотосинтез|кровеносная система|ДНК и РНК|генетика законы Менделя|жасуша құрылысы|қан айналым жүйесі|иммунитет және вакцина|cell membrane|нервная система человека|эволюция|экожүйе|ас қорыту') },
  history: { ru: W('истории|истории Казахстана'), kk: W('тарих|Қазақстан тарихы'), en: W('History'), fr: W('histoire'), t: W('Казахское ханство|Вторая мировая война|провозглашение независимости|Абылай хан|қазақ хандығының құрылуы|XIX ғасырдағы көтерілістер|причины и последствия революции|хронология событий|Алаш қозғалысы|ancient civilizations|в каком году произошло') },
  geo: { ru: W('географии'), kk: W('география'), en: W('Geography'), fr: W('géographie'), t: W('климатические пояса|рельеф материков|контурная карта|население мира|ауа райы және климат|реки и озёра|природные зоны|экономическая география|плиты литосферы|географиялық карта') },
  it: { ru: W('информатике|программированию|веб-разработке|искусственному интеллекту'), kk: W('информатика|бағдарламалау'), en: W('Programming|Computer Science|Web Development|Python|Data Science|Machine Learning|Artificial Intelligence|Frontend|Cybersecurity|Hackathon|Coding'), fr: W('informatique'), t: W('циклы и условия в Python|алгоритмы сортировки|базы данных SQL|массивы и функции|html css javascript|объектно-ориентированное программирование|алгоритм күрделілігі|binary search|двоичная система счисления|git commit') },
  lit: { ru: W('литературе|чтению стихов|художественному чтению'), kk: W('әдебиет|Абай оқулары|мәнерлеп оқу'), en: W('Literature|Poetry|Creative Writing'), fr: W('littérature'), t: W('образ главного героя в романе|анализ стихотворения|Пушкин Онегин|Толстой Война и мир|Абай қара сөздері|Мұхтар Әуезов Абай жолы|сочинение по произведению|композиция и сюжет|essay on the novel|тема и идея рассказа') },
  sport: { ru: W('футболу|баскетболу|волейболу|плаванию|шахматам|лёгкой атлетике|дзюдо|боксу|настольному теннису|қазақша күрес'), kk: W('футбол|волейбол|шахмат|тоғызқұмалақ|жеңіл атлетика|күрес|жүзу'), en: W('Football|Basketball|Chess|Swimming|Athletics|Volleyball|Judo|Tennis'), fr: W('football|natation'), t: W('физическая культура нормативы|правила игры в волейбол|дене шынықтыру') },
  debate: { ru: W('дебатам|ораторскому искусству|публичным выступлениям'), kk: W('пікірсайыс|дебат|шешендік өнер'), en: W('Debate|Public Speaking|Debate Tournament|Oratory'), fr: W('débat'), t: W('аргументы и контраргументы') },
  mun: { ru: W('Модели ООН|модели Организации Объединённых Наций'), kk: W('БҰҰ моделі'), en: W('Model United Nations|MUN Conference|Model UN|MUN'), fr: W('Modèle des Nations Unies'), t: W('position paper committee delegate') },
  eco: { ru: W('экологии|охране природы|раздельному сбору мусора'), kk: W('экология|табиғатты қорғау'), en: W('Ecology|Environmental Protection|Eco Challenge'), fr: W('écologie'), t: W('загрязнение воздуха|круговорот веществ|экологиялық мәселелер') },
  robot: { ru: W('робототехнике|роботостроению'), kk: W('робототехника'), en: W('Robotics|Robot Olympiad|FIRST Robotics|RoboCup|Arduino'), fr: W('robotique'), t: W('датчики и моторы EV3|сборка робота') },
  music: { ru: W('музыке|вокалу|игре на домбре|фортепиано'), kk: W('музыка|домбыра|ән айту|күй'), en: W('Music|Piano|Vocal'), fr: W('musique'), t: W('ноты и интервалы|сольфеджио') },
  art: { ru: W('рисованию|изобразительному искусству|дизайну|фотографии|танцам'), kk: W('сурет|бейнелеу өнері|би'), en: W('Art|Design|Photography|Dance'), fr: W('arts plastiques'), t: W('композиция и цвет|көркем еңбек') },
  econ: { ru: W('экономике|предпринимательству|финансовой грамотности'), kk: W('экономика|кәсіпкерлік|қаржылық сауаттылық'), en: W('Economics|Entrepreneurship|Business|Financial Literacy|Startup'), fr: W('économie'), t: W('спрос и предложение|инфляция и безработица|supply and demand|сұраныс пен ұсыныс') },
  law: { ru: W('основам права|правоведению|обществознанию'), kk: W('құқық негіздері'), en: W('Law|Civics'), fr: W('droit'), t: W('права и обязанности гражданина|конституция|адам құқықтары') },
};
const SCHOOLS = W('math|physics|chem|bio|history|geo|it|kazakh|russian|english|french|lit');
const KEYS = Object.keys(S);

/* ---------- имена, даты, места ---------- */
const FAM = W('Ахметов|Иванова|Серикбаев|Ким|Петрова|Нурланов|Жумабаева|Оспанов|Сидоров|Касымова|Абдрахманов|Tulegenov|Smagulova|Brown|Lee|Kuznetsov|Жақсылық|Мұратқызы|Тілеубек|Әлиева');
const NAM = W('Арман|Мария|Данияр|Алина|Ернар|Аружан|Тимур|Камила|Adil|Emma|Aigerim|Dias|Нұрлан|Әсел|Бекзат|Иван|Анна');
const person = () => (rnd() < 0.5 ? `${pick(FAM)} ${pick(NAM)}` : `${pick(NAM)} ${pick(FAM)}`);
const CITY = W('Павлодар|Астана|Алматы|Қарағанды|Шымкент|Семей|Almaty|Astana|Paris|Өскемен|Костанай|Москва|London');
const RU_M = W('января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря');
const KK_M = W('қаңтар|ақпан|наурыз|сәуір|мамыр|маусым|шілде|тамыз|қыркүйек|қазан|қараша|желтоқсан');
const EN_M = W('January|February|March|April|May|June|July|August|September|October|November|December');
const d2 = (n) => String(n).padStart(2, '0');
function date() {
  const d = 1 + Math.floor(rnd() * 28), m = Math.floor(rnd() * 12), y = 2015 + Math.floor(rnd() * 20);
  return pick([`${d2(d)}.${d2(m + 1)}.${y}`, `${d} ${RU_M[m]} ${y}`, `${d2(d)}/${d2(m + 1)}/${y}`, `${y}-${d2(m + 1)}-${d2(d)}`, `${d} ${EN_M[m]} ${y}`, `${EN_M[m]} ${d}, ${y}`, `${y} жылғы ${d} ${KK_M[m]}`]);
}
const SCH = W('средняя школа № 5|НИШ ФМН|гимназия № 3|Торайгыров университет|Назарбаев Университет|мектеп-лицей № 8|Nazarbayev Intellectual School|State University|колледж информационных технологий|КазНУ имени аль-Фараби|Білім-инновация лицейі');
const cls = () => `${1 + Math.floor(rnd() * 11)} ${pick(['класса', 'сынып', '«А» класса', 'Б класса', 'grade'])}`;

/* Строка: [текст, это заголовок?]. Дата: [текст вокруг, роль] */
const T = (x) => [x, 1];
const L = (x) => [x, 0];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* ---------- фразы вокруг дат ---------- */
export const DATE_ROLES = ['other', 'issued', 'expires'];
const D = {
  issued: W('Дата выдачи: #|дата: #|выдан #|выдано #|г. % #|%, #|Берілген күні #|Date of issue #|Issued on #|Date: #|Awarded on #|Fait à %, le #|delivered #|от #|Дата составления #|% қаласы, #|#|күні #|Дата регистрации #|Astana, #|given this day #|подписано #'),
  expires: W('Срок действия до #|действителен до #|действительно до #|годен до #|Қолданылу мерзімі #|# дейін жарамды|Valid until #|Expiry date #|Date of expiry #|expires #|Дедлайн: #|Дедлайн подачи заявок #|Срок приёма документов до #|приём заявок до #|заявки принимаются до #|Deadline: #|Application deadline #|apply by #|submit before #|confirm your place by #|Құжаттар # дейін қабылданады|Өтінім беру мерзімі #|сдать до #|не позднее #|по #|until #|Окончание срока #|Date limite : #|valable jusqu’au #|until # inclusive|last day to register #|оплатить до #|истекает #'),
  other: W('Дата рождения #|Туған күні #|Date of birth #|родился #|born on #|с # года обучается|мероприятие состоится #|концерт # в 19:00|начало #|held on #|from #|valid from #|действует с #|start date #|Отправление #|Departure #|Закон РК от #|событие произошло #|битва #|приказ № 15 от #|экзамен #|Занятие #|обновлено #|с #|# жылдан бастап|принят в 1 класс #'),
};
export function dateSample() {
  const role = pick(DATE_ROLES);
  const t = pick(D[role]).replace('%', pick(CITY));
  const before = rnd() < 0.5 ? `${pick([person(), pick(SCH), 'Подпись', 'М.П.', 'Директор', 'Signature', pick(CITY)])} ` : '';
  const after = rnd() < 0.4 ? ` ${pick([person(), 'подпись', pick(SCH), 'Signature', 'г.', 'жыл'])}` : '';
  // Иногда рядом стоит вторая дата: роль определяют слова ближе к нужной
  const extra = rnd() < 0.3 ? `${pick(D[pick(DATE_ROLES)]).replace('#', date()).replace('%', pick(CITY))} ` : '';
  return [`${extra}${before}${t.replace('#', ' датаздесь ')}${after}`, DATE_ROLES.indexOf(role)];
}

/* ---------- документы по папкам ---------- */
const PLACE = ['I место', 'II место', 'III место', '1 место', '2 место', '3 место', '1 орын', '2 орын', '3 орын', 'I степени', 'II степени', 'III степени', 'II дәрежелі', 'III дәрежелі', 'Гран-при', '1st place', '2nd place', '3rd place', 'победитель', 'призёр', 'жеңімпаз', 'жүлдегер', 'участник', 'қатысушы', 'Winner', 'Finalist', 'Best Delegate', 'Honorable Mention', 'Gold medal', 'Бронзовый призёр', 'лауреат'];
const EVENT = {
  ru: ['%a олимпиада по @', '%a конкурс по @', 'олимпиада школьников по @', '%a турнир по @', '%a соревнования по @', 'онлайн-курс по @', 'курс по @', 'мастер-класс по @', 'чемпионат по @', 'летняя школа по @', 'хакатон по @', 'интеллектуальный конкурс по @', 'фестиваль по @', 'научно-практическая конференция по @', 'дистанционный конкурс по @'],
  kk: ['%k @ олимпиадасы', '@ пәнінен %k олимпиада', '%k @ сайысы', '@ бойынша байқау', '@ бойынша турнир', '@ бойынша онлайн курс', '@ пәнінен сайыс', '@ чемпионаты'],
  en: ['%e @ Olympiad', '@ Competition', '%e @ Contest', '@ Tournament', 'Introduction to @', '@ Online Course', '@ Summer School', '@ Workshop', '%e @ Championship', '@ Bootcamp', 'Foundations of @', '@ Challenge 2026', '@ Conference'],
  fr: ['Olympiade de @', 'Concours de @', 'Diplôme d’études de @', 'Cours de @'],
};
const A = { a: W('Республиканская|Областная|Городская|Международная|Районная|Школьная|Всероссийская'), k: W('республикалық|облыстық|қалалық|халықаралық|аудандық|мектепішілік'), e: W('International|National|Regional|Annual|Republican|World|Kazakhstan') };
const M_ENDS = { 'Республиканская': 'Республиканский', 'Областная': 'Областной', 'Городская': 'Городской', 'Международная': 'Международный', 'Районная': 'Районный', 'Школьная': 'Школьный', 'Всероссийская': 'Всероссийский' };
function event(lang, sub) {
  let e = pick(EVENT[lang]);
  let a = pick(A.a);
  if (/%a (конкурс|турнир)/.test(e)) a = M_ENDS[a];
  if (/%a соревн/.test(e)) a = a.replace('ая', 'ие');
  return e.replace('%a', a).replace('%k', pick(A.k)).replace('%e', pick(A.e)).replace('@', pick(S[sub][lang]));
}
const ORG = W('Kaggle|Cisco Networking Academy|Google|Microsoft Learn|Udemy|edX|Duolingo|IT Academy|Учебный центр|Колледж|Университет|Министерство просвещения Республики Казахстан|Управление образования Павлодарской области|Дарын ғылыми-практикалық орталығы|Қазақстан Республикасы Оқу-ағарту министрлігі|Ministry of Education|Оқушылар сарайы|Дворец школьников|Alliance Française|British Council|Coursera|Stepik|Astana Hub|Организационный комитет|Ұйымдастыру комитеті|Білім басқармасы|Федерация|Фонд развития образования|Samsung Innovation Campus|KazRobotics');

function certs() {
  const sub = pick(KEYS), lang = pick(['ru', 'ru', 'kk', 'en', 'fr']), ev = event(lang, sub), pl = pick(PLACE);
  const head = { ru: W('Свидетельство о повышении квалификации|Дипломант|Лауреат|Протокол победителей|ДИПЛОМ|Диплом|СЕРТИФИКАТ|Сертификат|Сертификат участника|ГРАМОТА|Почётная грамота|Похвальная грамота|Благодарственное письмо|Свидетельство об окончании курса|Диплом победителя|Удостоверение о прохождении курса'), kk: W('ДИПЛОМ|СЕРТИФИКАТ|МАҚТАУ ҚАҒАЗЫ|Алғыс хат|АЛҒЫС|Құрмет грамотасы|Марапаттау қағазы'), en: W('CERTIFICATE|Certificate of Achievement|Certificate of Participation|Certificate of Completion|DIPLOMA|Award|Certificate of Excellence|Honor Award|Letter of Appreciation|Statement of Accomplishment|Score Report'), fr: W('Diplôme|Certificat de participation|Attestation de réussite|Certificat') }[lang];
  const give = { ru: W('успешно освоил материал курса|в объёме 72 часов|с отличием|за помощь в организации|признательность за|номинация|класс преподавателя|возрастная категория|награждается|вручается|выдан|подтверждает, что|настоящим удостоверяется, что|занявший призовое место|принял участие|успешно завершил обучение|за активное участие|за высокие результаты|за победу|объявляется благодарность|вручён|прошёл курс|за вклад в волонтёрское движение'), kk: W('марапатталады|беріледі|белсенді қатысқаны үшін|жеңімпазы атанған|жүлделі орын алғаны үшін|курсты сәтті аяқтады|қатысқанын растайды|алғыс білдіреміз|жоғары жетістігі үшін'), en: W('for completing the course and demonstrating|Outstanding Delegate|Best Position Paper|Verified certificate|Course completed|is presented to|this is to certify that|has successfully completed|for participation in|in recognition of|proudly presented to|for outstanding performance|has participated in|awarded to team|for completing'), fr: W('décerné à|est attribué à|délivré à|a réussi|a participé à') }[lang];
  const lines = [...maybe(0.5, () => L(pick(ORG))), ...(rnd() < 0.3 ? [T(ev)] : []), L(pick(head)), ...maybe(0.5, () => L(pl)), L(pick(give)), L(person()), ...maybe(0.3, () => L(`${lang === 'en' ? 'student of' : pick(['ученик', 'ученица', 'студент', 'оқушысы'])} ${cls()} ${pick(SCH)}`))];
  if (!lines.some((l) => l[1])) lines.push(T(pick([ev, ev, rnd() < 0.5 && lang === 'ru' ? `в олимпиаде по ${pick(S[sub].ru)}` : ev])));
  lines.push(...maybe(0.4, () => L(pick(W('Директор|Подпись|Председатель жюри|Director|Төраға|Signature|Organizing Committee|Жюри төрағасы|печать|Certificate ID 000000|Verify at')))), ...maybe(0.6, () => L(rnd() < 0.5 ? `г. ${pick(CITY)}, ${date()}` : date())));
  const names = [`diplom ${sub}`, 'Диплом', 'certificate', 'sertifikat', 'грамота', 'Сертификат', 'gramota', `${pick(S[sub].ru)} диплом`, 'award', 'мақтау қағазы', 'alghys hat', 'diplome', 'certificat', 'Благодарственное письмо'];
  return { folder: 'certs', sub, lines, names };
}

const P_DOCS = [
  ['Удостоверение личности', W('УДОСТОВЕРЕНИЕ ЛИЧНОСТИ|ЖЕКЕ КУӘЛІК|ҚАЗАҚСТАН РЕСПУБЛИКАСЫ|ФАМИЛИЯ|ИМЯ|ОТЧЕСТВО|ДАТА РОЖДЕНИЯ|ТЕГІ|АТЫ|ӘКЕСІНІҢ АТЫ|ЖСН ИИН 000000000000|ҰЛТЫ|орган выдачи МВД РК|ІІМ|место рождения|ТУҒАН ЖЕРІ')],
  ['Паспорт', W('ПАСПОРТ|PASSPORT|REPUBLIC OF KAZAKHSTAN|Type P|Surname|Given names|Nationality|Sex|Place of birth|Authority|ТӨЛҚҰЖАТ|Passport No|гражданство|personal No|Code of issuing state')],
  ['Свидетельство о рождении', W('СВИДЕТЕЛЬСТВО О РОЖДЕНИИ|ТУУ ТУРАЛЫ КУӘЛІК|гражданин родился|место рождения|отец|мать|запись акта о рождении|орган ЗАГС|РАГС|баланың тегі|анасы|әкесі|туғаны туралы жазба|Birth certificate|certificate of birth|father mother')],
  ['Медицинская справка', W('выписка из медицинской карты|анамнез|освобождение от физкультуры|паспорт здоровья|прививка|аллергия|рост вес|медсестра|МЕДИЦИНСКАЯ СПРАВКА|форма 086/у|форма 075|заключение врача|терапевт|здоров|годен к обучению|диагноз|прививочный паспорт|вакцинация|флюорография|пациент|результаты анализов|анализ крови|медициналық анықтама|дәрігер|денсаулық|амбулаторная карта|поликлиника|medical certificate|vaccination record|hemoglobin|лаборатория')],
  ['Адресная справка', W('АДРЕСНАЯ СПРАВКА|регистрация по месту жительства|выдана гражданину|портал электронного правительства egov|ЦОН|мекенжай анықтамасы|тұрғылықты жері|тіркелген|Халыққа қызмет көрсету орталығы|НАО Правительство для граждан|справка о составе семьи|отбасы құрамы|справка об отсутствии судимости|сотталмағандығы|анықтама берілді|азамат')],
  ['Виза', W('residence card|titre de séjour|valable|карта резидента|VISA|SCHENGEN STATES|number of entries|duration of stay|residence permit|вид на жительство|разрешение на пребывание|виза|type C|multiple entry|migration service|миграционная карта')],
  ['Страховой полис', W('СТРАХОВОЙ ПОЛИС|застрахованное лицо|страховая сумма|страховщик|страхование путешественников|insurance policy|insured person|coverage|сақтандыру полисі|medical insurance|travel insurance|ОСМС|обязательное медицинское страхование')],
  ['Водительское удостоверение', W('выписка по счёту|остаток на начало периода|поступления|реквизиты карты|получатель|БИК|валюта счёта|справка о несудимости|сведений не имеется|жарамдылық мерзімі|берген орган|ВОДИТЕЛЬСКОЕ УДОСТОВЕРЕНИЕ|DRIVING LICENCE|ЖҮРГІЗУШІ КУӘЛІГІ|категории B|военный билет|приписное свидетельство|әскери билет|воинский учёт|пенсионный договор|банковские реквизиты счёт IBAN|трудовая книжка|ИИН|доверенность|сенімхат|нотариус|свидетельство о браке|неке куәлігі')],
];
function personal() {
  const [t, w] = pick(P_DOCS);
  const lines = [...maybe(0.75, () => T(rnd() < 0.5 ? w[0] : t)), ...some(w, 4, 9).map(L), ...maybe(0.6, () => L(person())), ...maybe(0.6, () => L(pick(D.issued).replace('#', date()).replace('%', pick(CITY)))), ...maybe(0.5, () => L(pick(D.expires).replace('#', date())))];
  return { folder: 'personal', sub: '', lines, names: [t, 'ud lichnosti', 'udostoverenie', 'passport', 'паспорт', 'удостоверение скан', 'svidetelstvo', 'med spravka', '075', '086', 'adresnaya spravka', 'visa', 'strahovka', 'жеке куәлік', 'id card', 'egov', 'анализы', 'полис'] };
}

function education() {
  const sub = pick(SCHOOLS), k = rnd(), g = S[sub];
  const name = { ru: cap(pick(g.ru).replace(/ому языку$/, 'ий язык').replace(/ике$/, 'ика').replace(/ии$/, 'ия').replace(/ре$/, 'ра')), kk: cap(pick(g.kk)), en: pick(g.en) };
  const n = pick(['ru', 'ru', 'kk', 'en']);
  if (k < 0.62) {
    const topic = pick(g.t);
    const form = { ru: W('Тема урока|Конспект|Домашнее задание|Контрольная работа|Самостоятельная работа|Лекция|Практическая работа|Вариант 1|Упражнение 125|Задание|Вопросы к экзамену|Опорный конспект|Параграф 12|План урока|Рабочий лист|СОР|СОЧ за 2 четверть|Подготовка к ЕНТ|Тест|Билеты к экзамену|Сочинение|Эссе|Лабораторная работа'), kk: W('Сабақтың тақырыбы|Үй тапсырмасы|Бақылау жұмысы|Конспект|Жаттығу|Тапсырма|ҰБТ дайындық|БЖБ|ТЖБ|Параграф|Дәріс|Сұрақтар|Тест'), en: W('Lecture notes|Homework|Problem set|Exercise|Worksheet|Chapter 3|Quiz|Midterm exam|Assignment|Syllabus|Unit 5|Lab report|Reading list|Course outline') }[n];
    const acts = W('нарисуйте схему|подпишите|чем отличаются|дескрипторы|балл|суммативное оценивание|сдать лабу|пары на неделю|read pages|prepare discussion questions|диктант|relevez|шығарма жоспары|кіріспе|негізгі бөлім|ответ:|D = b² − 4ac|x₁ x₂|билет №|ответьте на вопросы|выпишите основные понятия|запишите определение|дұрыс жауапты таңда|choose the correct answer|A) B) C) D)|сұрақтарға жауап бер|оқулық 45 бет|учебник страница 78|баллы|оценка|решите задачи|определение|пример|заполните таблицу|прочитайте текст|конспектіле|answer the following questions|show your work|правильный ответ|1. 2. 3.|анықтамасын жаз|мысал келтір');
    const title = pick([topic, `${pick(form)} ${topic}`, `${name[n]} ${cls()}`, `${pick(form)}: ${topic}`]);
    return { folder: 'education', sub, lines: [...maybe(0.5, () => L(name[n])), ...maybe(0.8, () => T(cap(title))), ...maybe(0.7, () => L(pick(form))), ...some(g.t, 1, 3).map(L), ...some(acts, 1, 5).map(L), ...maybe(0.3, () => L(cls()))], names: [name.ru, name.kk, name.en, `${name.ru} Я1`, `${name.ru} ${cls()}`, 'конспект', 'домашка', 'homework', 'лекция 5', 'lecture', 'дз', 'тест', 'СОЧ', 'ЕНТ', 'hw3', 'учебник', 'оқулық', 'билеты', 'шпаргалка', topic] };
  }
  const R = [
    ['Справка с места учёбы', W('СПРАВКА|дана в том, что он действительно обучается|является учеником|является студентом|очного отделения|на 2 курсе|дана для предъявления по месту требования|АНЫҚТАМА|мектептің оқушысы екендігі туралы берілді|оқитындығы туралы|оқу орнына|директор школы|деканат|confirmation of enrollment|is enrolled as a full-time student|student status'), W('spravka|справка с места учебы|анықтама|справка школа|enrollment')],
    ['Табель успеваемости', W('ТАБЕЛЬ|успеваемости|оценки за четверть|алгебра 5|физика 4|химия 5|итоговая оценка|классный руководитель|үлгерім табелі|тоқсандық баға|сынып жетекшісі|1 четверть|2 четверть|ведомость оценок|средний балл|поведение|Kundelik|электронный журнал|Report card'), W('tabel|табель|оценки|бағалар|report card')],
    ['Транскрипт', W('TRANSCRIPT|official academic transcript|Course Credits Grade|GPA|semester|cumulative|ТРАНСКРИПТ|кредиты|академическая справка|зачётная книжка|credit hours|grade points|course code|учебный план|оқу жоспары|силлабус'), W('transcript|транскрипт|gpa|зачетка')],
    ['Аттестат', W('АТТЕСТАТ|об основном среднем образовании|об общем среднем образовании|окончил школу|обнаружил следующие знания|жалпы орта білім туралы|негізгі орта білім|приложение к аттестату|серия|диплом бакалавра приложение|High school diploma|присуждена степень бакалавра|квалификация|бітірді'), W('attestat|аттестат|аттестат 9 класс|приложение к аттестату')],
    ['Расписание занятий', W('РАСПИСАНИЕ|занятий|понедельник|вторник|среда|четверг|пятница|аудитория|каб. 305|сабақ кестесі|дүйсенбі|сейсенбі|сәрсенбі|звонки|timetable|Monday|Tuesday|room|пара|академический календарь|каникулы|список литературы к курсу'), W('raspisanie|расписание|кесте|schedule|timetable')],
  ];
  const [t, w, f] = pick(R);
  return { folder: 'education', sub: '', lines: [...maybe(0.3, () => L(pick(SCH))), ...maybe(0.8, () => T(pick([t, w[0]]))), ...some(w, 4, 9).map(L), ...maybe(0.4, () => L(person())), ...maybe(0.4, () => L(date()))], names: f };
}

const UNI = W('программу бакалавриата|летнюю школу|программу обмена|магистратуру|волонтёрскую программу|стажировку|стипендиальную программу|конкурс|хакатон|лагерь|курсы');
function apps() {
  const R = [
    ['Мотивационное письмо', W('почему именно я|за последние два года я организовала|хочу продолжить на вашей программе|essay prompt|the lessons we take from obstacles|describe a challenge you faced|what makes you unique|Уважаемая приёмная комиссия|Меня зовут|Я хочу поступить в ваш университет|я уверен, что мой опыт|моя мечта|с детства меня интересует|прошу рассмотреть мою кандидатуру|С уважением|эта программа поможет мне|Құрметті қабылдау комиссиясы|менің арманым|Dear Admissions Committee|I am writing to apply|I am excited to apply for|my passion for|I believe I am a strong candidate|Sincerely|Yours faithfully|statement of purpose|why I want to join|Madame, Monsieur|je souhaite poursuivre mes études|lettre de motivation|my goal is to study'), W('motivation letter|мотивационное письмо|personal statement|essay application|motivational|cover letter|lettre de motivation|мотивациялық хат')],
    ['Рекомендательное письмо', W('РЕКОМЕНДАТЕЛЬНОЕ ПИСЬМО|рекомендую|зарекомендовал себя|как его учитель|ответственный и целеустремлённый ученик|To whom it may concern|I highly recommend|letter of recommendation|I have known the student for three years|as her teacher|it is a pleasure to recommend|ұсыныс хат|ұсынамын|характеристика на ученика|мінездеме|outstanding student|without hesitation|reference letter'), W('recommendation|рекомендация|rec letter|ұсыныс хат|характеристика|reference')],
    ['Заявление', W('ЗАЯВЛЕНИЕ|прошу принять меня|прошу рассмотреть|прошу допустить к конкурсу|ректору университета|директору школы|от ученика|ӨТІНІШ|қабылдауыңызды сұраймын|рұқсат беруіңізді сұраймын|мектеп директорына|подпись|дата|прошу предоставить общежитие|на имя декана|зачислить|перевести'), W('zayavlenie|заявление|өтініш|zayav|otinish')],
    ['Заявка на участие', W('регистрация открыта|заполните форму до|необходимы копия удостоверения|фото 3×4|анкета волонтёра|в какие дни вы свободны|размер футболки|internship application|position|attach your CV|talapker|талапкердің тізімдемесі|түпнұсқа құжаттар|interview invitation|prepare a two minute introduction|ЗАЯВКА|заявка на участие|ФИО участника|контактный телефон|электронная почта|форма регистрации|название команды|руководитель|согласие на обработку персональных данных|APPLICATION FORM|applicant information|registration form|please complete all sections|өтінім|қатысушының аты-жөні|байланыс телефоны|почему вы хотите участвовать|анкета участника|расскажите о себе|сауалнама|formulaire d’inscription|parent consent'), W('zayavka|заявка|application form|анкета|registration|өтінім|форма заявки')],
    ['Стипендия', W('СТИПЕНДИЯ|конкурс на стипендию|грант|условия участия|требования к кандидатам|перечень документов|пакет документов|scholarship|financial aid|eligibility|how to apply|required documents|grant proposal|Болашақ|шәкіртақы|гранттық конкурс|талаптар|қажетті құжаттар|bourse d’études|tuition fee waiver|call for applications|отбор кандидатов|собеседование'), W('scholarship|стипендия|грант|grant|bolashak|шәкіртақы|bourse|erasmus|список документов')],
    ['Резюме', W('РЕЗЮМЕ|CURRICULUM VITAE|RESUME|опыт работы|образование|навыки|languages|skills|work experience|volunteering|достижения|личные качества|contact|references|түйіндеме|жұмыс тәжірибесі|portfolio|career objective|о себе|leadership experience|Microsoft Office'), W('cv|resume|резюме|CV 2026|түйіндеме|portfolio')],
    ['Письмо о зачислении', W('OFFER LETTER|we are pleased to offer you admission|congratulations on your acceptance|Office of Admissions|you have been accepted|conditional offer|enrollment deposit|letter of invitation|приглашение|вы зачислены|приглашаем вас принять участие|шақыру хат|learning agreement|sending institution|receiving institution|exchange student|договор об обучении по гранту|admission decision|application status|student mobility'), W('offer|offer letter|admission|invitation|приглашение|learning agreement|acceptance')],
  ];
  const [t, w, f] = pick(R);
  return { folder: 'apps', sub: '', lines: [...maybe(0.75, () => T(rnd() < 0.5 ? t : `${t} ${pick(['на', 'в'])} ${pick(UNI)}`)), ...some(w, 4, 9).map(L), ...maybe(0.5, () => L(person())), ...maybe(0.5, () => L(pick(D[pick(['expires', 'expires', 'issued'])]).replace('#', date()).replace('%', pick(CITY))))], names: f };
}

const TOPIC = W('умный дом на Arduino|мобильное приложение для школьников|качество воды в Иртыше|влияние сна на успеваемость|переработка пластика|корректор осанки|система полива растений|чат-бот для абитуриентов|солнечная панель|сайт школьной библиотеки|микробиом почвы|распознавание жестов|smart aquarium|AI tutor for students|waste sorting robot|mental health app|air quality monitoring|su sapasyn zertteu|ауа сапасын бақылау жүйесі|су сапасын зерттеу|мектеп оқушыларына арналған қосымша|қалдықтарды сұрыптау|telegram бот|online marketplace|иммунитет растений|дрон для доставки|электронный дневник настроения|игра на Unity');
function projects() {
  const w = W('прототип|экраны вход лента профиль|обратная связь от пользователей|следующий спринт|данные датчиков|что дальше|экспериментальная часть|опрошено респондентов|корреляция|таблица 3|wiring diagram|testing the prototype|relay module|materials and methods|graph 1|discussion|курсовая работа|глава 1 теоретические основы|глава 2 анализ данных|содержание|цель проекта|актуальность темы|задачи исследования|объект и предмет исследования|гипотеза|методы исследования|практическая значимость|результаты эксперимента|выводы|заключение|список литературы|введение|обзор аналогов|схема устройства|используемые материалы|целевая аудитория|бюджет проекта|команда проекта|план работы|презентация проекта|аннотация|научный руководитель|зерттеу мақсаты|зерттеу нысаны|болжам|қорытынды|өзектілігі|әдістер|жоба жетекшісі|пайдаланылған әдебиеттер|abstract|introduction|methodology|results and discussion|conclusion|references|problem statement|solution|market analysis|business model|roadmap|our team|MVP|prototype|user research|technical specification|features|installation|usage|project structure|literature review|hypothesis|survey results|data collection|техническое задание|функциональные требования|стек технологий|отчёт о проделанной работе|этапы реализации|pitch deck|competitors|монетизация');
  const t = pick(TOPIC);
  return { folder: 'projects', sub: rnd() < 0.5 ? '' : '', lines: [...maybe(0.3, () => L(pick(W('НАУЧНЫЙ ПРОЕКТ|Исследовательская работа|Ғылыми жоба|Research paper|Проект|Жоба|Project proposal|Курсовой проект|Научная статья')))), ...maybe(0.85, () => T(cap(pick([t, `Проект: ${t}`, `Тема: ${t}`, `Разработка: ${t}`, `Исследование: ${t}`])))), ...some(w, 5, 11).map(L), ...maybe(0.3, () => L(person()))], names: ['проект', 'project', 'proekt', 'жоба', 'презентация', 'presentation', 'pitch', 'исследование', 'research', 'отчет', 'report', 'ТЗ', 'readme', 'статья', 'abstract', t, 'diplomnaya rabota', 'слайды'] };
}

function other() {
  const R = [
    ['Кассовый чек', W('КАССОВЫЙ ЧЕК|итого|наличные|карта|НДС|сдача|фискальный чек|БИН|кассир|спасибо за покупку|receipt|total|subtotal|молоко|хлеб|скидка|түбіртек|барлығы|Kaspi перевод|оплата прошла успешно|квитанция об оплате|коммунальные услуги'), W('чек|check|receipt|kaspi|квитанция')],
    ['Билет', W('ЭЛЕКТРОННЫЙ БИЛЕТ|посадочный талон|boarding pass|рейс|вагон|поезд|место|отправление|прибытие|gate|seat|flight|booking reference|бронирование отеля|hotel reservation|check-in|check-out|itinerary|жолаушы|билет в кино|сеанс|ряд'), W('ticket|билет|boarding pass|бронь|booking')],
    ['Инструкция', W('РУКОВОДСТВО ПОЛЬЗОВАТЕЛЯ|инструкция по эксплуатации|меры безопасности|комплектация|технические характеристики|гарантия|гарантийный талон|подключение|user manual|quick start guide|warranty|safety instructions|troubleshooting|пайдалану нұсқаулығы|кепілдік|коды ошибок|утилизация|не погружать в воду'), W('manual|инструкция|гарантия|warranty')],
    ['Договор', W('ДОГОВОР|стороны заключили|арендатор|арендодатель|обязанности сторон|исполнитель|заказчик|предмет договора|ответственность сторон|реквизиты|расторжение|agreement|terms and conditions|счёт на оплату|invoice|bill to|quantity|unit price|due date|акт выполненных работ|шарт|тараптар|privacy policy|накладная'), W('договор|dogovor|contract|invoice|счет|шарт')],
    ['Рецепт', W('РЕЦЕПТ|ингредиенты|мука|сахар|соль|яйца|масло|выпекать 40 минут|варить|нарезать|ingredients|bake|preheat the oven|stir|тұз|ұн|ет|қайнату|меню|супы|десерты|напитки|горячие блюда|цена|доставка|калории'), W('recipe|рецепт|menu|меню')],
    ['Заметки', W('пароль от wi-fi|на холодильнике|не забыть|зарядка наушники ключи|подарки маме брату|ты где|мы уже у|прочитано|скидка на коллекцию|покажите купон на кассе|сервисная книжка|замена масла|пробег|квитанция за электроэнергию|лицевой счёт|к оплате|подтверждение бронирования|хостел|заезд после 14:00|купить продукты|позвонить маме|список дел|встретиться в 5|пароль от вайфая|привет|как дела|ок|завтра|хорошо|shopping list|to do|meeting notes|hello|lorem ipsum dolor sit amet|consectetur|сәлем|қалайсың|ертең|жарайды|фото|скриншот|сообщение|подписаться|лайк|комментарии|поделиться|screenshot|likes followers'), W('notes|заметки|IMG|screenshot|photo|list|wallpaper|мем|video')],
    ['Книга', W('он посмотрел в окно|старый дом стоял на берегу|она улыбнулась и ушла|наступила ночь|глава первая|ветер шумел в деревьях|chapter one|he walked slowly|she said nothing|it was raining|ауылға түн түсті|бала үндемеді|новости дня|сообщает агентство|погода на завтра|курс доллара|breaking news|песня|куплет|припев|стихи|роман|море было спокойно|долго смотрел вдаль'), W('book|книга|кітап|news|story|песня')],
    ['Афиша', W('КОНЦЕРТ|афиша|начало в 19:00|билеты в кассе|дворец культуры|вход свободный|выставка|распродажа|акция|только до конца недели|sale|discount|grand opening|open air|festival program|жеңілдік|концерт кассасы|кинотеатр|ищем сотрудника|объявление|сдаётся квартира|продам'), W('afisha|афиша|poster|flyer|реклама|объявление')],
  ];
  const [t, w, f] = pick(R);
  if (rnd() < 0.08) return { folder: 'other', sub: '', lines: [], names: ['IMG', 'photo', 'scan', 'file', 'document', 'image', 'DSC', 'новый документ', 'untitled'] };
  return { folder: 'other', sub: '', lines: [...maybe(0.6, () => T(rnd() < 0.5 ? t : w[0])), ...some(w, 4, 10).map(L), ...maybe(0.3, () => L(date()))], names: f };
}

/* ---------- помехи ---------- */
const CONF = { 'о': '0', 'l': '1', 'I': 'l', 'i': 'í', 'п': 'n', 'н': 'и', 'е': 'с', 'в': 'з', 'қ': 'к', 'ң': 'н', 'ғ': 'г', 'ү': 'у', 'ұ': 'у', 'ө': 'о', 'і': 'i', 'ә': 'а', 'м': 'ш', 'т': 'г', 'rn': 'm', 'a': 'о', 'e': 'c' };
function noise(s, p) {
  let o = '';
  for (const ch of s) {
    const r = rnd();
    if (r < p * 0.5) o += CONF[ch] ?? ch;
    else if (r < p * 0.7) continue;
    else if (r < p * 0.85) o += ch + pick(['|', '.', ' ', "'"]);
    else o += ch;
  }
  return o;
}
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya', ь: '', ъ: '' };
const junk = () => pick([`IMG_${Math.floor(rnd() * 9999)}`, `scan${Math.floor(rnd() * 99)}`, `photo_${Math.floor(rnd() * 99)}`, `Документ ${Math.floor(rnd() * 20)}`, `WhatsApp Image 2026-01-01`, String(Math.floor(rnd() * 1e6)), 'document', 'Screenshot', 'file', 'image', 'новый', 'doc1', '1', 'a', 'CamScanner', 'Adobe Scan']);

export const FOLDER_IDS = ['personal', 'education', 'certs', 'apps', 'projects', 'other'];
const MAKE = { personal, education, certs, apps, projects, other };
export function sample() {
  const x = MAKE[pick(FOLDER_IDS)]();
  // Порядок строк в середине документа у всех разный
  let lines = x.lines;
  if (lines.length > 4 && rnd() < 0.5) lines = [...lines.slice(0, 2), ...some(lines.slice(2), lines.length - 2, lines.length - 2)];
  if (rnd() < 0.25) lines = lines.slice(0, 2 + Math.floor(rnd() * 4));
  if (rnd() < 0.12) lines = []; // бывает известно только название файла
  const p = rnd() < 0.45 ? rnd() * 0.09 : 0;
  lines = lines.map(([t, k]) => { let s = t; const r = rnd(); if (r < 0.15) s = s.toUpperCase(); else if (r < 0.2) s = s.toLowerCase(); return [p ? noise(s, p) : s, k]; });
  let name = rnd() < (lines.length ? 0.45 : 1) ? pick(x.names) : junk();
  if (rnd() < 0.35) name = [...name.toLowerCase()].map((c) => TR[c] ?? c).join('');
  if (rnd() < 0.3) name = name.replace(/ /g, '_') + pick(['', '_final', '_2', '(1)', ' 2026', '_new']);
  return { folder: FOLDER_IDS.indexOf(x.folder), sub: lines.length ? SUBJECTS.indexOf(x.sub) : x.sub ? -1 : 0, name: `${name}.pdf`, lines };
}

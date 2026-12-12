import { words } from "./analysis.js";
const awardLabels = {
  title: "Алғашқы 10 сөз",
  goal: "Жаңа сөздерді сөйлемде дұрыс қолданып үйрену.",
};
export const MONTHS = [10, 11, 12, 1, 2, 3, 4, 5];
export const MONTH_LABELS = [
  "Қазан",
  "Қараша",
  "Желтоқсан",
  "Қаңтар",
  "Ақпан",
  "Наурыз",
  "Сәуір",
  "Мамыр",
];
export function schoolYear(date = new Date()) {
  return date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
}
export function readingGrade(wpm, month, grade) {
  if (grade !== 4 || wpm === null || wpm === undefined) return null;
  const q =
    month === 10
      ? 0
      : [11, 12].includes(month)
        ? 1
        : [1, 2, 3].includes(month)
          ? 2
          : 3;
  const limits = [
    [54, 69, 79],
    [69, 79, 89],
    [74, 84, 94],
    [84, 94, 104],
  ][q];
  return wpm <= limits[0] ? 2 : wpm <= limits[1] ? 3 : wpm <= limits[2] ? 4 : 5;
}
export function lemma(w) {
  const suffixes = [
    "ларының",
    "лерінің",
    "дарының",
    "дерінің",
    "тарының",
    "терінің",
    "ларына",
    "леріне",
    "дарына",
    "деріне",
    "тарына",
    "теріне",
    "лармен",
    "лермен",
    "дармен",
    "дермен",
    "тармен",
    "термен",
    "лардың",
    "лердің",
    "дардың",
    "дердің",
    "тардың",
    "тердің",
    "ларға",
    "лерге",
    "дарға",
    "дерге",
    "тарға",
    "терге",
    "ларды",
    "лерді",
    "дарды",
    "дерді",
    "тарды",
    "терді",
    "лар",
    "лер",
    "дар",
    "дер",
    "тар",
    "тер",
    "ымен",
    "імен",
    "ның",
    "нің",
    "дың",
    "дің",
    "тың",
    "тің",
    "дан",
    "ден",
    "тан",
    "тен",
    "нан",
    "нен",
    "мен",
    "бен",
    "пен",
    "ға",
    "ге",
    "қа",
    "ке",
    "ды",
    "ді",
    "ты",
    "ті",
    "ны",
    "ні",
  ];
  for (const suffix of suffixes)
    if (w.endsWith(suffix) && w.length - suffix.length >= 3)
      return w.slice(0, -suffix.length);
  return w;
}
export const candidates = (text) => [...new Set(words(text).map(lemma))];
export function achievements(workspace, id) {
  const vocab = workspace.vocabulary.filter((w) => w.student_id === id);
  return [
    {
      title: awardLabels.title,
      goal: awardLabels.goal,
      earned: vocab.length >= 10,
    },
  ];
}

export function parseLegacy(text) {
  if (text.length > 15 * 1024 * 1024)
    throw new Error("JSON файлы 15 МБ-тан үлкен.");
  const parsed = JSON.parse(text),
    db = parsed.db || parsed;
  if (
    !db ||
    !Array.isArray(db.students) ||
    !Array.isArray(db.submissions) ||
    !Array.isArray(db.words)
  )
    throw new Error(
      "Ескі формат емес: students, submissions, words массивтері қажет.",
    );
  if (db.submissions.length + db.words.length > 10000)
    throw new Error("Бір импортқа 10000 жазбаға дейін.");
  return {
    ...db,
    minuteResults: parsed.minuteResults || db.minuteResults || [],
    monitorReal: parsed.monitorReal || db.monitorReal || {},
  };
}

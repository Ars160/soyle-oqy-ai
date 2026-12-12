import { analyse, words } from "./analysis.js";
export const assessmentKind = (task) =>
  task.id?.startsWith("MIN-")
    ? "minute"
    : task.kind === "speak"
      ? "picture"
      : "reading";
const criterion = (key, label, hint, ai = false) => ({ key, label, hint, ai });
export const RUBRICS = {
  picture: {
    title: "Суретті сипаттау",
    criteria: [
      criterion(
        "content",
        "Сурет мазмұнын ашуы",
        "Кім, не, қайда екенін айтып, суретке сай сипаттады ма?",
        true,
      ),
      criterion(
        "vocabulary",
        "Сөздік қор",
        "Тақырыпқа сай әртүрлі сөздерді орынды қолданды ма?",
        true,
      ),
      criterion(
        "structure",
        "Сөйлем құрауы",
        "Сөздерді дұрыс байланыстырып, түсінікті сөйлем құрды ма?",
        true,
      ),
      criterion(
        "coherence",
        "Ойын байланысты жеткізуі",
        "Оқиғаларды ретімен айтып, бір ойдан екіншісіне түсінікті өтті ме?",
        true,
      ),
    ],
  },
  reading: {
    title: "Мәтінді оқу",
    criteria: [
      criterion(
        "accuracy",
        "Мәтінге сәйкес оқуы",
        "Бастапқы мәтінмен сәйкес оқылған сөздерді салыстырыңыз. Танылған мәтінді алдымен түзетіңіз.",
        true,
      ),
      criterion(
        "articulation",
        "Анық айтуы",
        "Аудионы тыңдаңыз: дыбыстар мен сөздер анық естіле ме?",
      ),
      criterion(
        "expression",
        "Кідіріс пен интонация",
        "Аудионы тыңдаңыз: тыныс белгілеріне сай кідіріп, мәнерлеп оқи ма?",
      ),
      criterion(
        "comprehension",
        "Мәтінді түсінуі",
        "Оқушыға мазмұны бойынша сұрақ қойып, жауабын бағалаңыз. Жауап болмаса, бос қалдырыңыз.",
      ),
    ],
  },
  minute: {
    title: "1 минуттық оқу",
    criteria: [
      criterion(
        "accuracy",
        "Мәтінге сәйкес оқуы",
        "Танылған мәтінді аудиомен салыстырып түзетіңіз. Дұрыс сөздер мен айырмашылықтарды қарап бағалаңыз.",
        true,
      ),
      criterion(
        "fluency",
        "Бірқалыпты оқуы",
        "Аудионы тыңдаңыз: сөздерді тұтас оқи ма, жиі тоқтап немесе қайталай ма?",
      ),
    ],
  },
};
export function assessmentMetrics(task, text, seconds) {
  const count = words(text).length;
  if (task.kind !== "read") return { words: count, duration: Number(seconds) };
  const a = analyse(task.content, text, seconds);
  return {
    words: count,
    duration: Number(seconds),
    matched: a.correct,
    differences: a.errors,
    accuracy: a.accuracy,
    correct60: Number(seconds) === 60 ? a.correct : null,
    estimatedCorrectPerMinute:
      Number(seconds) > 0
        ? Math.round((a.correct * 60) / Number(seconds))
        : null,
  };
}
export function readRubric(task, data) {
  const kind = assessmentKind(task),
    result = { _type: kind, _version: 2 };
  for (const { key } of RUBRICS[kind].criteria) {
    const raw = data["rubric_" + key];
    const n = raw == null || raw === "" ? null : Number(raw);
    if (n !== null && (!Number.isInteger(n) || n < 0 || n > 5))
      throw new Error("Критерий бағасы 0–5 аралығында болуы керек.");
    result[key] = n;
  }
  return result;
}

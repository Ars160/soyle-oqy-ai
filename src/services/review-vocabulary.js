import { words } from "./analysis.js";
const normalize = (s) =>
  String(s || "")
    .trim()
    .toLocaleLowerCase("kk-KZ");
export function suggestedVocabulary(items, text, existing = []) {
  const heard = new Set(words(text)),
    seen = new Set(
      existing.map((v) => normalize(typeof v === "string" ? v : v.word)),
    );
  const stop = new Set([
    "мына",
    "анау",
    "бір",
    "және",
    "ол",
    "осы",
    "сол",
    "деп",
    "еді",
    "екен",
    "мен",
    "сен",
    "біз",
    "сіз",
  ]);
  const result = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (result.length === 5) break;
    if (
      !item ||
      typeof item.word !== "string" ||
      typeof item.source !== "string" ||
      typeof item.example !== "string"
    )
      continue;
    const word = normalize(item.word),
      source = normalize(item.source),
      example = item.example.trim();
    if (
      !word ||
      word.length > 40 ||
      !/^[а-яәғқңөұүһіёa-z]+$/iu.test(word) ||
      words(source).length !== 1 ||
      !heard.has(source) ||
      seen.has(word) ||
      stop.has(word) ||
      !example ||
      example.length > 180
    )
      continue;
    seen.add(word);
    result.push({ word, source, example });
  }
  return result;
}
export function collectReviewVocabulary({
  manual = [],
  aiIds = [],
  fields = {},
  text = "",
  existing = [],
}) {
  const choices = [];
  for (const index of aiIds) {
    if (!/^[0-4]$/.test(String(index)))
      throw new Error("Ұсынылған сөзді қайта таңдаңыз.");
    choices.push({
      word: fields["ai_word_" + index],
      example: fields["ai_example_" + index],
    });
  }
  choices.push(
    ...manual.map((word) => ({ word, example: text.trim().slice(0, 1000) })),
  );
  const seen = new Set(
      existing.map((v) => normalize(typeof v === "string" ? v : v.word)),
    ),
    result = [];
  for (const item of choices) {
    const word = String(item.word || "").trim(),
      example = String(item.example || "").trim();
    if (!word || word.length > 80 || example.length > 1000)
      throw new Error(
        "Сөзді және мысалды тексеріңіз: сөз 1–80, мысал 1000 таңбаға дейін.",
      );
    const key = normalize(word);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ word, example });
  }
  return result;
}

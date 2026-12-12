import { words } from "./analysis.js";
export function readingFacts(text, duration) {
  const count = words(text || "").length,
    seconds = Number(duration);
  if (!Number.isFinite(seconds) || seconds <= 0)
    return { count, seconds: null, actual: `${count} сөз`, forecast: "" };
  const pace = Math.round((count * 60) / seconds);
  return {
    count,
    seconds,
    actual: `${seconds} секундта ${count} сөз оқылды`,
    forecast:
      seconds === 60
        ? ""
        : `Болжам: осы қарқын сақталса, 1 минутта шамамен ${pace} сөз оқуы мүмкін.`,
  };
}

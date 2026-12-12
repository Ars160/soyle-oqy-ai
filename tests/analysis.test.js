import test from "node:test";
import assert from "node:assert/strict";
import { analyse, words } from "../src/services/analysis.js";
import { readingFacts } from "../src/services/reading-facts.js";
test("actual word count stays separate from a one-minute forecast", () => {
  const text = Array(28).fill("сөз").join(" ");
  const short = readingFacts(text, 21);
  assert.equal(short.count, 28);
  assert.equal(short.actual, "21 секундта 28 сөз оқылды");
  assert.match(short.forecast, /Болжам:.*80 сөз/);
  const minute = readingFacts(text, 60);
  assert.equal(minute.actual, "60 секундта 28 сөз оқылды");
  assert.equal(minute.forecast, "");
  assert.equal(readingFacts(text, 0).forecast, "");
});
test("Kazakh letters, punctuation and capitalization", () => {
  assert.deepEqual(words("Әке, ҒАЛЫМ! Үй."), ["әке", "ғалым", "үй"]);
});
test("unread suffix is not a reading error", () => {
  const r = analyse("Күн жылы болды балалар ойнады", "Күн жылы", 30);
  assert.equal(r.errors, 0);
  assert.equal(r.correct, 2);
  assert.equal(r.wpm, 4);
  assert.equal(r.steps.filter((s) => s.type === "unread").length, 3);
});
test("substitution and inserted words count as mismatches", () => {
  const r = analyse("Күн жылы болды", "Күн өте суық болды", 60);
  assert.equal(r.correct, 2);
  assert.equal(r.errors, 2);
  assert.equal(r.accuracy, 50);
});
test("empty recording has no fictitious accuracy", () => {
  const r = analyse("Бала оқиды", "", 60);
  assert.equal(r.accuracy, 0);
  assert.equal(r.correct, 0);
});

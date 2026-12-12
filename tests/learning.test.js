import test from "node:test";
import assert from "node:assert/strict";
import {
  readingGrade,
  schoolYear,
  achievements,
  parseLegacy,
  candidates,
} from "../src/services/learning.js";
test("quarter boundaries match original fourth-grade norms", () => {
  assert.equal(readingGrade(79, 10, 4), 4);
  assert.equal(readingGrade(80, 10, 4), 5);
  assert.equal(readingGrade(89, 12, 4), 4);
  assert.equal(readingGrade(90, 12, 4), 5);
  assert.equal(readingGrade(94, 3, 4), 4);
  assert.equal(readingGrade(95, 3, 4), 5);
  assert.equal(readingGrade(104, 5, 4), 4);
  assert.equal(readingGrade(105, 5, 4), 5);
  assert.equal(readingGrade(null, 5, 4), null);
  assert.equal(readingGrade(100, 5, 2), null);
});
test("school years roll over in September", () => {
  assert.equal(schoolYear(new Date(2026, 7, 31)), 2025);
  assert.equal(schoolYear(new Date(2026, 8, 1)), 2026);
});
test("awards only count the selected student real works", () => {
  const w = {
    submissions: [
      { id: "one", student_id: "a" },
      { id: "two", student_id: "b" },
    ],
    reviews: [{ submission_id: "one" }],
    vocabulary: [],
  };
  w.vocabulary = Array.from({ length: 10 }, () => ({
    student_id: "a",
    status: "new",
  }));
  assert.equal(achievements(w, "a")[0].earned, true);
  assert.equal(achievements(w, "c")[0].earned, false);
  assert.equal(achievements(w, "a").length, 1);
});
test("import validates shape before writes", () => {
  assert.throws(() => parseLegacy('{"students":[]}'));
  assert.equal(
    parseLegacy('{"students":[],"submissions":[],"words":[]}').students.length,
    0,
  );
});
test("word candidates normalize and deduplicate Kazakh inflections", () => {
  assert.deepEqual(candidates("Балалар балаларға үйде"), ["бала", "үйде"]);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  RUBRICS,
  assessmentKind,
  assessmentMetrics,
  readRubric,
} from "../src/services/assessment.js";
import {
  reviewSuggestionHandler,
  sanitizeSuggestion,
} from "../server/review-suggestion.js";
import { measurementValue } from "../src/pages/monitor-controls.js";
import {
  suggestedVocabulary,
  collectReviewVocabulary,
} from "../src/services/review-vocabulary.js";
const submissionId = "10000000-0000-4000-8000-000000000001";
const task = {
  id: "READ-1",
  kind: "read",
  grade: 1,
  content: "Күн жылы болды",
  title: "Күн",
};
const fixture = () => ({
  profiles: { role: "teacher" },
  submissions: {
    id: submissionId,
    class_id: "class",
    task_id: task.id,
    transcript: "Күн жылы",
    duration: 21,
  },
  classes: { id: "class", teacher_id: "teacher" },
  tasks: { ...task },
  task_overrides: null,
});
function draft(kind) {
  return {
    scores: Object.fromEntries(RUBRICS[kind].criteria.map((c) => [c.key, 4])),
    reasons: Object.fromEntries(
      RUBRICS[kind].criteria.map((c) => [c.key, "Мәтінге негізделген ұсыныс."]),
    ),
    feedback: "Жақсы оқыдың. Сөздердің соңын анық айтуға жаттық.",
    notes: "Аудионы мұғалім тыңдайды.",
    vocabulary: [],
  };
}
function db(rows) {
  return {
    from(table) {
      const q = {
        select() {
          return q;
        },
        eq() {
          return q;
        },
        single: async () => ({ data: rows[table] }),
        maybeSingle: async () => ({ data: rows[table] }),
        then(resolve) {
          return Promise.resolve({ data: rows[table] ?? [] }).then(resolve);
        },
      };
      return q;
    },
  };
}
async function call({
  rows = fixture(),
  body = { submissionId, text: "Күн жылы" },
  output = draft("reading"),
  status = 200,
  reason = "stop",
  refusal = null,
} = {}) {
  let requests = [];
  const handler = reviewSuggestionHandler(
    { OPENAI_API_KEY: "test-key" },
    {
      loadImage: async () => null,
      fetchImpl: async (url, options) => {
        requests.push({ url, payload: JSON.parse(options.body) });
        return new Response(
          JSON.stringify({
            choices: [
              {
                finish_reason: reason,
                message: { content: JSON.stringify(output), refusal },
              },
            ],
          }),
          { status },
        );
      },
    },
  );
  const req = { body, db: db(rows), user: { id: "teacher" } },
    result = {};
  const res = {
    status(code) {
      result.status = code;
      return res;
    },
    json(value) {
      result.body = value;
      return res;
    },
  };
  await handler(req, res);
  return { status: result.status || 200, body: result.body, requests };
}
test("rubrics switch by task type; empty scores are not silently zero", () => {
  assert.equal(assessmentKind(task), "reading");
  assert.equal(assessmentKind({ ...task, id: "MIN-1" }), "minute");
  assert.equal(assessmentKind({ ...task, kind: "speak" }), "picture");
  assert.equal(RUBRICS.minute.criteria.length, 2);
  assert.equal(RUBRICS.picture.criteria.length, 4);
  const result = readRubric(task, {
    rubric_accuracy: "4",
    rubric_expression: "",
  });
  assert.equal(result.accuracy, 4);
  assert.equal(result.expression, null);
  assert.equal(result._type, "reading");
  assert.throws(() => readRubric(task, { rubric_accuracy: 6 }));
  assert.throws(() => readRubric(task, { rubric_accuracy: 1.5 }));
});
test("actual 60-second correct count is never extrapolated from a shorter recording", () => {
  const short = assessmentMetrics(task, "Күн жылы", 21);
  assert.equal(short.words, 2);
  assert.equal(short.matched, 2);
  assert.equal(short.correct60, null);
  assert.equal(short.estimatedCorrectPerMinute, 6);
  assert.equal(assessmentMetrics(task, "Күн жылы", 60).correct60, 2);
});
test("AI can never score audio-only criteria or picture content without the picture", () => {
  const reading = sanitizeSuggestion(draft("reading"), "reading", false);
  assert.equal(reading.scores.accuracy, 4);
  assert.equal(reading.scores.articulation, null);
  assert.equal(reading.scores.expression, null);
  assert.equal(reading.scores.comprehension, null);
  const picture = sanitizeSuggestion(draft("picture"), "picture", false);
  assert.equal(picture.scores.content, null);
  assert.equal(picture.scores.vocabulary, 4);
  assert.equal(
    sanitizeSuggestion(draft("picture"), "picture", true).scores.content,
    4,
  );
});
test("suggestion route checks role and class ownership before invoking AI", async () => {
  const student = fixture();
  student.profiles.role = "student";
  const denied = await call({ rows: student });
  assert.equal(denied.status, 403);
  assert.equal(denied.requests.length, 0);
  const foreign = fixture();
  foreign.classes.teacher_id = "someone-else";
  const blocked = await call({ rows: foreign });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.requests.length, 0);
  const missing = fixture();
  missing.submissions = null;
  assert.equal((await call({ rows: missing })).status, 404);
  assert.equal((await call({ body: { submissionId: "bad" } })).status, 400);
});
test("suggestion uses current teacher transcript; response remains a draft and no database writes exist", async () => {
  const r = await call({ body: { submissionId, text: "Күн жылы болды" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.metrics.words, 3);
  assert.equal(r.body.scores.expression, null);
  assert.equal(r.requests.length, 1);
  const payload = r.requests[0].payload;
  assert.equal(payload.store, false);
  assert.equal(payload.response_format.json_schema.strict, true);
  const sent = JSON.parse(
    payload.messages.find((m) => m.role === "user").content[0].text,
  );
  assert.equal(sent.student_text, "Күн жылы болды");
  assert.equal(sent.student_id, undefined);
  assert.equal(sent.student_name, undefined);
});
test("malformed, refused, partial and failed provider replies do not become draft grades", async () => {
  const malformed = draft("reading");
  malformed.scores.accuracy = 99;
  assert.equal((await call({ output: malformed })).status, 502);
  assert.equal((await call({ reason: "length" })).status, 422);
  assert.equal((await call({ refusal: "No" })).status, 422);
  assert.equal((await call({ status: 429 })).status, 502);
  assert.equal(
    (await call({ body: { submissionId, text: "x".repeat(12001) } })).status,
    422,
  );
});
test("legacy and actual-correct monthly measurements never enter the same average", () => {
  const w = {
    measurements: [
      { student_id: "a", school_year: 2026, month: 10, wpm: 5 },
      {
        student_id: "a",
        school_year: 2026,
        month: 10,
        wpm: 50,
        measurement_basis: "correct_60s",
      },
    ],
  };
  assert.equal(
    measurementValue(
      w,
      { year: 2026, measurementBasis: "legacy" },
      { id: "class" },
      "a",
      10,
    ),
    5,
  );
  assert.equal(
    measurementValue(
      w,
      { year: 2026, measurementBasis: "correct_60s" },
      { id: "class" },
      "a",
      10,
    ),
    50,
  );
});
test("AI vocabulary is grounded, limited, deduplicated and excludes existing words", () => {
  const items = [
    { word: "КІТАП", source: "кітапты", example: "Мен кітап оқимын." },
    { word: "кітап", source: "кітапты", example: "Кітап қызық." },
    { word: "мына", source: "мына", example: "Мына үй." },
    { word: "білім", source: "білім", example: "Білім аламыз." },
    { word: "отбасы", source: "отбасы", example: "Отбасым тату." },
  ];
  assert.deepEqual(
    suggestedVocabulary(items, "Мына отбасы кітапты оқып отыр.", [
      { word: "ОТБАСЫ" },
    ]),
    [{ word: "кітап", source: "кітапты", example: "Мен кітап оқимын." }],
  );
  const many = ["алма", "өрік", "шие", "алмұрт", "жүзім", "қауын"].map(
    (word) => ({ word, source: word, example: "Мысал сөйлем." }),
  );
  assert.equal(
    suggestedVocabulary(many, many.map((v) => v.word).join(" ")).length,
    5,
  );
});
test("teacher can edit or deselect AI words; invalid choices fail before review save", () => {
  const fields = {
    ai_word_0: "кітап",
    ai_example_0: "Өзім жазған мысал.",
    ai_word_1: "",
    ai_example_1: "",
  };
  const selected = collectReviewVocabulary({
    manual: ["кітап", "отбасы"],
    aiIds: ["0"],
    fields,
    text: "Ұзақ мәтін",
    existing: ["отбасы"],
  });
  assert.equal(selected.length, 1);
  assert.equal(selected[0].example, "Өзім жазған мысал.");
  assert.deepEqual(
    collectReviewVocabulary({ aiIds: ["0"], fields, text: "Мәтін" }),
    [{ word: "кітап", example: "Өзім жазған мысал." }],
  );
  assert.deepEqual(collectReviewVocabulary({ aiIds: [], fields }), []);
  assert.throws(() => collectReviewVocabulary({ aiIds: ["1"], fields }));
  assert.throws(() => collectReviewVocabulary({ aiIds: ["99"], fields }));
});
test("vocabulary suggestions share the same single provider call", async () => {
  const output = draft("reading");
  output.vocabulary = [{ word: "күн", source: "күн", example: "Күн шықты." }];
  const result = await call({ output });
  assert.equal(result.status, 200);
  assert.equal(result.requests.length, 1);
  assert.equal(result.body.vocabulary.length, 1);
  assert.equal(result.body.vocabulary[0].word, "күн");
  const schema = result.requests[0].payload.response_format.json_schema.schema;
  assert.equal(schema.properties.vocabulary.maxItems, 5);
});

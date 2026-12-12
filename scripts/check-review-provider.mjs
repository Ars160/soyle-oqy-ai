// Synthetic-only provider smoke test: no user accounts or student data are read.
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { reviewSuggestionHandler } from "../server/review-suggestion.js";
const cards = JSON.parse(await readFile("src/data/cards.json", "utf8"));
const rows = {
  profiles: { role: "teacher" },
  classes: { id: "synthetic-class", teacher_id: "synthetic-teacher" },
  submissions: {
    id: "10000000-0000-4000-8000-000000000001",
    class_id: "synthetic-class",
    task_id: "SYNTHETIC-PICTURE",
    duration: 21,
    transcript:
      "Суретте отбасы бірге отыр. Балалар ойнап отыр. Әжесі оларға қарап күліп отыр.",
  },
  tasks: {
    id: "SYNTHETIC-PICTURE",
    kind: "speak",
    title: "Жасанды сынақ",
    grade: 1,
    content: "Сурет бойынша отбасы туралы 2–3 сөйлем айт.",
    image: "/" + cards[0].image_path,
  },
  task_overrides: null,
};
const db = {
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
    };
    return q;
  },
};
if (process.argv.includes("--reading") || process.argv.includes("--minute")) {
  rows.tasks = {
    id: process.argv.includes("--minute") ? "MIN-SYNTHETIC" : "READ-SYNTHETIC",
    kind: "read",
    grade: 1,
    title: "Жасанды оқу мысалы",
    content: "Күн жылы болды. Балалар аулада ойнады.",
  };
  rows.submissions.task_id = rows.tasks.id;
  rows.submissions.duration = process.argv.includes("--minute") ? 60 : 21;
  rows.submissions.transcript = "Күн жылы болды. Балалар аулада ойнады.";
}
const req = {
  db,
  user: { id: "synthetic-teacher" },
  body: {
    submissionId: rows.submissions.id,
    text: rows.submissions.transcript,
  },
};
let code = 200,
  result;
const res = {
  status(n) {
    code = n;
    return res;
  },
  json(value) {
    result = value;
    return res;
  },
};
await reviewSuggestionHandler(process.env)(req, res);
if (code !== 200) {
  console.log(
    JSON.stringify({ syntheticOnly: true, status: code, error: result.error }),
  );
  process.exitCode = 1;
} else
  console.log(
    JSON.stringify({
      syntheticOnly: true,
      status: code,
      kind: result.kind,
      scores: result.scores,
      imageAvailable: result.imageAvailable,
      feedbackCharacters: result.feedback.length,
      vocabularyCount: result.vocabulary.length,
      usage: result.usage,
      noStudentDataRead: true,
      noDatabaseWrites: true,
    }),
  );

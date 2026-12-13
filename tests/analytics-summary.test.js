import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
const h = {
  esc: String,
  date: String,
  metric: (value, label) => `<metric data-label="${label}">${value}</metric>`,
  button: () => "",
};
test("monthly records replace empty work counters without inventing submissions", async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
  });
  try {
    const { teacherAnalytics, teacherState } = await vite.ssrLoadModule(
      "/src/pages/teacher.js",
    );
    const people = Array.from({ length: 22 }, (_, i) => ({
      id: "s" + i,
      full_name: "Student " + i,
      role: "student",
    }));
    const w = {
      profile: { role: "teacher" },
      assessmentReady: true,
      gradingReady: true,
      classes: [{ id: "c", name: "4 A", grade: 4 }],
      profiles: people,
      members: people.map((p) => ({ class_id: "c", student_id: p.id })),
      tasks: [],
      submissions: [],
      reviews: [],
      vocabulary: [],
      exercises: [],
      legacy: [],
      rewards: [],
      measurements: people.flatMap((p) =>
        [10, 11, 12, 1, 2, 3, 4, 5].map((month, i) => ({
          student_id: p.id,
          class_id: "c",
          school_year: 2025,
          month,
          wpm: i * 10,
          measurement_basis: "legacy",
        })),
      ),
    };
    Object.assign(teacherState, {
      classId: "c",
      studentId: "",
      year: 2025,
      measurementBasis: "legacy",
    });
    const html = teacherAnalytics(w, h);
    assert.match(html, /<metric data-label="Айлық көрсеткіш">176<\/metric>/);
    assert.match(html, /<metric data-label="Дерегі бар ай">8<\/metric>/);
    assert.doesNotMatch(html, /<metric data-label="Жіберілген жұмыс">/);
    assert.doesNotMatch(html, /0 жұмыс/);
    assert.equal(w.submissions.length, 0);
    w.submissions = [
      {
        id: "work",
        student_id: "s0",
        class_id: "c",
        task_id: "read",
        created_at: "2026-01-01",
      },
    ];
    const active = teacherAnalytics(w, h);
    assert.match(active, /<metric data-label="Жіберілген жұмыс">1<\/metric>/);
    assert.match(
      active,
      /<metric data-label="Тексерілген жұмыс">Әзірге жоқ<\/metric>/,
    );
    w.submissions = [];
    Object.assign(teacherState, {
      year: 2026,
      measurementBasis: "correct_60s",
    });
    const empty = teacherAnalytics(w, h);
    assert.match(empty, /Таңдалған жыл мен оқу түрінде көрсеткіш жоқ/);
    assert.match(empty, /analytics:available/);
    assert.doesNotMatch(empty, /<svg viewBox="0 0 960 320"/);
  } finally {
    await vite.close();
  }
});

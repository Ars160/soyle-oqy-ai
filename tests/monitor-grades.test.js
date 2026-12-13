import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import {
  monthlyTeacherGrade,
  finalMayGrade,
  validateMonthlyGrade,
  selectImportedScope,
} from "../src/services/monitor-grades.js";
import { measurementEditor } from "../src/pages/monitor-controls.js";
import { createServer } from "vite";
test("teacher grade overrides automatic suggestion and respects year, basis and unsaved changes", () => {
  const w = {
    measurements: [
      {
        student_id: "s",
        school_year: 2025,
        month: 5,
        measurement_basis: "legacy",
        teacher_grade: 4,
      },
    ],
  };
  const state = {
    year: 2025,
    measurementBasis: "legacy",
    measurementDraft: {},
  };
  assert.equal(monthlyTeacherGrade(w, state, { id: "c" }, "s"), 4);
  assert.equal(
    monthlyTeacherGrade(w, { ...state, year: 2026 }, { id: "c" }, "s"),
    null,
  );
  state.measurementDraft["c:2025:s:grade"] = "5";
  assert.equal(monthlyTeacherGrade(w, state, { id: "c" }, "s"), 5);
  state.measurementDraft["c:2025:s:grade"] = "";
  assert.equal(monthlyTeacherGrade(w, state, { id: "c" }, "s"), null);
  const row = { values: [31, 35, 40, 44, 50, 55, 60, 67], teacherGrade: 4 };
  assert.equal(finalMayGrade(row, { grade: 4 }, "correct_60s"), 4);
  assert.equal(
    finalMayGrade({ ...row, teacherGrade: null }, { grade: 4 }, "correct_60s"),
    2,
  );
  assert.equal(
    finalMayGrade({ ...row, teacherGrade: null }, { grade: 4 }, "legacy"),
    null,
  );
  assert.equal(finalMayGrade({...row,teacherGrade:null},{grade:4},'legacy',true),2);
});
test("legacy example class opens its original year without mixing actual 60-second data", () => {
  const state = { year: 2026, measurementBasis: "correct_60s" },
    w = {
      legacy: [
        {
          class_id: "c",
          payload: {
            kind: "monitor_import",
            source_kind: "demo",
            school_year: 2025,
          },
        },
      ],
    };
  selectImportedScope(w, state, "c");
  assert.deepEqual(state, { year: 2025, measurementBasis: "legacy" });
});
test("grade selector is editable only for teacher with migrated database", () => {
  const row = {
    id: "s",
    name: "Student",
    values: [31, 35, 40, 44, 50, 55, 60, 67],
    teacherGrade: 4,
  };
  const opts = { esc: String, button: () => "" },
    state = {
      year: 2025,
      measurementBasis: "legacy",
      gradingReady: true,
      measurementDraft: {},
    };
  const html = measurementEditor(
    [row],
    { id: "c", grade: 4 },
    state,
    true,
    opts,
  );
  assert.match(html, /name="s:grade"/);
  assert.match(html, /value="4" selected/);
  assert.doesNotMatch(
    measurementEditor([row], { id: "c", grade: 4 }, state, false, opts),
    /name="s:grade"/,
  );
  for (const v of [0, 1, 6, 3.5, "abc"])
    assert.throws(() => validateMonthlyGrade(v));
  assert.equal(validateMonthlyGrade(""), null);
  assert.equal(validateMonthlyGrade("5"), 5);
});
test("grade migration preserves old measurements, supports clearing and rejects invalid grades", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create table reading_measurements(id int primary key,wpm int);insert into reading_measurements values(1,67)",
    );
    const sql = await readFile(
      new URL(
        "../supabase/migrations/010_teacher_monthly_grades.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(sql);
    await db.exec(sql);
    assert.deepEqual(
      (await db.query("select * from reading_measurements")).rows[0],
      { id: 1, wpm: 67, teacher_grade: null },
    );
    await db.exec("update reading_measurements set teacher_grade=4");
    await assert.rejects(() =>
      db.exec("update reading_measurements set teacher_grade=6"),
    );
    await db.exec("update reading_measurements set teacher_grade=null");
    assert.equal(
      (await db.query("select teacher_grade from reading_measurements")).rows[0]
        .teacher_grade,
      null,
    );
  } finally {
    await db.close();
  }
});
test("saving the table persists manual grades, clearing, and automatic-May grade edits", async () => {
  let posted = [];
  globalThis.__gradeDb = {
    from() {
      return {
        async upsert(rows) {
          posted = rows;
          return { data: [] };
        },
      };
    },
  };
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    plugins: [
      {
        name: "grade-test-db",
        enforce: "pre",
        resolveId(id) {
          if (id.endsWith("/supabase.js")) return "\0grade-test-db";
        },
        load(id) {
          if (id === "\0grade-test-db")
            return "export const supabase=globalThis.__gradeDb;export function check(r){if(r.error)throw r.error;return r.data;}";
        },
      },
    ],
  });
  try {
    const { featureForm } = await vite.ssrLoadModule(
      "/src/services/features.js",
    );
    const { featureState } = await vite.ssrLoadModule("/src/pages/features.js");
    featureState.demo = false;
    const form = {
      dataset: {
        form: "measurements",
        class: "c",
        year: "2025",
        basis: "legacy",
      },
    };
    const w = {
      featuresReady: true,
      profile: { role: "teacher" },
      gradingReady: true,
      assessmentReady: true,
      members: [{ class_id: "c", student_id: "s" }],
      measurements: [
        {
          student_id: "s",
          class_id: "c",
          school_year: 2025,
          month: 5,
          wpm: 67,
          teacher_grade: 2,
          measurement_basis: "legacy",
        },
      ],
    };
    await featureForm(form, { "s:5": "67", "s:grade": "4" }, w);
    assert.equal(posted[0].teacher_grade, 4);
    assert.equal(posted[0].wpm, 67);
    await featureForm(form, { "s:5": "67", "s:grade": "" }, w);
    assert.equal(posted[0].teacher_grade, null);
    const auto = {
      ...w,
      measurements: [],
      tasks: [{ id: "MIN-1", kind: "read", content: "one two" }],
      submissions: [
        {
          id: "work",
          student_id: "s",
          class_id: "c",
          task_id: "MIN-1",
          created_at: "2026-05-10T12:00:00Z",
          duration: 60,
          transcript: "one two",
        },
      ],
      reviews: [{ submission_id: "work", corrected_text: "one two" }],
    };
    form.dataset.basis = "correct_60s";
    await featureForm(form, { "s:grade": "3" }, auto);
    assert.equal(posted[0].teacher_grade, 3);
    assert.equal(posted[0].wpm, 2);
    posted = [];
    await featureForm(form, { "s:grade": "" }, auto);
    assert.deepEqual(posted, []);
  } finally {
    delete globalThis.__gradeDb;
    await vite.close();
  }
});

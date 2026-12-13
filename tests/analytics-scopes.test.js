import test from "node:test";
import assert from "node:assert/strict";
import {
  availableAnalyticsScopes,
  selectAvailableAnalyticsScope,
} from "../src/services/analytics-scopes.js";
const workspace = () => ({
  classes: [{ id: "c" }, { id: "foreign" }],
  profiles: [
    { id: "s", role: "student" },
    { id: "other", role: "student" },
  ],
  members: [
    { class_id: "c", student_id: "s" },
    { class_id: "foreign", student_id: "other" },
  ],
  measurements: [
    {
      class_id: "c",
      student_id: "s",
      school_year: 2025,
      month: 10,
      wpm: 0,
      measurement_basis: "legacy",
    },
  ],
  tasks: [],
  submissions: [],
  reviews: [],
});
test("opening analytics chooses a saved year and type without changing measurements", () => {
  const w = workspace(),
    state = { classId: "c", year: 2026, measurementBasis: "correct_60s" };
  const before = JSON.stringify(w);
  selectAvailableAnalyticsScope(w, state);
  assert.equal(state.year, 2025);
  assert.equal(state.measurementBasis, "legacy");
  assert.equal(JSON.stringify(w), before);
});
test("scope choices respect class, student, zero readings and current valid selection", () => {
  const w = workspace();
  w.measurements.push({
    class_id: "foreign",
    student_id: "other",
    school_year: 2026,
    month: 12,
    wpm: 70,
    measurement_basis: "correct_60s",
  });
  assert.deepEqual(availableAnalyticsScopes(w, { classId: "c" }), [
    { year: 2025, measurementBasis: "legacy", count: 1 },
  ]);
  assert.deepEqual(
    availableAnalyticsScopes(w, { classId: "c", studentId: "other" }),
    [],
  );
  const state = { year: 2025, measurementBasis: "legacy" };
  selectAvailableAnalyticsScope(w, state);
  assert.equal(state.year, 2025);
  w.profiles[0].archived_at = "2026-01-01";
  assert.deepEqual(availableAnalyticsScopes(w, { classId: "c" }), []);
});
test("reviewed full-minute works are available, short and unreviewed works are excluded", () => {
  const w = workspace();
  w.measurements = [];
  w.tasks = [{ id: "MIN-1", kind: "read", content: "one two" }];
  const base = {
    student_id: "s",
    class_id: "c",
    task_id: "MIN-1",
    transcript: "one two",
    created_at: "2026-12-13T12:00:00Z",
  };
  w.submissions = [
    { ...base, id: "short", duration: 10 },
    { ...base, id: "pending", duration: 60 },
  ];
  w.reviews = [{ submission_id: "short", corrected_text: "one two" }];
  assert.deepEqual(availableAnalyticsScopes(w, { classId: "c" }), []);
  w.reviews.push({ submission_id: "pending", corrected_text: "one two" });
  assert.deepEqual(availableAnalyticsScopes(w, { classId: "c" }), [
    { year: 2026, measurementBasis: "correct_60s", count: 1 },
  ]);
});

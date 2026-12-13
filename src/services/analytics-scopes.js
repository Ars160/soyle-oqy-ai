import { approvedMonthlyReading } from "./monthly-reading.js";
const months = new Set([10, 11, 12, 1, 2, 3, 4, 5]);
export function availableAnalyticsScopes(w, state = {}) {
  const classes = (w.classes || []).filter(
    (c) =>
      (!c.archived_at || c.id === state.classId) &&
      (!state.classId || c.id === state.classId),
  );
  const allowed = new Set(classes.map((c) => c.id));
  const people = new Set(
    (w.profiles || [])
      .filter(
        (p) =>
          p.role === "student" &&
          (!p.archived_at || p.id === state.studentId) &&
          (!state.studentId || p.id === state.studentId),
      )
      .map((p) => p.id),
  );
  const members = new Map(
    (w.members || [])
      .filter((m) => allowed.has(m.class_id) && people.has(m.student_id))
      .map((m) => [m.student_id, m.class_id]),
  );
  const scopes = new Map();
  const add = (year, basis, student, month) => {
    if (
      !Number.isInteger(year) ||
      year < 2020 ||
      year > 2100 ||
      !months.has(month)
    )
      return;
    const key = year + ":" + basis;
    if (!scopes.has(key))
      scopes.set(key, { year, measurementBasis: basis, records: new Set() });
    scopes.get(key).records.add(student + ":" + month);
  };
  for (const row of w.measurements || []) {
    if (
      members.get(row.student_id) !== row.class_id ||
      !Number.isFinite(row.wpm)
    )
      continue;
    const basis = row.measurement_basis || "legacy";
    if (!["legacy", "correct_60s"].includes(basis)) continue;
    add(Number(row.school_year), basis, row.student_id, Number(row.month));
  }
  for (const row of w.submissions || []) {
    if (
      members.get(row.student_id) !== row.class_id ||
      Number(row.duration) !== 60 ||
      !row.task_id?.startsWith("MIN-")
    )
      continue;
    const date = new Date(row.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Qyzylorda",
      year: "numeric",
      month: "numeric",
    }).formatToParts(date);
    const month = Number(parts.find((p) => p.type === "month").value),
      calendarYear = Number(parts.find((p) => p.type === "year").value),
      year = month >= 9 ? calendarYear : calendarYear - 1;
    if (approvedMonthlyReading(w, row.student_id, row.class_id, year, month))
      add(year, "correct_60s", row.student_id, month);
  }
  return [...scopes.values()]
    .map((s) => ({
      year: s.year,
      measurementBasis: s.measurementBasis,
      count: s.records.size,
    }))
    .sort(
      (a, b) =>
        b.year - a.year ||
        (a.measurementBasis === b.measurementBasis
          ? 0
          : a.measurementBasis === "correct_60s"
            ? -1
            : 1),
    );
}
export function selectAvailableAnalyticsScope(w, state) {
  const scopes = availableAnalyticsScopes(w, state);
  const current = scopes.find(
    (s) =>
      s.year === Number(state.year) &&
      s.measurementBasis === state.measurementBasis,
  );
  const chosen = current || scopes[0];
  if (chosen) {
    state.year = chosen.year;
    state.measurementBasis = chosen.measurementBasis;
  }
  return chosen || null;
}

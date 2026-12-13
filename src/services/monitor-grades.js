import { readingGrade } from "./learning.js";
export const importedMonitor = (w, classId) =>
  (w.legacy || []).find(
    (r) =>
      r.class_id === classId &&
      r.payload?.kind === "monitor_import" &&
      r.payload?.source_kind === "demo",
  )?.payload || null;
export function selectImportedScope(w, state, classId) {
  const source = importedMonitor(w, classId);
  if (source) {
    state.year = source.school_year;
    state.measurementBasis = "legacy";
  }
}
export function monthlyTeacherGrade(w, state, classroom, studentId) {
  const basis = state.measurementBasis || "legacy";
  const key = `${classroom.id}:${state.year}:${studentId}:grade${basis === "legacy" ? "" : ":" + basis}`;
  if (Object.hasOwn(state.measurementDraft || {}, key))
    return state.measurementDraft[key] === ""
      ? null
      : Number(state.measurementDraft[key]);
  return (
    (w.measurements || []).find(
      (r) =>
        r.student_id === studentId &&
        r.school_year === state.year &&
        r.month === 5 &&
        (r.measurement_basis || "legacy") === basis,
    )?.teacher_grade ?? null
  );
}
export function finalMayGrade(row, classroom, basis, importedSource = false) {
  return (
    row.teacherGrade ??
    (basis === "correct_60s" || importedSource
      ? readingGrade(row.values[7], 5, classroom.grade)
      : null)
  );
}
export function validateMonthlyGrade(value) {
  if (value === "" || value == null) return null;
  const grade = Number(value);
  if (!Number.isInteger(grade) || grade < 2 || grade > 5)
    throw new Error("Баға 2–5 аралығындағы бүтін сан болуы керек.");
  return grade;
}

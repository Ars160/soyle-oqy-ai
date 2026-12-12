import { readingHistory } from "../pages/progress-reading.js";
export function approvedMonthlyReading(w, studentId, classId, year, month) {
  if (!w.submissions || !w.reviews || !w.tasks) return null;
  for (const row of readingHistory(w, studentId)) {
    if (
      !row.review ||
      !row.metrics ||
      !row.task.id.startsWith("MIN-") ||
      Number(row.submission.duration) !== 60 ||
      row.submission.class_id !== classId
    )
      continue;
    const date = new Date(row.submission.created_at);
    if (Number.isNaN(date.getTime())) continue;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Qyzylorda",
      year: "numeric",
      month: "numeric",
    }).formatToParts(date);
    const m = Number(parts.find((p) => p.type === "month").value),
      y = Number(parts.find((p) => p.type === "year").value);
    if (m === Number(month) && (m >= 9 ? y : y - 1) === Number(year))
      return { value: row.metrics.correct, submissionId: row.submission.id };
  }
  return null;
}

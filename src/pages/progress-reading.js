import { analyse } from "../services/analysis.js";
import { readingFacts } from "../services/reading-facts.js";
const rowFacts = (r) =>
  readingFacts(
    r.review?.corrected_text ?? r.submission.transcript,
    r.submission.duration,
  );

export function readingHistory(workspace, studentId) {
  return workspace.submissions
    .filter((s) => s.student_id === studentId)
    .map((submission) => {
      const task = workspace.tasks.find((t) => t.id === submission.task_id);
      if (task?.kind !== "read") return null;
      const review = workspace.reviews.find(
        (r) => r.submission_id === submission.id,
      );
      const text = review?.corrected_text ?? submission.transcript;
      const duration = Number(submission.duration);
      return {
        submission,
        task,
        review,
        metrics:
          typeof text === "string" &&
          task.content &&
          Number.isFinite(duration) &&
          duration > 0
            ? analyse(task.content, text, duration)
            : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) =>
      String(b.submission.created_at || "").localeCompare(
        String(a.submission.created_at || ""),
      ),
    );
}

export function readingProgress(workspace, studentId, { esc, date, metric }) {
  const rows = readingHistory(workspace, studentId);
  if (!rows.length)
    return '<section class="reading-progress"><h4>Оқу нәтижелері</h4><p class="muted">Әзірге орындалған оқу тапсырмасы жоқ. Мәтінді оқып, жазбаны талдағаннан кейін нәтиже осында көрінеді.</p></section>';
  const valid = rows.filter((r) => r.metrics);
  const accuracy = valid.length
    ? Math.round(
        (valid.reduce((sum, r) => sum + r.metrics.accuracy, 0) / valid.length) *
          10,
      ) / 10
    : null;
  return `<section class="reading-progress"><h4>Оқу нәтижелері</h4><div class="grid">${metric(valid[0] ? rowFacts(valid[0]).count : "—", "Соңғы оқылған сөз саны")}${metric(accuracy === null ? "—" : accuracy + "%", "Орташа мәтін сәйкестігі")}${metric(rows.length, "Оқу жұмысы")}${metric(rows.filter((r) => r.review).length, "Тексерілген оқу жұмысы")}</div><p class="muted">Мұғалім түзеткен мәтін болса, есептеуде сол мәтін қолданылады. Сәйкестік — бастапқы мәтінмен салыстыру; айтылым бағасы емес. Бұл нәтижелер айлық қолмен енгізілген өлшеулерден бөлек.</p><h4>Соңғы оқу жұмыстары</h4><div class="reading-results-list">${rows
    .slice(0, 10)
    .map(
      (r) =>
        `<article class="reading-result"><div><strong>${esc(r.task.title)}</strong><span>${esc(date(r.submission.created_at))} · ${r.review ? "Тексерілген" : "Тексеруді күтуде"}</span></div><p>${r.metrics ? `<b>${rowFacts(r).actual}</b>${rowFacts(r).forecast ? `<span class="reading-forecast">${rowFacts(r).forecast}</span>` : ""}<span>${r.metrics.accuracy}% сәйкестік · ${r.metrics.errors} сәйкессіздік</span>` : "<span>Жылдамдықты есептеу үшін мәтін мен жазба ұзақтығы қажет.</span>"}</p></article>`,
    )
    .join(
      "",
    )}</div>${rows.length > 10 ? `<p class="muted">Соңғы 10 жұмыс көрсетілді. Барлығы: ${rows.length}.</p>` : ""}</section>`;
}

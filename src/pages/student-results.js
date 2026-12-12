import { audioPlayer } from "./audio-player.js";
import { icon } from "./design.js";
import { readingFacts } from "../services/reading-facts.js";
import { readingHistory } from "./progress-reading.js";
import { MONTHS, MONTH_LABELS } from "../services/learning.js";
const button = (text, a, cls = "outline") =>
  `<button type="button" class="${cls}" data-action="${a}">${text}</button>`;
const date = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("kk-KZ", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
};
function measured(row) {
  return row.metrics &&
    String(row.review?.corrected_text ?? row.submission.transcript ?? "").trim()
    ? row.metrics
    : null;
}
export function readingChange(rows) {
  const latest = rows[0];
  if (!latest || !measured(latest)) return null;
  const previous = rows
    .slice(1)
    .find((r) => r.task.id === latest.task.id && measured(r));
  return previous
    ? {
        previous: measured(previous).wpm,
        current: measured(latest).wpm,
        delta: measured(latest).wpm - measured(previous).wpm,
      }
    : null;
}
function status(review) {
  const checked = review?.updated_at ? new Date(review.updated_at) : null;
  const valid = checked && !Number.isNaN(checked.getTime());
  const timestamp = valid
    ? `<time class="reading-reviewed-at" datetime="${checked.toISOString()}">Соңғы тексеру: ${checked.toLocaleString("kk-KZ", { timeZone: "Asia/Qyzylorda", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</time>`
    : "";
  return `<div class="reading-review-status"><span class="reading-status ${review ? "is-reviewed" : ""}">${icon(review ? "check" : "clock")}${review ? "Мұғалім тексерді" : "Мұғалім тексеруін күтуде"}</span>${timestamp}</div>`;
}
function teacherNote(review, esc) {
  return `<div class="child-teacher-note"><span class="tile-icon">${icon("speak")}</span><div><h3>Мұғалімнің кеңесі</h3><p>${review ? esc(review.feedback?.trim() || "Мұғалім жұмысыңды тексерді. Келесі тапсырманы орындап көр.") : "Мұғалім тексергенде оның кеңесі осы жерде пайда болады."}</p></div></div>`;
}
function readingCard(row, esc, change = null) {
  const m = measured(row);
  const facts = readingFacts(
    row.review?.corrected_text ?? row.submission.transcript,
    row.submission.duration,
  );
  const trend = change
    ? change.delta > 0
      ? `Осы мәтінді алдыңғыдан ${change.delta} сөз/мин жылдамырақ оқыдың.`
      : change.delta === 0
        ? "Осы мәтіндегі оқу қарқының өзгермеді. Жаттығуды жалғастыра бер."
        : `Осы мәтінді алдыңғы жолы ${change.previous} сөз/мин оқыған едің. Жаттығып, тағы оқып көр.`
    : null;
  return `<section class="child-reading-card"><div class="child-reading-card-head"><div><span class="eyebrow">${esc(date(row.submission.created_at))}</span><h2>${esc(row.task.title)}</h2></div>${status(row.review)}</div>${m ? `<div class="child-reading-speed"><span class="tile-icon">${icon("book")}</span><div><span>Нақты оқығаным</span><p><strong>${facts.count}</strong> сөз</p><small>${facts.seconds} секундта оқыдым</small></div></div>${facts.forecast ? `<p class="reading-forecast">${facts.forecast}</p>` : ""}${trend ? `<p class="reading-change">${icon("chart")}Есептік қарқын: ${esc(trend)}</p>` : ""}` : '<p class="learner-note">Жазбаң сақталды. Жылдамдықты есептеу үшін айтылған мәтін қажет. Мұғалім аудионы тыңдап, оны толықтыра алады.</p>'}${teacherNote(row.review, esc)}<div class="child-reading-actions">${audioPlayer(row.submission.id, row.submission.duration)}</div>${m ? `<details class="child-reading-detail"><summary>Қай сөздерді қайталауға болады?</summary><p>Мәтінмен сәйкес келген ${m.correct} сөз бар. Қайта қарайтын ${m.errors} айырмашылық бар.</p><div class="reading-word-legend"><span class="match">Мәтінмен сәйкес</span><span class="retry">Қайта қарап көр</span><span>Әлі оқылмаған</span></div><div class="sample">${m.steps.map((s) => `<span class="diff ${s.type}">${esc(s.word || s.heard)}</span>`).join(" ")}</div><p class="field-hint">Бұл айтылымға қойылған баға емес. Жүйе дауысты қате таныса, мұғалім түзетеді. Мәтіннің оқылмаған соңы қате саналмайды.</p></details>` : ""}<p class="reading-points-note">Бұл — оқу нәтижең. Рейтинг ұпайын мұғалім бөлек бекітеді.</p></section>`;
}
function speakingHistory(w, esc) {
  const rows = w.submissions.filter(
    (s) =>
      s.student_id === w.profile.id &&
      w.tasks.some((t) => t.id === s.task_id && t.kind === "speak"),
  );
  if (!rows.length) return "";
  return `<section class="child-reading-history"><h2>Сөйлеу тапсырмаларым</h2>${rows
    .map((s) => {
      const t = w.tasks.find((t) => t.id === s.task_id),
        r = w.reviews.find((r) => r.submission_id === s.id);
      return `<article class="child-history-row"><span class="tile-icon">${icon("speak")}</span><div><h3>${esc(t.title)}</h3><p>${esc(date(s.created_at))} · ${r ? "Мұғалім тексерді" : "Тексеруді күтуде"}</p></div>${button("Қарау " + icon("arrow"), "page:reading-result:" + s.id)}</article>`;
    })
    .join("")}</section>`;
}
function monthly(w, esc) {
  const rows = (w.measurements || [])
    .filter((r) => r.student_id === w.profile.id)
    .sort(
      (a, b) =>
        b.school_year - a.school_year ||
        MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month),
    );
  if (!rows.length) return "";
  return `<details class="child-monthly"><summary>Мұғалім енгізген айлық нәтижелерім</summary><p>Бұл сандарды мұғалім бөлек өлшеп енгізген.</p><div>${rows.map((r) => `<p><span>${r.school_year}–${r.school_year + 1} · ${MONTH_LABELS[MONTHS.indexOf(r.month)]}</span><strong>${Number(r.wpm)} ${r.measurement_basis === "correct_60s" ? "дұрыс сөз / 60 сек" : "сөз/мин · бұрынғы көрсеткіш"}</strong></p>`).join("")}</div></details>`;
}
export function studentReadingResults(w, { esc }) {
  const rows = readingHistory(w, w.profile.id),
    latest = rows[0],
    reviewed = rows.filter((r) => r.review).length;
  return `<div class="child-results"><div class="child-results-top"><div><span class="eyebrow">ОҚУ НӘТИЖЕЛЕРІМ</span><h1>Мен қалай оқып жүрмін?</h1><p>Оқыған мәтіндерің мен мұғалімнің кеңесі осы жерде.</p></div>${button("Сыныбыма оралу", "page:home")}</div><div class="child-results-counts"><span><strong>${rows.length}</strong> мәтін оқыдым</span><span><strong>${reviewed}</strong> жұмысымды мұғалім тексерді</span></div>${latest ? `<div class="section-heading"><h2>Соңғы оқуым</h2></div>${readingCard(latest, esc, readingChange(rows))}` : `<section class="child-reading-empty"><span class="tile-icon">${icon("book")}</span><h2>Алғашқы оқу нәтижең алда</h2><p>Мәтінді оқып, жұмысыңды жібер. Сақталған нәтижең осында көрінеді.</p>${button("Мәтін оқып көрейін " + icon("arrow"), "page:reading", "")}</section>`}${
    rows.length > 1
      ? `<section class="child-reading-history"><h2>Бұрынғы оқуларым</h2>${rows
          .slice(1)
          .map(
            (r) =>
              `<article class="child-history-row"><span class="tile-icon">${icon("book")}</span><div><h3>${esc(r.task.title)}</h3><p>${esc(date(r.submission.created_at))} · ${r.review ? "Мұғалім тексерді" : "Тексеруді күтуде"}</p></div><div class="child-history-score">${measured(r) ? `<strong>${readingFacts(r.review?.corrected_text ?? r.submission.transcript, r.submission.duration).count}<small>сөз / ${r.submission.duration} сек</small></strong>` : ""}${button("Қарау " + icon("arrow"), "page:reading-result:" + r.submission.id)}</div></article>`,
          )
          .join("")}</section>`
      : ""
  }${speakingHistory(w, esc)}${monthly(w, esc)}</div>`;
}
export function studentReadingDetail(w, id, { esc }) {
  const row = readingHistory(w, w.profile.id).find(
    (r) => r.submission.id === id,
  );
  if (row)
    return `<div class="child-results"><div class="child-results-top"><h1>Менің оқуым</h1>${button("Барлық нәтижелерім", "page:progress")}</div>${readingCard(row, esc)}</div>`;
  const s = w.submissions.find(
      (s) => s.id === id && s.student_id === w.profile.id,
    ),
    t = s && w.tasks.find((t) => t.id === s.task_id);
  if (!s || !t)
    return (
      "<p>Жұмыс табылмады.</p>" + button("Нәтижелеріме оралу", "page:progress")
    );
  const r = w.reviews.find((r) => r.submission_id === s.id);
  return `<div class="child-results"><div class="child-results-top"><h1>Менің әңгімем</h1>${button("Барлық нәтижелерім", "page:progress")}</div><section class="child-reading-card"><h2>${esc(t.title)}</h2><p>${esc(date(s.created_at))}</p>${status(r)}${teacherNote(r, esc)}<div class="child-reading-actions">${audioPlayer(s.id, s.duration)}</div><details class="child-reading-detail"><summary>Айтқан мәтінімді көру</summary><p>${esc(r?.corrected_text ?? s.transcript ?? "Мұғалім мәтінді толықтыра алады.")}</p></details></section></div>`;
}

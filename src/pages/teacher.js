import { calculationDetails } from "./measurement-explanation.js";
import { icon } from "./design.js";
import { teacherLoginAlias } from "../services/login.js";
import { availableAnalyticsScopes } from "../services/analytics-scopes.js";
import { readingFacts } from "../services/reading-facts.js";
import { RUBRICS } from "../services/assessment.js";
import { featureState } from "./features.js";
import { readingHistory, readingProgress } from "./progress-reading.js";
import {
  readingChart,
  monthlyAverage,
  measurementSummary,
  normTable,
} from "./monitor.js";
import {
  measurementEditor,
  measurementValue,
  measurementEntry,
} from "./monitor-controls.js";
import { MONTHS, MONTH_LABELS } from "../services/learning.js";
import {
  monthlyTeacherGrade,
  importedMonitor,
} from "../services/monitor-grades.js";
export const teacherState = {
  classId: "",
  studentId: "",
  year: featureState.year,
  taskTab: "all",
  measurementBasis: "correct_60s",
};
export function teacherHome(w, { esc, metric }) {
  const classes = w.classes.filter((c) => !c.archived_at),
    pending = w.submissions.filter(
      (s) => !w.reviews.some((r) => r.submission_id === s.id),
    );
  return `<div class="page-intro"><div><h1>Сәлем, ${esc(w.profile.full_name.split(" ")[0])}!</h1><p>Сыныптар, тапсырмалар және оқу нәтижелері бір жерде.</p></div>${btn(icon("plus") + " Тапсырма қосу", "page:add")}</div><div class="teacher-metrics">${metric(classes.length, "Белсенді сынып")}${metric(w.profiles.filter((p) => p.role === "student" && !p.archived_at).length, "Оқушы")}${metric(pending.length, "Тексеруді күтуде")}${metric(w.submissions.length, "Жіберілген жұмыс")}</div><section class="card"><div class="section-heading"><h2>Менің сыныптарым</h2>${btn("Барлық сыныптар", "page:class", "text-button")}</div>${classes.map((c) => `<div class="teacher-student-row"><strong>${esc(c.name)}</strong><span>${c.grade}-сынып · ${w.members.filter((m) => m.class_id === c.id && !w.profiles.find((p) => p.id === m.student_id)?.archived_at).length} оқушы</span>${btn("Ашу " + icon("arrow"), "teacher:class:" + c.id)}</div>`).join("") || "<p>Алғашқы сыныпты «Сыныптар» бөлімінде ашыңыз.</p>"}</section><section class="card"><div class="section-heading"><h2>Тексеру кезегі</h2>${btn("Барлық жұмыстар", "page:review", "text-button")}</div>${
    pending
      .slice(0, 5)
      .map(
        (r) =>
          `<article class="teacher-student-row"><div class="queue-person"><strong>${esc(w.profiles.find((p) => p.id === r.student_id)?.full_name || "Оқушы")}</strong><span>${esc(w.classes.find((c) => c.id === (r.class_id || w.members.find((m) => m.student_id === r.student_id)?.class_id))?.name || "Сынып көрсетілмеген")}</span></div><span>${esc(w.tasks.find((t) => t.id === r.task_id)?.title || "Тапсырма")}</span>${btn("Тексеру", "page:review:" + r.id)}</article>`,
      )
      .join("") || "<p>Тексерілмеген оқу жұмысы жоқ.</p>"
  }</section><div class="row">${btn(icon("chart") + " Аналитика", "page:analytics")}${btn(icon("book") + " Тапсырмалар", "page:tasks")}</div>`;
}
const btn = (text, action, cls = "outline") =>
  `<button type="button" class="${cls}" data-action="${action}">${text}</button>`;
export function taskNavigation(page) {
  return `<nav class="teacher-tabs" aria-label="Тапсырмалар бөлімдері">${[
    ["tasks", "Барлық тапсырма", "book"],
    ["add", "Тапсырма қосу", "plus"],
    ["reading", "Мәнерлеп оқу", "book"],
    ["minute", "1 минуттық оқу", "clock"],
    ["library", "Суреттер", "image"],
  ]
    .map(([id, label, i]) =>
      btn(icon(i) + label, "page:" + id, page === id ? "is-active" : "outline"),
    )
    .join("")}</nav>`;
}
export function teacherProfile(w, { esc }) {
  const alias = teacherLoginAlias(w.login);
  const passwordForm = `<section class="card teacher-profile"><h2>Құпиясөзді өзгерту</h2><form data-form="teacher-password"><label>Қазіргі құпиясөз<input type="password" name="currentPassword" required autocomplete="current-password"></label><label>Жаңа құпиясөз<input type="password" name="password" required minlength="8" maxlength="128" autocomplete="new-password"></label><label>Жаңа құпиясөзді қайталаңыз<input type="password" name="confirmPassword" required minlength="8" maxlength="128" autocomplete="new-password"></label><p class="field-hint">Кемінде 8 таңба. Өзгерткен соң жаңа құпиясөзбен қайта кіресіз.</p><button>Құпиясөзді өзгерту</button></form></section>`;
  return `<div class="page-intro"><div><h1>Менің профилім</h1><p>Мұғалім аккаунты және оқу кеңістігі.</p></div></div><section class="card teacher-profile"><span class="tile-icon">${icon("user")}</span><h2>${esc(w.profile.full_name)}</h2><p>Мұғалім</p><dl><dt>${alias ? "Логин" : "Email"}</dt><dd>${esc(alias || w.login || "—")}</dd><dt>Сыныптар</dt><dd>${w.classes.filter((c) => !c.archived_at).length}</dd><dt>Оқушылар</dt><dd>${w.profiles.filter((p) => p.role === "student" && !p.archived_at).length}</dd></dl><form data-form="teacher-profile"><label>Аты-жөні<input name="name" value="${esc(w.profile.full_name)}" required maxlength="120"></label><button>Өзгерістерді сақтау</button></form><p class="field-hint">Оқу жұмыстары мен нәтижелер аккаунтыңызда сақталады.</p></section>${passwordForm}<details class="card"><summary>Қосымша мүмкіндіктер</summary><p>Қорғауға арналған мысал көрсетілім.</p>${btn("Байқау көрсетілімі", "page:showcase")}</details>`;
}
export function teacherAnalytics(w, h) {
  const { esc, date, metric, button } = h,
    s = teacherState;
  const basis = w.assessmentReady ? s.measurementBasis : "legacy";
  const unit =
    basis === "correct_60s"
      ? "60 секундта дұрыс оқылған сөз"
      : "Айлық оқу көрсеткіші";
  featureState.demo = false;
  featureState.year = Number(s.year);
  const classes = w.classes.filter((c) => !c.archived_at || c.id === s.classId);
  if (s.classId && !classes.some((c) => c.id === s.classId)) s.classId = "";
  const eligible = w.profiles.filter(
    (p) =>
      p.role === "student" &&
      (!p.archived_at || p.id === s.studentId) &&
      w.members.some(
        (m) =>
          m.student_id === p.id &&
          classes.some((c) => c.id === m.class_id) &&
          (!s.classId || m.class_id === s.classId),
      ),
  );
  if (s.studentId && !eligible.some((p) => p.id === s.studentId))
    s.studentId = "";
  const people = eligible.filter((p) => !s.studentId || p.id === s.studentId),
    ids = new Set(people.map((p) => p.id));
  const works = w.submissions.filter((r) => ids.has(r.student_id)),
    reviews = w.reviews.filter((r) =>
      works.some((x) => x.id === r.submission_id),
    );
  const scoped = {
    ...w,
    submissions: works,
    reviews,
    vocabulary: w.vocabulary.filter((v) => ids.has(v.student_id)),
  };
  const rows = people.map((p) => {
    const c = classes.find((c) =>
      w.members.some((m) => m.class_id === c.id && m.student_id === p.id),
    );
    return {
      id: p.id,
      name: p.full_name,
      teacherGrade: monthlyTeacherGrade(
        w,
        { ...featureState, year: s.year, measurementBasis: basis },
        c,
        p.id,
      ),
      automatic: MONTHS.map(
        (month) =>
          measurementEntry(
            w,
            { ...featureState, year: s.year, measurementBasis: basis },
            c,
            p.id,
            month,
          ).origin === "review",
      ),
      values: MONTHS.map((month) =>
        measurementValue(
          w,
          { ...featureState, year: s.year, measurementBasis: basis },
          c,
          p.id,
          month,
        ),
      ),
    };
  });
  const avg = monthlyAverage(rows),
    latest = measurementSummary(avg),
    student = people.length === 1 && s.studentId ? people[0] : null;
  const measurementCount = rows.reduce(
    (sum, row) => sum + row.values.filter(Number.isFinite).length,
    0,
  );
  const activityMetrics =
    works.length === 0 && measurementCount > 0
      ? metric(measurementCount, "Айлық көрсеткіш") +
        metric(avg.filter(Number.isFinite).length, "Дерегі бар ай")
      : metric(works.length || "Әзірге жоқ", "Жіберілген жұмыс") +
        metric(reviews.length || "Әзірге жоқ", "Тексерілген жұмыс");
  const alternative = availableAnalyticsScopes(w, s).find(
    (a) => a.year !== Number(s.year) || a.measurementBasis !== basis,
  );
  const monthlyHint = !avg.some(Number.isFinite)
    ? `<div class="learner-note"><strong>Таңдалған жыл мен оқу түрінде көрсеткіш жоқ</strong><p>${basis === "correct_60s" ? "Бұл бөлімге мұғалім тексерген толық 60 секундтық оқу нәтижелері түседі. Айлық кесте бөлек көрсетіледі." : "Бұл жылға айлық кесте әлі толтырылмаған."}</p>${alternative ? btn(`Дерегі бар кестені ашу (${alternative.year}–${alternative.year + 1})`, "analytics:available", "outline") : "<p>Алғашқы нәтижені енгізіңіз немесе оқушы жұмысын тексеріңіз.</p>"}</div>`
    : "";
  const scopeLabel =
    student?.full_name ||
    classes.find((c) => c.id === s.classId)?.name ||
    "Барлық сыныптар";
  const opts = (items, value, label) =>
    `<option value="">${label}</option>` +
    items
      .map(
        (p) =>
          `<option value="${p.id}" ${p.id === value ? "selected" : ""}>${esc(p.full_name || p.name)}</option>`,
      )
      .join("");
  const hasImported = classes.some(
    (c) => (!s.classId || c.id === s.classId) && importedMonitor(w, c.id),
  );
  const importNotice =
    hasImported && basis === "legacy" && measurementCount > 0
      ? '<p class="field-hint">Үлгі деректер: бұл көрсеткіштер нақты аудиожұмыстардан алынбаған.</p>'
      : "";
  return `<div class="page-intro"><div><h1>Аналитика</h1><p>Жалпы қорытындыдан сынып пен оқушының жеке нәтижесіне дейін.</p></div>${btn(icon("book") + " PDF / басып шығару", "feature:print")}</div><section class="card teacher-filterbar">${w.assessmentReady ? `<label>Көрсеткіш түрі<select data-teacher-filter="measurementBasis"><option value="correct_60s" ${basis === "correct_60s" ? "selected" : ""}>60 секундтық оқу нәтижелері</option><option value="legacy" ${basis === "legacy" ? "selected" : ""}>Айлық оқу көрсеткіштері</option></select></label>` : ""}<label>Сынып<select data-teacher-filter="classId">${opts(classes, s.classId, "Барлық сыныптар")}</select></label><label>Оқушы<select data-teacher-filter="studentId">${opts(eligible, s.studentId, "Барлық оқушылар")}</select></label><label>Оқу жылы<input type="number" min="2020" max="2100" data-teacher-filter="year" value="${s.year}"></label></section>${importNotice}<div class="section-heading"><h2>${esc(scopeLabel)}</h2></div><div class="teacher-metrics">${metric(people.length, "Оқушы")}${activityMetrics}${metric(latest.latest ?? "Дерек жоқ", "Соңғы айлық орташа · " + unit)}</div>${
    !people.length
      ? '<section class="card empty-state"><h2>Оқушы жоқ</h2><p>Сыныпты таңдаңыз немесе оқушы қосыңыз.</p></section>'
      : `<section class="card"><h2>${student ? "Оқушының" : "Таңдалған оқушылардың орташа"} көрсеткіші · ${unit}</h2><p class="muted">${s.year}–${Number(s.year) + 1} · ${basis === "legacy" ? "Айлық кестеде сақталған көрсеткіштер" : "Кесте мен тексерілген 60 секундтық оқу нәтижелері"}. Бос айлар толтырылмайды.</p>${monthlyHint}${avg.some(Number.isFinite) ? readingChart(avg, { esc, title: "Оқу жылдамдығының өзгеруі", unit }) : ""}<p class="field-hint">${basis === "correct_60s" ? "Тек толық 60 секундта дұрыс оқылған сөз санын енгізіңіз. Қысқа жазбаның болжамы бұл графикке кірмейді." : "Айлық кестенің көрсеткіштері. 60 секундтық өлшем ретінде расталмағандықтан, минуттық оқу нәтижелерінен бөлек есептеледі."}</p>${calculationDetails(rows, avg, student, esc, basis)}</section>${
          student
            ? `<section class="card">${readingProgress(scoped, student.id, { esc, date, metric })}<h3>Сөздік және ұпай</h3><p>${scoped.vocabulary.length} сөз · ${scoped.vocabulary.filter((v) => v.status === "mastered").length} меңгерілген · ${(w.rewards || []).filter((r) => r.student_id === student.id && r.status === "approved").reduce((a, r) => a + Number(r.points || 0), 0)} бекітілген ұпай</p>${btn("Оқушының сөздігі", "lexicon:" + student.id)}</section>`
            : `<section class="card"><h2>Оқушылар бойынша</h2><div class="teacher-roster">${people
                .map((p) => {
                  const history = readingHistory(w, p.id),
                    latestReading = history.find((r) => r.metrics);
                  const count = works.filter(
                    (r) => r.student_id === p.id,
                  ).length;
                  const months =
                    rows
                      .find((r) => r.id === p.id)
                      ?.values.filter(Number.isFinite).length || 0;
                  const detail = count
                    ? `${count} жұмыс · ${latestReading ? readingFacts(latestReading.review?.corrected_text ?? latestReading.submission.transcript, latestReading.submission.duration).actual : "Оқу жазбасы жоқ"}`
                    : months
                      ? `${months} айлық көрсеткіш`
                      : "Әзірге нәтиже жоқ";
                  return `<div class="teacher-student-row"><strong>${esc(p.full_name)}</strong><span>${esc(detail)}</span>${btn("Жеке көрсеткіштері " + icon("arrow"), "teacher:student:" + p.id)}</div>`;
                })
                .join("")}</div></section>`
        }<details class="card"><summary>Жұмыстар және мұғалімнің пікірлері · ${works.length}</summary>${
          works
            .map((r) => {
              const t = w.tasks.find((t) => t.id === r.task_id),
                rev = reviews.find((x) => x.submission_id === r.id);
              return `<article class="teacher-work"><strong>${esc(w.profiles.find((p) => p.id === r.student_id)?.full_name || "")} · ${esc(t?.title || "Тапсырма")}</strong><p>${esc(date(r.created_at))} · ${rev ? "Тексерілген" : "Тексеруді күтуде"}</p>${rev?.feedback ? `<p>${esc(rev.feedback)}</p>` : ""}${btn("Жұмысты ашу", "page:review:" + r.id)}</article>`;
            })
            .join("") || "<p>Әзірге жұмыс жоқ.</p>"
        }</details>${
          s.classId
            ? `<details class="card"><summary>Айлық көрсеткіштерді енгізу және экспорт</summary>${measurementEditor(
                rows,
                classes.find((c) => c.id === s.classId),
                {
                  ...featureState,
                  year: Number(s.year),
                  demo: false,
                  gradingReady: w.gradingReady,
                  importedSource: !!importedMonitor(w, s.classId),
                  measurementBasis: basis,
                },
                true,
                { esc, button },
              )}</details>${classes.find((c) => c.id === s.classId)?.grade === 4 ? `<details class="card"><summary>4-сыныптың тоқсандық нормалары</summary>${normTable()}</details>` : ""}`
            : '<p class="field-hint">Айлық көрсеткіштерді енгізу үшін нақты сыныпты таңдаңыз.</p>'
        }`
  }${student ? developmentSummary(scoped, esc, date) : ""}`;
}
function developmentSummary(w, esc, date) {
  const vocab = w.vocabulary,
    days = [
      ...new Set(vocab.map((v) => v.created_at?.slice(0, 10)).filter(Boolean)),
    ].sort();
  return `<details class="card"><summary>Сөздік қор мен сөйлеу дағдыларының дамуы</summary><h3>Сөздік қордың өсуі</h3>${
    days
      .map((day) => {
        const count = vocab.filter(
          (v) => v.created_at?.slice(0, 10) <= day,
        ).length;
        return `<div class="history-row"><span>${esc(day)}</span><meter min="0" max="${Math.max(1, vocab.length)}" value="${count}"></meter><b>${count}</b></div>`;
      })
      .join("") || "<p>Әзірге сөз тіркелмеген.</p>"
  }<h3>Мұғалім бағалаған дағдылар</h3>${w.reviews.map((r) => `<article class="teacher-work"><strong>${esc(date(r.updated_at))}</strong><p>${rubricDescription(r.rubric, esc)}</p>${r.feedback ? `<p>${esc(r.feedback)}</p>` : ""}</article>`).join("") || "<p>Әзірге бағалау жоқ.</p>"}</details>`;
}
function rubricDescription(rubric = {}, esc) {
  const criteria =
    RUBRICS[rubric._type]?.criteria ||
    RUBRICS.picture.criteria.filter((c) => c.key !== "content");
  return criteria
    .map(
      (c) =>
        esc(c.label) +
        ": " +
        (Number.isInteger(rubric[c.key])
          ? rubric[c.key] + "/5"
          : "Бағаланбаған"),
    )
    .join(" · ");
}

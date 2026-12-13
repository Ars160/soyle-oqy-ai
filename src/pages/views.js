import { audioPlayer } from "./audio-player.js";
import { assessmentFields, aiReviewPanel } from "./assessment-form.js";
import { classroomView } from "./classroom.js";
import { reviewContext } from "./review-context.js";
import { readingFacts } from "../services/reading-facts.js";
import { teacherReviewExtras } from "./teacher-learning.js";
import {
  teacherAnalytics,
  teacherProfile,
  teacherHome,
  taskNavigation,
} from "./teacher.js";
import { studentPage } from "./student.js";
import {
  originalHome,
  minuteView,
  minuteTask,
  showcase,
} from "./original-flow.js";
import { composer } from "./composer.js";
import {
  featurePages,
  featureView,
  rubricFields,
  wordCandidates,
} from "./features.js";
import cards from "../data/cards.json";
import texts from "../data/texts.json";
import { analyse, words } from "../services/analysis.js";
import { navigation, dashboard, icon } from "./design.js";
const labels = {
  download: "Аудионы жүктеу",
  rubric: "Бағалау рубрикасы",
  vocabulary: "Сөздікке бекіту",
  print: "PDF / басып шығару",
  reading: "📖 Мәтінді оқимын",
  speaking: "🖼️ Сурет бойынша сөйлеймін",
  tasks: "Менің тапсырмаларым",
  open: "Тапсырманы ашу",
  manual: "Айтылған мәтінді енгіз немесе мұғаліммен бірге толтыр.",
  readingIcon: "📖",
  speakingIcon: "🖼️",
  emptyTasks:
    "Бұл бөлімде жарияланған тапсырма жоқ. Сыныпқа тіркелуді және мұғалімнің тапсырма жариялағанын тексеріңіз.",
};
export const viewFilters = {
  reviewClass: "",
  reviewStudent: "",
  reviewStatus: "",
  reviewKind: "",
  taskGrade: "",
  taskKind: "",
  taskClass: "",
  taskQuery: "",
  wordStatus: "",
  wordQuery: "",
};
const originalLabels = { review: "📋 Оқушы жұмыстары" };
export function createViews(
  {
    workspace,
    page,
    activeTask,
    recording,
    processing,
    blob,
    duration,
    preview,
    transcript,
    aiConfigured,
    selectedStudent,
    menuOpen = false,
  },
  { esc, date, button, field, card, metric, teacher, name, task, review },
) {
  function originalNav() {
    return navigation(workspace, page, esc, menuOpen);
  }
  function nav() {
    return originalNav();
  }
  function login() {
    return `<div class="auth-layout"><section class="auth-story"><span class="eyebrow">ӘР СӨЗ — ЖАҢА МҮМКІНДІК</span><h1>Оқуға құштарлық.<br>Сөйлеуге сенімділік.</h1><p>Баланың өз ойын еркін жеткізуіне және әр күн сайын жаңа қадам жасауына көмектесеміз.</p><div class="auth-art" aria-hidden="true"><span class="art-book">${icon("book")}</span><span class="art-word word-one">Ә</span><span class="art-word word-two">Ө</span><span class="art-star">✦</span></div><span class="auth-story-footer">Оқы. Сөйле. Сөз жина. Дамы.</span></section><section class="auth-form-panel"><span class="eyebrow">ҚАЙТА КЕЛГЕНІҢІЗГЕ ҚУАНЫШТЫМЫЗ</span><h2>Жүйеге кіру</h2><p>Оқу кеңістігіңізге қош келдіңіз.</p><form data-form="login">${field("login", "Email немесе логин", "text", 'autocomplete="username" placeholder="Мысалы: student01"')}${field("password", "Құпиясөз", "password", 'autocomplete="current-password" placeholder="Құпиясөзіңізді енгізіңіз"')}<button class="login-submit">Кіру ${icon("arrow")}</button></form><div class="login-help">${icon("people")}<p>Оқушы аккаунтын мұғалім ашады.<br>Мұғалім email немесе өз логині арқылы кіреді.</p></div><p class="auth-footnote">Құпиясөз ұмытылса, жауапты мұғалімге хабарласыңыз.</p></section></div>`;
  }
  function setup() {
    return card(
      "Жобаны қосу",
      `<p>Supabase байланысы әлі бапталмаған. <code>.env.example</code> файлын <code>.env</code> ретінде көшіріп, Supabase URL және publishable key енгізіңіз. Содан кейін серверді қайта іске қосыңыз.</p><p>Толық нұсқаулық: жобадағы <code>README.md</code>.</p><div class="grid">${metric(texts.length, "Оқу мәтіні")}${metric(cards.length, "Суретті тапсырма")}</div><h4>Дайын контент</h4><p>${esc(texts[0].title)}: ${esc(texts[0].content)}</p><img class="task-image" src="/${cards[0].image_path}" alt="${esc(cards[0].title)}">`,
    );
  }
  function content() {
    return (
      (page !== "home"
        ? '<nav class="page-backbar" aria-label="Қайту"><button type="button" class="page-back-button" data-action="ui:back">' +
          icon("arrow", "back-arrow") +
          "<span>Артқа</span></button></nav>"
        : "") + pageContent()
    );
  }
  function pageContent() {
    if (teacher() && page === "home")
      return teacherHome(workspace, { esc, metric });
    if (teacher() && page === "profile")
      return teacherProfile(workspace, { esc });
    if (
      teacher() &&
      [
        "analytics",
        "monitor",
        "progress",
        "results",
        "student-progress",
      ].includes(page)
    )
      return teacherAnalytics(workspace, { esc, date, metric, button });
    const learnerContent = studentPage(page, workspace, { esc, button });
    if (learnerContent !== null) return learnerContent;
    if (page === "student-progress") {
      const profile = workspace.profiles.find((p) => p.id === selectedStudent);
      return profile
        ? featureView(
            "progress",
            { ...workspace, profile },
            { esc, card, button, name, date, metric },
          )
        : "<p>Оқушы табылмады.</p>";
    }
    if (page === "progress" && teacher())
      return `${featureView("progress", workspace, { esc, card, button, name, date, metric })}<div class="row">${button("CSV есебін жүктеу", "csv", "outline")}${button("Оқушылар мен сыныптар", "page:class", "secondary")}</div>`;
    if (page === "minute")
      return (
        (teacher() ? taskNavigation(page) : "") +
        minuteView(workspace, { esc, card, button })
      );
    if (page === "minute-task")
      return minuteTask(
        workspace,
        activeTask,
        { recording, processing, blob, duration, preview, transcript },
        { esc, card, button },
      );
    if (page === "showcase" && teacher())
      return showcase(workspace, { esc, card, button });
    if (page === "add" && teacher())
      return taskNavigation(page) + composer(workspace, { esc, card, button });
    if (page === "review")
      return (
        "<h2>" +
        originalLabels.review +
        "</h2>" +
        reviewFilters() +
        subList(filteredSubmissions()) +
        (teacher() ? teacherReviewExtras(workspace, esc, viewFilters) : "")
      );

    if (featurePages.includes(page))
      return (
        (teacher() && page === "library" ? taskNavigation(page) : "") +
        featureView(page, workspace, {
          esc,
          card,
          button,
          name,
          date,
          metric,
        })
      );
    if (page === "class" && teacher()) return classPage();
    if (["tasks", "reading", "speaking"].includes(page))
      return (teacher() ? taskNavigation(page) : "") + tasksPage();
    if (page === "task") return taskPage();
    if (page.startsWith("review:")) return reviewPage(page.slice(7));
    if (page === "results") return analytics();
    if (["vocab", "newwords", "lexicon"].includes(page)) return vocabulary();
    return dashboard(workspace, { esc, button, name, task });
  }
  function resetFilters() {
    return (
      '<div class="filter-actions">' +
      button("Сүзгілерді тазалау", "ui:reset-filters", "outline") +
      "</div>"
    );
  }
  function filterSelect(key, label, options) {
    return `<label>${label}<select data-view-filter="${key}"><option value="">Барлығы</option>${options.map(([v, l]) => `<option value="${esc(v)}" ${viewFilters[key] === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  }
  function reviewFilters() {
    return `<section class="card"><div class="grid">${filterSelect(
      "reviewClass",
      "Сынып",
      workspace.classes.map((c) => [c.id, c.name]),
    )}${filterSelect(
      "reviewStudent",
      "Оқушы",
      workspace.profiles
        .filter((p) => p.role === "student")
        .map((p) => [p.id, p.full_name]),
    )}${filterSelect("reviewStatus", "Тексеру күйі", [
      ["pending", "Тексеруді күтуде"],
      ["reviewed", "Тексерілген"],
    ])}${filterSelect("reviewKind", "Тапсырма түрі", [
      ["minute", "1 минуттық оқу"],
      ["read", "Оқу"],
      ["speak", "Сөйлеу"],
    ])}</div>${resetFilters()}</section>`;
  }
  function filteredSubmissions() {
    return workspace.submissions.filter(
      (s) =>
        (!viewFilters.reviewClass || s.class_id === viewFilters.reviewClass) &&
        (!viewFilters.reviewStudent ||
          s.student_id === viewFilters.reviewStudent) &&
        (!viewFilters.reviewKind ||
          (viewFilters.reviewKind === "minute"
            ? s.task_id.startsWith("MIN-")
            : !s.task_id.startsWith("MIN-") &&
              task(s.task_id)?.kind === viewFilters.reviewKind)) &&
        (!viewFilters.reviewStatus ||
          (viewFilters.reviewStatus === "reviewed") === !!review(s.id)),
    );
  }
  function subList(subs) {
    return (
      subs
        .map(
          (s) =>
            `<article class="task"><b>${esc(name(s.student_id))} — ${esc(task(s.task_id)?.title)}</b><p class="work-class-label">${esc(workspace.classes.find((c) => c.id === (s.class_id || workspace.members.find((m) => m.student_id === s.student_id)?.class_id))?.name || "Сынып көрсетілмеген")}</p><p>${date(s.created_at)} · ${s.duration} сек · ${review(s.id) ? "✓ Тексерілген" : "Тексеруді күтуде"}</p>${button("Жұмысты ашу", "page:review:" + s.id, "secondary")}</article>`,
        )
        .join("") || "<p>Әзірге жұмыс жоқ.</p>"
    );
  }
  function classOptions() {
    return workspace.classes
      .map(
        (c) =>
          `<option value="${c.id}">${esc(c.name)} · ${c.grade}-сынып</option>`,
      )
      .join("");
  }
  function classPage() {
    return classroomView(workspace, { esc, field, button, name });
  }
  function tasksPage() {
    const expressiveReading = teacher() && page === "reading";
    const taskKind = expressiveReading ? "read" : viewFilters.taskKind;
    const grades = new Set(workspace.classes.map((c) => c.grade));
    const tasks = workspace.tasks.filter(
      (t) =>
        (teacher() || !t.id.startsWith("MIN-")) &&
        (teacher() || (grades.has(t.grade) && t.published !== false)) &&
        (page !== "reading" || t.kind === "read") &&
        (page !== "speaking" || t.kind === "speak") &&
        (!viewFilters.taskGrade || t.grade === Number(viewFilters.taskGrade)) &&
        (!viewFilters.taskClass || t.class_id === viewFilters.taskClass) &&
        (!taskKind ||
          (taskKind === "minute"
            ? t.id.startsWith("MIN-")
            : !t.id.startsWith("MIN-") && t.kind === taskKind)) &&
        (!viewFilters.taskQuery ||
          `${t.title} ${t.content}`
            .toLocaleLowerCase("kk")
            .includes(viewFilters.taskQuery.trim().toLocaleLowerCase("kk"))),
    );
    return `<div class="page-intro"><div><span class="eyebrow">ӨЗІҢЕ ҰНАҒАНЫН ТАҢДА</span><h1>${expressiveReading ? "Мәнерлеп оқу" : teacher() ? "Тапсырмалар" : page === "reading" ? "Мәтінді оқимын" : page === "speaking" ? "Сурет бойынша сөйлеймін" : "Менің тапсырмаларым"}</h1><p>${teacher() ? "Түрін таңдап, тапсырманы ашыңыз немесе жаңасын қосыңыз." : page === "speaking" ? "Суретке қарап, өз ойыңды әңгімеле." : "Мәтінді асықпай, әр сөзді анық оқы."}</p></div><span class="class-pill">${tasks.length} тапсырма</span></div><section class="card"><div class="grid"><label>Тапсырманы іздеу<input type="search" data-view-filter="taskQuery" value="${esc(viewFilters.taskQuery)}" placeholder="Тақырып немесе мәтін"></label>${filterSelect(
      "taskGrade",
      "Сынып деңгейі",
      [...new Set(teacher() ? workspace.tasks.map((t) => t.grade) : grades)]
        .sort()
        .map((g) => [g, `${g}-сынып`]),
    )}${
      page === "tasks"
        ? filterSelect("taskKind", "Түрі", [
            ["minute", "1 минуттық оқу"],
            ["read", "Оқу"],
            ["speak", "Сөйлеу"],
          ])
        : ""
    }${
      teacher()
        ? filterSelect(
            "taskClass",
            "Берілген сынып",
            workspace.classes
              .filter((c) => !c.archived_at)
              .map((c) => [c.id, c.name]),
          )
        : ""
    }</div></section>${resetFilters()}${!tasks.length ? `<div class="card empty-state">${icon("book")}<p>${labels.emptyTasks}</p></div>` : ""}<div class="task-catalog">${tasks.map((t, i) => `<article class="catalog-card ${t.kind === "speak" ? "catalog-speaking" : ""}">${t.image ? `<div class="catalog-image"><img loading="lazy" src="${esc(t.image)}" alt="${esc(t.title)}"></div>` : `<div class="catalog-book-icon">${icon("book")}<span>${String(i + 1).padStart(2, "0")}</span></div>`}<div class="catalog-body"><div class="catalog-meta"><span>${t.grade}-сынып</span><span>${t.id.startsWith("MIN-") ? "1 минуттық оқу" : t.kind === "read" ? words(t.content).length + " сөз" : "Суретпен жұмыс"}</span></div>${teacher() ? `<p class="field-hint">${esc(workspace.classes.find((c) => c.id === t.class_id)?.name || "Дайын кітапхана")}${t.target_student_id ? " · " + esc(name(t.target_student_id)) : t.class_id ? " · Бүкіл сыныпқа" : ""}</p>` : ""}<h2>${esc(t.title)}</h2><p>${esc(t.content.slice(0, 105))}${t.content.length > 105 ? "…" : ""}</p><button type="button" data-action="${teacher() && t.id.startsWith("MIN-") ? "teacher:minute:" + t.id : "task:" + t.id}" class="catalog-open">${labels.open}${icon("arrow")}</button></div></article>`).join("")}</div>`;
  }
  function customTaskEditor(t) {
    if (workspace.submissions.some((s) => s.task_id === t.id))
      return `<p class="field-hint">Бұл тапсырма орындалған. Нәтижелер тарихын сақтау үшін мәтінді өзгерту мен жою өшірілген. Жаңа нұсқасын «Тапсырма қосу» бөлімінде жасаңыз.</p>`;
    return `<details class="crud-editor"><summary>Тапсырманы өңдеу</summary><form data-form="task-edit" data-id="${t.id}"><label>Тақырып<input name="title" required maxlength="120" value="${esc(t.title)}"></label><label>Түрі<select name="kind"><option value="read" ${t.kind === "read" ? "selected" : ""}>Оқу</option><option value="speak" ${t.kind === "speak" ? "selected" : ""}>Сөйлеу</option></select></label><label>Мәтін немесе нұсқаулық<textarea name="content" required maxlength="10000">${esc(t.content)}</textarea></label><button>Өзгерістерді сақтау</button></form><p class="field-hint">Оқушы орындаған тапсырманың мәтінін өзгертуге немесе тапсырманы жоюға болмайды.</p>${button("Қолданылмаған тапсырманы жою", "task-delete:" + t.id, "outline")}</details>`;
  }
  function taskPage() {
    const t = activeTask;
    if (!t) return "<p>Тапсырма табылмады.</p>";
    if (teacher() && !t.id.startsWith("CUSTOM-"))
      return `${taskNavigation("tasks")}<section class="card"><h1>${esc(t.title)}</h1>${t.image ? `<img class="task-image" src="${esc(t.image)}" alt="${esc(t.title)}">` : ""}<div class="sample">${esc(t.content)}</div><p>Дайын үлгінің негізінде өз тапсырмаңызды жасап, сыныпқа немесе оқушыға беріңіз.</p>${button("Осы үлгіден тапсырма жасау", "teacher:copy-task:" + t.id)}</section>`;
    if (teacher() && t.id.startsWith("CUSTOM-"))
      return `<h2>${esc(t.title)}</h2><div class="sample">${esc(t.content)}</div>${customTaskEditor(t)}`;
    return `<h2>${esc(t.title)}</h2>${t.image ? `<img class="task-image" src="${esc(t.image)}" alt="${esc(t.title)}">` : ""}<div class="sample">${esc(t.content)}</div>${teacher() ? '<p class="muted">Бұл тапсырманы оқушы аккаунтынан орындаңыз.</p>' : card("🎙️ Дауыс жазу", `<p>Жазба 120 секундтан кейін автоматты тоқтайды. Жібергенде аудио жабық сақтау орнына жүктеледі; AI талдауын таңдасаңыз, OpenAI-ға өңдеуге жіберіледі.</p><strong id="clock">${duration} сек</strong><div class="row">${button("Жазуды бастау", "record")}${button("Тоқтату", "stop", "secondary")}</div><p id="recordState">${recording ? "🔴 Жазылып жатыр…" : blob ? "Жазба дайын." : "Микрофонға рұқсат беріңіз."}</p>${blob && !recording ? button(processing ? "Талданып жатыр…" : "AI арқылы мәтінге айналдыру", "transcribe", "secondary") : ""}${!aiConfigured ? '<p class="muted">AI әзірше қосылмаған. Мәтінді қолмен енгізуге болады.</p>' : ""}${preview ? `${audioPlayer("preview-task", duration, { src: preview, title: "Өз жазбам" })}<a download="soyle-recording" href="${esc(preview)}">${labels.download}</a>` : ""}<p class="muted">${labels.manual}</p><form data-form="submission"><label>Айтылған мәтін<textarea name="transcript" id="transcript" maxlength="12000">${esc(transcript)}</textarea></label><button ${!blob || recording || processing ? "disabled" : ""}>Жұмысты жіберу</button></form>`)}`;
  }
  function assessment(t, text, seconds) {
    if (t.kind !== "read")
      return `<p>Айтылған сөздер: ${words(text).length}. Сөйлеудің мазмұны мен құрылымын мұғалім бағалайды.</p>`;
    const a = analyse(t.content, text, seconds);
    const facts = readingFacts(text, seconds);
    return `<div class="grid">${metric(facts.count, facts.seconds + " секундта оқылған сөз")}${metric(a.correct, "Сәйкес сөз")}${metric(a.errors, "Сәйкессіздік")}${metric(a.accuracy + "%", "Мәтін сәйкестігі")}</div>${facts.forecast ? `<p class="reading-forecast">${facts.forecast}</p>` : ""}<div class="sample">${a.steps.map((s) => `<span class="diff ${s.type}" title="${esc(s.heard || s.type)}">${esc(s.word || "+" + s.heard)}</span>`).join(" ")}</div><p class="muted">Жасыл — сәйкес, қызыл — сәйкессіз, сұр — оқылмаған соңы. Бұл айтылым не интонация бағасы емес.</p>`;
  }
  function reviewPage(id) {
    const s = workspace.submissions.find((s) => s.id === id);
    if (!s) return "<p>Жұмыс табылмады.</p>";
    const r = review(id),
      t = task(s.task_id);
    if (!t)
      return card(
        "Тапсырма табылмады",
        "<p>Бұл жұмысқа қатысты тапсырма қолжетімсіз.</p>",
      );
    const text = r?.corrected_text ?? s.transcript;
    const context = reviewContext(workspace, s, t, esc);
    return `<h2>${esc(name(s.student_id))} · ${esc(t.title)}</h2><p>${date(s.created_at)} · ${s.duration} сек · ${s.source === "manual" ? "Қолмен енгізілген мәтін" : "AI таныған мәтін"}</p>${audioPlayer(id, s.duration)}${context}${card("Нәтиже", text ? assessment(t, text, s.duration) : "<p>Мәтін енгізілмеген. Мұғалім аудионы тыңдап, мәтінді толтыра алады.</p>")}${
      teacher()
        ? card(
            "Мұғалім тексеруі",
            `<form data-form="review" data-id="${s.id}"><label>Түзетілген мәтін<textarea name="text" maxlength="12000" required>${esc(text)}</textarea></label><label>Пікір<textarea name="feedback" maxlength="4000">${esc(r?.feedback || "")}</textarea></label>${
              workspace.featuresReady
                ? `${aiReviewPanel(s.id)}<fieldset><legend>${labels.rubric} (0–5)</legend>${assessmentFields(t, r?.rubric, esc)}</fieldset><fieldset class="review-vocabulary"><legend>${labels.vocabulary}</legend><p class="field-hint">AI ең көбі 5 сөз бен қысқа мысал ұсынады. Ұсынысты формаға көшірген соң, сөздерді өзгертуге немесе алып тастауға болады. Тек белгіленген сөздер тексеруді сақтағанда қосылады.</p><div data-vocab-suggestions></div><details class="vocabulary-manual"><summary>Мәтіннен қолмен таңдау</summary><div>${wordCandidates(
                    text,
                    workspace.vocabulary
                      .filter((v) => v.student_id === s.student_id)
                      .map((v) => v.word),
                    esc,
                  )}</div></details></fieldset>`
                : ""
            }<button>Тексеруді сақтау</button></form>`,
          )
        : card(
            "Мұғалім пікірі",
            `<p>${esc(r?.feedback || "Тексеру күтілуде.")}</p><p>${esc(text)}</p>`,
          )
    }`;
  }
  function analytics() {
    const subs = workspace.submissions.filter(
      (s) => !selectedStudent || s.student_id === selectedStudent,
    );
    const measured = subs.map((s) => {
      const r = review(s.id),
        t = task(s.task_id),
        text = r?.corrected_text ?? s.transcript;
      return {
        ...s,
        metrics:
          t?.kind === "read" && text
            ? analyse(t.content, text, s.duration)
            : null,
      };
    });
    const valid = measured.filter((s) => s.metrics);
    const average = (key) =>
      valid.length
        ? Math.round(
            valid.reduce((n, s) => n + s.metrics[key], 0) / valid.length,
          )
        : "—";
    return `<h2>📈 Нақты нәтижелер аналитикасы</h2>${
      teacher()
        ? `<label>Оқушы<select id="studentFilter"><option value="">Барлығы</option>${workspace.profiles
            .filter((p) => p.role === "student")
            .map(
              (p) =>
                `<option value="${p.id}" ${p.id === selectedStudent ? "selected" : ""}>${esc(p.full_name)}</option>`,
            )
            .join("")}</select></label>`
        : ""
    }<div class="grid">${metric(subs.length, "Жұмыс")}${metric(average("wpm"), "Орташа сөз/мин")}${metric(average("accuracy"), "Орташа сәйкестік %")}${metric(subs.filter((s) => review(s.id)).length, "Тексерілген")}</div>${button("CSV жүктеу", "csv", "secondary")}${button(labels.print, "feature:print", "secondary")}${
      valid.length
        ? card(
            "Оқу қарқынының тарихы",
            `<div class="history">${valid
              .slice(0, 20)
              .reverse()
              .map(
                (s) =>
                  `<div class="history-row"><span>${date(s.created_at)}</span><meter min="0" max="${Math.max(150, ...valid.map((v) => v.metrics.wpm))}" value="${s.metrics.wpm}"></meter><b>${s.metrics.wpm}</b></div>`,
              )
              .join("")}</div>`,
          )
        : "<p>График үшін мәтіні бар оқу жұмыстарын сақтаңыз.</p>"
    }${card("Әрекеттер тарихы", subList(subs))}`;
  }
  function vocabulary() {
    return `<h2>📖 Сөздік</h2>${
      teacher()
        ? card(
            "Сөз қосу",
            `<form data-form="word"><label>Оқушы<select name="studentId" required>${workspace.profiles
              .filter((p) => p.role === "student")
              .map(
                (p) =>
                  `<option value="${p.id}" ${p.id === selectedStudent ? "selected" : ""}>${esc(p.full_name)}</option>`,
              )
              .join(
                "",
              )}</select></label>${field("word", "Сөз", "text", 'maxlength="80"')}${field("example", "Мысал сөйлем", "text", 'maxlength="1000"')}<button>Сақтау</button></form>`,
          )
        : ""
    }<section class="card"><div class="grid"><label>Сөзді іздеу<input type="search" data-view-filter="wordQuery" value="${esc(viewFilters.wordQuery)}" placeholder="Сөз немесе мысал"></label>${filterSelect(
      "wordStatus",
      "Меңгеру күйі",
      [
        ["new", "Жаңа"],
        ["learning", "Жаттығуда"],
        ["mastered", "Меңгерілді"],
      ],
    )}</div>${resetFilters()}</section>${
      workspace.vocabulary
        .filter(
          (w) =>
            (page !== "newwords" || w.status === "new") &&
            (page !== "lexicon" || w.student_id === selectedStudent) &&
            (!viewFilters.wordStatus || w.status === viewFilters.wordStatus) &&
            (!viewFilters.wordQuery ||
              `${w.word} ${w.example}`
                .toLocaleLowerCase("kk")
                .includes(
                  viewFilters.wordQuery.trim().toLocaleLowerCase("kk"),
                )),
        )
        .map((w) =>
          card(
            esc(w.word),
            `<p>${esc(w.example)}</p><p class="muted">${teacher() ? esc(name(w.student_id)) + " · " : ""}${{ new: "Жаңа", learning: "Жаттығуда", mastered: "Меңгерілді" }[w.status]}</p>${teacher() ? `<label>Меңгеру күйі<select aria-label="${esc(w.word)}: меңгеру күйі" data-word="${w.id}">${["new", "learning", "mastered"].map((s) => `<option value="${s}" ${s === w.status ? "selected" : ""}>${{ new: "Жаңа", learning: "Жаттығуда", mastered: "Меңгерілді" }[s]}</option>`).join("")}</select></label><details class="crud-editor"><summary>Сөзді өңдеу</summary><form data-form="vocab-edit" data-id="${w.id}"><label>Сөз<input name="word" required maxlength="80" value="${esc(w.word)}"></label><label>Мысал сөйлем<textarea name="example" maxlength="1000">${esc(w.example)}</textarea></label><input type="hidden" name="status" value="${w.status}"><button>Өзгерістерді сақтау</button></form>${button("Сөзді жою", "vocab-delete:" + w.id, "outline")}</details>` : ""}`,
          ),
        )
        .join("") || "<p>Әзірге сөз жоқ.</p>"
    }`;
  }

  return { nav, login, setup, content };
}

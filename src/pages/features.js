import cards from "../data/cards.json";
import { audioPlayer } from "./audio-player.js";
import { monitorView } from "./monitor.js";
import { readingProgress } from "./progress-reading.js";
import {
  MONTHS,
  MONTH_LABELS,
  schoolYear,
  readingGrade,
  achievements,
  candidates,
} from "../services/learning.js";
export const featureState = {
  classId: "",
  year: schoolYear(),
  anonymous: false,
  demo: false,
  legacy: null,
  monitorStudent: "",
  monitorPoint: -1,
  measurementDraft: {},
  progressClass: "",
  progressStudent: "",
};
export const featurePages = [
  "progress",
  "exercises",
  "awards",
  "monitor",
  "library",
];
export function featureView(
  page,
  w,
  { esc, card, button, name, date, metric },
) {
  const teacher = w.profile.role === "teacher",
    students = w.profiles.filter((p) => p.role === "student"),
    s = featureState;
  if (!w.featuresReady)
    return card(
      "База жаңартуы қажет",
      "<p>Supabase SQL Editor ішінде <code>004_complete_features.sql</code> файлын бір рет орындаңыз. Қазіргі тапсырмалар мен нәтижелер сақталады.</p>",
    );
  const classroom = w.classes.find((c) => c.id === s.classId) || w.classes[0];
  const options = students
    .map((p) => `<option value="${p.id}">${esc(p.full_name)}</option>`)
    .join("");
  if (page === "progress") {
    const eligible = students.filter(
      (p) =>
        !s.progressClass ||
        w.members.some(
          (m) => m.class_id === s.progressClass && m.student_id === p.id,
        ),
    );
    const visible = teacher
      ? eligible.filter((p) => !s.progressStudent || p.id === s.progressStudent)
      : [w.profile];
    const filters = teacher
      ? `<section class="card progress-filters"><div class="grid"><label>Сынып<select data-feature="progressClass"><option value="">Барлық сынып</option>${w.classes.map((c) => `<option value="${c.id}" ${s.progressClass === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label><label>Оқушы<select data-feature="progressStudent"><option value="">Барлық оқушы</option>${eligible.map((p) => `<option value="${p.id}" ${s.progressStudent === p.id ? "selected" : ""}>${esc(p.full_name)}</option>`).join("")}</select></label></div><p class="muted">${visible.length} оқушы көрсетілді.</p></section>`
      : "";
    return `<div class="progress-heading"><div><h2>🌱 Даму картасы</h2><p class="muted">Сөздік қор мен сөйлеу дағдыларының тарихы.</p></div>${button("📈 Айлық оқу көрсеткіштері", "page:monitor", "secondary")}</div>${filters}${(teacher
      ? visible
      : [w.profile]
    )
      .map((p) => {
        const vocab = w.vocabulary.filter((v) => v.student_id === p.id),
          days = [
            ...new Set(
              vocab.map((v) => v.created_at?.slice(0, 10)).filter(Boolean),
            ),
          ].sort();
        const works = w.submissions.filter((r) => r.student_id === p.id),
          reviews = w.reviews.filter((r) =>
            works.some((s) => s.id === r.submission_id),
          );
        return card(
          esc(p.full_name),
          `${readingProgress(w, p.id, { esc, date, metric })}<p>Белсенді сөздер: <b>${vocab.length}</b> · Меңгерілген: <b>${vocab.filter((v) => v.status === "mastered").length}</b> · Тексерілген жұмыстар: <b>${reviews.length}</b></p><h4>Сөздік қордың өсуі</h4>${
            days
              .map((d) => {
                const n = vocab.filter(
                  (v) => v.created_at?.slice(0, 10) <= d,
                ).length;
                return `<div class="history-row"><span>${esc(d)}</span><meter min="0" max="${Math.max(1, vocab.length)}" value="${n}"></meter><b>${n}</b></div>`;
              })
              .join("") || "<p>Әзірге сөздер жоқ.</p>"
          }<h4>Сөйлеу дағдыларының тарихы</h4>${reviews.map((r) => `<div class="task"><b>${date(r.updated_at)}</b><p>Сөздік қор: ${Number(r.rubric?.vocabulary) || 0}/5 · Құрылым: ${Number(r.rubric?.structure) || 0}/5 · Байланыс: ${Number(r.rubric?.coherence) || 0}/5</p><p>${esc(r.feedback)}</p></div>`).join("") || "<p>Әзірге тексерілген жұмыс жоқ.</p>"}`,
        );
      })
      .join(
        "",
      )}${!visible.length ? '<div class="card empty-state"><p>Таңдалған сүзгі бойынша оқушы табылмады. Басқа сыныпты немесе «Барлық оқушы» таңдаңыз.</p></div>' : ""}${button("PDF / басып шығару", "feature:print", "secondary")}`;
  }
  if (page === "exercises") {
    const vocab = w.vocabulary
      .filter((v) => v.student_id === w.profile.id && v.status !== "mastered")
      .slice(-3);
    return `<h2>🧩 Жеке жаттығулар</h2>${!teacher ? card("Жаңа сөздермен сөйлем құрастыру", `<p>${vocab.map((v) => `<span class="word">${esc(v.word)}</span>`).join(" ") || "Өзің білетін жаңа сөзбен сөйлем құрастыр."}</p><form data-form="exercise"><input type="hidden" name="prompt" value="${esc(vocab.map((v) => v.word).join(", ") || "Еркін сөйлем")}"><label>Жауабың<textarea name="answer" required maxlength="5000"></textarea></label><button>Жауапты жіберу</button></form>`) : ""}${w.exercises.map((e) => card(esc(name(e.student_id)), `<p>Сөздер: ${esc(e.prompt)}</p><div class="sample">${esc(e.answer)}</div><p class="muted">${date(e.created_at)} · ${e.reviewed ? "✓ Тексерілген" : "Тексеруді күтуде"}</p>${teacher ? `<form data-form="exercise-review" data-id="${e.id}"><label>Мұғалім пікірі<textarea name="feedback" maxlength="4000">${esc(e.feedback || "")}</textarea></label><button>Бекіту</button></form>` : `<p>${esc(e.feedback || "")}</p>`}`)).join("") || "<p>Әзірге жауап жоқ.</p>"}`;
  }
  if (page === "awards")
    return `<h2>🏆 Жетістіктер</h2>${(teacher ? students : [w.profile])
      .map((p) =>
        card(
          esc(p.full_name),
          achievements(w, p.id)
            .map(
              (a) =>
                `<div class="task"><b>${a.earned ? "🏅" : "🔒"} ${esc(a.title)}</b><p>${esc(a.goal)} · ${a.earned ? "Орындалды" : "Алда"}</p></div>`,
            )
            .join(""),
        ),
      )
      .join("")}`;
  if (page === "monitor") return monitorView(w, s, { esc, button, metric });
  if (page === "library") {
    if (!teacher) return "<p>Кітапхана баптаулары мұғалімге арналған.</p>";
    if (!classroom) return "<p>Алдымен сынып ашыңыз.</p>";
    return `<h2>🖼️ Педагогикалық кітапхана</h2><label>Сынып<select data-feature="classId">${w.classes.map((c) => `<option value="${c.id}" ${c.id === classroom.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>${cards
      .filter((c) => c.grade === classroom.grade)
      .map((c) => {
        const override = w.overrides.find(
          (o) => o.class_id === classroom.id && o.task_id === c.id,
        );
        return card(
          `${esc(c.id)} · ${esc(c.title)}`,
          `<img class="task-image" src="${esc(override?.image_url || "/" + c.image_path)}" alt="${esc(c.title)}"><p>${esc(c.learning_goal)}</p><ol>${c.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol><p>Мақсатты сөздер: ${c.target_words.map(esc).join(", ")}</p><p>${esc(c.speaking_task)} · ${c.min_sentences}–${c.max_sentences} сөйлем</p><form data-form="card-image" data-task="${c.id}" data-class="${classroom.id}"><label>Сынып үшін суретті ауыстыру (PNG/JPEG/WebP, 1 МБ дейін)<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label><label><input name="published" type="checkbox" ${override?.published === false ? "" : "checked"}> Оқушыларға жарияланған</label><button>Сақтау</button></form>`,
        );
      })
      .join("")}`;
  }
  if (page === "transfer")
    return `<h2>📦 Деректер және есептер</h2><div class="row">${button("JSON резервтік көшірме", "feature:export")}${button("PDF / басып шығару", "feature:print", "secondary")}</div>${teacher ? card("Ескі браузерлік нұсқадан импорт", `<p>Импорт алдында резервтік көшірме алыңыз. Ескі және жаңа сайттың домені/порты бөлек болса, ескі сайтта экспорттау керек. Аккаунттар мен жеке кодтар көшірілмейді; оқушыны өзіңіз сәйкестендіресіз.</p>${button("Осы браузердегі ескі деректерді оқу", "feature:legacy-local", "secondary")}<label>Немесе бұрынғы JSON файлын таңдау<input id="legacyFile" type="file" accept="application/json,.json"></label>${s.legacy ? `<form data-form="legacy"><p>${s.legacy.students.length} ескі оқушы, ${s.legacy.submissions.length} жұмыс, ${s.legacy.words.length} сөз табылды.</p><label>Ескі оқушы<select name="oldId">${s.legacy.students.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label><label>Жаңа аккаунт<select name="studentId" required>${options}</select></label><label>School year (start)<input type="number" name="schoolYear" min="2020" max="2100" value="2025"></label><p>Таңдалған екі оқушының бір адам екенін тексеріңіз. Ескі жұмыстар архив ретінде, сөздері сөздікке көшіріледі. Аудио осы браузердің ескі IndexedDB қорында болса ғана тіркеледі.</p><button>Сәйкестендіріп импорттау</button></form>` : ""}`) : ""}${card("Көшірілген жұмыстар архиві", w.legacy.map((r) => `<div class="task"><b>${esc(name(r.student_id))}</b><p>${esc(r.payload.title || r.payload.taskId || r.legacy_id)} · ${esc(r.payload.date || "")}</p><p>${esc(r.payload.text || r.payload.transcript || "")}</p>${r.audio_path ? audioPlayer("legacy:" + r.id, r.payload.duration || r.payload.seconds || 0, { title: "Архивтегі жазба" }) : '<p class="muted">Аудио қолжетімсіз.</p>'}</div>`).join("") || "Әзірге көшірілген жұмыс жоқ.")}`;
  return "";
}
export function rubricFields(r = {}) {
  return [
    ["vocabulary", "Сөздік қор"],
    ["structure", "Сөйлем құрылымы"],
    ["coherence", "Байланысты сөйлеу"],
  ]
    .map(
      ([key, label]) =>
        `<label>${label} (0–5)<input type="number" name="rubric_${key}" min="0" max="5" step="1" value="${Number(r[key]) || 0}" required></label>`,
    )
    .join("");
}
export function wordCandidates(text, existing, esc) {
  return candidates(text)
    .filter((word) => !existing.includes(word))
    .map(
      (word) =>
        `<label class="candidate"><input type="checkbox" name="candidate" value="${esc(word)}"> ${esc(word)}</label>`,
    )
    .join("");
}

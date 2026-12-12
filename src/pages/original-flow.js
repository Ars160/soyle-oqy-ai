import { readingFacts } from "../services/reading-facts.js";
import { audioPlayer } from "./audio-player.js";
import { words, analyse } from "../services/analysis.js";
export const flow = {
  grade: 1,
  kind: "read",
  classId: "",
  studentId: "",
  taskId: "",
  demo: false,
  analysis: null,
  composerKind: "read",
  composerTask: "",
  composerClass: "",
  preview: false,
  saved: false,
};
export function originalHome(w, { esc, card, button, metric, name, task }) {
  const teacher = w.profile.role === "teacher",
    subs = w.submissions,
    own = w.vocabulary.filter((v) => v.student_id === w.profile.id);
  const minute = card(
    "⏱ 1 минуттық оқу" + (teacher ? " және мониторинг" : ""),
    `<p>${teacher ? "1–4 сыныптың минуттық оқу мәтіндері, таймер және оқу талдауы." : "Өз сыныбыңның мәтінін 60 секунд оқып, дауысыңды жаз."}</p>${button("Минуттық оқуды ашу", "page:minute")}`,
  );
  if (teacher)
    return (
      minute +
      `<h2>👩‍🏫 Мұғалім кабинеті</h2><div class="grid">${metric(w.profiles.filter((p) => p.role === "student").length, "Оқушы")}${metric(subs.length, "Жұмыс")}${metric(subs.filter((s) => !w.reviews.some((r) => r.submission_id === s.id)).length, "Тексеру қажет")}${metric(w.vocabulary.length, "Бекітілген сөз")}</div>${card("Басқару", `<div class="row">${button("➕ Тапсырма қосу", "page:add")}${button("📋 Жұмыстарды тексеру", "page:review", "secondary")}</div><br><div class="row">${button("👥 Оқушылар", "page:class", "secondary")}${button("📊 Мониторинг", "page:progress", "secondary")}${button("🏆 Нәтижелер", "page:monitor", "secondary")}</div><br>${button("🎓 Байқау көрсетілімі — оқушы кабинеті", "page:showcase", "outline")} ${button("🖼️ Суреттер кітапханасы", "page:library", "outline")}<br><br>${button("📥 CSV есебін жүктеу", "csv", "outline")}`)}${card(
        "Кезектегі жұмыстар",
        subs
          .filter((s) => !w.reviews.some((r) => r.submission_id === s.id))
          .map(
            (s) =>
              `<div class="task"><b>${esc(name(s.student_id))}</b> — ${esc(task(s.task_id)?.title)}<br>${button("Тексеру", "page:review:" + s.id)}</div>`,
          )
          .join("") || "Тексерілмеген жұмыс жоқ.",
      )}`
    );
  const c = w.classes[0];
  return (
    minute +
    `<h2>Қош келдің, ${esc(w.profile.full_name)}! 👋</h2><p>Сен ${c?.grade || ""}-сынып тапсырмаларын орындайсың.</p><div class="grid">${metric(own.length, "Белсенді сөздер")}${metric(own.filter((v) => v.status === "mastered").length, "Меңгерілген")}${metric(subs.length, "Жіберілген жұмыс")}${metric(w.reviews.length, "Тексерілген")}</div>${card("Менің бөлімдерім", `<div class="row">${button("🎤 Мәтінді оқимын", "page:reading")}${button("🖼️ Сурет бойынша сөйлеймін", "page:speaking")}</div><br><div class="row">${button("📖 Менің сөздік қорым", "page:vocab", "secondary")}${button("🌱 Жаңа сөздерім", "page:newwords", "secondary")}</div><br><div class="row">${button("📈 Даму картам", "page:progress", "outline")}${button("🏆 Жетістіктерім", "page:awards", "outline")}</div>`)}${card(
      "Жеке жаттығуларым",
      `<p>${
        own
          .filter((v) => v.status !== "mastered")
          .slice(-3)
          .map((v) => esc(v.word))
          .join(", ") || "Әзірге жаңа сөз жоқ. Сурет бойынша әңгімелеп көр!"
      }</p>${button("Жаттығуларды ашу", "page:exercises", "secondary")}`,
    )}`
  );
}
export function minuteView(w, { esc, card, button }) {
  const teacher = w.profile.role === "teacher",
    c = w.classes.find((c) => c.id === flow.classId) || w.classes[0];
  const grade = teacher ? flow.grade : c?.grade;
  const texts = w.tasks.filter(
    (t) => t.kind === "read" && t.grade === grade && t.id.startsWith("MIN-"),
  );
  const roster = w.profiles.filter(
    (p) =>
      p.role === "student" &&
      w.members.some((m) => m.class_id === c?.id && m.student_id === p.id),
  );
  return `<h2>⏱ 1 минуттық оқу</h2><p class="muted">60 секунд • аудио жазу • мұғалім тексеруі. Нәтиже AI болжамы, мұғалім тексере алады.</p>${teacher ? card("📚 Сынып және оқушы", `<label>Сынып<select data-flow="classId"><option value="">— Сынып —</option>${w.classes.map((x) => `<option value="${x.id}" ${c?.id === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label><label>Оқушы<select data-flow="studentId"><option value="">— Оқушыны таңдаңыз —</option>${roster.map((p) => `<option value="${p.id}" ${flow.studentId === p.id ? "selected" : ""}>${esc(p.full_name)}</option>`).join("")}</select></label>`) : card("👤 Оқушының аты-жөні", `<p>${esc(w.profile.full_name)}</p>`)}${teacher ? `<div class="row">${[1, 2, 3, 4].map((g) => button(g + "-сынып", "flow:grade:" + g, grade === g ? "" : "secondary")).join("")}</div>` : ""}${card((grade || "") + "-сынып · 10 минуттық мәтін", `<label>Мәтін<select data-flow="taskId"><option value="">— Мәтінді таңдаңыз —</option>${texts.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("")}</select></label>`)}${
    teacher
      ? card(
          "📊 Мұғалімнің минуттық оқу мониторингі",
          `<p>Таңдалған сыныптың сақталған нәтижелері.</p>${
            w.submissions
              .filter(
                (s) => s.class_id === c?.id && s.task_id.startsWith("MIN-"),
              )
              .slice(0, 15)
              .map(
                (s) =>
                  `<div class="task">${esc(w.profiles.find((p) => p.id === s.student_id)?.full_name)} · ${esc(w.tasks.find((t) => t.id === s.task_id)?.title)}<p>${new Date(s.created_at).toLocaleString("kk-KZ")} · ${s.duration} сек</p>${button("Ашу", "page:review:" + s.id, "secondary")}</div>`,
              )
              .join("") || "Әзірге нәтиже жоқ."
          }${button("🖨️ Есепті басып шығару / PDF", "feature:print", "secondary")}`,
        )
      : ""
  }`;
}
function minuteAnalysisBody(t, state, esc) {
  if (state.processing)
    return '<p role="status">Аудио талданып жатыр. Сәл күтіңіз…</p>';
  if (flow.analysis)
    return analysisOutput(
      t,
      flow.analysis.text,
      flow.analysis.duration,
      flow.analysis.demo,
      esc,
    );
  if (state.blob)
    return "<p>Жазба дайын. AI мәтінді тани алмаса, қолмен толтырыңыз немесе талдауды қайта жасаңыз.</p>";
  return "<p>Оқуды бастаңыз.</p>";
}
export function minuteTask(w, t, state, { esc, card, button }) {
  return `<h2>⏱ 1 минуттық оқу</h2>${button("← Мәтіндерге оралу", "page:minute", "secondary")}${card("👤 Оқушы", `<p>${esc(w.profile.role === "teacher" ? w.profiles.find((p) => p.id === flow.studentId)?.full_name || "Оқушы таңдалмаған" : w.profile.full_name)}</p>`)}${card("📖 " + esc(t.title), `<p class="muted">${words(t.content).length} сөз. Мәтін ерте бітсе, 60 секундты күтпей тоқтатуға болады.</p><div class="sample">${esc(t.content)}</div><div class="minute-clock" id="clock">${state.duration ? "00:" + String(Math.max(0, 60 - state.duration)).padStart(2, "0") : "01:00"}</div><p>${state.recording ? "🔴 Жазылып жатыр…" : flow.saved ? "Жұмыс жіберілді." : state.blob ? "Жазба дайын. Төменнен тексеріп, жібер." : "Оқуға дайынсың ба?"}</p><div class="row">${button(state.blob || flow.saved ? "Қайта жазу" : "Оқуды бастау", "record")}${button("⏹ Тоқтату", "stop", "secondary")}</div>${state.preview ? audioPlayer("preview-minute", state.duration, { src: state.preview, title: "Өз жазбам" }) : ""}`)}${minuteSubmission(w, t, state, { esc, card, button })}`;
}
export function analysisOutput(t, text, duration, demo, esc) {
  const a = analyse(t.content, text, duration);
  const facts = readingFacts(text, duration);
  return `<h3>${demo ? "🎓 ТАЛДАУ МЫСАЛЫ (нақты аудио емес)" : "🤖 AI автоматты талдауы (мұғалім растауы қажет)"}</h3><p><strong>${facts.actual}</strong></p>${facts.forecast ? `<p class="reading-forecast">${facts.forecast}</p>` : ""}<p> ${a.correct} дұрыс · ${a.errors} сәйкессіздік · ${a.accuracy}% дәлдік</p><div class="sample">${a.steps.map((s) => `<span class="diff ${s.type}">${esc(s.word || s.heard)}</span>`).join(" ")}</div><p class="muted">Айтылым мен интонация автоматты бағаланбайды. Мәтіннің оқылмаған соңы қате деп саналмайды.</p>`;
}
function minuteSubmission(w, t, state, { esc, card, button }) {
  const teacher = w.profile.role === "teacher";
  if (flow.saved)
    return card(
      "Жұмыс жіберілді",
      `<p role="status">${teacher ? "Оқушының оқу жазбасы сақталды. Жұмысты ашып, тексере аласыз." : "Жазбаң мұғалімге жіберілді. Мұғалім тексерген соң пікірін нәтижелеріңнен көресің."}</p>${flow.analysis ? minuteAnalysisBody(t, state, esc) : ""}${button(teacher ? "Жұмыстарды ашу" : "Нәтижелерімді ашу", teacher ? "page:review" : "page:progress", "outline")}`,
    );
  if (!state.blob || state.recording)
    return card(
      "Жазу → тексеру → жіберу",
      "<p>Алдымен оқуды бастап, дауысыңды жаз. Жазба тоқтағанда алдын ала талдау шығады. Мұғалімге өзің жібересің.</p>",
    );
  const text =
    state.transcript ??
    (flow.analysis && !flow.analysis.demo ? flow.analysis.text : "");
  return card(
    "Жазбаңды тексеріп, мұғалімге жібер",
    `<p>Аудионы тыңда. Төмендегі мәтінді қарап, қажет болса түзет. Жұмыс «${teacher ? "Нәтижені сақтау" : "Мұғалімге жіберу"}» батырмасын басқанда ғана сақталады.</p>${minuteAnalysisBody(t, state, esc)}<form data-form="minute-submission"><label>Айтылған мәтін<textarea id="transcript" name="transcript" maxlength="12000" rows="4" placeholder="AI таныған мәтін осында шығады. Қажет болса өзің толтыра аласың.">${esc(text)}</textarea></label><p class="field-hint">AI қатесі болса да, аудионы жіберуге болады — мұғалім тыңдап, мәтінді толықтырады.</p><div class="minute-submit-actions"><button type="submit" ${state.processing ? "disabled" : ""}>${teacher ? "Нәтижені сақтау" : "Мұғалімге жіберу"}</button>${button(state.processing ? "Талданып жатыр…" : "AI талдауын қайта жасау", "transcribe", "outline")}</div></form><p class="field-hint">«AI талдауын қайта жасау» тек мәтін мен алдын ала талдауды жаңартады. Ол жұмысты жібермейді.</p>`,
  );
}
export function showcase(w, { esc, card, button }) {
  const list = w.tasks.filter(
    (t) => t.grade === flow.grade && t.kind === flow.kind,
  );
  const selected = list.find((t) => t.id === flow.taskId);
  return `<h2>🎓 Байқау көрсетілімі — оқушы кабинеті</h2><p class="muted">Бұл тек көрсетілім: оқушы профилі, бағалар және жауаптар өзгермейді.</p>${card("Сыныпты таңдаңыз", `<div class="row">${[1, 2, 3, 4].map((g) => button(g + "-сынып", "flow:grade:" + g, flow.grade === g ? "" : "secondary")).join("")}</div><br><div class="row">${button("📖 Мәтінді мәнерлеп оқу", "flow:kind:read", flow.kind === "read" ? "" : "secondary")}${button("🖼️ Сурет бойынша сөйлем құрау", "flow:kind:speak", flow.kind === "speak" ? "" : "secondary")}</div>`)}${selected ? card("Оқушыға тапсырма қалай көрінеді", `<h3>${esc(selected.title)}</h3>${selected.image ? `<img class="task-image" src="${esc(selected.image)}" alt="${esc(selected.title)}">` : ""}<div class="sample">${esc(selected.content)}</div>`) : ""}${list.map((t) => card(esc(t.title), `${button("Тапсырманы ашу", "flow:show:" + t.id)}`)).join("")}`;
}

import { icon } from "./design.js";
import { wordStudy } from "./word-study.js";
import { dictionaryView } from "./dictionary-view.js";
import { studentProfile } from "./student-profile.js";
import {
  studentReadingResults,
  studentReadingDetail,
} from "./student-results.js";
import {
  ownClass,
  ownWords,
  studentSummary,
} from "../services/student-model.js";
export const studentState = {
  tab: "words",
  query: "",
  filter: "all",
  wordId: "",
  revealed: false,
  result: null,
  selected: [],
  draft: "",
};
const exampleReward = (reward) => reward.source_id === "jury-demo-1a-v1";
const unavailable =
  '<div class="learner-note">Жаңа оқу мүмкіндіктері әзірге бапталуда. Мұғалімге хабарласыңыз.</div>';
const action = (text, a, cls = "") =>
  `<button type="button" data-action="${a}" class="${cls}">${text}</button>`;
function heading(title, text, eyebrow = "МЕНІҢ ОҚУ КЕҢІСТІГІМ") {
  return `<div class="learner-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${text}</p></div>`;
}
function levelPreview(w, esc, link = true) {
  const s = studentSummary(w);
  return `<section class="learner-level-preview"><span class="learner-medal">${icon("award")}</span><div><span class="eyebrow">МЕНІҢ ДЕҢГЕЙІМ</span><h2>${esc(s.current?.title || "Алғашқы қадам")}</h2><p>${s.next ? `${esc(s.next.title)} деңгейіне тағы ${s.next.min_points - s.points} ұпай` : "Барлық деңгейге жеттің. Жаттығуды жалғастыра бер!"}</p><progress max="100" value="${s.percent}" aria-label="Келесі деңгейге жету"></progress></div>${link ? action("Жетістіктерім " + icon("arrow"), "page:awards", "outline") : ""}</section>`;
}
function homeStats(w) {
  const s = studentSummary(w);
  return `<div class="home-stat-stack"><section class="home-points" aria-label="Менің ұпайым"><span class="tile-icon">${icon("podium")}</span><div><p><strong>${w.learningReady ? s.points : "—"}</strong> ұпай</p><span>Мұғалім бекіткен</span></div></section>${action(icon("chart") + "<span><strong>Мен қалай оқып жүрмін?</strong><small>Оқыған мәтіндерім мен мұғалімнің кеңесі</small></span>" + icon("arrow"), "page:progress", "home-results-link")}</div>`;
}
export function studentHome(w, { esc }) {
  const c = ownClass(w);
  if (!c)
    return heading(
      "Сыныпқа қосылу қажет",
      "Мұғалімнен аккаунтыңды сыныпқа тіркеуін сұра.",
    );
  const tile = (title, description, symbol, page, color) =>
    `<button type="button" class="learner-task ${color}" data-action="page:${page}"><span class="tile-icon">${icon(symbol)}</span><div><h3>${title}</h3><p>${description}</p></div>${icon("arrow")}</button>`;
  return `<div class="learner-home"><div class="learner-home-heading"><h1>Менің сыныбым</h1><p>Қош келдің, ${esc(w.profile.full_name.split(" ")[0])}!</p></div><section class="learner-class-banner is-compact"><span class="learner-class-icon">${icon("people")}</span><h2>${esc(c.name)}</h2><span class="class-pill">${c.grade}-сынып</span></section>${homeStats(w)}<div class="section-heading"><h2>Оқу тапсырмалары</h2></div><div class="learner-task-grid is-compact">${tile("Мәтінді оқимын", "Мәтінді таңдап, дауысыңды жаз.", "book", "reading", "sage")}${tile("Сурет бойынша сөйлеймін", "Суретке қарап әңгіме құрастыр.", "speak", "speaking", "sand")}${tile("1 минуттық оқу", "Оқу жылдамдығыңды тексер.", "clock", "minute", "sage")}</div></div>`;
}
function leaderboardPage(w, esc) {
  const c = ownClass(w),
    s = studentSummary(w),
    rows = w.leaderboard || [];
  return `${heading("Сынып рейтингі", `${esc(c?.name || "Менің сыныбым")} · Тек өз сыныбыңның нәтижелері`)}<section class="leaderboard-explainer"><span class="tile-icon">${icon("podium")}</span><div><h2>Бірге өсеміз, бірге үйренеміз</h2><p>Рейтингке тек мұғалім бекіткен ұпай кіреді. Мұғалім ұпайды өзгерте алады. Бірдей ұпай — бірдей орын.</p></div></section>${!w.learningReady ? unavailable : `<section class="leaderboard-panel"><div class="section-heading"><h2>${rows.length} оқушы</h2><span class="class-pill">Сенде ${s.points} ұпай</span></div><div class="leaderboard-columns"><span>Орын</span><span>Оқушы</span><span>Ұпай</span></div>${rows.map((r) => `<div class="leaderboard-row ${r.student_id === w.profile.id ? "is-me" : ""}"><span class="leaderboard-rank">${r.place ?? "—"}</span><div class="leaderboard-person"><span class="queue-avatar">${esc(Array.from(r.full_name || "О")[0])}</span><strong>${esc(r.full_name)}${r.student_id === w.profile.id ? "<small>Сен</small>" : ""}</strong></div><b>${Number(r.points)}</b></div>`).join("") || '<p class="learner-empty">Сынып тізімі әзірге бос.</p>'}<p class="learner-note">Ұпайы жоқ оқушыға орын тағайындалмайды. Өзгенің аудиосы, жауаптары мен жеке бағалары көрсетілмейді.</p></section>`}`;
}
function dictionary(w, esc) {
  return dictionaryView(w, studentState, esc, {
    study: () => study(w, esc),
    writing: () => writing(w, esc),
  });
}
function study(w, esc) {
  return wordStudy(w, studentState, esc);
}
function writing(w, esc) {
  const pickerHeading = "<h3>Сөздерді таңда</h3>";
  const s = studentState,
    words = ownWords(w),
    selected = words.filter((v) => s.selected.includes(v.id));
  return `<section class="writing-panel"><div class="section-heading"><div><span class="eyebrow">СӨЗДЕН — ӨЗ ӘҢГІМЕҢЕ</span><h2>Сөздермен мәтін құрастыр</h2></div><span class="class-pill">${selected.length}/5 сөз</span></div><p>Сөздігіңнен 1–5 сөз таңда. Сол сөздерді қолданып, сөйлем немесе шағын әңгіме жаз.</p><div class="writing-workspace"><aside class="writing-sidebar">${pickerHeading}<div class="writing-word-picker">${words.map((v) => `<label class="${s.selected.includes(v.id) ? "is-selected" : ""}"><input type="checkbox" data-learning-word="${v.id}" ${s.selected.includes(v.id) ? "checked" : ""}>${esc(v.word)}</label>`).join("")}</div></aside><form data-form="student-writing" class="writing-editor"><input type="hidden" name="prompt" value="${esc(selected.map((v) => v.word).join(", "))}"><label>Менің мәтінім<textarea name="answer" required maxlength="5000" data-student-draft rows="6" placeholder="Әңгімеңді осы жерге жаз…">${esc(s.draft)}</textarea></label><p class="field-hint">Мәтін мұғалімге тексеруге жіберіледі. Ұпайды мұғалім бекітеді.</p><button ${!selected.length ? "disabled" : ""}>Мұғалімге жіберу ${icon("arrow")}</button></form></div></section>${writingHistory(w, esc)}`;
}
function writingHistory(w, esc) {
  const rows = w.exercises
    .filter((e) => e.student_id === w.profile.id)
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return `<section class="writing-history"><h2>Менің мәтіндерім</h2>${
    rows
      .slice(0, 10)
      .map(
        (e) =>
          `<article class="card"><span class="word-status">${e.reviewed ? "Тексерілген" : "Тексеруді күтуде"}</span><p class="muted">Сөздер: ${esc(e.prompt)}</p><p class="writing-answer">${esc(e.answer)}</p>${e.feedback ? `<p class="teacher-feedback"><strong>Мұғалім пікірі:</strong> ${esc(e.feedback)}</p>` : ""}</article>`,
      )
      .join("") ||
    '<p class="learner-note">Алғашқы мәтініңді жібергеннен кейін осы жерде көрінеді.</p>'
  }</section>`;
}
function awardsPage(w, esc) {
  const s = studentSummary(w),
    rewards = (w.rewards || [])
      .filter((r) => r.student_id === w.profile.id)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return `${heading("Жетістіктерім", "Өз қарқыныңмен үйрен. Әр кішкентай қадам маңызды.", `${ownClass(w)?.grade || ""}-СЫНЫПТЫҢ ДЕҢГЕЙЛЕРІ`)}${levelPreview(w, esc, false)}<div class="learner-level-list">${s.levels.map((l, i) => `<article class="learner-level ${l.min_points <= s.points ? "earned" : ""} ${l.id === s.current?.id ? "current" : ""}"><span class="level-number">${l.min_points <= s.points ? icon("check") : i + 1}</span><div><span>${i + 1}-деңгей${l.id === s.current?.id ? " · Сен осындасың" : ""}</span><h2>${esc(l.title)}</h2><p>${esc(l.description)}</p></div><strong>${l.min_points} ұпай</strong></article>`).join("")}</div><section class="reward-history"><h2>Ұпайларымның тарихы</h2><p>Платформа ұсынады, мұғалім тексереді. Тек бекітілген ұпай рейтингке кіреді.</p>${
    !w.learningReady
      ? unavailable
      : rewards
          .slice(0, 20)
          .map(
            (r) =>
              `<article class="reward-row"><span class="tile-icon">${icon(r.source_type === "word" ? "cards" : r.source_type === "manual" ? "award" : "exercise")}</span><div><strong>${exampleReward(r) ? "Үлгі ұпай" : { word: "Сөз жаттау", exercise: "Мәтін құрастыру", submission: "Оқу және сөйлеу", manual: "Мұғалім ұпайы" }[r.source_type]}</strong><span>${{ pending: "Мұғалім тексеруін күтуде", approved: "Бекітілген", rejected: "Бекітілмеді" }[r.status]}</span>${r.feedback && (!exampleReward(r) || r.feedback !== "Демонстрациялық ұпай: нақты оқушының бағасы емес.") ? `<p>${esc(r.feedback)}</p>` : ""}</div><b>${r.status === "approved" ? (r.points > 0 ? "+" : "") + r.points : `${r.proposed_points} ұсынылған`}</b></article>`,
          )
          .join("") ||
        '<div class="card learner-empty"><p>Алғашқы ұпайларың алда. Сөз жаттап немесе тапсырма орындап баста.</p></div>'
  }</section>`;
}
export function studentPage(page, w, h) {
  if (w.profile.role !== "student") return null;
  if (page === "home") return studentHome(w, h);
  if (page === "profile") return studentProfile(w, h);
  if (["progress", "results"].includes(page))
    return studentReadingResults(w, h);
  if (page.startsWith("reading-result:"))
    return studentReadingDetail(w, page.slice(15), h);
  if (page.startsWith("review:"))
    return studentReadingDetail(w, page.slice(7), h);
  if (page === "leaderboard") return leaderboardPage(w, h.esc);
  if (["vocab", "newwords", "exercises"].includes(page))
    return dictionary(w, h.esc);
  if (page === "awards") return awardsPage(w, h.esc);
  return null;
}

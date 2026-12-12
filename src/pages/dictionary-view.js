import { icon } from "./design.js";
import { ownWords, wordMastered } from "../services/student-model.js";
const action = (text, a, cls = "outline") =>
  `<button type="button" data-action="${a}" class="${cls}">${text}</button>`;
export function dictionaryView(w, s, esc, { study, writing }) {
  const words = ownWords(w),
    mastered = words.filter((v) => wordMastered(w, v)).length;
  const filtered = words.filter(
    (v) =>
      (!s.query ||
        `${v.word} ${v.example}`
          .toLocaleLowerCase("kk")
          .includes(s.query.toLocaleLowerCase("kk"))) &&
      (s.filter === "all" || (s.filter === "mastered") === wordMastered(w, v)),
  );
  const tabs = [
    ["words", "Сөздерім", "cards", words.length],
    ["study", "Жаттау", "leaf", words.length - mastered],
    ["review", "Қайталау", "clock", mastered],
    ["write", "Мәтін құрастыру", "exercise", null],
  ];
  const head = `<div class="learner-heading dictionary-heading"><h1>Менің сөздігім</h1><p>Жаңа сөз жатта, білгеніңді қайтала, мәтініңде қолдан.</p></div><nav class="dictionary-tabs" aria-label="Сөздік бөлімдері">${tabs.map(([key, title, i, n]) => `<button type="button" data-action="learn:tab:${key}" class="${s.tab === key ? "is-active" : ""}" ${s.tab === key ? 'aria-current="page"' : ""}>${icon(i)}<span>${title}</span>${n !== null ? `<small>${n}</small>` : ""}</button>`).join("")}</nav>`;
  if (!words.length)
    return (
      head +
      `<section class="card learner-empty"><h2>Алғашқы сөздерің алда</h2><p>Мұғалім сөздікке сөз қосқанда, осы жерде жаттай аласың.</p>${action("Сыныбыма оралу", "page:home")}</section>`
    );
  if (["study", "review"].includes(s.tab)) return head + study();
  if (s.tab === "write") return head + writing();
  return (
    head +
    `<section class="dictionary-controls"><label>Сөз іздеу<input type="search" data-learning-filter="query" value="${esc(s.query)}" placeholder="Сөз немесе мысал сөйлем"></label><label>Күйі<select data-learning-filter="filter"><option value="all" ${s.filter === "all" ? "selected" : ""}>Барлық сөз</option><option value="learning" ${s.filter === "learning" ? "selected" : ""}>Жаттап жүрмін</option><option value="mastered" ${s.filter === "mastered" ? "selected" : ""}>Меңгердім</option></select></label><span>${filtered.length} сөз</span></section><div class="learner-word-grid">${
      filtered
        .map((v) => {
          const learned = wordMastered(w, v),
            example = String(v.example || ""),
            long = example.length > 110;
          return `<article class="learner-word"><div><h2>${esc(v.word)}</h2><span class="word-status ${learned ? "mastered" : ""}">${learned ? "Меңгерілді" : "Жаттығуда"}</span></div><p id="word-example-${v.id}" class="word-example ${long ? "is-collapsed" : ""}">${esc(example || "Бұл сөзбен сөйлем құрастырып көр.")}</p>${long ? `<button type="button" class="word-example-toggle" data-action="learn:example:${v.id}" aria-expanded="false" aria-controls="word-example-${v.id}">Толық мысал</button>` : ""}<footer>${action((learned ? "Қайталау" : "Жаттау") + " " + icon("arrow"), "learn:word:" + v.id, "word-open")}</footer></article>`;
        })
        .join("") ||
      '<div class="card learner-empty"><p>Сөз табылмады. Іздеуді немесе сүзгіні өзгертіп көр.</p></div>'
    }</div>`
  );
}

import { icon } from "./design.js";
import { ownWords, practiceWords } from "../services/student-model.js";
const button = (text, a, cls = "outline") =>
  `<button type="button" data-action="${a}" class="${cls}">${text}</button>`;
export function wordStudy(w, s, esc) {
  const reviewing = s.tab === "review",
    words = practiceWords(w, s.tab),
    justMastered =
      !reviewing && s.result?.correct && s.result.progress?.mastered,
    word =
      words.find((v) => v.id === s.wordId) ||
      (justMastered ? ownWords(w).find((v) => v.id === s.wordId) : null) ||
      words[0];
  if (!word)
    return `<section class="practice-empty"><span class="tile-icon">${icon(reviewing ? "clock" : "check")}</span><h2>${reviewing ? "Қайталауға сөздер әлі жоқ" : "Жарайсың, барлық сөзіңді меңгердің!"}</h2><p>${reviewing ? "Жаңа сөзді жаттаған соң, ол осы бөлімге өтеді." : "Енді меңгерген сөздеріңді қайталап, есіңде сақтай аласың."}</p>${button(reviewing ? "Жаңа сөз жаттау" : "Қайталауға өту", reviewing ? "learn:tab:study" : "learn:tab:review")}</section>`;
  const p =
    s.result?.progress?.vocabulary_id === word.id
      ? s.result.progress
      : (w.wordProgress || []).find((p) => p.vocabulary_id === word.id);
  s.wordId = word.id;
  const form = justMastered
    ? `<div class="study-complete" role="status"><span class="tile-icon">${icon("check")}</span><h3>Сөзді меңгердің!</h3><p>Бұл сөз «Қайталау» бөліміне өтті. Ұпай ұсынысын мұғалім тексереді.</p>${button(words.length ? "Келесі сөзге өту" : "Қайталауға өту", words.length ? "learn:next" : "learn:tab:review")}</div>`
    : w.learningReady
      ? `<form data-form="word-practice" data-id="${word.id}" class="compact-study-form"><label>Есіңде қалған сөзді жаз<input name="answer" required maxlength="200" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${s.revealed ? "disabled" : ""} placeholder="${s.revealed ? "Сөзді қарап ал, содан кейін жасыр" : "Сөзді осында жаз"}"></label><div class="study-action-row">${s.revealed ? button("Жасыр және жаз", "learn:reveal", "study-primary") : '<button type="submit" class="study-primary">Тексеру</button>'}</div></form>`
      : '<p class="learner-note">Сөз жаттау әзірге қосылмаған. Мұғалімге хабарласыңыз.</p>';
  const feedback =
    s.result && !justMastered
      ? `<div class="study-feedback ${s.result.correct ? "correct" : "incorrect"}" role="status"><strong>${s.result.correct ? "Дұрыс! Жарайсың." : "Қайта жаттап көр."}</strong><p>${s.result.correct ? (s.result.progress.mastered ? "Сөз меңгерілді. Келесі сөзге өтуге болады." : "Үш рет қатарынан дұрыс жазып жаттық.") : "Дұрыс жазылуы: " + esc(s.result.word)}</p></div>`
      : "";
  const card =
    s.revealed || justMastered
      ? `<div class="study-card is-visible"><span>ОҚЫП, ЕСІҢДЕ САҚТА</span><h3>${esc(word.word)}</h3><p>${esc(word.example || "Сөзді дауыстап қайталап көр.")}</p></div>`
      : `<div class="study-hint"><div>${icon("cards")}<p><strong>Ұмытып қалдың ба?</strong><span>Бірінші әрпі: ${esc(Array.from(word.word)[0])} · ${Array.from(word.word).length} таңба</span></p></div>${button("Сөзді қарау", "learn:reveal")}</div>`;
  const instruction = justMastered
    ? "Келесі сөзге немесе «Қайталау» бөліміне өтіп көр."
    : s.revealed
      ? "Сөзді оқып ал. Сосын «Жасыр және жаз» батырмасын бас."
      : "Сөзді есіңнен жаз да, «Тексеру» батырмасын бас.";
  const position = words.findIndex((v) => v.id === word.id);
  const nav = `<nav class="study-word-nav" aria-label="Сөздер арасында ауысу"><button type="button" data-action="learn:previous" aria-label="Алдыңғы сөз" ${words.length < 2 || position < 0 ? "disabled" : ""}>${icon("arrow", "previous-arrow")}</button><span>${position < 0 ? "Сөз меңгерілді" : `${position + 1} / ${words.length}`}</span><button type="button" data-action="learn:next" aria-label="Келесі сөз" ${words.length < 2 && !(position < 0 && words.length) ? "disabled" : ""}>${icon("arrow")}</button></nav>`;
  return `<section class="study-panel is-compact"><div class="study-toolbar"><div><h2>${reviewing ? "Білгенімді қайталаймын" : "Жаңа сөз жаттайық"}</h2><span class="study-counter">${Math.min(3, p?.streak || 0)}/3 дұрыс жауап${reviewing ? " · Қайталау" : ""}</span></div>${nav}</div><p class="study-instruction">${instruction}</p><div class="study-workspace"><div class="study-answer-area">${form}${feedback}</div><aside class="study-reference">${card}</aside></div><p class="study-points-note">${reviewing ? "Қайталау бекітілген ұпайыңды өзгертпейді." : "Үш дұрыс жауаптан кейін сөз «Қайталау» бөліміне өтеді. Ұпайды мұғалім бекітеді."}</p></section>`;
}

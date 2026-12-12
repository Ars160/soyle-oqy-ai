import { RUBRICS, assessmentKind } from "../services/assessment.js";
export function assessmentFields(task, rubric = {}, esc) {
  const kind = assessmentKind(task),
    definition = RUBRICS[kind];
  const legacy = Object.keys(rubric).length && !rubric._version;
  const previous = legacy ? rubric : rubric._legacy;
  return `<input type="hidden" name="rubric_type" value="${kind}"><p class="field-hint">${definition.title} · 0 — орындалмады, 1 — елеулі көмек қажет, 2 — жиі қиналады, 3 — жартылай орындайды, 4 — аздаған қате, 5 — өздігінен жақсы орындайды. Бағаланбаған критерийді бос қалдырыңыз.</p>${legacy ? '<p class="field-hint">Бұрынғы рубрика сақталған. Жаңа критерийлерді қайта қарап, қажет болса толтырыңыз.</p>' : ""}${
    previous
      ? `<details class="assessment-previous"><summary>Бұрынғы рубрикадағы бағалар</summary><ul>${RUBRICS.picture.criteria
          .filter(
            (c) => c.key !== "content" && Number.isInteger(previous[c.key]),
          )
          .map((c) => `<li>${esc(c.label)}: ${previous[c.key]}/5</li>`)
          .join("")}</ul></details>`
      : ""
  }<div class="assessment-grid">${definition.criteria
    .map((c) => {
      const value =
        (!legacy || kind === "picture") && Number.isInteger(rubric[c.key])
          ? rubric[c.key]
          : "";
      return `<label class="assessment-criterion"><strong>${c.label}</strong><span>${c.hint}</span><input type="number" name="rubric_${c.key}" min="0" max="5" step="1" value="${value}" placeholder="Бағаланбаған" aria-label="${c.label}: 0–5 балл"><small data-ai-reason="${c.key}">${c.ai ? "AI алдын ала ұсына алады." : "Мұғалім бағалайды."}</small></label>`;
    })
    .join("")}</div>`;
}
export function aiReviewPanel(id) {
  return `<section class="ai-review-panel"><div><h4>AI көмекшісінің алдын ала ұсынысы</h4><p>AI-ға осы тапсырманың мәтіні, оқушының жауабы және қолжетімді суреті жіберіледі. Оқушының аккаунт деректері жіберілмейді. Ұсынысты қарап, қажет болса формаға көшіріңіз.</p></div><button type="button" class="outline" data-action="review-ai:${id}">AI ұсынысын алу</button><div class="ai-review-output" data-ai-output aria-live="polite"></div></section>`;
}

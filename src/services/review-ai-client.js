const drafts = new WeakMap();
export async function reviewAiAction(action, { root, api, esc }) {
  if (action.startsWith("review-vocab-remove:")) {
    const index = action.split(":")[1];
    if (/^[0-4]$/.test(index))
      root.querySelector(`[data-ai-word-row="${index}"]`)?.remove();
    return true;
  }
  const apply = action.startsWith("review-ai-apply:"),
    request = action.startsWith("review-ai:");
  if (!apply && !request) return false;
  const id = action.slice(action.indexOf(":") + 1),
    form = root.querySelector('form[data-form="review"]');
  if (!form || form.dataset.id !== id)
    throw new Error("Тексеру формасын қайта ашыңыз.");
  const output = form.querySelector("[data-ai-output]");
  if (apply) {
    const draft = drafts.get(form);
    if (!draft) throw new Error("Алдымен AI ұсынысын алыңыз.");
    if (form.elements.text.value !== draft.text)
      throw new Error(
        "Мәтін өзгерді. Осы мәтін үшін AI ұсынысын қайта алыңыз.",
      );
    for (const [key, score] of Object.entries(draft.value.scores)) {
      const field = form.elements["rubric_" + key];
      if (field && score !== null) field.value = score;
    }
    form.elements.feedback.value = draft.value.feedback;
    for (const node of form.querySelectorAll("[data-ai-reason]"))
      node.textContent = draft.value.reasons[node.dataset.aiReason] || "";
    const vocabulary = form.querySelector("[data-vocab-suggestions]");
    if (vocabulary)
      vocabulary.innerHTML =
        (draft.value.vocabulary || [])
          .map(
            (v, i) =>
              `<div class="ai-vocabulary-row" data-ai-word-row="${i}"><label class="ai-vocabulary-check"><input type="checkbox" name="ai_candidate" value="${i}" checked> Қосу</label><label>Сөз<input name="ai_word_${i}" value="${esc(v.word)}" maxlength="80"></label><label>Мысал сөйлем<input name="ai_example_${i}" value="${esc(v.example)}" maxlength="180"></label><button type="button" class="text-button" data-action="review-vocab-remove:${i}">Алып тастау</button></div>`,
          )
          .join("") ||
        '<p class="field-hint">Бұл мәтіннен жаңа сөз ұсынылмады. Қажет сөздерді төменнен қолмен таңдауға болады.</p>';
    output.querySelector("[data-ai-applied]")?.remove();
    output.insertAdjacentHTML(
      "beforeend",
      '<p data-ai-applied role="status">Балл, пікір және сөздік ұсыныстары формаға көшірілді. Қажет болса өзгертіп, «Тексеруді сақтау» батырмасымен бекітіңіз. Әзірге базаға сақталған жоқ.</p>',
    );
    return true;
  }
  const text = form.elements.text.value;
  output.textContent =
    "AI ұсынысы дайындалуда… Форманы қолмен де толтыра аласыз.";
  try {
    const value = await api("/review-suggestion", {
      body: { submissionId: id, text },
    });
    if (!form.isConnected) return true;
    drafts.set(form, { text, value });
    output.innerHTML = `<h4>Алдын ала ұсыныс · мұғалім бекітпеген</h4><ul>${Object.entries(
      value.scores,
    )
      .map(([key, score]) => {
        const field = form.elements["rubric_" + key],
          label = field?.getAttribute("aria-label")?.split(":")[0] || key;
        return `<li><strong>${esc(label)}: ${score === null ? "мұғалім бағалайды" : score + "/5"}</strong><p>${esc(value.reasons[key] || "")}</p></li>`;
      })
      .join(
        "",
      )}</ul><p><strong>Пікір үлгісі:</strong> ${esc(value.feedback)}</p>${value.vocabulary?.length ? `<div class="ai-vocabulary-preview"><strong>Сөздікке ұсынылатын сөздер</strong><ul>${value.vocabulary.map((v) => `<li><b>${esc(v.word)}</b> — ${esc(v.example)}</li>`).join("")}</ul></div>` : ""}${value.notes ? `<p class="field-hint">${esc(value.notes)}</p>` : ""}<p class="field-hint">Көшіру AI ұсынған баллдар мен пікір өрісін ауыстырып, сөздікке ұсыныстарды қосады. Қолмен бағаланатын критерийлер мен төменде белгілеген сөздеріңіз өзгермейді.</p><button type="button" data-action="review-ai-apply:${id}">Ұсынысты формаға көшіру</button>`;
  } catch (error) {
    if (form.isConnected)
      output.textContent =
        "Ұсыныс алынбады. Енгізген деректеріңіз өзгерген жоқ.";
    throw error;
  }
  return true;
}

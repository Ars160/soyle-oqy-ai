const escape = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function deletionMarkup(p) {
  const type = p.kind === "class" ? "Сыныпты" : "Оқушыны";
  return `<form method="dialog"><h2 id="delete-title">${type} толық жою</h2><p><strong>${escape(p.label)}</strong></p><p>${p.kind === "class" ? "Сынып пен ішіндегі оқушылардың аккаунттары жойылады." : "Оқушының аккаунты жойылады."} Аудио, жұмыстар, бағалар, сөздік, ұпайлар және айлық көрсеткіштер де өшеді. Қалпына келтіру мүмкін емес.</p><dl class="delete-counts"><div><dt>Оқушы</dt><dd>${Number(p.counts.students)}</dd></div><div><dt>Жұмыс</dt><dd>${Number(p.counts.works)}</dd></div><div><dt>Сөздік сөз</dt><dd>${Number(p.counts.words)}</dd></div><div><dt>Айлық өлшем</dt><dd>${Number(p.counts.measurements)}</dd></div></dl><label>Растау үшін төменге «${escape(p.label)}» деп жазыңыз<input name="confirmation" autocomplete="off" required></label><div class="entity-actions"><button type="button" data-delete-cancel class="outline">Бас тарту</button><button type="submit" class="danger-button" disabled>Толық жою</button></div></form>`;
}
export function confirmEntityDeletion(preview) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.className = "delete-dialog";
    dialog.setAttribute("aria-labelledby", "delete-title");
    dialog.innerHTML = deletionMarkup(preview);
    const input = dialog.querySelector("input"),
      submit = dialog.querySelector('[type="submit"]');
    const finish = (value) => {
      dialog.close();
      dialog.remove();
      previous?.isConnected && previous.focus();
      resolve(value);
    };
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish(null);
    });
    dialog
      .querySelector("[data-delete-cancel]")
      .addEventListener("click", () => finish(null));
    input.addEventListener("input", () => {
      submit.disabled = input.value !== preview.label;
    });
    dialog.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (input.value === preview.label) finish(input.value);
    });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector("[data-delete-cancel]").focus();
  });
}

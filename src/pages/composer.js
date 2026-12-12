import { flow } from "./original-flow.js";
export function composer(w, { esc, card, button }) {
  const classroom =
    w.classes.find((c) => c.id === flow.composerClass) || w.classes[0];
  if (!classroom) return "<p>Алдымен «Оқушылар» бөлімінде сынып ашыңыз.</p>";
  const kind = flow.composerKind,
    items = ["read", "speak"].includes(kind)
      ? w.tasks.filter(
          (t) =>
            t.grade === classroom.grade &&
            t.kind === kind &&
            !t.id.startsWith("CUSTOM-") &&
            !t.id.startsWith("MIN-"),
        )
      : [];
  const selected = items.find((t) => t.id === flow.composerTask) || items[0];
  const title = selected?.title || "",
    content =
      selected?.content ||
      (kind === "free" ? "Өзің таңдаған тақырып туралы әңгімеле." : "");
  return `<h2>➕ Тапсырма құрастыру</h2>${button("Менің тапсырмаларым", "page:tasks", "secondary")}${card(
    "Дайын тапсырмалар кітапханасы",
    `<label>Тапсырма түрі<select data-flow="composerKind">${[
      ["read", "Мәтінді мәнерлеп оқу"],
      ["speak", "Сурет бойынша сөйлем құрау"],
      ["free", "Еркін сөйлеу"],
      ["custom", "Мұғалімнің жеке тапсырмасы"],
    ]
      .map(
        ([v, l]) =>
          `<option value="${v}" ${v === kind ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></label><label>Сынып<select data-flow="composerClass">${w.classes.map((c) => `<option value="${c.id}" ${c.id === classroom.id ? "selected" : ""}>${esc(c.name)} · ${c.grade}-сынып</option>`).join("")}</select></label>${items.length ? `<label>Дайын тапсырманы таңдаңыз (${items.length})<select data-flow="composerTask">${items.map((t) => `<option value="${t.id}" ${t.id === selected?.id ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</select></label>` : "<p>Жеке тапсырмаңызды төменде құрастырыңыз.</p>"}${selected ? `<div class="task"><h3>${esc(title)}</h3>${selected.image ? `<img class="task-image" src="${esc(selected.image)}" alt="${esc(title)}">` : ""}<p>${esc(content)}</p></div>` : ""}<form data-form="task"><input type="hidden" name="classId" value="${classroom.id}"><input type="hidden" name="sourceTask" value="${selected?.id || ""}">${
      w.classes[0] && Object.hasOwn(w.classes[0], "archived_at")
        ? `<label>Кімге беріледі?<select name="targetStudentId"><option value="">Бүкіл сыныпқа</option>${w.members
            .filter((m) => m.class_id === classroom.id)
            .map((m) => w.profiles.find((p) => p.id === m.student_id))
            .filter((p) => p && !p.archived_at)
            .map((p) => `<option value="${p.id}">${esc(p.full_name)}</option>`)
            .join("")}</select></label>`
        : ""
    }<label>Тақырып<input name="title" required maxlength="120" value="${esc(title)}"></label><label>Түрі<select name="kind"><option value="read" ${kind === "read" ? "selected" : ""}>Мәтінді оқу</option><option value="speak" ${kind !== "read" ? "selected" : ""}>Сөйлеу</option></select></label><label>Мәтін немесе нұсқаулық<textarea name="content" required maxlength="10000">${esc(content)}</textarea></label>${w.featuresReady ? '<label>Жеке сурет қосу (міндетті емес, 1 МБ дейін)<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label>' : ""}<p class="muted">Жарияланған тапсырма таңдалған сыныптың оқушыларына көрінеді.</p><div class="row">${button("👁 Алдын ала қарау", "flow:preview", "secondary")}<button>📢 Тапсырманы жариялау</button></div><div id="composerPreview"></div></form>`,
  )}`;
}

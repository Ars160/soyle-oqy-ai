export function teacherReviewExtras(w, esc, f = {}) {
  const rows = (w.rewards || []).filter(
    (r) =>
      (!f.reviewClass || r.class_id === f.reviewClass) &&
      (!f.reviewStudent || r.student_id === f.reviewStudent) &&
      (!f.reviewStatus ||
        (f.reviewStatus === "pending"
          ? r.status === "pending"
          : r.status !== "pending")),
  );
  return `<details class="card"><summary>Сөз жаттау, мәтін құрастыру және ұпайлар · ${rows.filter((r) => r.status === "pending").length} күтуде</summary><p>Ұсынылған ұпайды тексеріңіз. Бекітілген ұпай ғана рейтингке кіреді.</p>${
    rows
      .map((r) => {
        const e = w.exercises.find((e) => e.id === r.source_id),
          v = w.vocabulary.find((v) => v.id === r.source_id),
          s = w.submissions.find((s) => s.id === r.source_id);
        return `<article class="teacher-work"><strong>${esc(w.profiles.find((p) => p.id === r.student_id)?.full_name || "Оқушы")} · ${esc(v?.word || e?.prompt || w.tasks.find((t) => t.id === s?.task_id)?.title || "Оқу жұмысы")}</strong>${e ? `<p>${esc(e.answer)}</p>` : ""}<p>${r.proposed_points} ұпай ұсынылды · ${r.status === "pending" ? "Күтуде" : r.status === "approved" ? "Бекітілген" : "Қабылданбаған"}</p>${s ? `<button type="button" class="outline" data-action="page:review:${s.id}">Аудио мен жұмысты ашу</button>` : ""}<form data-form="teacher-reward" data-id="${r.id}"><div class="grid"><label>Ұпай<input name="points" type="number" min="-1000" max="1000" required value="${r.status === "pending" ? r.proposed_points : r.points}"></label><label>Шешім<select name="status"><option value="approved" ${r.status === "approved" ? "selected" : ""}>Бекіту</option><option value="rejected" ${r.status === "rejected" ? "selected" : ""}>Қабылдамау</option></select></label></div><label>Мұғалім пікірі<textarea name="feedback" maxlength="2000">${esc(r.feedback || e?.feedback || "")}</textarea></label><button>Шешімді сақтау</button></form></article>`;
      })
      .join("") || "<p>Бұл сүзгі бойынша жұмыс жоқ.</p>"
  }</details>`;
}
export function teacherLevels(w, cid, esc) {
  if (!w.learningReady) return "";
  const fields = (l = {}) =>
    `<label>Деңгей атауы<input name="title" required maxlength="80" value="${esc(l.title || "")}"></label><label>Қажетті ұпай<input type="number" name="min_points" min="0" max="100000" required value="${l.min_points ?? 0}"></label><label>Сипаттама<input name="description" maxlength="500" value="${esc(l.description || "")}"></label>`;
  return `<details class="card"><summary>Сыныптың жетістік деңгейлері</summary><p>Жеке деңгейлер болмаса, стандартты бес деңгей қолданылады.</p>${(
    w.levels || []
  )
    .filter((l) => l.class_id === cid)
    .sort((a, b) => a.min_points - b.min_points)
    .map(
      (l) =>
        `<article class="teacher-work"><form data-form="teacher-level" data-id="${l.id}" data-class="${cid}">${fields(l)}<button>Өзгерістерді сақтау</button></form><button type="button" class="text-button" data-action="teacher:level-delete:${l.id}">Деңгейді жою</button></article>`,
    )
    .join(
      "",
    )}<h3>Деңгей қосу</h3><form data-form="teacher-level" data-class="${cid}">${fields()}<button>Деңгей қосу</button></form></details>`;
}

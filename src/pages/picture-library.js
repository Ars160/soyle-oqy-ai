export function pictureLibrary(cards, w, s, { esc, card }) {
  const classes = w.classes.filter((c) => !c.archived_at);
  const classroom = classes.find((c) => c.id === s.libraryClass);
  const query = (s.libraryQuery || "").trim().toLocaleLowerCase();
  const visible = cards.filter(
    (c) =>
      (!s.libraryGrade || c.grade === Number(s.libraryGrade)) &&
      (!classroom || c.grade === classroom.grade) &&
      (!query ||
        `${c.id} ${c.title} ${c.learning_goal} ${c.target_words.join(" ")}`
          .toLocaleLowerCase()
          .includes(query)),
  );
  return `<div class="page-intro"><div><h1>Суреттер кітапханасы</h1><p>1–4 сыныптың тапсырмаларын қараңыз. Өз сыныбыңызды таңдасаңыз, сурет пен жариялауды баптай аласыз.</p></div><span class="class-pill">${visible.length} тапсырма</span></div><section class="card picture-library-filters"><div class="grid"><label>Тапсырманы іздеу<input type="search" data-feature="libraryQuery" value="${esc(s.libraryQuery || "")}" placeholder="Тақырып немесе мақсатты сөз"></label><label>Сынып деңгейі<select data-feature="libraryGrade"><option value="">Барлығы</option>${[1, 2, 3, 4].map((g) => `<option value="${g}" ${Number(s.libraryGrade) === g ? "selected" : ""}>${g}-сынып</option>`).join("")}</select></label><label>Берілген сынып<select data-feature="libraryClass"><option value="">Барлық тапсырма</option>${classes.map((c) => `<option value="${esc(c.id)}" ${classroom?.id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label></div><div class="row" style="margin-top:1rem"><button type="button" class="secondary" data-action="feature:library-clear">Сүзгілерді тазалау</button></div></section>${
    visible
      .map((c) => {
        const override =
          classroom &&
          w.overrides.find(
            (o) => o.class_id === classroom.id && o.task_id === c.id,
          );
        return card(
          `${esc(c.id)} · ${esc(c.title)}`,
          `<span class="class-pill">${c.grade}-сынып</span><img class="task-image" src="${esc(override?.image_url || "/" + c.image_path)}" alt="${esc(c.title)}"><p>${esc(c.learning_goal)}</p><ol>${c.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol><p>Мақсатты сөздер: ${c.target_words.map(esc).join(", ")}</p><p>${esc(c.speaking_task)} · ${c.min_sentences}–${c.max_sentences} сөйлем</p>${classroom ? `<form data-form="card-image" data-task="${esc(c.id)}" data-class="${esc(classroom.id)}"><label>Сынып үшін суретті ауыстыру (PNG/JPEG/WebP, 1 МБ дейін)<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label><label><input name="published" type="checkbox" ${override?.published === false ? "" : "checked"}> Оқушыларға жарияланған</label><button>Сақтау</button></form>` : '<p class="field-hint">Өзгерту үшін «Берілген сынып» сүзгісінен сыныбыңызды таңдаңыз.</p>'}`,
        );
      })
      .join("") ||
    '<section class="card empty-state"><p>Бұл сүзгілер бойынша тапсырма табылмады. Басқа сынып деңгейін таңдаңыз немесе іздеуді тазалаңыз.</p></section>'
  }`;
}

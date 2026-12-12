export function reviewContext(workspace, submission, task, esc) {
  const override = (workspace.overrides || []).find(
    (o) => o.class_id === submission.class_id && o.task_id === task.id,
  );
  const image = override?.image_url || task.image;
  if (task.kind !== "speak" && !image) return "";
  return `<section class="card review-context"><h3>Тапсырманың суреті мен нұсқаулығы</h3>${image ? `<figure><img src="${esc(image)}" alt="${esc(task.title)}" class="review-context-image"><figcaption><a href="${esc(image)}" target="_blank" rel="noopener noreferrer">Суретті толық ашу</a></figcaption></figure>` : '<p class="field-hint">Бұл тапсырмаға сурет тіркелмеген.</p>'}${task.content ? `<div class="review-context-instructions"><strong>Оқушыға берілген нұсқаулық</strong><p>${esc(task.content)}</p></div>` : ""}</section>`;
}

import { icon } from "./design.js";
import { teacherLevels } from "./teacher-learning.js";
import { importedMonitor } from "../services/monitor-grades.js";
export const classroomFilters = {
  classId: "",
  query: "",
  archive: false,
  studentArchive: false,
};
function renderClassroom(w, h, selected, classes, classEditor, studentEditor) {
  const { esc, field, button, name } = h;
  const createClass = `<details class="card"><summary> Жаңа сынып ашу</summary><form data-form="class">${field("name", "Сынып атауы", "text", 'maxlength="80" placeholder="Мысалы: 4 А"')}<label>Деңгей<select name="grade">${[1, 2, 3, 4].map((g) => `<option value="${g}">${g}-сынып</option>`).join("")}</select></label><button>Сынып ашу</button></form></details>`;
  if (!selected)
    return `<div class="page-intro"><div><h1>Сыныптар</h1><p>Сыныпты ашып, оқушыларын және жеке көрсеткіштерін қараңыз.</p></div>${button(classroomFilters.archive ? "Белсенді сыныптар" : "Архив", "teacher:archive-list", "outline")}</div>${!classroomFilters.archive ? createClass : ""}<div class="teacher-class-list">${
      classes
        .map((c) => {
          const count = w.members.filter(
            (m) =>
              m.class_id === c.id &&
              !w.profiles.find((p) => p.id === m.student_id)?.archived_at,
          ).length;
          return `<section class="card teacher-class-row"><span class="tile-icon">${icon("people")}</span><div><h2>${esc(c.name)}</h2><p>${c.grade}-сынып · ${count} оқушы${c.archived_at ? " · Архив" : ""}${importedMonitor(w, c.id) ? " · Үлгі көрсеткіштер" : ""}</p></div><div class="entity-actions">${button("Сыныпты ашу " + icon("arrow"), "teacher:class:" + c.id, "outline")}${button(icon("trash") + " Жою", "class-delete:" + c.id, "danger-button")}</div></section>`;
        })
        .join("") ||
      '<section class="card empty-state"><p>Бұл тізімде сынып жоқ.</p></section>'
    }</div>`;
  const query = classroomFilters.query.trim().toLocaleLowerCase("kk");
  const people = w.members
    .filter((m) => m.class_id === selected.id)
    .map((m) => w.profiles.find((p) => p.id === m.student_id))
    .filter(Boolean)
    .filter(
      (p) =>
        Boolean(p.archived_at) === Boolean(classroomFilters.studentArchive) &&
        p.full_name.toLocaleLowerCase("kk").includes(query),
    );
  return `<div class="page-intro"><div><h1>${esc(selected.name)}</h1><p>${selected.grade}-сынып · ${people.length} оқушы${selected.archived_at ? " · Архив" : ""}${importedMonitor(w, selected.id) ? " · Үлгі көрсеткіштер" : ""}</p></div>${button("Сынып аналитикасы " + icon("chart"), "teacher:analytics:" + selected.id, "outline")}</div><section class="card"><div class="row">${button(selected.archived_at ? "Сыныпты қалпына келтіру" : "Сыныпты архивтеу", "teacher:class-archive:" + selected.id, "outline")}${button(icon("trash") + " Сыныпты жою", "class-delete:" + selected.id, "danger-button")}${button(classroomFilters.studentArchive ? "Белсенді оқушылар" : "Архивтегі оқушылар", "teacher:archive-students", "outline")}</div>${classEditor(selected)}</section><section class="card"><label>Оқушыны іздеу<input type="search" data-classroom-filter="query" value="${esc(classroomFilters.query)}" placeholder="Аты-жөні"></label><div class="teacher-roster">${people.map((p) => `<article class="teacher-student-entry"><div class="teacher-student-row"><span class="queue-avatar">${esc(Array.from(p.full_name)[0])}</span><strong>${esc(p.full_name)}</strong>${button("Жеке көрсеткіштері " + icon("arrow"), "teacher:student:" + p.id, "outline")}</div>${studentEditor(p.id)}${button(p.archived_at ? "Қалпына келтіру" : "Оқушыны архивтеу", "teacher:student-archive:" + p.id, "text-button")}</article>`).join("") || '<p class="empty-state">Оқушы табылмады.</p>'}</div></section>${!selected.archived_at ? `<details class="card"><summary>Оқушы қосу</summary><form data-form="student"><input type="hidden" name="classId" value="${selected.id}">${field("name", "Аты-жөні", "text", 'maxlength="120"')}${field("login", "Логин", "text", 'pattern="s[a-z0-9_-]{3,30}" placeholder="student01" autocomplete="off"')}${field("password", "Алғашқы құпиясөз", "password", 'minlength="8" autocomplete="new-password"')}<p class="field-hint">Логин s әрпінен басталады. Құпиясөз кемінде 8 таңба.</p><button>Оқушы қосу</button></form></details>` : ""}`;
}
export function classroomView(w, { esc, field, button, name }) {
  const selected = w.classes.find((c) => c.id === classroomFilters.classId);
  const visibleClasses = w.classes.filter(
    (c) => Boolean(c.archived_at) === Boolean(classroomFilters.archive),
  );
  function classEditor(c) {
    return `<details class="crud-editor"><summary>Сыныпты өңдеу</summary><form data-form="class-edit" data-id="${c.id}"><label>Сынып атауы<input name="name" required maxlength="80" value="${esc(c.name)}"></label><label>Оқу деңгейі<select name="grade">${[1, 2, 3, 4].map((g) => `<option value="${g}" ${g === c.grade ? "selected" : ""}>${g}-сынып</option>`).join("")}</select></label><button>Өзгерістерді сақтау</button></form><p class="field-hint">Тапсырмалар тіркелген сыныптың оқу деңгейін өзгертуге болмайды.</p></details>`;
  }
  function studentEditor(id) {
    return `<div class="student-account-actions"><details class="crud-editor"><summary>${esc(name(id))}: аккаунтты өңдеу</summary><form data-form="student-edit" data-id="${id}"><label>Логин<input name="login" required disabled pattern="s[a-z0-9_\\-]{3,30}" autocapitalize="none" spellcheck="false" autocomplete="off"></label><small role="status"></small><label>Аты-жөні<input name="name" required maxlength="120" value="${esc(name(id))}"></label><label>Жаңа құпиясөз<input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="Өзгерту қажет болса ғана"></label><button disabled>Өзгерістерді сақтау</button></form></details>${button(icon("trash") + " Оқушыны жою", "student-delete:" + id, "danger-button")}</div>`;
  }
  return (
    renderClassroom(
      w,
      { esc, field, button, name },
      selected,
      visibleClasses,
      classEditor,
      studentEditor,
    ) +
    (selected
      ? teacherLevels(w, selected.id, esc)
      : `<div data-unassigned-region>${w.unassignedLoaded === false ? '<p class="field-hint" role="status">Сыныпсыз оқушылар тізімі жүктелуде…</p>' : unassignedStudents(w, esc, studentEditor)}</div>`)
  );
}
function unassignedStudents(w, esc, studentEditor) {
  const students = w.unassigned || [],
    classes = w.classes.filter((c) => !c.archived_at);
  if (!students.length)
    return w.unassignedError
      ? `<p class="field-hint">${esc(w.unassignedError)}</p>`
      : "";
  return `<section class="card unassigned-students"><h2>Сыныпсыз оқушылар</h2><p>Бұл аккаунттар сақталған. Жаңа аккаунт ашпай, оқушыны сыныпқа қосыңыз.</p>${students.map((p) => `<article class="teacher-work"><h3>${esc(p.full_name)}</h3><p class="field-hint">Логин: ${esc(p.login)}</p>${classes.length ? `<form data-form="student-assign" data-id="${p.id}"><label>Қосылатын сынып<select name="classId" required>${classes.map((c) => `<option value="${c.id}">${esc(c.name)} · ${c.grade}-сынып</option>`).join("")}</select></label><button>Сыныпқа қосу</button></form>` : "<p>Алдымен жоғарыдан сынып ашыңыз. Содан кейін осы оқушыны оған қоса аласыз.</p>"}${studentEditor(p.id)}</article>`).join("")}</section>`;
}

export function bindStudentLoginEditor(app, api) {
  app.addEventListener(
    "toggle",
    async ({ target }) => {
      if (!target.open) return;
      const form = target.querySelector(
        ':scope > form[data-form="student-edit"]',
      );
      if (!form || form.dataset.loginState) return;
      const status = form.querySelector('[role="status"]');
      form.dataset.loginState = "loading";
      status.textContent = "Логин жүктелуде…";
      try {
        const { login } = await api("/students/" + form.dataset.id + "/login", {
          method: "GET",
        });
        form.elements.login.defaultValue = login;
        form.elements.login.disabled = false;
        form.querySelector("button").disabled = false;
        form.dataset.loginState = "ready";
        status.textContent = "";
      } catch (error) {
        delete form.dataset.loginState;
        status.textContent =
          error.message + " Қайталау үшін форманы жауып, қайта ашыңыз.";
      }
    },
    true,
  );
}

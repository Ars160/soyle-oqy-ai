import { icon } from "./design.js";
import { MONTHS, MONTH_LABELS, readingGrade } from "../services/learning.js";
import { approvedMonthlyReading } from "../services/monthly-reading.js";
import { finalMayGrade } from "../services/monitor-grades.js";
export const measurementKey = (
  classId,
  year,
  studentId,
  month,
  basis = "legacy",
) =>
  `${classId}:${year}:${studentId}:${month}${basis === "legacy" ? "" : ":" + basis}`;
export function measurementValue(w, state, classroom, studentId, month) {
  return measurementEntry(w, state, classroom, studentId, month).value;
}
export function measurementEntry(w, state, classroom, studentId, month) {
  const key = measurementKey(
    classroom.id,
    state.year,
    studentId,
    month,
    state.measurementBasis || "legacy",
  );
  if (Object.hasOwn(state.measurementDraft || {}, key)) {
    const raw = state.measurementDraft[key];
    return { value: raw === "" ? null : Number(raw), origin: "draft" };
  }
  const manual = (w.measurements || []).find(
    (r) =>
      r.student_id === studentId &&
      r.school_year === state.year &&
      r.month === month &&
      (r.measurement_basis || "legacy") ===
        (state.measurementBasis || "legacy"),
  );
  if (manual) return { value: manual.wpm, origin: "manual" };
  if (state.measurementBasis === "correct_60s") {
    const auto = approvedMonthlyReading(
      w,
      studentId,
      classroom.id,
      state.year,
      month,
    );
    if (auto) return { ...auto, origin: "review" };
  }
  return { value: null, origin: null };
}
export function monitorFilters(w, state, classroom, rows, selected, esc) {
  return `<div class="monitor-filter-panel"><div class="monitor-field-grid"><label>Сынып<select data-feature="classId">${w.classes.map((item) => `<option value="${item.id}" ${item.id === classroom.id ? "selected" : ""}>${esc(item.name)} · ${item.grade}-сынып</option>`).join("")}</select></label><label>Оқу жылы<input type="number" data-feature="year" min="2020" max="2100" value="${state.year}"></label><label>Оқушы<select data-feature="monitorStudent" ${!rows.length ? "disabled" : ""}>${rows.length ? rows.map((r) => `<option value="${r.id}" ${r.id === selected?.id ? "selected" : ""}>${esc(r.name)}</option>`).join("") : "<option>Оқушы тіркелмеген</option>"}</select></label></div><div class="monitor-options"><label class="monitor-option"><input type="checkbox" data-feature="anonymous" ${state.anonymous ? "checked" : ""}><span>Аты-жөнін жасыру</span></label><label class="monitor-option"><input type="checkbox" data-feature="demo" ${state.demo ? "checked" : ""}><span>Мысал деректер</span></label><span class="data-mode ${state.demo ? "is-demo" : ""}"><span></span>${state.demo ? "Мысал режимі" : "Нақты деректер"}</span></div></div>`;
}
export function measurementEditor(
  rows,
  classroom,
  state,
  teacher,
  { esc, button },
) {
  const editable = teacher && !state.demo;
  const unit =
    state.measurementBasis === "correct_60s"
      ? "дұрыс сөз / 60 сек"
      : "бұрынғы көрсеткіш";
  const dirty = Object.keys(state.measurementDraft || {}).some(
    (k) =>
      k.startsWith(`${classroom.id}:${state.year}:`) &&
      (k.split(":")[4] || "legacy") === (state.measurementBasis || "legacy"),
  );
  const hint = dirty
    ? "Сақталмаған өзгерістер бар."
    : state.demo
      ? "Мысал көрсеткіштер базаға сақталмайды."
      : "Айлық көрсеткіш пен бағаны өзгертіп, сақтауды басыңыз.";
  const gradeCell = (r) => {
    const suggested =
      state.measurementBasis === "correct_60s" || state.importedSource
        ? readingGrade(r.values[7], 5, classroom.grade)
        : null;
    if (!editable || !state.gradingReady)
      return (
        finalMayGrade(
          r,
          classroom,
          state.measurementBasis,
          state.importedSource,
        ) ?? "—"
      );
    return `<select data-calculated="${suggested ?? ""}" data-measurement="grade" name="${r.id}:grade" aria-label="${esc(r.name)}: мамыр бағасы"><option value="" ${r.teacherGrade == null ? "selected" : ""}>${suggested == null ? "Баға қойылмаған" : "Авто: " + suggested}</option>${[2, 3, 4, 5].map((g) => `<option value="${g}" ${r.teacherGrade === g ? "selected" : ""}>${g}</option>`).join("")}</select>`;
  };
  const table = `<div class="table-scroll measurements-scroll" role="region" aria-label="Айлық оқу көрсеткіштері" tabindex="0"><table id="monitorTable" class="measurements-table"><thead><tr><th scope="col">Оқушы</th>${MONTH_LABELS.map((m) => `<th scope="col">${m}</th>`).join("")}<th scope="col">Өсу</th><th scope="col">Мамыр бағасы</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${esc(r.name)}</th>${r.values.map((n, i) => `<td>${editable ? `<input data-measurement="${MONTHS[i]}" type="number" inputmode="numeric" aria-label="${esc(r.name)}: ${MONTH_LABELS[i]}, ${unit}" ${r.automatic?.[i] ? `data-measurement-name="${r.id}:${MONTHS[i]}" title="Мұғалім тексерген толық 60 секундтық жұмыстан алынды. Өзгертсеңіз, қолмен енгізілген мән сақталады."` : `name="${r.id}:${MONTHS[i]}"`} min="0" max="300" step="1" placeholder="—" value="${n ?? ""}">` : (n ?? "—")}</td>`).join("")}<td class="numeric-cell">${r.values[0] !== null && r.values[7] !== null ? r.values[7] - r.values[0] : "—"}</td><td class="numeric-cell">${gradeCell(r)}</td></tr>`).join("")}</tbody></table></div>`;
  return `<section class="measurement-section"><div class="measurement-heading"><div><h3>Оқушылардың оқу көрсеткіштері</h3><p>${rows.length} оқушы · ${state.year}–${state.year + 1} оқу жылы</p></div><span class="measurement-unit">${state.measurementBasis === "correct_60s" ? "60 секундта дұрыс оқылған сөз" : "Бұрынғы көрсеткіш (негізі белгісіз)"}</span></div>${rows.length ? `<p class="table-scroll-hint">${icon("arrow")}<span>Қалған айларды көру үшін кестені көлденең жылжытыңыз.</span></p>` : '<div class="empty-state"><p>Бұл сыныпта оқушы жоқ.</p></div>'}<form data-form="measurements" data-class="${classroom.id}" data-year="${state.year}" data-basis="${state.measurementBasis || "legacy"}" data-source="${state.importedSource ? "legacy-demo" : "manual"}">${table}${editable && rows.length ? `<div class="monitor-savebar"><p class="save-state ${dirty ? "is-dirty" : ""}" role="status">${icon(dirty ? "clock" : "check")}<span>${hint}</span></p><button type="submit" class="measurement-save">${icon("check")}<span>Өзгерістерді сақтау</span></button></div>` : ""}</form><footer class="monitor-exportbar"><div><strong>Есепті жүктеу</strong><p>${state.demo || state.importedSource ? "Файлда мысал деректер екені белгіленеді." : "Кестені жүктеңіз немесе PDF ретінде сақтаңыз."}</p></div><div class="report-actions">${button(icon("grid") + "<span>Excel (CSV)</span>", "feature:monitor-csv", "outline report-button")}${button(icon("book") + "<span>PDF / басып шығару</span>", "feature:print", "outline report-button")}</div></footer></section>`;
}

import { monthlyTeacherGrade } from "../services/monitor-grades.js";
import { MONTHS, MONTH_LABELS, readingGrade } from "../services/learning.js";
import {
  monitorFilters,
  measurementEditor,
  measurementValue,
} from "./monitor-controls.js";
const SHORT = ["Қаз", "Қар", "Жел", "Қаң", "Ақп", "Нау", "Сәу", "Мам"];
export function measurementSummary(values) {
  const measured = values
    .map((v, i) => (Number.isFinite(v) ? i : -1))
    .filter((i) => i >= 0);
  const first = measured[0],
    last = measured.at(-1);
  return {
    count: measured.length,
    latest: last === undefined ? null : values[last],
    latestMonth: last === undefined ? null : MONTH_LABELS[last],
    growth: measured.length < 2 ? null : values[last] - values[first],
  };
}
export function monthlyAverage(rows) {
  return MONTHS.map((_, i) => {
    const values = rows
      .map((r) => r.values[i])
      .filter((v) => Number.isFinite(v));
    return values.length
      ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) /
          10
      : null;
  });
}
export function readingChart(
  values,
  { esc, title, interactive = false, selected = -1, unit = "сөз/мин" } = {},
) {
  const valid = values
      .map((v, i) => (Number.isFinite(v) ? i : null))
      .filter((i) => i !== null),
    last = valid.at(-1);
  const max = Math.max(
      120,
      Math.ceil(Math.max(0, ...values.filter(Number.isFinite)) / 20) * 20,
    ),
    left = 56,
    bottom = 256,
    top = 32,
    step = 120;
  const x = (i) => left + i * step,
    y = (v) => bottom - (v / max) * (bottom - top);
  const grid = Array.from({ length: 6 }, (_, i) => ((i + 1) * max) / 6)
    .map(
      (v) =>
        `<line x1="${left}" y1="${y(v)}" x2="920" y2="${y(v)}" stroke="#dce8e9"/><text x="38" y="${y(v) + 5}" text-anchor="end">${Math.round(v)}</text>`,
    )
    .join("");
  const lines = values
    .slice(1)
    .map((v, i) =>
      Number.isFinite(v) && Number.isFinite(values[i])
        ? `<line x1="${x(i)}" y1="${y(values[i])}" x2="${x(i + 1)}" y2="${y(v)}" stroke="#0a8b76" stroke-width="5"/>`
        : "",
    )
    .join("");
  const points = valid
    .map(
      (i) =>
        `<circle cx="${x(i)}" cy="${y(values[i])}" r="${i === last ? 10 : 7}" fill="${i === last ? "#d9a441" : "#0a8b76"}" stroke="${i === selected ? "#164e63" : "white"}" stroke-width="${i === selected ? 4 : 2}" ${interactive ? `role="button" tabindex="0" data-action="feature:month:${i}" aria-label="${MONTH_LABELS[i]}: ${values[i]} сөз/мин"` : ""}><title>${MONTH_LABELS[i]}: ${values[i]} сөз/мин</title></circle>`,
    )
    .join("");
  return `<div class="reading-chart" tabindex="0" role="region" aria-label="${esc(title)}: көлденең жылжытуға болады"><svg viewBox="0 0 960 320" role="group" aria-label="${esc(title)}"><title>${esc(title)}</title><text x="12" y="18">${esc(unit)}</text>${grid}<path d="M${left} ${top}V${bottom}H920" fill="none" stroke="#a8c3bf"/>${lines}${points}${SHORT.map((m, i) => `<text x="${x(i)}" y="290" text-anchor="middle">${m}</text>`).join("")}${!valid.length ? '<text x="480" y="150" text-anchor="middle" fill="#647c86">Әзірге өлшеу деректері жоқ</text>' : ""}</svg></div>`;
}
export function normTable() {
  return `<h3>📚 4-сынып оқу жылдамдығының нормасы (сөз/мин)</h3><div class="table-scroll"><table class="norm-table"><thead><tr><th>Баға</th><th>1-тоқсан</th><th>2-тоқсан</th><th>3-тоқсан</th><th>4-тоқсан</th></tr></thead><tbody><tr><td>5</td><td>80+</td><td>90+</td><td>95+</td><td>105+</td></tr><tr><td>4</td><td>70–79</td><td>80–89</td><td>85–94</td><td>95–104</td></tr><tr><td>3</td><td>55–69</td><td>70–79</td><td>75–84</td><td>85–94</td></tr><tr><td>2</td><td>54 және төмен</td><td>69 және төмен</td><td>74 және төмен</td><td>84 және төмен</td></tr></tbody></table></div><p class="muted">Айлар тоқсандарға бөлінген: қазан — 1; қараша–желтоқсан — 2; қаңтар–наурыз — 3; сәуір–мамыр — 4. Баға шекаралары тұтас санды бағалау үшін 80/90/95/105-тен басталады.</p>`;
}
export function monitorView(w, s, { esc, button, metric }) {
  const teacher = w.profile.role === "teacher",
    c = w.classes.find((c) => c.id === s.classId) || w.classes[0];
  if (!c) return "<p>Алдымен сынып ашыңыз.</p>";
  const roster = w.profiles.filter(
    (p) =>
      p.role === "student" &&
      w.members.some((m) => m.class_id === c.id && m.student_id === p.id),
  );
  const rows = roster.map((p, i) => ({
    id: p.id,
    name: s.anonymous ? "Оқушы " + String(i + 1).padStart(2, "0") : p.full_name,
    teacherGrade: monthlyTeacherGrade(w, s, c, p.id),
    values: MONTHS.map((month, j) =>
      s.demo
        ? 35 + ((i * 7) % 30) + j * (4 + (i % 4))
        : measurementValue(w, s, c, p.id, month),
    ),
  }));
  const row = rows.find((r) => r.id === s.monitorStudent) || rows[0],
    v = row?.values || Array(8).fill(null);
  const avg = monthlyAverage(rows),
    selected = Number.isInteger(s.monitorPoint) ? s.monitorPoint : -1;
  const summary = measurementSummary(v);
  const covered = rows.filter((r) => r.values.some(Number.isFinite)).length;
  const latestAverage = measurementSummary(avg);
  const overview = `<div class="monitor-current-summary"><h3>Қазіргі нәтиже</h3><p>Таңдалған оқушының соңғы өлшеуі және қолда бар деректер бойынша өсуі.</p><div class="grid">${metric(summary.latest ?? "—", summary.latestMonth ? `${summary.latestMonth}, сөз/мин` : "Соңғы өлшеу жоқ")}${metric(summary.growth === null ? "—" : `${summary.growth > 0 ? "+" : ""}${summary.growth}`, "Бірінші өлшеуден бергі өсу")}${metric(`${summary.count}/8`, "Өлшенген ай")}${metric(`${covered}/${rows.length}`, "Дерегі бар оқушылар")}</div><p class="monitor-coverage">Сыныптың соңғы орташа нәтижесі: <strong>${latestAverage.latest ?? "—"} сөз/мин</strong>${latestAverage.latestMonth ? ` · ${latestAverage.latestMonth}` : ""}. Орташа мән тек өлшеуі бар оқушылардан есептеледі.</p></div>`;
  const detail =
    selected >= 0 && selected < 8
      ? `${MONTH_LABELS[selected]}: ${v[selected] === null ? "Өлшеу дерегі жоқ" : v[selected] + " сөз/мин" + (c.grade === 4 ? " · Баға: " + readingGrade(v[selected], MONTHS[selected], 4) : "")}`
      : "Диаграммадағы нүктені басып, айлық нәтижені қараңыз.";
  return `<section class="reading-monitor"><h2>📈 Оқу жылдамдығының мониторингі · ${esc(c.name)} · ${s.year}–${s.year + 1}</h2>${monitorFilters(w, s, c, rows, row, esc)}<p class="muted">${s.demo ? "ДЕМОНСТРАЦИЯ: құрастырылған көрсеткіштер, базаға сақталмайды." : "Нақты өлшеу деректері. Бос айлар графикте толтырылмайды."}</p>${overview}${c.grade === 4 ? normTable() : '<p class="muted">Бастапқы прототипте 1–3 сыныпқа баға нормалары берілмеген.</p>'}<h3>${esc(row?.name || "Оқушы")} · жеке даму картасы</h3>${readingChart(v, { esc, title: "Жеке оқу жылдамдығы", interactive: true, selected })}<p class="month-detail" role="status">${esc(detail)}</p><h3>📊 Сыныптың жалпы көрсеткіштері · қазан–мамыр</h3>${readingChart(avg, { esc, title: "Сыныптың орташа оқу жылдамдығы" })}${measurementEditor(rows, c, { ...s, gradingReady: w.gradingReady }, teacher, { esc, button })}</section>`;
}

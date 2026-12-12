import test from "node:test";
import {
  readingHistory,
  readingProgress,
} from "../src/pages/progress-reading.js";
import assert from "node:assert/strict";
import {
  readingChart,
  monthlyAverage,
  monitorView,
  measurementSummary,
} from "../src/pages/monitor.js";
import {
  measurementValue,
  measurementKey,
  measurementEditor,
} from "../src/pages/monitor-controls.js";
const esc = (v) =>
  String(v ?? "").replace(
    /[<>&"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c],
  );
test("reading progress uses corrected text, real durations and dated student-only history", () => {
  const w = {
    tasks: [
      { id: "r", kind: "read", content: "Күн жылы", title: "<Text>" },
      { id: "s", kind: "speak" },
    ],
    submissions: [
      {
        id: "old",
        student_id: "a",
        task_id: "r",
        transcript: "Күн",
        duration: 60,
        created_at: "2026-10-01",
      },
      {
        id: "new",
        student_id: "a",
        task_id: "r",
        transcript: "басқа сөз",
        duration: 30,
        created_at: "2026-11-01",
      },
      {
        id: "speak",
        student_id: "a",
        task_id: "s",
        transcript: "Күн",
        duration: 10,
      },
      {
        id: "other",
        student_id: "b",
        task_id: "r",
        transcript: "Күн",
        duration: 10,
      },
    ],
    reviews: [{ submission_id: "new", corrected_text: "Күн жылы" }],
  };
  const history = readingHistory(w, "a");
  assert.equal(history.length, 2);
  assert.equal(history[0].submission.id, "new");
  assert.equal(history[0].metrics.wpm, 4);
  assert.equal(history[0].metrics.accuracy, 100);
  const html = readingProgress(w, "a", {
    esc,
    date: (x) => x,
    metric: (v, l) => `<div>${v} ${l}</div>`,
  });
  assert.match(html, /2026-11-01/);
  assert.match(html, /2 Соңғы оқылған сөз саны/);
  assert.match(html, /30 секундта 2 сөз оқылды/);
  assert.match(html, /Болжам:.*шамамен 4 сөз/);
  assert.match(html, /&lt;Text&gt;/);
  assert.match(
    readingProgress(w, "missing", { esc }),
    /Әзірге орындалған оқу тапсырмасы жоқ/,
  );
  w.submissions[1].duration = 0;
  assert.equal(readingHistory(w, "a")[0].metrics, null);
});
test("current analytics use the latest available month rather than waiting for May", () => {
  assert.deepEqual(
    measurementSummary([null, 0, 25, null, null, null, null, null]),
    {
      count: 2,
      latest: 25,
      latestMonth: "Желтоқсан",
      growth: 25,
    },
  );
  assert.deepEqual(measurementSummary(Array(8).fill(null)), {
    count: 0,
    latest: null,
    latestMonth: null,
    growth: null,
  });
  assert.equal(measurementSummary([null, 40, null]).growth, null);
});
test("chart preserves gaps, zero values and accessible clickable months", () => {
  const html = readingChart([0, 40, null, 60, null, null, null, 80], {
    esc,
    title: "Student chart",
    interactive: true,
    selected: 1,
  });
  assert.equal((html.match(/<circle /g) || []).length, 4);
  assert.equal(
    (html.match(/stroke="#0a8b76" stroke-width="5"/g) || []).length,
    1,
  );
  assert.match(html, /data-action="feature:month:0"/);
  assert.match(html, /tabindex="0"/);
  assert.match(html, /fill="#d9a441"/);
  assert.doesNotMatch(html, /NaN|undefined/);
});
test("class mean excludes missing values and includes zero", () => {
  assert.deepEqual(
    monthlyAverage([{ values: [0, 20] }, { values: [40, null] }]),
    [20, 20, null, null, null, null, null, null],
  );
});
test("monitor shows norms, selected student and correct point detail", () => {
  const w = {
    profile: { role: "teacher" },
    classes: [{ id: "c", name: "4A", grade: 4 }],
    profiles: [{ id: "a", role: "student", full_name: "<Student>" }],
    members: [{ class_id: "c", student_id: "a" }],
    measurements: [{ student_id: "a", school_year: 2026, month: 10, wpm: 80 }],
  };
  const state = {
    classId: "c",
    year: 2026,
    monitorStudent: "a",
    monitorPoint: 0,
  };
  const html = monitorView(w, state, {
    esc,
    button: (t, a) => `<button data-action="${a}">${t}</button>`,
    metric: (v, l) => `<div>${v} ${l}</div>`,
  });
  assert.match(html, /4-сынып оқу жылдамдығының нормасы/);
  assert.match(html, /80 сөз\/мин · Баға: 5/);
  assert.match(html, /&lt;Student&gt;/);
  assert.doesNotMatch(html, /<Student>/);
  assert.match(html, /name="a:10"/);
  assert.equal((html.match(/viewBox="0 0 960 320"/g) || []).length, 2);
});
test("pending measurements survive redraws and remain isolated by class and year", () => {
  const w = {
    measurements: [{ student_id: "a", school_year: 2026, month: 10, wpm: 5 }],
  };
  const state = {
    year: 2026,
    measurementDraft: {
      [measurementKey("c", 2026, "a", 10)]: "0",
      [measurementKey("c", 2026, "a", 11)]: "",
    },
  };
  assert.equal(measurementValue(w, state, { id: "c" }, "a", 10), 0);
  assert.equal(measurementValue(w, state, { id: "c" }, "a", 11), null);
  assert.equal(measurementValue(w, state, { id: "other" }, "a", 10), 5);
  assert.equal(
    measurementValue(w, { ...state, year: 2027 }, { id: "c" }, "a", 10),
    null,
  );
});
test("saving and report exports are separate groups with one primary action", () => {
  const html = measurementEditor(
    [
      {
        id: "a",
        name: "Student",
        values: [5, 10, 50, null, null, null, null, null],
      },
    ],
    { id: "c", grade: 4 },
    { year: 2026, measurementDraft: {} },
    true,
    {
      esc,
      button: (t, a, c) =>
        `<button class="${c}" data-action="${a}">${t}</button>`,
    },
  );
  assert.match(html, /class="monitor-savebar"/);
  assert.match(html, /class="monitor-exportbar"/);
  assert.match(html, /class="report-actions"/);
  assert.match(html, /class="outline report-button"/);
  assert.match(html, /inputmode="numeric"/);
  assert.match(html, /scope="row"/);
  assert.ok(
    html.indexOf("</form>") < html.indexOf('class="monitor-exportbar"'),
  );
  assert.doesNotMatch(html, /<div class="row">/);
});

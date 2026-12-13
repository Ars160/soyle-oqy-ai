// Local, synthetic-data visual review. No authentication or external writes.
import { createServer } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import WebSocket from "ws";

const output = path.resolve(".qa");
const wav = Buffer.alloc(44 + 32000);
wav.write("RIFF", 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write("data", 36);
wav.writeUInt32LE(32000, 40);
const qaAudioSource = "data:audio/wav;base64," + wav.toString("base64");
const requireCardImage = await readFile("src/data/cards.json", "utf8");
await mkdir(output, { recursive: true });
const vite = await createServer({
  server: { host: "127.0.0.1", port: 5187, strictPort: true },
  appType: "custom",
});
const { createViews } = await vite.ssrLoadModule("/src/pages/views.js");
const { shellHeader } = await vite.ssrLoadModule("/src/pages/design.js");
const { feedbackMarkup } = await vite.ssrLoadModule(
  "/src/services/feedback.js",
);
const { featureState, featureView } = await vite.ssrLoadModule(
  "/src/pages/features.js",
);
const { studentState } = await vite.ssrLoadModule("/src/pages/student.js");
const { classroomFilters } = await vite.ssrLoadModule(
  "/src/pages/classroom.js",
);
const { teacherState } = await vite.ssrLoadModule("/src/pages/teacher.js");
featureState.year = 2026;
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const students = [
  "Әбілқайыр Нұрмұхаммед Бақытжанұлы",
  "Аружан Әбдірахманқызы",
  "Мәдина Оразбек",
].map((full_name, i) => ({ id: `student${i}`, full_name, role: "student" }));
const sample = {
  featuresReady: true,
  learningReady: true,
  levels: [],
  wordProgress: [
    {
      vocabulary_id: "word0",
      student_id: "student0",
      streak: 1,
      mastered: false,
    },
  ],
  rewards: [
    {
      id: "reward",
      student_id: "student0",
      class_id: "class",
      source_type: "word",
      source_id: "word0",
      proposed_points: 10,
      points: 0,
      status: "pending",
      created_at: "2026-12-11T10:00:00Z",
      feedback: "",
    },
  ],
  leaderboard: [
    {
      student_id: "student1",
      full_name: students[1].full_name,
      points: 50,
      place: 1,
    },
    {
      student_id: "student0",
      full_name: students[0].full_name,
      points: 30,
      place: 2,
    },
    {
      student_id: "student2",
      full_name: students[2].full_name,
      points: 10,
      place: 3,
    },
  ],
  classes: [{ id: "class", grade: 4, name: "4 Ә — қазақ тілі және әдебиеті" }],
  profiles: students,
  members: students.map((p) => ({ class_id: "class", student_id: p.id })),
  tasks: [
    {
      id: "READ-G4-01",
      kind: "read",
      grade: 4,
      title: "Туған өлкенің табиғаты және оны қорғау",
      content:
        "Біздің туған өлкеміз өте көркем. Балалар табиғатты аялап, ағаштарды күтіп өсіреді.",
      published: true,
    },
  ],
  submissions: students.flatMap((p, i) =>
    [0, 1, 2].map((n) => ({
      id: `sub${i}-${n}`,
      student_id: p.id,
      class_id: "class",
      task_id: "READ-G4-01",
      duration: i === 0 && n === 2 ? 21 : 60,
      transcript: "Біздің туған өлкеміз өте көркем. Балалар табиғатты аялап",
      source: "speech-to-text",
      created_at: `2026-${String(10 + n).padStart(2, "0")}-05T10:00:00Z`,
    })),
  ),
  reviews: [],
  vocabulary: students.map((p, i) => ({
    id: `word${i}`,
    student_id: p.id,
    word: "Қамқорлық",
    example: "Табиғатқа қамқорлық жасаймыз.",
    status: "learning",
  })),
  exercises: [],
  overrides: [],
  legacy: [],
  measurements: students.flatMap((p, i) =>
    [10, 11, 12, 1, 2, 3, 4, 5].map((month, n) => ({
      student_id: p.id,
      class_id: "class",
      school_year: 2026,
      month,
      wpm: 35 + i * 6 + n * 7,
    })),
  ),
};
sample.vocabulary.push(
  {
    id: "word-known",
    student_id: "student0",
    word: "Білім",
    example: "Білім — болашаққа жол.",
    status: "mastered",
  },
  {
    id: "word-new",
    student_id: "student0",
    word: "Достық",
    example:
      "Достық пен қамқорлық адамдарды жақындастырады. Біз достарымызға көмектесіп, бірге кітап оқып, жаңа сөздерді үйренеміз. Әр күн сайын бір-бірімізге қолдау көрсетеміз.",
    status: "new",
  },
);
if (process.argv.includes("--review-time"))
  sample.reviews.push({
    submission_id: "sub0-2",
    corrected_text: sample.submissions.find((s) => s.id === "sub0-2")
      .transcript,
    feedback: "Жақсы оқыдың. Жаттығуды жалғастыр.",
    updated_at: "2026-12-12T19:15:00Z",
  });
const styles = await Promise.all(
  [
    "base",
    "mvp",
    "design",
    "refinements",
    "feedback",
    "student",
    "student-results",
    "word-study",
    "dictionary-layout",
    "student-profile",
    "teacher",
    "audio-player",
  ].map((n) => readFile(`src/styles/${n}.css`, "utf8")),
);
vite.middlewares.use((req, res, next) => {
  if (!req.url.startsWith("/visual-review")) return next();
  const url = new URL(req.url, "http://127.0.0.1");
  const role = url.searchParams.get("role") || "teacher",
    page = url.searchParams.get("page") || "home";
  const actualPage =
    page === "audio-minute"
      ? "minute-task"
      : page === "audio-task"
        ? "task"
        : page === "audio-legacy"
          ? "transfer"
          : page.startsWith("assessment-")
            ? "review:sub0-0"
            : page === "class-detail"
              ? "class"
              : page.startsWith("analytics-")
                ? "analytics"
                : ["study", "review-words", "write"].includes(page)
                  ? "vocab"
                  : page;
  classroomFilters.classId = page === "class-detail" ? "class" : "";
  classroomFilters.query = "";
  classroomFilters.archive = false;
  teacherState.classId = ["analytics-class", "analytics-student"].includes(page)
    ? "class"
    : "";
  teacherState.studentId = page === "analytics-student" ? "student0" : "";
  teacherState.measurementBasis =
    page === "analytics-legacy" ? "legacy" : "correct_60s";
  if (page === "analytics-legacy") teacherState.classId = "class";
  Object.assign(studentState, {
    tab:
      page === "review-words"
        ? "review"
        : page === "study"
          ? "study"
          : page === "write"
            ? "write"
            : "words",
    selected: ["word0"],
    wordId: "word0",
    revealed: ["study", "review-words"].includes(page),
    result: null,
    draft: "",
  });
  const workspace = {
    ...sample,
    profile:
      role === "teacher"
        ? { id: "teacher", role, full_name: "Айгүл Мұхамеджанқызы" }
        : students[0],
  };
  if (process.argv.includes("--grades")) {
    workspace.gradingReady = true;
    workspace.assessmentReady = true;
    workspace.measurements = sample.measurements.map((m, i) => ({
      ...m,
      measurement_basis: page === "analytics-legacy" ? "legacy" : "correct_60s",
      teacher_grade: m.month === 5 ? 4 : null,
    }));
    if (page === "analytics-legacy")
      workspace.legacy = [
        {
          class_id: "class",
          payload: {
            kind: "monitor_import",
            source_kind: "demo",
            school_year: 2025,
          },
        },
      ];
  }
  if (page === "audio-legacy")
    workspace.legacy = ["archive-a", "archive-b"].map((id) => ({
      id,
      student_id: "student0",
      audio_path: "synthetic/" + id,
      payload: { title: "Жасанды архив жазбасы", duration: 2 },
    }));
  if (process.argv.includes("--basis")) {
    workspace.assessmentReady = true;
    workspace.measurements = sample.measurements.flatMap((m) => [
      { ...m, measurement_basis: "legacy" },
      { ...m, wpm: m.wpm + 10, measurement_basis: "correct_60s" },
    ]);
  }
  if (page.startsWith("assessment-")) {
    const kind = page === "assessment-picture" ? "speak" : "read";
    const taskId = page === "assessment-minute" ? "MIN-QA" : "READ-G4-01";
    workspace.tasks = sample.tasks.map((t) => ({
      ...t,
      id: taskId,
      kind,
      image:
        kind === "speak"
          ? "/" + JSON.parse(requireCardImage)[0].image_path
          : null,
    }));
    workspace.submissions = sample.submissions.map((s) => ({
      ...s,
      task_id: taskId,
    }));
  }
  const h = {
    esc,
    date: (v) => new Date(v).toLocaleDateString("kk-KZ"),
    button: (t, a, c = "") =>
      `<button type="button" class="${c}" data-action="${a}">${t}</button>`,
    field: (n, l, t = "text", x = "") =>
      `<label>${l}<input name="${n}" type="${t}" ${x}></label>`,
    card: (t, b) => `<section class="card"><h3>${t}</h3>${b}</section>`,
    metric: (v, l) =>
      `<div class="metric"><strong>${esc(v)}</strong><span>${l}</span></div>`,
    teacher: () => role === "teacher",
    name: (id) => students.find((p) => p.id === id)?.full_name || "Оқушы",
    task: (id) => workspace.tasks.find((t) => t.id === id),
    review: () => null,
  };
  const views = createViews(
    {
      workspace,
      page: actualPage,
      activeTask: sample.tasks[0],
      selectedStudent: "student0",
      aiConfigured: false,
      duration: page.startsWith("audio-") ? 2 : 0,
      recording: false,
      processing: false,
      blob: page.startsWith("audio-") ? {} : null,
      preview: page.startsWith("audio-") ? qaAudioSource : null,
      transcript: "",
    },
    h,
  );
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    `<!doctype html><html lang="kk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DEMO visual QA</title><style>${styles.join("\n")}</style><body><div id="app" class="app has-session role-${role}">${shellHeader(workspace, actualPage, esc)}<main id="main-content" class="content page-${page}"><p style="font-size:12px;color:#526746">ТЕКСЕРУ ҮЛГІСІ · Барлық дерек жасанды</p>${page === "audio-legacy" ? featureView("transfer", workspace, h) : views.content()}</main>${views.nav()}</div><pre id="qa-report" hidden></pre><script>addEventListener('load',()=>setTimeout(()=>{const vw=document.documentElement.clientWidth;const issues=[...document.querySelectorAll('main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>vw+2&&!e.closest('.table-scroll')&&getComputedStyle(e).position!=='fixed'}).map(e=>({expectedContained:!!e.closest(".reading-chart,.learning-art"),tag:e.tagName,cls:e.className,left:Math.round(e.getBoundingClientRect().left),right:Math.round(e.getBoundingClientRect().right)}));document.querySelector('#qa-report').textContent=JSON.stringify({width:innerWidth,bodyWidth:document.documentElement.scrollWidth,issues});},200));</script></body></html>`,
  );
});
await vite.listen();
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const results = [];
const chromeProcess = spawn(
  chrome,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=9339",
    `--user-data-dir=${path.join(output, "cdp-profile-expanded")}`,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let ws;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  let version;
  for (let i = 0; i < 40; i++) {
    try {
      version = await fetch("http://127.0.0.1:9339/json/version", {
        signal: AbortSignal.timeout(1000),
      }).then((r) => r.json());
      break;
    } catch {
      await pause(250);
    }
  }
  if (!version) throw new Error("Local Chrome did not start");
  ws = new WebSocket(version.webSocketDebuggerUrl, { handshakeTimeout: 10000 });
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  let seq = 0;
  const pending = new Map();
  ws.on("message", (raw) => {
    const data = JSON.parse(raw);
    if (data.id) {
      const cb = pending.get(data.id);
      pending.delete(data.id);
      data.error
        ? cb?.reject(new Error(data.error.message))
        : cb?.resolve(data.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Browser timed out: ${method}`));
      }, 20000);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });
      ws.send(
        JSON.stringify({
          id,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        }),
      );
    });
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  for (const [role, page] of [
    ["teacher", "home"],
    ["student", "audio-minute"],
    ["student", "audio-task"],
    ["teacher", "audio-legacy"],
    ["teacher", "assessment-picture"],
    ["teacher", "assessment-reading"],
    ["teacher", "assessment-minute"],
    ["teacher", "analytics"],
    ["teacher", "analytics-class"],
    ["teacher", "analytics-student"],
    ["teacher", "analytics-legacy"],
    ["teacher", "class-detail"],
    ["teacher", "profile"],
    ["teacher", "class"],
    ["teacher", "monitor"],
    ["teacher", "review"],
    ["teacher", "review:sub0-0"],
    ["teacher", "progress"],
    ["teacher", "add"],
    ["teacher", "tasks"],
    ["teacher", "library"],
    ["teacher", "minute"],
    ["teacher", "showcase"],
    ["student", "home"],
    ["student", "profile"],
    ["student", "leaderboard"],
    ["student", "study"],
    ["student", "review-words"],
    ["student", "write"],
    ["student", "reading"],
    ["student", "speaking"],
    ["student", "vocab"],
    ["student", "exercises"],
    ["student", "awards"],
    ["student", "minute"],
    ["student", "monitor"],
    ["student", "task"],
    ["student", "progress"],
    ["student", "reading-result:sub0-0"],
    ["student", "results"],
  ]) {
    if (
      process.argv.includes("--grades") &&
      !(
        role === "teacher" &&
        ["analytics-class", "analytics-student", "analytics-legacy"].includes(
          page,
        )
      )
    )
      continue;
    if (
      process.argv.includes("--delete") &&
      !(role === "teacher" && ["class", "class-detail"].includes(page))
    )
      continue;
    if (process.argv.includes("--audio-standard") && !page.startsWith("audio-"))
      continue;
    if (!process.argv.includes("--audio-standard") && page.startsWith("audio-"))
      continue;
    if (
      process.argv.includes("--basis") &&
      !["analytics-class", "analytics-student", "analytics-legacy"].includes(
        page,
      )
    )
      continue;
    if (
      process.argv.includes("--assessment") &&
      !page.startsWith("assessment-")
    )
      continue;
    if (
      !process.argv.includes("--assessment") &&
      page.startsWith("assessment-")
    )
      continue;
    if (
      process.argv.includes("--teacher") &&
      !(
        role === "teacher" &&
        [
          "home",
          "class",
          "class-detail",
          "analytics",
          "analytics-class",
          "analytics-student",
          "profile",
          "tasks",
          "add",
          "minute",
          "library",
        ].includes(page)
      )
    )
      continue;
    if (
      process.argv.includes("--profile") &&
      !(role === "student" && ["home", "profile"].includes(page))
    )
      continue;
    if (
      process.argv.includes("--hover") &&
      !(role === "student" && page === "vocab")
    )
      continue;
    if (
      process.argv.includes("--dictionary") &&
      !(
        role === "student" &&
        ["vocab", "study", "review-words", "write"].includes(page)
      )
    )
      continue;
    if (
      process.argv.includes("--study") &&
      !(role === "student" && page === "study")
    )
      continue;
    if (
      process.argv.includes("--home") &&
      !(role === "student" && page === "home")
    )
      continue;
    if (
      process.argv.includes("--student-results") &&
      !(
        role === "student" &&
        ["home", "progress", "reading-result:sub0-0"].includes(page)
      )
    )
      continue;
    for (const [width, height] of [
      [390, 844],
      [1440, 1000],
    ]) {
      const name = `${role}-${page.replaceAll(":", "-")}-${width}`;
      await send(
        "Emulation.setDeviceMetricsOverride",
        { width, height, deviceScaleFactor: 1, mobile: width < 600 },
        sessionId,
      );
      await send(
        "Page.navigate",
        {
          url: `http://127.0.0.1:5187/visual-review?role=${role}&page=${page}`,
        },
        sessionId,
      );
      await pause(700);
      const { result } = await send(
        "Runtime.evaluate",
        {
          expression:
            "JSON.parse(document.querySelector('#qa-report').textContent)",
          returnByValue: true,
        },
        sessionId,
      );
      const report = result.value || { error: "DOM report missing" };
      if (process.argv.includes("--grades")) {
        const gradeUi = await send(
          "Runtime.evaluate",
          {
            expression: `(()=>{const select=document.querySelector('[data-measurement="grade"]');if(!select)return false;select.closest('details').open=true;select.scrollIntoView({block:'center',inline:'center'});const prior=select.value;select.value='5';select.dispatchEvent(new Event('input',{bubbles:true}));return {prior,changed:select.value,enabled:!select.disabled,pageOverflow:document.documentElement.scrollWidth>innerWidth};})()`,
            returnByValue: true,
          },
          sessionId,
        );
        report.gradeEditor = gradeUi.result.value;
        if (
          !report.gradeEditor ||
          report.gradeEditor.prior !== "4" ||
          report.gradeEditor.changed !== "5" ||
          !report.gradeEditor.enabled ||
          report.gradeEditor.pageOverflow
        )
          throw new Error("Grade selector regression");
        const screen = await send(
          "Page.captureScreenshot",
          { format: "png" },
          sessionId,
        );
        await writeFile(
          path.join(output, `grade-editor-${width}.png`),
          Buffer.from(screen.data, "base64"),
        );
      }
      if (process.argv.includes("--delete")) {
        const ui = await send(
          "Runtime.evaluate",
          {
            expression: `(async()=>{
          const {confirmEntityDeletion}=await import('/src/pages/delete-dialog.js');
          const preview={kind:'class',label:'1 А · Демо',counts:{students:8,works:24,words:48,measurements:88}};
          window.qaDeletePromise=confirmEntityDeletion(preview);
          const d=document.querySelector('.delete-dialog');
          const initial=d.querySelector('[type=submit]').disabled;
          d.querySelector('[data-delete-cancel]').click();
          const cancelled=await window.qaDeletePromise===null;
          window.qaDeletePromise=confirmEntityDeletion(preview);
          const dialog=document.querySelector('.delete-dialog'),input=dialog.querySelector('input');
          input.value='wrong';input.dispatchEvent(new Event('input',{bubbles:true}));
          const wrongDisabled=dialog.querySelector('[type=submit]').disabled;
          return {initial,cancelled,wrongDisabled,withinViewport:dialog.getBoundingClientRect().right<=innerWidth};
        })()`,
            awaitPromise: true,
            returnByValue: true,
          },
          sessionId,
        );
        report.deletionDialog = ui.result.value;
        if (
          !report.deletionDialog ||
          Object.values(report.deletionDialog).some((v) => v !== true)
        )
          throw new Error("Deletion dialog regression");
        const modal = await send(
          "Page.captureScreenshot",
          { format: "png" },
          sessionId,
        );
        await writeFile(
          path.join(output, `delete-dialog-${width}.png`),
          Buffer.from(modal.data, "base64"),
        );
        const confirmed = await send(
          "Runtime.evaluate",
          {
            expression: `(async()=>{const d=document.querySelector('.delete-dialog'),input=d.querySelector('input');input.value='1 А · Демо';input.dispatchEvent(new Event('input',{bubbles:true}));if(d.querySelector('[type=submit]').disabled)return false;d.querySelector('form').requestSubmit();return await window.qaDeletePromise==='1 А · Демо';})()`,
            awaitPromise: true,
            returnByValue: true,
          },
          sessionId,
        );
        if (confirmed.result.value !== true)
          throw new Error("Typed deletion confirmation failed");
        if (page === "class-detail") {
          await send(
            "Runtime.evaluate",
            {
              expression: `document.querySelector('[data-action^="student-delete:"]').scrollIntoView({block:'center'})`,
            },
            sessionId,
          );
          const roster = await send(
            "Page.captureScreenshot",
            { format: "png" },
            sessionId,
          );
          await writeFile(
            path.join(output, `student-delete-${width}.png`),
            Buffer.from(roster.data, "base64"),
          );
          await send(
            "Runtime.evaluate",
            { expression: "window.scrollTo(0,0)" },
            sessionId,
          );
        }
      }
      if (process.argv.includes("--hover")) {
        await send("DOM.enable", {}, sessionId);
        await send("CSS.enable", {}, sessionId);
        report.hoverChecks = [];
        const luminance = (color) =>
          color
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number)
            .map((v) => {
              v /= 255;
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            })
            .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const contrast = (a, b) => {
          a = luminance(a);
          b = luminance(b);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        };
        for (const state of ["hover", "focus-visible"])
          for (const index of [1, 2]) {
            const { root } = await send("DOM.getDocument", {}, sessionId);
            const selector = `.dictionary-tabs>button:nth-child(${index})`;
            const { nodeId } = await send(
              "DOM.querySelector",
              { nodeId: root.nodeId, selector },
              sessionId,
            );
            await send(
              "CSS.forcePseudoState",
              { nodeId, forcedPseudoClasses: [state] },
              sessionId,
            );
            await pause(220);
            const measured = await send(
              "Runtime.evaluate",
              {
                expression: `(()=>{const e=document.querySelector(${JSON.stringify(selector)}),s=getComputedStyle(e),b=getComputedStyle(e.querySelector('small'));return {text:s.color,background:s.backgroundColor,badgeText:b.color,badgeBackground:b.backgroundColor,icon:getComputedStyle(e.querySelector('svg')).color};})()`,
                returnByValue: true,
              },
              sessionId,
            );
            const colors = measured.result.value;
            const ratio = contrast(colors.text, colors.background),
              badgeRatio = contrast(colors.badgeText, colors.badgeBackground);
            if (ratio < 4.5 || badgeRatio < 4.5 || colors.icon !== colors.text)
              throw new Error("Tab hover/focus contrast check failed");
            report.hoverChecks.push({
              state,
              selected: index === 1,
              ratio: Math.round(ratio * 100) / 100,
              badgeRatio: Math.round(badgeRatio * 100) / 100,
            });
            const shot = await send(
              "Page.captureScreenshot",
              { format: "png" },
              sessionId,
            );
            await writeFile(
              path.join(output, `${name}-${state}-${index}.png`),
              Buffer.from(shot.data, "base64"),
            );
            await send(
              "CSS.forcePseudoState",
              { nodeId, forcedPseudoClasses: [] },
              sessionId,
            );
          }
      }
      // Known deliberately scrollable charts and clipped decorative artwork
      // remain visible in the raw geometry report, rather than hiding them.
      if (report.issues) {
        report.expectedClipping = report.issues.filter(
          (i) => i.expectedContained,
        );
        report.unexpectedOverflow = report.issues.filter(
          (i) => !i.expectedContained,
        );
        report.pageOverflow = report.bodyWidth > report.width;
      }
      const { data } = await send(
        "Page.captureScreenshot",
        { format: "png", captureBeyondViewport: false },
        sessionId,
      );
      await writeFile(
        path.join(output, name + ".png"),
        Buffer.from(data, "base64"),
      );
      if (page.startsWith("audio-")) {
        const audioCheck = await send(
          "Runtime.evaluate",
          {
            awaitPromise: true,
            userGesture: true,
            returnByValue: true,
            expression: `(async()=>{
          const {installAudioPlayers}=await import('/src/pages/audio-player.js');
          const root=document.querySelector('#app'),player=root.querySelector('.recording-player');
          const source=${JSON.stringify(qaAudioSource)};let lookups=0,errors=0;
          installAudioPlayers(root,async()=>{lookups++;return source},()=>errors++);
          if(player.dataset.audioSource){const blob=await(await fetch(player.dataset.audioSource)).blob();const url=URL.createObjectURL(blob);player.dataset.audioSource=url;player.querySelector('audio').src=url;}
          const audio=player.querySelector('audio');player.querySelector('[data-player-toggle]').click();
          for(let n=0;n<60&&(!audio.currentTime||audio.paused);n++)await new Promise(r=>setTimeout(r,100));
          const played=!audio.paused&&audio.currentTime>0;
          player.querySelector('[data-player-toggle]').click();const paused=audio.paused;
          player.querySelector('[data-player-rate]').click();const rate=audio.playbackRate===1.25;
          const seek=player.querySelector('[data-player-seek]');seek.value=50;seek.dispatchEvent(new Event('input',{bubbles:true}));const sought=audio.currentTime>=.9;
          let onlyOne=true;const second=root.querySelectorAll('.recording-player')[1];if(second){await audio.play();second.querySelector('[data-player-toggle]').click();for(let n=0;n<30&&second.querySelector('audio').paused;n++)await new Promise(r=>setTimeout(r,100));onlyOne=audio.paused&&!second.querySelector('audio').paused;second.querySelector('audio').pause();}
          player.scrollIntoView({block:'center'});
          return {played,paused,rate,sought,onlyOne,nativeControlsAbsent:!root.querySelector('audio[controls]'),localPreviewNoLookup:${page === "audio-legacy" ? "lookups===2" : "lookups===0"},noPlaybackErrors:errors===0};
        })()`,
          },
          sessionId,
        );
        report.audioFlow = audioCheck.result.value;
        if (
          !report.audioFlow ||
          Object.values(report.audioFlow).some((v) => v !== true)
        )
          throw new Error(
            "Shared audio player check failed: " +
              JSON.stringify(report.audioFlow),
          );
        const playerShot = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-player.png"),
          Buffer.from(playerShot.data, "base64"),
        );
      }
      if (page.startsWith("assessment-")) {
        const result = await send(
          "Runtime.evaluate",
          {
            awaitPromise: true,
            returnByValue: true,
            expression: `(async()=>{
          const {reviewAiAction}=await import('/src/services/review-ai-client.js');
          const root=document.querySelector('#app'),form=root.querySelector('[data-form=review]');
          const fields=[...form.querySelectorAll('input[type=number][name^=rubric_]')];
          const manual=['articulation','expression','comprehension','fluency'];
          const keys=fields.map(f=>f.name.slice(7));
          const manualField=fields.find(f=>manual.includes(f.name.slice(7)));if(manualField)manualField.value='3';
          form.elements.feedback.value='Existing teacher draft';
          let fail=false,lastError='';
          const api=async()=>{if(fail)throw new Error('QA outage');return {scores:Object.fromEntries(keys.map(k=>[k,manual.includes(k)?null:4])),reasons:Object.fromEntries(keys.map(k=>[k,'Synthetic evidence'])),vocabulary:[{word:'өлке',source:'өлкеміз',example:'Туған өлкем әдемі.'},{word:'табиғат',source:'табиғатты',example:'Табиғатты қорғаймын.'}],feedback:'Synthetic AI feedback',notes:'Teacher confirms the final review'};};
          const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
          const manualWord=form.querySelector('[name=candidate]');if(manualWord)manualWord.checked=true;
          let pending;root.addEventListener('click',e=>{const action=e.target.closest('[data-action]')?.dataset.action;if(action?.startsWith('review-ai')||action?.startsWith('review-vocab-remove:'))pending=reviewAiAction(action,{root,api,esc}).catch(error=>{lastError=error.message;});});
          root.querySelector('[data-action^="review-ai:"]').click();await pending;
          const unchanged=form.elements.feedback.value==='Existing teacher draft';
          root.querySelector('[data-action^="review-ai-apply:"]').click();await pending;
          const copied=form.elements.feedback.value==='Synthetic AI feedback'&&fields.filter(f=>!manual.includes(f.name.slice(7))).every(f=>f.value==='4');
          const manualPreserved=!manualField||manualField.value==='3';
          const vocabularyCopied=form.querySelectorAll('[data-ai-word-row]').length===2;
          form.elements.ai_word_0.value='өлкем';form.elements.ai_example_0.value='Өз мысалым.';
          const vocabularyEditable=form.elements.ai_word_0.value==='өлкем';
          form.querySelector('[name=ai_candidate][value="0"]').checked=false;
          const vocabularyUnchecked=new FormData(form).getAll('ai_candidate').join(',')==='1';
          form.querySelector('[data-action="review-vocab-remove:1"]').click();await pending;
          const vocabularyRemoved=form.querySelectorAll('[data-ai-word-row]').length===1;
          const manualWordsPreserved=!manualWord||manualWord.checked;
          form.elements.text.value+=' changed';root.querySelector('[data-action^="review-ai-apply:"]').click();await pending;const staleBlocked=!!lastError;
          fail=true;root.querySelector('[data-action^="review-ai:"]').click();await pending;const failurePreserved=form.elements.feedback.value==='Synthetic AI feedback';
          form.querySelector('fieldset').scrollIntoView({block:'start'});
          return {unchanged,copied,manualPreserved,staleBlocked,failurePreserved,vocabularyCopied,vocabularyEditable,vocabularyUnchecked,vocabularyRemoved,manualWordsPreserved};
        })()`,
          },
          sessionId,
        );
        report.aiFlow = result.result.value;
        if (
          !report.aiFlow ||
          Object.values(report.aiFlow).some((v) => v !== true)
        )
          throw new Error("AI draft interaction failed");
        const rubric = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-rubric.png"),
          Buffer.from(rubric.data, "base64"),
        );
        await send(
          "Runtime.evaluate",
          {
            expression:
              "document.querySelector('.review-vocabulary').scrollIntoView({block:'center'})",
          },
          sessionId,
        );
        const vocabulary = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-vocabulary.png"),
          Buffer.from(vocabulary.data, "base64"),
        );
      }
      if (role === "student" && page === "progress") {
        await send(
          "Runtime.evaluate",
          {
            expression:
              "document.querySelector('.child-reading-speed')?.scrollIntoView({block:'start'})",
          },
          sessionId,
        );
        const facts = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-facts.png"),
          Buffer.from(facts.data, "base64"),
        );
        await send(
          "Runtime.evaluate",
          {
            expression:
              "document.querySelector('.recording-player')?.scrollIntoView({block:'center'})",
          },
          sessionId,
        );
        const player = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-audio.png"),
          Buffer.from(player.data, "base64"),
        );
      }
      if (page === "monitor") {
        await send(
          "Runtime.evaluate",
          { expression: "window.scrollTo(0,document.body.scrollHeight)" },
          sessionId,
        );
        await pause(150);
        const bottom = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-table.png"),
          Buffer.from(bottom.data, "base64"),
        );
      }
      if (page === "class-detail") {
        const errorMarkup = feedbackMarkup(
          "Сервермен байланыс үзілді. Енгізілген деректер осы бетте сақталды. Қайта көріңіз.",
          true,
          esc,
        );
        await send(
          "Runtime.evaluate",
          {
            expression: `(()=>{const details=document.querySelector('.crud-editor');details.open=true;const form=details.querySelector('form');form.insertAdjacentHTML('afterbegin',${JSON.stringify(errorMarkup)});form.scrollIntoView({block:'center'});})()`,
          },
          sessionId,
        );
        await pause(150);
        const error = await send(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        await writeFile(
          path.join(output, name + "-error.png"),
          Buffer.from(error.data, "base64"),
        );
      }
      results.push({ name, ...report });
    }
  }
  await writeFile(
    path.join(output, "report.json"),
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  ws?.close();
  chromeProcess.kill();
  await vite.close();
}

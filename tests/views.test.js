import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { pictureLibrary } from "../src/pages/picture-library.js";
test("picture library browses all grades without requiring existing classrooms", () => {
  const cards = [1, 2, 3, 4].map((grade) => ({
    id: `G${grade}`,
    grade,
    title: `Topic ${grade}`,
    learning_goal: "Goal",
    target_words: ["word"],
    questions: [],
    image_path: "image.png",
    speaking_task: "Speak",
    min_sentences: 2,
    max_sentences: 4,
  }));
  const w = {
    classes: [
      { id: "c1", grade: 1, name: "1 A" },
      { id: "archived", grade: 2, name: "Old", archived_at: "2026-01-01" },
    ],
    overrides: [
      {
        class_id: "c1",
        task_id: "G1",
        image_url: "/custom.png",
        published: false,
      },
    ],
  };
  const helpers = {
    esc: String,
    card: (title, body) => `<article>${title}${body}</article>`,
  };
  let html = pictureLibrary(cards, w, {}, helpers);
  assert.equal((html.match(/<article>/g) || []).length, 4);
  assert.doesNotMatch(html, /data-form="card-image"/);
  assert.doesNotMatch(html, /value="archived"/);
  html = pictureLibrary(
    cards,
    { ...w, classes: [] },
    { libraryGrade: "3" },
    helpers,
  );
  assert.match(html, /G3/);
  assert.doesNotMatch(html, /G2/);
  html = pictureLibrary(cards, w, { libraryClass: "c1" }, helpers);
  assert.equal((html.match(/<article>/g) || []).length, 1);
  assert.match(html, /src="\/custom.png"/);
  assert.match(html, /data-class="c1"/);
  html = pictureLibrary(cards, w, { libraryQuery: "not found" }, helpers);
  assert.match(html, /empty-state/);
});
test("restored sections and review rubric render for teacher and student", async () => {
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
  });
  try {
    const { createViews, viewFilters } = await vite.ssrLoadModule(
      "/src/pages/views.js",
    );
    const { featureState } = await vite.ssrLoadModule("/src/pages/features.js");
    const { classroomFilters } = await vite.ssrLoadModule(
      "/src/pages/classroom.js",
    );
    const w = {
      featuresReady: true,
      profile: { id: "teacher", role: "teacher", full_name: "Teacher" },
      profiles: [{ id: "student", role: "student", full_name: "Student" }],
      classes: [{ id: "class", grade: 4, name: "4A" }],
      members: [{ class_id: "class", student_id: "student" }],
      tasks: [
        {
          id: "G4-01",
          title: "Text",
          kind: "read",
          content: "Күн жылы",
          grade: 4,
        },
      ],
      submissions: [
        {
          id: "sub",
          student_id: "student",
          task_id: "G4-01",
          duration: 30,
          transcript: "Күн жылы",
          created_at: "2026-10-01",
        },
      ],
      reviews: [],
      vocabulary: [],
      exercises: [],
      measurements: [],
      overrides: [],
      legacy: [],
    };
    const esc = (v) => String(v ?? "").replaceAll("<", "&lt;");
    const h = {
      esc,
      date: (v) => String(v),
      button: (t, a) => `<button data-action="${a}">${t}</button>`,
      field: (n, l) => `<input name="${n}" aria-label="${l}">`,
      card: (t, b) => `<section><h3>${t}</h3>${b}</section>`,
      metric: (n, l) => `<div>${n} ${l}</div>`,
      teacher: () => w.profile.role === "teacher",
      name: () => "Student",
      task: (id) => w.tasks.find((t) => t.id === id),
      review: () => null,
    };
    const view = (page) =>
      createViews({ workspace: w, page, selectedStudent: "" }, h);
    for (const page of [
      "home",
      "tasks",
      "results",
      "class",
      "vocab",
      "newwords",
      "progress",
      "exercises",
      "awards",
      "monitor",
      "library",
      "minute",
      "showcase",
      "add",
      "reading",
      "speaking",
      "review",
      "review:sub",
    ]) {
      const html = view(page).content();
      assert.ok(html.length > 0, page);
      if (page !== "home") assert.match(html, /data-action="ui:back"/, page);
      else assert.doesNotMatch(html, /data-action="ui:back"/);
    }
    assert.match(view("tasks").content(), /data-action="page:reading"[^>]*>.*?Мәнерлеп оқу/);
    const originalTask = w.tasks[0];
    w.tasks.push(
      { ...originalTask, id: "MIN-01", title: "Timed" },
      { ...originalTask, id: "PIC-01", title: "Picture", kind: "speak" },
      { ...originalTask, id: "CUSTOM-01", title: "Class reading", class_id: "class" },
    );
    viewFilters.taskKind = "minute";
    const reading = view("reading").content();
    assert.match(reading, /2 тапсырма/);
    assert.match(reading, /data-action="task:G4-01"/);
    assert.match(reading, /data-action="task:CUSTOM-01"/);
    assert.doesNotMatch(reading, /Timed|Picture/);
    viewFilters.taskClass = "class";
    viewFilters.taskQuery = "Class reading";
    assert.match(view("reading").content(), /1 тапсырма/);
    viewFilters.taskGrade = "3";
    assert.match(view("reading").content(), /0 тапсырма/);
    Object.assign(viewFilters, { taskClass: "", taskQuery: "", taskGrade: "" });
    assert.match(view("tasks").content(), /Timed/);
    viewFilters.taskKind = "";
    w.tasks.splice(1);
    assert.match(view("home").nav(), /page:tasks/);
    assert.doesNotMatch(view("home").nav(), /page:transfer/);
    assert.match(view("profile").content(), /page:showcase/);
    assert.match(view("home").nav(), /page:analytics/);
    assert.match(view("review:sub").content(), /rubric_accuracy/);
    assert.doesNotMatch(view("review:sub").content(), /rubric_vocabulary/);
    w.tasks[0].kind = "speak";
    w.tasks[0].image = "/original-image.png";
    w.submissions[0].class_id = "class";
    w.overrides = [
      {
        class_id: "foreign",
        task_id: "G4-01",
        image_url: "/foreign-image.png",
      },
      { class_id: "class", task_id: "G4-01", image_url: "/class-image.png" },
    ];
    const pictureReview = view("review:sub").content();
    assert.match(pictureReview, /rubric_content/);
    assert.match(pictureReview, /rubric_vocabulary/);
    assert.match(pictureReview, /src="\/class-image.png"/);
    assert.doesNotMatch(pictureReview, /src="\/foreign-image.png"/);
    w.overrides = [];
    assert.match(view("review:sub").content(), /src="\/original-image.png"/);
    delete w.tasks[0].image;
    w.tasks[0].kind = "read";
    classroomFilters.classId = w.classes[0].id;
    assert.match(view("class").content(), /data-form="class-edit"/);
    assert.match(view("class").content(), /data-form="student-edit"/);
    assert.match(view("class").content(), /data-action="class-delete:class"/);
    assert.match(
      view("class").content(),
      /data-action="student-delete:student"/,
    );
    classroomFilters.classId = "";
    assert.match(view("class").content(), /data-action="class-delete:class"/);
    classroomFilters.classId = w.classes[0].id;
    classroomFilters.query = "not a student";
    assert.doesNotMatch(view("class").content(), /data-form="student-edit"/);
    assert.match(view("class").content(), /0 оқушы/);
    classroomFilters.query = "student";
    assert.match(view("class").content(), /data-form="student-edit"/);
    classroomFilters.query = "";
    assert.match(view("review").content(), /data-view-filter="reviewStatus"/);
    viewFilters.reviewStatus = "reviewed";
    assert.doesNotMatch(view("review").content(), /page:review:sub/);
    viewFilters.reviewStatus = "pending";
    assert.match(view("review").content(), /page:review:sub/);
    viewFilters.reviewStatus = "";
    viewFilters.taskQuery = "missing title";
    assert.doesNotMatch(view("reading").content(), /data-action="task:G4-01"/);
    viewFilters.taskQuery = "text";
    assert.match(view("reading").content(), /data-action="task:G4-01"/);
    viewFilters.taskQuery = "";
    const { teacherState } = await vite.ssrLoadModule("/src/pages/teacher.js");
    teacherState.classId = "class";
    assert.match(view("monitor").content(), /name="student:10"/);
    w.profiles.push({ id: "other", role: "student", full_name: "Other" });
    assert.match(view("analytics").content(), /teacher:student:student/);
    assert.doesNotMatch(view("analytics").content(), /teacher:student:other/);
    teacherState.studentId = "student";
    assert.match(view("analytics").content(), /page:review:sub/);
    w.classes[0].archived_at = "2026-12-12";
    w.profiles[0].archived_at = "2026-12-12";
    assert.match(view("analytics").content(), /page:review:sub/);
    delete w.classes[0].archived_at;
    delete w.profiles[0].archived_at;
    teacherState.classId = "";
    teacherState.studentId = "";
    w.profiles.pop();
    const { featureView } = await vite.ssrLoadModule("/src/pages/features.js");
    w.legacy = [
      {
        id: "archive-a",
        student_id: "student",
        audio_path: "private/archive.webm",
        payload: { title: "Archive", duration: 12 },
      },
    ];
    const archived = featureView("transfer", w, h);
    assert.match(archived, /data-recording="legacy:archive-a"/);
    assert.doesNotMatch(archived, /<audio[^>]*controls/);
    w.legacy = [];
    w.profile = { id: "student", role: "student", full_name: "Student" };
    const recordedTask = createViews(
      {
        workspace: w,
        page: "task",
        activeTask: w.tasks[0],
        blob: {},
        aiConfigured: true,
        preview: "blob:qa-preview",
        duration: 21,
      },
      h,
    ).content();
    assert.equal(
      (recordedTask.match(/data-action="transcribe"/g) || []).length,
      1,
    );
    assert.match(recordedTask, /data-recording="preview-task"/);
    assert.doesNotMatch(recordedTask, /<audio[^>]*controls/);
    const { minuteTask, flow } = await vite.ssrLoadModule(
      "/src/pages/original-flow.js",
    );
    const minutePreview = minuteTask(
      w,
      w.tasks[0],
      { preview: "blob:qa-minute", duration: 21, blob: {} },
      h,
    );
    assert.match(minutePreview, /data-recording="preview-minute"/);
    assert.doesNotMatch(minutePreview, /<audio[^>]*controls/);
    assert.match(minutePreview, /data-form="minute-submission"/);
    assert.match(minutePreview, /Мұғалімге жіберу/);
    assert.doesNotMatch(minutePreview, /flow:example/);
    const emptyMinute = minuteTask(
      w,
      w.tasks[0],
      { blob: null, duration: 0 },
      h,
    );
    assert.doesNotMatch(emptyMinute, /data-form="minute-submission"/);
    flow.saved = true;
    const sentMinute = minuteTask(
      w,
      w.tasks[0],
      { blob: null, duration: 21 },
      h,
    );
    assert.match(sentMinute, /Жазбаң мұғалімге жіберілді/);
    assert.doesNotMatch(sentMinute, /data-form="minute-submission"/);
    flow.saved = false;
    assert.match(view("vocab").content(), /Алғашқы сөздерің алда/);
    const { studentState } = await vite.ssrLoadModule("/src/pages/student.js");
    w.vocabulary.push({
      id: "word",
      student_id: "student",
      word: "Білім",
      example: "Білім аламыз",
      status: "new",
    });
    studentState.tab = "write";
    studentState.selected = ["word"];
    assert.match(view("vocab").content(), /data-form="student-writing"/);
    assert.match(view("vocab").content(), /data-learning-word="word"/);
    studentState.tab = "study";
    assert.match(view("vocab").content(), /study-hint/);
    studentState.tab = "words";
    studentState.selected = [];
    assert.doesNotMatch(
      view("monitor").content(),
      /data-form="measurements"[^>]*>[\s\S]*name="student:10"/,
    );
    w.featuresReady = false;
    assert.match(view("monitor").content(), /004_complete_features.sql/);
  } finally {
    await vite.close();
  }
});

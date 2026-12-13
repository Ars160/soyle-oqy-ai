import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { studentPage, studentState } from "../src/pages/student.js";
import {
  studentSummary,
  classLevels,
  missingWords,
  practiceWords,
} from "../src/services/student-model.js";
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
test("student pages keep class tasks, hide foreign words and use approved score", () => {
  const w = {
    profile: { id: "a", role: "student", full_name: "<Student>" },
    classes: [
      { id: "c", name: "2A", grade: 2 },
      { id: "other", name: "Foreign class", grade: 4 },
    ],
    members: [{ class_id: "c", student_id: "a" }],
    vocabulary: [
      {
        id: "own",
        student_id: "a",
        word: "Білім",
        example: "Білім аламыз",
        status: "new",
      },
      {
        id: "foreign",
        student_id: "b",
        word: "SecretWord",
        example: "Private",
        status: "new",
      },
    ],
    wordProgress: [],
    exercises: [],
    learningReady: true,
    rewards: [
      {
        id: "r",
        student_id: "a",
        source_type: "word",
        proposed_points: 10,
        points: 0,
        status: "pending",
      },
    ],
    leaderboard: [
      { student_id: "a", full_name: "<Student>", points: 0, place: null },
    ],
  };
  const h = {
    esc: (s) => String(s).replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
  };
  const home = studentPage("home", w, h);
  assert.ok(
    home.indexOf('class="home-points"') < home.indexOf("home-results-link"),
  );
  assert.match(home, /page:reading/);
  assert.match(home, /page:speaking/);
  assert.match(home, /page:minute/);
  assert.doesNotMatch(home, /Foreign class/);
  assert.doesNotMatch(home, /<Student>/);
  Object.assign(studentState, {
    tab: "words",
    query: "",
    filter: "all",
    selected: ["own"],
    draft: "Draft text",
    wordId: "own",
    revealed: false,
    result: null,
  });
  const words = studentPage("vocab", w, h);
  assert.match(words, /Білім/);
  assert.doesNotMatch(words, /SecretWord/);
  studentState.tab = "study";
  const study = studentPage("vocab", w, h);
  assert.match(study, /data-form="word-practice"/);
  assert.ok(
    study.indexOf('data-form="word-practice"') <
      study.indexOf('class="study-hint"'),
  );
  assert.doesNotMatch(study, /Білім|SecretWord/);
  studentState.revealed = true;
  const visibleStudy = studentPage("vocab", w, h);
  assert.match(visibleStudy, /Жасыр және жаз/);
  assert.ok(
    visibleStudy.indexOf('data-form="word-practice"') <
      visibleStudy.indexOf('class="study-card'),
  );
  studentState.revealed = false;
  studentState.result = {
    correct: true,
    word: "Білім",
    progress: { vocabulary_id: "own", streak: 1, mastered: false },
  };
  assert.match(studentPage("vocab", w, h), /1\/3 дұрыс/);
  studentState.result = null;
  studentState.tab = "write";
  const writing = studentPage("vocab", w, h);
  assert.match(writing, /data-form="student-writing"/);
  assert.match(writing, /Draft text/);
  assert.doesNotMatch(writing, /SecretWord/);
  const board = studentPage("leaderboard", w, h);
  assert.match(board, /Сенде 0 ұпай/);
  assert.match(board, /Бірдей ұпай/);
  w.rewards.push(
    {
      id: "sample",
      student_id: "a",
      source_type: "manual",
      source_id: "jury-demo-1a-v1",
      status: "approved",
      points: 125,
      feedback: "Демонстрациялық ұпай: нақты оқушының бағасы емес.",
    },
    {
      id: "real",
      student_id: "a",
      source_type: "manual",
      source_id: "teacher-entry",
      status: "approved",
      points: 5,
      feedback: "Жарайсың, анық оқыдың!",
    },
  );
  const awards = studentPage("awards", w, h);
  assert.match(awards, /Үлгі ұпай/);
  assert.doesNotMatch(awards, /Демонстрациялық ұпай:/);
  assert.match(awards, /Жарайсың, анық оқыдың!/);
  Object.assign(studentState, {
    tab: "words",
    selected: [],
    draft: "",
    wordId: "",
  });
});
test("student profile contains only own account information", () => {
  const w = {
    profile: { id: "a", role: "student", full_name: "<Learner>" },
    login: "student01",
    classes: [
      { id: "c", name: "1A", grade: 1 },
      { id: "other", name: "SecretClass", grade: 4 },
    ],
    members: [{ class_id: "c", student_id: "a" }],
    vocabulary: [],
    wordProgress: [],
    rewards: [],
    leaderboard: [],
    levels: [],
    submissions: [{ student_id: "a" }, { student_id: "b" }],
    learningReady: true,
  };
  const html = studentPage("profile", w, {
    esc: (s) => String(s).replaceAll("<", "&lt;").replaceAll(">", "&gt;"),
  });
  assert.match(html, /Менің профилім/);
  assert.match(html, /student01/);
  assert.match(html, /&lt;Learner&gt;/);
  assert.doesNotMatch(html, /SecretClass|<Learner>/);
  assert.match(html, /data-action="logout"/);
});
test("new words and mastered words have separate study queues", () => {
  const w = {
    profile: { id: "a", role: "student" },
    vocabulary: [
      { id: "new", student_id: "a", word: "A", status: "new" },
      { id: "known", student_id: "a", word: "B", status: "mastered" },
      { id: "learned", student_id: "a", word: "C", status: "learning" },
      { id: "other", student_id: "b", word: "D", status: "new" },
    ],
    wordProgress: [{ vocabulary_id: "learned", mastered: true }],
    learningReady: true,
  };
  assert.deepEqual(
    practiceWords(w, "study").map((v) => v.id),
    ["new"],
  );
  assert.deepEqual(
    practiceWords(w, "review").map((v) => v.id),
    ["known", "learned"],
  );
  const h = { esc: (s) => String(s) },
    state = { tab: "review", wordId: "known", revealed: true };
  Object.assign(studentState, state);
  const html = studentPage("vocab", w, h);
  assert.match(html, /Білгенімді қайталаймын/);
  assert.match(html, /learn:previous/);
  assert.doesNotMatch(html, /Сөзді таңда|data-learning-filter="wordId"/);
  w.wordProgress.push({ vocabulary_id: "new", mastered: true, streak: 3 });
  Object.assign(studentState, {
    tab: "study",
    wordId: "new",
    revealed: false,
    result: {
      correct: true,
      word: "A",
      progress: { vocabulary_id: "new", mastered: true, streak: 3 },
    },
  });
  const complete = studentPage("vocab", w, h);
  assert.match(complete, /Сөзді меңгердің/);
  assert.match(complete, /learn:tab:review/);
  assert.doesNotMatch(complete, /data-form="word-practice"/);
  Object.assign(studentState, {
    tab: "words",
    wordId: "",
    revealed: false,
    result: null,
  });
});
test("learning rewards require teacher approval and never expose another class", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;
 create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 alter table storage.objects enable row level security;grant usage on schema public,auth,storage to authenticated,anon;`);
    for (const file of [
      "001_initial.sql",
      "004_complete_features.sql",
      "006_student_learning.sql",
    ])
      await db.exec(
        await readFile(
          new URL("../supabase/migrations/" + file, import.meta.url),
          "utf8",
        ),
      );
    for (const n of [1, 2, 3, 4])
      await db.query("insert into auth.users values($1)", [id(n)]);
    await db.query(
      `insert into profiles values($1,'Teacher','teacher'),($2,'A','student'),($3,'B','student'),($4,'Other','teacher')`,
      [id(1), id(2), id(3), id(4)],
    );
    await db.query(`insert into classes values($1,$2,'2A',2),($3,$4,'4B',4)`, [
      id(10),
      id(1),
      id(11),
      id(4),
    ]);
    await db.query("insert into class_members values($1,$2),($3,$4)", [
      id(10),
      id(2),
      id(11),
      id(3),
    ]);
    await db.query(
      `insert into vocabulary(id,student_id,word,example)values($1,$2,'Қамқорлық','Қамқорлық жасаймыз'),($3,$4,'Білім','Білім аламыз')`,
      [id(20), id(2), id(21), id(3)],
    );
    const as = async (n) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id(n),
      ]);
      await db.exec("set role authenticated");
    };
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/007_teacher_workspace.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/008_assessment_basis.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.query(
      "insert into reading_measurements(student_id,class_id,school_year,month,wpm)values($1,$2,2026,10,5)",
      [id(2), id(10)],
    );
    await db.query(
      "insert into reading_measurements(student_id,class_id,school_year,month,wpm,measurement_basis)values($1,$2,2026,10,50,'correct_60s')",
      [id(2), id(10)],
    );
    assert.equal(
      (await db.query("select count(*)::int n from reading_measurements"))
        .rows[0].n,
      2,
    );
    await as(1);
    await db.query(
      "insert into tasks(id,title,content,kind,grade,class_id,created_by,target_student_id)values('PRIVATE','Private work','Text','read',2,$1,$2,$3)",
      [id(10), id(1), id(2)],
    );
    await assert.rejects(() =>
      db.query(
        "insert into tasks(id,title,content,kind,grade,class_id,created_by,target_student_id)values('FOREIGN','Foreign work','Text','read',2,$1,$2,$3)",
        [id(10), id(1), id(3)],
      ),
    );
    await db.exec("reset role");
    await db.query("update class_members set class_id=$1 where student_id=$2", [
      id(10),
      id(3),
    ]);
    await as(3);
    assert.equal(
      (await db.query("select id from tasks where id='PRIVATE'")).rows.length,
      0,
    );
    await db.exec("reset role");
    await db.query("update class_members set class_id=$1 where student_id=$2", [
      id(11),
      id(3),
    ]);
    await as(2);
    assert.equal(
      (await db.query("select id from tasks where id='PRIVATE'")).rows.length,
      1,
    );
    for (let n = 0; n < 3; n++)
      await db.query("select practice_word($1,$2)", [id(20), "қамқорлық"]);
    const progress = (await db.query("select * from word_progress")).rows[0];
    assert.equal(progress.mastered, true);
    assert.equal(progress.attempts, 3);
    let rank = (await db.query("select * from class_leaderboard($1)", [id(10)]))
      .rows;
    assert.equal(rank.length, 1);
    assert.equal(Number(rank[0].points), 0);
    assert.equal(rank[0].place, null);
    assert.equal(
      (await db.query("select count(*)::int n from learning_rewards")).rows[0]
        .n,
      1,
    );
    await db.query("select practice_word($1,$2)", [id(20), "ҚАМҚОРЛЫҚ"]);
    assert.equal(
      (await db.query("select count(*)::int n from learning_rewards")).rows[0]
        .n,
      1,
    );
    await assert.rejects(() =>
      db.query("select practice_word($1,$2)", [id(21), "Білім"]),
    );
    await assert.rejects(() =>
      db.query("select * from class_leaderboard($1)", [id(11)]),
    );
    await db.query("update learning_rewards set status='approved',points=100");
    assert.equal(
      (await db.query("select status from learning_rewards")).rows[0].status,
      "pending",
    );
    await assert.rejects(() =>
      db.query("update word_progress set mastered=true"),
    );
    await as(1);
    await db.query(
      "update learning_rewards set status='approved',points=8,reviewed_by=$1",
      [id(1)],
    );
    await db.query(
      "insert into class_levels(class_id,title,min_points)values($1,'Starter',0),($1,'Reader',10)",
      [id(10)],
    );
    await as(2);
    rank = (await db.query("select * from class_leaderboard($1)", [id(10)]))
      .rows;
    assert.equal(Number(rank[0].points), 8);
    assert.equal(Number(rank[0].place), 1);
    await as(1);
    await db.query("update learning_rewards set points=3 where student_id=$1", [
      id(2),
    ]);
    await as(2);
    assert.equal(
      Number(
        (await db.query("select * from class_leaderboard($1)", [id(10)]))
          .rows[0].points,
      ),
      3,
    );
    assert.equal((await db.query("select * from class_levels")).rows.length, 2);
    await as(3);
    assert.equal(
      (await db.query("select * from learning_rewards")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from word_progress")).rows.length,
      0,
    );
    await as(4);
    assert.equal((await db.query("select * from class_levels")).rows.length, 0);
  } finally {
    await db.close();
  }
});
test("levels use approved balance and respect teacher custom class levels", () => {
  const w = {
    profile: { id: "a" },
    classes: [{ id: "c", grade: 2 }],
    members: [{ class_id: "c", student_id: "a" }],
    vocabulary: [],
    rewards: [{ student_id: "a", status: "pending", proposed_points: 99 }],
    leaderboard: [{ student_id: "a", points: 35, place: 2 }],
  };
  const s = studentSummary(w);
  assert.equal(s.points, 35);
  assert.equal(s.pending.length, 1);
  assert.equal(s.current.title, "Ізденуші");
  assert.equal(s.next.min_points, 70);
  w.levels = [
    { id: "l", class_id: "other", min_points: 0 },
    { id: "own", class_id: "c", min_points: 10, title: "Custom" },
  ];
  assert.deepEqual(
    classLevels(w).map((l) => l.id),
    ["own"],
  );
});
test("writing checks selected words including Kazakh endings", () => {
  assert.deepEqual(
    missingWords(
      [{ word: "дос" }, { word: "білім" }],
      "Достарыммен білімді бөлісемін.",
    ),
    [],
  );
  assert.equal(
    missingWords([{ word: "қамқорлық" }], "Табиғат әдемі").length,
    1,
  );
});

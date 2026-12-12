// Explicit cloud smoke test: creates only isolated QA records, then cleans them.
import "dotenv/config";
import fs from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { createClient } from "@supabase/supabase-js";
import { checkStudentBrowser } from "./student-browser-check.mjs";
const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const publicKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { transport: WebSocket },
};
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, options);
const teacher = createClient(url, publicKey, options),
  student = createClient(url, publicKey, options);
const saved = JSON.parse(fs.readFileSync(".local-teacher.json", "utf8"));
const check = (r) => {
  if (r.error) throw new Error("Cloud check failed: " + r.error.code);
  return r.data;
};
let studentId, classId;
try {
  const user = check(await admin.auth.admin.getUserById(saved.userId)).user;
  assert.equal(user.email, saved.email);
  check(
    await teacher.auth.signInWithPassword({
      email: saved.email,
      password: saved.password,
    }),
  );
  const email = `qa-${randomUUID()}@students.soyle.invalid`,
    password = randomUUID() + "Q!";
  studentId = check(
    await admin.auth.admin.createUser({ email, password, email_confirm: true }),
  ).user.id;
  check(
    await admin.from("profiles").insert({
      id: studentId,
      full_name: "QA Learning Check",
      role: "student",
    }),
  );
  classId = check(
    await admin
      .from("classes")
      .insert({
        teacher_id: saved.userId,
        name: "QA learning " + randomUUID(),
        grade: 2,
      })
      .select("id")
      .single(),
  ).id;
  check(
    await admin
      .from("class_members")
      .insert({ class_id: classId, student_id: studentId }),
  );
  const word = check(
    await admin
      .from("vocabulary")
      .insert({
        student_id: studentId,
        word: "Қамқорлық",
        example: "Табиғатқа қамқорлық жасаймыз.",
      })
      .select("id")
      .single(),
  );
  check(await student.auth.signInWithPassword({ email, password }));
  for (let i = 0; i < 3; i++)
    assert.equal(
      check(
        await student.rpc("practice_word", {
          word_id: word.id,
          answer: "қамқорлық",
        }),
      ).correct,
      true,
    );
  let ranking = check(
    await student.rpc("class_leaderboard", { target_class: classId }),
  );
  assert.equal(Number(ranking[0].points), 0);
  const reward = check(
    await teacher
      .from("learning_rewards")
      .select("*")
      .eq("student_id", studentId)
      .single(),
  );
  assert.equal(reward.status, "pending");
  assert.equal(reward.proposed_points, 10);
  check(
    await teacher
      .from("learning_rewards")
      .update({ status: "approved", points: 8, reviewed_by: saved.userId })
      .eq("id", reward.id),
  );
  ranking = check(
    await student.rpc("class_leaderboard", { target_class: classId }),
  );
  assert.equal(Number(ranking[0].points), 8);
  check(
    await teacher
      .from("learning_rewards")
      .update({ points: 3, reviewed_by: saved.userId })
      .eq("id", reward.id),
  );
  check(
    await student
      .from("learning_rewards")
      .update({ points: 999 })
      .eq("id", reward.id),
  );
  ranking = check(
    await student.rpc("class_leaderboard", { target_class: classId }),
  );
  assert.equal(Number(ranking[0].points), 3);
  check(
    await student.from("exercises").insert({
      student_id: studentId,
      class_id: classId,
      prompt: "Қамқорлық",
      answer: "Табиғатқа қамқорлық жасаймын.",
    }),
  );
  const pending = check(
    await student
      .from("learning_rewards")
      .select("*")
      .eq("student_id", studentId)
      .eq("status", "pending"),
  );
  assert.equal(pending.length, 1);
  assert.equal(pending[0].source_type, "exercise");
  if (process.argv.includes("--browser"))
    await checkStudentBrowser({ email, password });
  console.log(
    JSON.stringify({
      practiceSaved: true,
      approvalRequired: true,
      teacherAwardVerified: true,
      teacherReductionVerified: true,
      studentCannotAward: true,
      writingQueued: true,
    }),
  );
} finally {
  if (studentId) {
    for (const table of [
      "learning_rewards",
      "exercises",
      "vocabulary",
      "class_members",
    ])
      check(await admin.from(table).delete().eq("student_id", studentId));
    if (classId) check(await admin.from("classes").delete().eq("id", classId));
    check(await admin.from("profiles").delete().eq("id", studentId));
    check(await admin.auth.admin.deleteUser(studentId));
    console.log(JSON.stringify({ qaRecordsCleaned: true }));
  }
}

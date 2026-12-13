// Creates and removes only isolated QA accounts/classes, never existing records.
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { createApp } from "../server/app.js";
const saved = JSON.parse(await readFile(".local-teacher.json", "utf8"));
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { transport: WebSocket },
};
const admin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  options,
);
const teacher = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  options,
);
const check = (r) => {
  if (r.error) throw new Error(r.error.code || r.error.message);
  return r.data;
};
assert.equal(check(await admin.rpc("entity_deletion_ready")), true);
const beforeProfiles = check(await admin.from("profiles").select("id")).map(
  (r) => r.id,
);
const beforeClasses = check(await admin.from("classes").select("id")).map(
  (r) => r.id,
);
const login = check(
  await teacher.auth.signInWithPassword({
    email: saved.email,
    password: saved.password,
  }),
);
const server = createApp().listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
async function api(path, method = "POST", body = {}) {
  const r = await fetch(
    `http://127.0.0.1:${server.address().port}/api/${path}`,
    {
      method,
      headers: {
        Authorization: "Bearer " + login.session.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  const data = await r.json();
  if (!r.ok) throw new Error("QA API " + r.status + ": " + data.error);
  return data;
}
const classIds = [],
  studentIds = [];
async function makeClass() {
  const c = check(
    await admin
      .from("classes")
      .insert({
        teacher_id: saved.userId,
        name: "QA deletion " + randomUUID(),
        grade: 1,
      })
      .select()
      .single(),
  );
  classIds.push(c.id);
  return c;
}
async function makeStudent(classroom) {
  const user = check(
    await admin.auth.admin.createUser({
      email: "qa-delete-" + randomUUID() + "@students.soyle.invalid",
      password: randomUUID(),
      email_confirm: true,
      app_metadata: { soyle_teacher_id: saved.userId },
    }),
  ).user;
  studentIds.push(user.id);
  check(
    await admin
      .from("profiles")
      .insert({
        id: user.id,
        full_name: "QA deletion student",
        role: "student",
      }),
  );
  check(
    await admin
      .from("class_members")
      .insert({ class_id: classroom.id, student_id: user.id }),
  );
  const audio = user.id + "/" + randomUUID() + ".webm";
  check(
    await admin.storage
      .from("audio")
      .upload(audio, new Uint8Array([1, 2, 3, 4]), {
        contentType: "audio/webm",
      }),
  );
  const work = check(
    await admin
      .from("submissions")
      .insert({
        student_id: user.id,
        class_id: classroom.id,
        task_id: "MIN-G1-01",
        duration: 60,
        transcript: "QA",
        audio_path: audio,
      })
      .select()
      .single(),
  );
  check(
    await admin
      .from("reviews")
      .insert({
        submission_id: work.id,
        teacher_id: saved.userId,
        corrected_text: "QA",
        feedback: "QA only",
      }),
  );
  const word = check(
    await admin
      .from("vocabulary")
      .insert({ student_id: user.id, word: "QA word" })
      .select()
      .single(),
  );
  check(
    await admin
      .from("word_progress")
      .insert({ vocabulary_id: word.id, student_id: user.id }),
  );
  check(
    await admin
      .from("reading_measurements")
      .insert({
        student_id: user.id,
        class_id: classroom.id,
        school_year: 2026,
        month: 12,
        wpm: 10,
        measurement_basis: "correct_60s",
      }),
  );
  check(
    await admin
      .from("exercises")
      .insert({
        student_id: user.id,
        class_id: classroom.id,
        prompt: "QA",
        answer: "QA",
      }),
  );
  check(
    await admin
      .from("learning_rewards")
      .upsert(
        {
          student_id: user.id,
          class_id: classroom.id,
          source_type: "manual",
          source_id: "qa-delete",
          points: 5,
        },
        { onConflict: "student_id,source_type,source_id" },
      ),
  );
  return { id: user.id, audio, work: work.id };
}
try {
  const classroom = await makeClass(),
    student = await makeStudent(classroom);
  const p = await api("deletions/preview", "POST", {
    kind: "student",
    id: student.id,
  });
  assert.equal(p.counts.works, 1);
  assert.equal(p.counts.words, 1);
  await api("students/" + student.id, "DELETE", {
    confirmation: p.label,
    fingerprint: p.fingerprint,
  });
  assert.equal(
    check(await admin.from("profiles").select("id").eq("id", student.id))
      .length,
    0,
  );
  assert.equal(
    check(
      await admin
        .from("reviews")
        .select("submission_id")
        .eq("submission_id", student.work),
    ).length,
    0,
  );
  assert.ok((await admin.storage.from("audio").download(student.audio)).error);
  await makeStudent(classroom);
  await makeStudent(classroom);
  const whole = await api("deletions/preview", "POST", {
    kind: "class",
    id: classroom.id,
  });
  assert.equal(whole.counts.students, 2);
  await api("classes/" + classroom.id, "DELETE", {
    confirmation: whole.label,
    fingerprint: whole.fingerprint,
  });
  assert.equal(
    check(await admin.from("classes").select("id").eq("id", classroom.id))
      .length,
    0,
  );
  for (const table of [
    "submissions",
    "reviews",
    "vocabulary",
    "reading_measurements",
    "word_progress",
    "exercises",
    "learning_rewards",
  ]) {
    const column = table === "reviews" ? "submission_id" : "student_id";
    if (column === "student_id")
      assert.equal(
        check(await admin.from(table).select("*").in(column, studentIds))
          .length,
        0,
        table,
      );
  }
  const remainingProfiles = new Set(
      check(await admin.from("profiles").select("id")).map((r) => r.id),
    ),
    remainingClasses = new Set(
      check(await admin.from("classes").select("id")).map((r) => r.id),
    );
  assert.ok(beforeProfiles.every((id) => remainingProfiles.has(id)));
  assert.ok(beforeClasses.every((id) => remainingClasses.has(id)));
  console.log(
    JSON.stringify({
      studentDeletion: true,
      classDeletion: true,
      audioRemoved: true,
      historyRemoved: true,
      existingAccountsAndClassesPreserved: true,
    }),
  );
} finally {
  for (const id of studentIds) {
    if (beforeProfiles.includes(id)) throw new Error("QA cleanup guard");
    const objects = check(await admin.storage.from("audio").list(id));
    if (objects.length)
      check(
        await admin.storage
          .from("audio")
          .remove(objects.map((o) => id + "/" + o.name)),
      );
    const current = await admin.auth.admin.getUserById(id);
    if (current.data?.user) check(await admin.auth.admin.deleteUser(id));
  }
  for (const id of classIds) {
    if (beforeClasses.includes(id)) throw new Error("QA cleanup guard");
    check(await admin.from("classes").delete().eq("id", id));
  }
  await new Promise((r) => server.close(r));
}

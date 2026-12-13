import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("deletion migration cascades student history and class records, preserves unrelated data", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;`,
    );
    for (const file of [
      "001_initial",
      "002_tasks",
      "003_server_permissions",
      "004_complete_features",
      "005_original_reading_library",
      "006_student_learning",
      "007_teacher_workspace",
      "008_assessment_basis",
      "009_entity_deletion",
    ])
      await db.exec(
        await readFile(
          new URL("../supabase/migrations/" + file + ".sql", import.meta.url),
          "utf8",
        ),
      );
    // Verify rerunning the migration is safe.
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/009_entity_deletion.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const t = "00000000-0000-0000-0000-000000000001",
      a = "00000000-0000-0000-0000-000000000002",
      b = "00000000-0000-0000-0000-000000000003",
      c = "00000000-0000-0000-0000-000000000004",
      d = "00000000-0000-0000-0000-000000000005";
    await db.exec(
      `insert into auth.users values('${t}'),('${a}'),('${b}');insert into profiles values('${t}','Teacher','teacher',null),('${a}','A','student',null),('${b}','B','student',null);insert into classes(id,teacher_id,name,grade) values('${c}','${t}','A',1),('${d}','${t}','B',1);insert into class_members values('${c}','${a}'),('${d}','${b}');`,
    );
    for (const [student, cls] of [
      [a, c],
      [b, d],
    ]) {
      const work = (
        await db.query(
          `insert into submissions(student_id,class_id,task_id,audio_path,duration) values($1,$2,'MIN-G1-01','audio',60) returning id`,
          [student, cls],
        )
      ).rows[0].id;
      await db.query(
        "insert into reviews(submission_id,teacher_id,corrected_text) values($1,$2,$3)",
        [work, t, "Text"],
      );
      const word = (
        await db.query(
          `insert into vocabulary(student_id,word) values($1,'Word') returning id`,
          [student],
        )
      ).rows[0].id;
      await db.query(
        "insert into word_progress(vocabulary_id,student_id) values($1,$2)",
        [word, student],
      );
      await db.query(
        `insert into exercises(student_id,class_id,prompt,answer) values($1,$2,'P','A')`,
        [student, cls],
      );
      await db.query(
        "insert into reading_measurements(student_id,class_id,school_year,month,wpm) values($1,$2,2026,10,20)",
        [student, cls],
      );
      await db.query(
        `insert into learning_rewards(student_id,class_id,source_type,source_id) values($1,$2,'manual','demo') on conflict do nothing`,
        [student, cls],
      );
      await db.query(
        `insert into legacy_records(student_id,class_id,legacy_id,payload) values($1,$2,'old','{}')`,
        [student, cls],
      );
    }
    await db.query("delete from auth.users where id=$1", [a]);
    for (const table of [
      "submissions",
      "vocabulary",
      "word_progress",
      "exercises",
      "reading_measurements",
      "learning_rewards",
      "legacy_records",
    ])
      assert.equal(
        (
          await db.query(
            `select count(*)::int n from ${table} where student_id=$1`,
            [a],
          )
        ).rows[0].n,
        0,
        table,
      );
    assert.equal(
      (await db.query("select count(*)::int n from reviews")).rows[0].n,
      1,
    );
    await db.query("delete from classes where id=$1", [d]);
    for (const table of [
      "submissions",
      "exercises",
      "reading_measurements",
      "learning_rewards",
      "legacy_records",
      "class_members",
    ])
      assert.equal(
        (
          await db.query(
            `select count(*)::int n from ${table} where class_id=$1`,
            [d],
          )
        ).rows[0].n,
        0,
        table,
      );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from tasks where created_by is null",
        )
      ).rows[0].n,
      120,
    );
    assert.equal(
      (await db.query("select count(*)::int n from classes where id=$1", [c]))
        .rows[0].n,
      1,
    );
    await db.exec("set role authenticated");
    await assert.rejects(() => db.query("select entity_deletion_ready()"));
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});

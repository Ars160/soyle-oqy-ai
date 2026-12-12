import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
test("migrations execute and RLS separates students, teachers and private audio", async () => {
  const db = new PGlite();
  const ids = {
    teacher: "00000000-0000-0000-0000-000000000001",
    other: "00000000-0000-0000-0000-000000000002",
    a: "00000000-0000-0000-0000-000000000003",
    b: "00000000-0000-0000-0000-000000000004",
    class: "00000000-0000-0000-0000-000000000010",
    sub: "00000000-0000-0000-0000-000000000020",
  };
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
   create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
   alter table storage.objects enable row level security;
   grant usage on schema public,auth,storage to authenticated,anon;
   grant select,insert,update,delete on storage.objects to authenticated;
   alter default privileges in schema public grant all on tables to authenticated;`);
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/001_initial.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/002_tasks.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/003_server_permissions.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec("set role service_role");
    assert.equal(
      (await db.query("select count(*)::int as n from public.tasks")).rows[0].n,
      80,
    );
    await db.exec("reset role");
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/004_complete_features.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.equal(
      (await db.query("select count(*)::int as n from public.tasks")).rows[0].n,
      80,
    );
    for (const id of [ids.teacher, ids.other, ids.a, ids.b])
      await db.query("insert into auth.users values($1)", [id]);
    await db.query(
      `insert into public.profiles values($1,'Teacher','teacher'),($2,'Other','teacher'),($3,'Student A','student'),($4,'Student B','student')`,
      [ids.teacher, ids.other, ids.a, ids.b],
    );
    await db.query("insert into public.classes values($1,$2,'2A',2)", [
      ids.class,
      ids.teacher,
    ]);
    await db.query("insert into public.class_members values($1,$2),($1,$3)", [
      ids.class,
      ids.a,
      ids.b,
    ]);
    const as = async (id) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.exec("set role authenticated");
    };
    await as(ids.a);
    assert.equal((await db.query("select * from profiles")).rows.length, 1);
    await assert.rejects(
      db.query("update profiles set role='teacher' where id=$1", [ids.a]),
      /permission denied/,
    );
    await db.query(
      "insert into storage.objects(bucket_id,name) values('audio',$1)",
      [ids.a + "/test.webm"],
    );
    await assert.rejects(
      db.query(
        "insert into storage.objects(bucket_id,name) values('audio',$1)",
        [ids.b + "/bad.webm"],
      ),
      /row-level security/,
    );
    await db.query(
      "insert into submissions(id,student_id,class_id,task_id,audio_path,duration) values($1,$2,$3,'MIN-G2-01',$4,30)",
      [ids.sub, ids.a, ids.class, ids.a + "/test.webm"],
    );
    await assert.rejects(
      db.query(
        "insert into submissions(student_id,class_id,task_id,audio_path,duration) values($1,$2,'MIN-G1-01',$3,30)",
        [ids.a, ids.class, ids.a + "/test.webm"],
      ),
      /row-level security/,
    );
    await as(ids.b);
    assert.equal((await db.query("select * from submissions")).rows.length, 0);
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await as(ids.other);
    assert.equal((await db.query("select * from submissions")).rows.length, 0);
    assert.equal((await db.query("select * from profiles")).rows.length, 1);
    await as(ids.teacher);
    assert.equal((await db.query("select * from submissions")).rows.length, 1);
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      1,
    );
    await db.query(
      "insert into reviews(submission_id,teacher_id,corrected_text) values($1,$2,'Күн жылы')",
      [ids.sub, ids.teacher],
    );
    await as(ids.a);
    assert.equal((await db.query("select * from reviews")).rows.length, 1);
    await assert.rejects(
      db.query("insert into vocabulary(student_id,word) values($1,'сөз')", [
        ids.a,
      ]),
      /row-level security/,
    );
    const exercise = (
      await db.query(
        "insert into exercises(student_id,class_id,prompt,answer) values($1,$2,'сөз','Мен оқимын') returning id",
        [ids.a, ids.class],
      )
    ).rows[0].id;
    await assert.rejects(
      db.query(
        "insert into reading_measurements(student_id,class_id,school_year,month,wpm) values($1,$2,2026,10,80)",
        [ids.a, ids.class],
      ),
      /row-level security/,
    );
    await as(ids.b);
    assert.equal((await db.query("select * from exercises")).rows.length, 0);
    await as(ids.teacher);
    await db.query(
      "update exercises set reviewed=true,feedback='Жақсы' where id=$1",
      [exercise],
    );
    await db.query(
      "insert into reading_measurements(student_id,class_id,school_year,month,wpm) values($1,$2,2026,10,80)",
      [ids.a, ids.class],
    );
    await db.query(
      "insert into storage.objects(bucket_id,name) values('learning-assets',$1)",
      [ids.teacher + "/picture.webp"],
    );
    await db.query(
      "insert into task_overrides(class_id,task_id,image_path) values($1,'G2-01',$2)",
      [ids.class, ids.teacher + "/picture.webp"],
    );
    await db.query(
      "insert into legacy_records(student_id,class_id,legacy_id,payload) values($1,$2,'old-one','{}')",
      [ids.a, ids.class],
    );
    await as(ids.a);
    assert.equal(
      (await db.query("select * from reading_measurements")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select * from legacy_records")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select reviewed from exercises")).rows[0].reviewed,
      true,
    );
    assert.equal(
      (
        await db.query(
          "select * from storage.objects where bucket_id='learning-assets'",
        )
      ).rows.length,
      1,
    );
    await as(ids.other);
    assert.equal(
      (await db.query("select * from reading_measurements")).rows.length,
      0,
    );
    assert.equal((await db.query("select * from exercises")).rows.length, 0);
    assert.equal(
      (await db.query("select * from task_overrides")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from legacy_records")).rows.length,
      0,
    );
    await db.exec("reset role");
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/005_original_reading_library.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from tasks where id like 'READ-%'",
        )
      ).rows[0].n,
      40,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from tasks where id like 'MIN-%'",
        )
      ).rows[0].n,
      40,
    );
  } finally {
    await db.close();
  }
});

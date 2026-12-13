import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerEntityDeletion } from "../server/entity-deletion.js";
import { deletionMarkup } from "../src/pages/delete-dialog.js";
const T = "10000000-0000-4000-8000-000000000001",
  S = "10000000-0000-4000-8000-000000000002",
  C = "10000000-0000-4000-8000-000000000003",
  X = "10000000-0000-4000-8000-000000000004";
async function fixture({
  ready = true,
  role = "teacher",
  owner = T,
  failAuth = false,
} = {}) {
  const mutations = [];
  const data = {
    profiles: [
      { id: T, role, full_name: "Teacher" },
      { id: S, role: "student", full_name: "Student" },
    ],
    classes: [{ id: C, teacher_id: owner, name: "1 A" }],
    class_members: [{ class_id: C, student_id: S }],
    submissions: [
      {
        id: "work",
        student_id: S,
        class_id: C,
        audio_path: S + "/record.webm",
      },
    ],
    vocabulary: [{ id: "word", student_id: S }],
    reading_measurements: [{ id: "month", student_id: S }],
    legacy_records: [],
    learning_rewards: [],
    exercises: [],
    task_overrides: [],
  };
  const client = {
    from(table) {
      let filters = [],
        write = false;
      const q = {
        select() {
          return q;
        },
        eq(k, v) {
          filters.push((r) => r[k] === v);
          return q;
        },
        in(k, vs) {
          filters.push((r) => vs.includes(r[k]));
          return q;
        },
        delete() {
          write = true;
          return q;
        },
        async maybeSingle() {
          return {
            data:
              (data[table] || []).filter((r) =>
                filters.every((f) => f(r)),
              )[0] || null,
          };
        },
        single() {
          return q.maybeSingle();
        },
        then(resolve, reject) {
          if (write) mutations.push({ delete: table });
          return Promise.resolve({
            data: (data[table] || []).filter((r) => filters.every((f) => f(r))),
          }).then(resolve, reject);
        },
      };
      return q;
    },
    async rpc() {
      return ready ? { data: true } : { error: { code: "PGRST202" } };
    },
    storage: {
      from(bucket) {
        return {
          async list() {
            return { data: [] };
          },
          async remove(paths) {
            mutations.push({ bucket, paths });
            return { data: [] };
          },
        };
      },
    },
    auth: {
      admin: {
        async getUserById() {
          return { data: { user: { app_metadata: { soyle_teacher_id: T } } } };
        },
        async deleteUser(id) {
          if (failAuth) return { error: { code: "auth_failed" } };
          mutations.push({ account: id });
          return { data: {} };
        },
      },
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: T };
    req.db = client;
    next();
  });
  registerEntityDeletion(app, client);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  return {
    data,
    mutations,
    close: () => new Promise((r) => server.close(r)),
    async request(path, method = "POST", body = {}) {
      const res = await fetch(
        `http://127.0.0.1:${server.address().port}/api/${path}`,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      return { status: res.status, data: await res.json() };
    },
  };
}
test("full deletion requires teacher ownership, migration and exact confirmation", async () => {
  for (const options of [{ role: "student" }, { owner: X }, { ready: false }]) {
    const f = await fixture(options);
    try {
      const r = await f.request("deletions/preview", "POST", {
        kind: "class",
        id: C,
      });
      assert.equal(r.status, options.ready === false ? 503 : 403);
      assert.deepEqual(f.mutations, []);
    } finally {
      await f.close();
    }
  }
  const f = await fixture();
  try {
    const noConfirmation = await f.request("students/" + S, "DELETE");
    assert.equal(noConfirmation.status, 409);
    assert.deepEqual(f.mutations, []);
    const teacher = await f.request("students/" + T, "DELETE");
    assert.equal(teacher.status, 403);
    assert.deepEqual(f.mutations, []);
  } finally {
    await f.close();
  }
});
test("preview exposes impact; changed data invalidates confirmation without mutations", async () => {
  const f = await fixture();
  try {
    const p = await f.request("deletions/preview", "POST", {
      kind: "class",
      id: C,
    });
    assert.equal(p.status, 200);
    assert.equal(p.data.counts.students, 1);
    assert.equal(p.data.counts.works, 1);
    assert.equal(p.data.counts.words, 1);
    f.data.submissions.push({
      id: "new",
      student_id: S,
      class_id: C,
      audio_path: S + "/new.webm",
    });
    const r = await f.request("classes/" + C, "DELETE", {
      confirmation: p.data.label,
      fingerprint: p.data.fingerprint,
    });
    assert.equal(r.status, 409);
    assert.deepEqual(f.mutations, []);
  } finally {
    await f.close();
  }
});
test("student deletion removes owned audio before Auth account; class deletion removes class last", async () => {
  for (const kind of ["student", "class"]) {
    const f = await fixture();
    try {
      const id = kind === "student" ? S : C;
      // A malformed reference must not grant delete access to another account's file.
      f.data.submissions.push({
        id: "bad-path",
        student_id: S,
        audio_path: X + "/foreign.webm",
      });
      const p = await f.request("deletions/preview", "POST", { kind, id });
      const r = await f.request(
        (kind === "student" ? "students/" : "classes/") + id,
        "DELETE",
        { confirmation: p.data.label, fingerprint: p.data.fingerprint },
      );
      assert.equal(r.status, 200);
      assert.deepEqual(f.mutations[0], {
        bucket: "audio",
        paths: [S + "/record.webm"],
      });
      assert.deepEqual(f.mutations[1], { account: S });
      assert.equal(f.mutations.length, kind === "student" ? 2 : 3);
      if (kind === "class")
        assert.deepEqual(f.mutations[2], { delete: "classes" });
    } finally {
      await f.close();
    }
  }
});
test("failed account removal retains class and reports incomplete operation", async () => {
  const f = await fixture({ failAuth: true });
  try {
    const p = await f.request("deletions/preview", "POST", {
      kind: "class",
      id: C,
    });
    const r = await f.request("classes/" + C, "DELETE", {
      confirmation: p.data.label,
      fingerprint: p.data.fingerprint,
    });
    assert.equal(r.status, 502);
    assert.equal(
      f.mutations.some((m) => m.delete === "classes"),
      false,
    );
  } finally {
    await f.close();
  }
});
test("empty class and teacher-owned unassigned student can be deleted", async () => {
  for (const kind of ["class", "student"]) {
    const f = await fixture();
    try {
      f.data.class_members = [];
      const id = kind === "class" ? C : S;
      const p = await f.request("deletions/preview", "POST", { kind, id });
      assert.equal(p.status, 200);
      const r = await f.request(
        (kind === "class" ? "classes/" : "students/") + id,
        "DELETE",
        { confirmation: p.data.label, fingerprint: p.data.fingerprint },
      );
      assert.equal(r.status, 200);
      if (kind === "class")
        assert.deepEqual(f.mutations, [{ delete: "classes" }]);
    } finally {
      await f.close();
    }
  }
});
test("delete dialog explains full account impact, escapes names and starts disabled", () => {
  const html = deletionMarkup({
    kind: "class",
    label: "<script>1 A</script>",
    counts: { students: 2, works: 4, words: 5, measurements: 8 },
  });
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.match(html, /аккаунттары жойылады/);
  assert.match(html, /type="submit" class="danger-button" disabled/);
});

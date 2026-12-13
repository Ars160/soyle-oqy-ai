import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerManagement } from "../server/management.js";
const id = "11111111-1111-4111-8111-111111111111";
function client(rows, counts = {}, mutations = []) {
  return {
    from(table) {
      let write = false;
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        update(value) {
          write = true;
          mutations.push({ table, value });
          return query;
        },
        delete() {
          write = true;
          mutations.push({ table, delete: true });
          return query;
        },
        maybeSingle() {
          return Promise.resolve({ data: rows[table] ?? null });
        },
        single() {
          return Promise.resolve({ data: rows[table] ?? null });
        },
        then(resolve, reject) {
          return Promise.resolve({
            data: write ? null : rows[table],
            count: counts[table] || 0,
          }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}
async function request({
  method,
  path,
  body,
  rows = {},
  counts = {},
  recordId = id,
  userId = "teacher",
  suffix = "",
}) {
  const mutations = [],
    admin = client(rows, counts, mutations);
  admin.auth = {
    admin: {
      async deleteUser(userId) {
        mutations.push({ accountDeleted: true, userId });
        return {};
      },
      async updateUserById(userId, values) {
        mutations.push({ accountUpdated: true, userId, values });
        return {};
      },
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: userId };
    req.db = client(rows);
    next();
  });
  registerManagement(app, admin);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/${path}/${recordId}${suffix}`,
      {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    return { status: response.status, data: await response.json(), mutations };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
test("management rejects inaccessible classes without admin mutations", async () => {
  const r = await request({
    method: "PATCH",
    path: "classes",
    body: { name: "4A", grade: 4 },
  });
  assert.equal(r.status, 403);
  assert.deepEqual(r.mutations, []);
});
test("archive preserves learning history and requires an owned class", async () => {
  const denied = await request({
    method: "PATCH",
    path: "classes",
    suffix: "/archive",
    body: { archived: true },
  });
  assert.equal(denied.status, 403);
  assert.deepEqual(denied.mutations, []);
  const rows = { classes: { id, grade: 4 }, class_members: { class_id: id } };
  for (const path of ["classes", "students"]) {
    const archived = await request({
      method: "PATCH",
      path,
      suffix: "/archive",
      body: { archived: true },
      rows,
      counts: { submissions: 9 },
    });
    assert.equal(archived.status, 200);
    assert.ok(archived.mutations[0].value.archived_at);
    assert.equal(
      archived.mutations.some((m) => m.delete || m.accountDeleted),
      false,
    );
    const restored = await request({
      method: "PATCH",
      path,
      suffix: "/archive",
      body: { archived: false },
      rows,
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.mutations[0].value.archived_at, null);
  }
});
test("teacher can edit only their own profile", async () => {
  const own = await request({
    method: "PATCH",
    path: "profile",
    userId: id,
    rows: { profiles: { id, role: "teacher" } },
    body: { name: "New teacher" },
  });
  assert.equal(own.status, 200);
  assert.deepEqual(own.mutations[0].value, { full_name: "New teacher" });
  const foreign = await request({
    method: "PATCH",
    path: "profile",
    body: { name: "Other" },
  });
  assert.equal(foreign.status, 403);
  assert.deepEqual(foreign.mutations, []);
});
test("management renames owned class but protects grade of used class", async () => {
  const rows = { classes: { id, grade: 4 } };
  const renamed = await request({
    method: "PATCH",
    path: "classes",
    rows,
    body: { name: "  4 B  ", grade: 4 },
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.mutations[0].value.name, "4 B");
  const blocked = await request({
    method: "PATCH",
    path: "classes",
    rows,
    counts: { submissions: 1 },
    body: { name: "4 B", grade: 3 },
  });
  assert.equal(blocked.status, 409);
  assert.deepEqual(blocked.mutations, []);
});
test("management only permits teacher-owned vocabulary operations", async () => {
  const r = await request({
    method: "DELETE",
    path: "vocabulary",
    rows: { vocabulary: { student_id: id }, class_members: { class_id: id } },
  });
  assert.equal(r.status, 403);
  assert.deepEqual(r.mutations, []);
});
// Full deletion authorization, confirmation and history cleanup are covered in
// entity-deletion.test.js and deletion-database.test.js.
test("student edit trims name and only resets password when requested", async () => {
  const rows = { classes: { id, grade: 4 }, class_members: { class_id: id } };
  const renamed = await request({
    method: "PATCH",
    path: "students",
    rows,
    body: { name: "  Оқушы  ", password: "" },
  });
  assert.equal(renamed.status, 200);
  assert.deepEqual(renamed.mutations, [
    { table: "profiles", value: { full_name: "Оқушы" } },
  ]);
  const changed = await request({
    method: "PATCH",
    path: "students",
    rows,
    body: { name: "Оқушы", password: "test-password-123" },
  });
  assert.equal(changed.status, 200);
  assert.deepEqual(changed.mutations[0], {
    accountUpdated: true,
    userId: id,
    values: { password: "test-password-123" },
  });
  assert.equal(changed.mutations[1].value.full_name, "Оқушы");
});
test("student edit validates names and password before any mutation", async () => {
  const rows = { classes: { id, grade: 4 }, class_members: { class_id: id } };
  for (const body of [
    { name: "  " },
    { name: "a".repeat(121) },
    { name: "Student", password: "short" },
    { name: "Student", password: "a".repeat(129) },
    { name: "Student", password: 1234567890 },
  ]) {
    const r = await request({ method: "PATCH", path: "students", rows, body });
    assert.equal(r.status, 400);
    assert.deepEqual(r.mutations, []);
  }
});
test("teacher can update and delete vocabulary with validated fields", async () => {
  const rows = {
    classes: { id, grade: 4 },
    class_members: { class_id: id },
    vocabulary: { id, student_id: id },
  };
  const edited = await request({
    method: "PATCH",
    path: "vocabulary",
    rows,
    body: {
      word: "  кітап  ",
      example: "  Мен кітап оқимын.  ",
      status: "learning",
    },
  });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.mutations, [
    {
      table: "vocabulary",
      value: {
        word: "кітап",
        example: "Мен кітап оқимын.",
        status: "learning",
      },
    },
  ]);
  const deleted = await request({ method: "DELETE", path: "vocabulary", rows });
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.mutations, [{ table: "vocabulary", delete: true }]);
  for (const body of [
    { word: "кітап", example: "", status: "unknown" },
    { word: "", example: "", status: "new" },
    { word: "кітап", example: "x".repeat(2001), status: "new" },
  ]) {
    const r = await request({
      method: "PATCH",
      path: "vocabulary",
      rows,
      body,
    });
    assert.equal(r.status, 400);
    assert.deepEqual(r.mutations, []);
  }
});
test("custom task changes reject seeded tasks and preserve submitted work", async () => {
  const recordId = "CUSTOM-" + id;
  const rows = {
    tasks: { id: recordId, class_id: id, created_by: "teacher" },
    classes: { id, grade: 4 },
  };
  const seeded = await request({
    method: "DELETE",
    path: "tasks",
    recordId: "READ-01",
    rows,
  });
  assert.equal(seeded.status, 400);
  for (const method of ["PATCH", "DELETE"]) {
    const used = await request({
      method,
      path: "tasks",
      recordId,
      rows,
      counts: { submissions: 1 },
      body: { title: "Updated", content: "Text", kind: "read" },
    });
    assert.equal(used.status, 409);
    assert.deepEqual(used.mutations, []);
  }
});
test("custom task changes require creator and class ownership", async () => {
  const recordId = "CUSTOM-" + id;
  const body = { title: "  Updated  ", content: "Text", kind: "read" };
  const rows = {
    tasks: { id: recordId, class_id: id, created_by: "teacher" },
    classes: { id, grade: 4 },
  };
  const edited = await request({
    method: "PATCH",
    path: "tasks",
    recordId,
    rows,
    body,
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.mutations[0].value.title, "Updated");
  const blocked = await request({
    method: "PATCH",
    path: "tasks",
    recordId,
    rows: { ...rows, tasks: { ...rows.tasks, created_by: "other" } },
    body,
  });
  assert.equal(blocked.status, 403);
  assert.deepEqual(blocked.mutations, []);
  const deleted = await request({
    method: "DELETE",
    path: "tasks",
    recordId,
    rows,
  });
  assert.equal(deleted.status, 200);
  assert.deepEqual(
    deleted.mutations.map((m) => m.table),
    ["task_overrides", "tasks"],
  );
});

test("student login edits validate the registration format and update the same auth identity", async () => {
  const rows = { profiles: { role: "teacher" }, classes: { id }, class_members: { class_id: id } };
  const edit = (login, scope = rows) => request({
    method: "PATCH", path: "students", rows: scope, body: { name: "Student", login },
  });
  for (const value of ["", "sxx", "sABC", "s abc", "s" + "a".repeat(31), ["svalid"]]) {
    const { status, mutations } = await edit(value);
    assert.equal(status, 400);
    assert.deepEqual(mutations, []);
  }
  const { status, mutations } = await edit("snew_login-2");
  assert.equal(status, 200);
  assert.deepEqual(mutations[0], { accountUpdated: true, userId: id,
    values: { email: "snew_login-2@students.soyle.invalid", email_confirm: true } });
  for (const scope of [{ ...rows, classes: null }, { ...rows, profiles: { role: "student" } }]) {
    const denied = await edit("svalid", scope);
    assert.equal(denied.status, 403);
    assert.deepEqual(denied.mutations, []);
  }
});

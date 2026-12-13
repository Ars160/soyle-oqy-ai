import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { resolveLoginEmail } from "../src/services/login.js";

test("teacher shortcut uses the same account email", () => {
  assert.equal(resolveLoginEmail(" Teacher "), "teacher@example.com");
});

test("email sign-in and existing pupil login mapping stay unchanged", () => {
  assert.equal(resolveLoginEmail(" teacher@example.com "), "teacher@example.com");
  assert.equal(resolveLoginEmail(" Demo01 "), "Demo01@students.soyle.invalid");
  assert.equal(resolveLoginEmail("teacher@students.soyle.invalid"), "teacher@students.soyle.invalid");
  assert.equal(resolveLoginEmail("teacher2"), "teacher2@students.soyle.invalid");
});

test("teacher profile displays the alias instead of the underlying email", async () => {
  const vite=await createServer({ server: { middlewareMode: true }, appType: "custom" });
  try {
    const { teacherProfile } = await vite.ssrLoadModule("/src/pages/teacher.js");
    const w = { login: "teacher@example.com", profile: { full_name: "Мұғалім" }, profiles: [], classes: [] };
    assert.match(teacherProfile(w, { esc: String }), /<dt>Логин<\/dt><dd>teacher<\/dd>/);
    assert.doesNotMatch(teacherProfile(w, { esc: String }), /teacher@example\.com/);
    assert.match(teacherProfile({ ...w, login: "other@example.com" }, { esc: String }), /<dt>Email<\/dt><dd>other@example\.com<\/dd>/);
  } finally { await vite.close(); }
});
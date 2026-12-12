import test from "node:test";
import assert from "node:assert/strict";
import { navigation, dashboard, shellHeader } from "../src/pages/design.js";
import { studentHome } from "../src/pages/student.js";
const esc = (v) =>
  String(v ?? "").replace(
    /[<>&"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c],
  );
function workspace(role) {
  return {
    profile: { id: "user", role, full_name: "<User>" },
    classes: [{ id: "class", name: "2A", grade: 2 }],
    members: [{ class_id: "class", student_id: "user" }],
    profiles: [],
    submissions: [],
    reviews: [],
    vocabulary: [],
  };
}
const helpers = {
  esc,
  button: (t, a) => `<button data-action="${a}">${t}</button>`,
  name: () => "<Student>",
  task: () => null,
};
test("role navigation exposes original features and has a mobile menu", () => {
  const teacher = navigation(workspace("teacher"), "monitor", esc);
  assert.match(teacher, /page:tasks/);
  assert.match(teacher, /page:analytics/);
  assert.match(teacher, /page:profile/);
  assert.doesNotMatch(teacher, /page:library|page:showcase|page:add/);
  assert.match(teacher, /aria-current="page"/);
  assert.match(teacher, /ui:menu/);
  assert.doesNotMatch(teacher, /page:transfer/);
  const student = navigation(workspace("student"), "reading", esc, true);
  for (const page of ["home", "leaderboard", "vocab", "awards"])
    assert.match(student, new RegExp("page:" + page));
  assert.match(student, /menu-scrim/);
  assert.doesNotMatch(student, /page:class/);
  for (const page of ["reading", "speaking", "minute", "exercises", "progress"])
    assert.doesNotMatch(student, new RegExp("page:" + page));
});
test("dashboard keeps real empty data and escapes account names", () => {
  const w = workspace("teacher"),
    html = dashboard(w, helpers);
  assert.match(html, /Барлығы тексерілді/);
  assert.match(html, /&lt;User&gt;/);
  assert.doesNotMatch(html, /<User>/);
  assert.match(html, /page:monitor/);
  assert.match(studentHome(workspace("student"), helpers), /page:reading/);
  assert.match(studentHome(workspace("student"), helpers), /page:speaking/);
  assert.match(shellHeader(w, "class", esc), /&lt;User&gt;/);
});

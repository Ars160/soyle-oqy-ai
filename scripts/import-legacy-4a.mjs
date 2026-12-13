// User-requested import of the supplied site's explicitly synthetic MON_DEMO data.
// Source HTML and names remain in ignored local QA/output folders, never Git.
import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { readingGrade } from "../src/services/learning.js";
const sourceUrl = "https://preeminent-tapioca-bfd7d0.netlify.app/";
const html = await readFile(".qa/legacy-4a/index.html", "utf8");
function extract(name) {
  const match = html.match(new RegExp("const " + name + "=(\\[.*?\\]);"));
  if (!match) throw new Error("Source array not found: " + name);
  return JSON.parse(match[1]);
}
const roster = extract("CLASS_4A_ACCOUNTS"),
  demo = extract("MON_DEMO");
if (roster.length !== 22 || demo.length !== 22)
  throw new Error("Unexpected source roster size");
for (const row of roster) {
  const data = demo.find((d) => d.name === row.name);
  if (
    !data ||
    data.values.length !== 8 ||
    data.values.some((n) => !Number.isInteger(n) || n < 0 || n > 300) ||
    row.classYear !== "2025-2026"
  )
    throw new Error("Invalid source record");
}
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
const check = (r) => {
  if (r.error) throw new Error(r.error.code || r.error.message);
  return r.data;
};
check(
  await admin.from("reading_measurements").select("teacher_grade").limit(0),
);
const owner = check(await admin.auth.admin.getUserById(saved.userId)).user;
if (owner.email !== saved.email) throw new Error("Teacher mismatch");
const allUsers = check(
  await admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
).users;
let classroom = check(
  await admin
    .from("classes")
    .select("*")
    .eq("teacher_id", saved.userId)
    .eq("name", "4 А")
    .maybeSingle(),
);
await mkdir(".qa/legacy-4a", { recursive: true });
if (classroom) {
  if (classroom.grade !== 4)
    throw new Error("Existing class has a different grade");
  const members = check(
    await admin
      .from("class_members")
      .select("student_id")
      .eq("class_id", classroom.id),
  );
  if (
    members.some(
      (m) =>
        !allUsers.some(
          (u) =>
            u.id === m.student_id &&
            u.app_metadata?.legacy_source === sourceUrl,
        ),
    )
  )
    throw new Error("Existing 4 A contains unrelated students; import stopped");
  await writeFile(
    ".qa/legacy-4a/before-import.json",
    JSON.stringify(
      {
        classroom,
        measurements: check(
          await admin
            .from("reading_measurements")
            .select("*")
            .eq("class_id", classroom.id),
        ),
      },
      null,
      2,
    ),
  );
} else {
  classroom = check(
    await admin
      .from("classes")
      .insert({ teacher_id: saved.userId, name: "4 А", grade: 4 })
      .select()
      .single(),
  );
}
const manifest = {
  classId: classroom.id,
  sourceUrl,
  sourceHash: createHash("sha256").update(html).digest("hex"),
  sourceKind: "demo",
  schoolYear: 2025,
  accounts: [],
};
await writeFile(
  ".qa/legacy-4a/source-data.json",
  JSON.stringify(
    {
      roster: roster.map(({ id, name, grade, classYear }) => ({
        id,
        name,
        grade,
        classYear,
      })),
      measurements: demo,
    },
    null,
    2,
  ),
);
for (let i = 0; i < roster.length; i++) {
  const original = roster[i],
    values = demo.find((d) => d.name === original.name).values;
  let user = allUsers.find(
    (u) =>
      u.app_metadata?.legacy_source === sourceUrl &&
      u.app_metadata?.legacy_source_student_id === original.id,
  );
  let login =
    user?.email?.split("@")[0] || "s4a" + String(i + 1).padStart(2, "0");
  if (!user) {
    if (allUsers.some((u) => u.email === login + "@students.soyle.invalid"))
      login = "s4a25_" + String(i + 1).padStart(2, "0");
    if (allUsers.some((u) => u.email === login + "@students.soyle.invalid"))
      throw new Error("Import login collision");
    user = check(
      await admin.auth.admin.createUser({
        email: login + "@students.soyle.invalid",
        password: "123456789",
        email_confirm: true,
        app_metadata: {
          soyle_teacher_id: saved.userId,
          legacy_source: sourceUrl,
          legacy_source_student_id: original.id,
          legacy_measurements_synthetic: true,
        },
      }),
    ).user;
    allUsers.push(user);
  } else {
    if (user.app_metadata?.soyle_teacher_id !== saved.userId)
      throw new Error("Imported student belongs to another teacher");
    const oldMember = check(
      await admin
        .from("class_members")
        .select("class_id")
        .eq("student_id", user.id)
        .maybeSingle(),
    );
    if (oldMember && oldMember.class_id !== classroom.id)
      throw new Error("Imported student has been moved; not overwritten");
    check(
      await admin.auth.admin.updateUserById(user.id, { password: "123456789" }),
    );
  }
  manifest.accounts.push({
    id: user.id,
    name: original.name,
    login,
    password: "123456789",
    sourceId: original.id,
  });
  await writeFile(
    ".qa/legacy-4a/import-manifest.json",
    JSON.stringify(manifest, null, 2),
  );
  check(
    await admin
      .from("profiles")
      .upsert(
        { id: user.id, full_name: original.name, role: "student" },
        { onConflict: "id", ignoreDuplicates: true },
      ),
  );
  check(
    await admin
      .from("class_members")
      .upsert(
        { class_id: classroom.id, student_id: user.id },
        { onConflict: "student_id" },
      ),
  );
  const rows = [10, 11, 12, 1, 2, 3, 4, 5].map((month, j) => ({
    student_id: user.id,
    class_id: classroom.id,
    school_year: 2025,
    month,
    wpm: values[j],
    measurement_basis: "legacy",
    teacher_grade: month === 5 ? readingGrade(values[j], 5, 4) : null,
  }));
  // Ignore duplicates so a later re-run never resets teacher-edited results.
  check(
    await admin
      .from("reading_measurements")
      .upsert(rows, {
        onConflict: "student_id,school_year,month,measurement_basis",
        ignoreDuplicates: true,
      }),
  );
  check(
    await admin
      .from("legacy_records")
      .upsert(
        {
          student_id: user.id,
          class_id: classroom.id,
          legacy_id: "monitor:" + original.id,
          payload: {
            kind: "monitor_import",
            source_kind: "demo",
            source_url: sourceUrl,
            school_year: 2025,
            original_student_id: original.id,
            original_name: original.name,
            original_values: values,
            original_may_grade: readingGrade(values[7], 5, 4),
          },
        },
        { onConflict: "student_id,legacy_id", ignoreDuplicates: true },
      ),
  );
}
const teacher = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  options,
);
check(
  await teacher.auth.signInWithPassword({
    email: saved.email,
    password: saved.password,
  }),
);
const records = check(
  await teacher
    .from("reading_measurements")
    .select("*")
    .eq("class_id", classroom.id)
    .eq("school_year", 2025)
    .eq("measurement_basis", "legacy"),
);
if (records.length !== 176)
  throw new Error("Expected 176 imported measurements");
let exact = true;
for (const account of manifest.accounts) {
  const values = demo.find((d) => d.name === account.name).values;
  for (const [j, month] of [10, 11, 12, 1, 2, 3, 4, 5].entries())
    if (
      records.find((r) => r.student_id === account.id && r.month === month)
        ?.wpm !== values[j]
    )
      exact = false;
}
const student = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  options,
);
check(
  await student.auth.signInWithPassword({
    email: manifest.accounts[0].login + "@students.soyle.invalid",
    password: "123456789",
  }),
);
const visible = check(await student.from("reading_measurements").select("*"));
if (
  visible.some((r) => r.student_id !== manifest.accounts[0].id) ||
  visible.length !== 8
)
  throw new Error("Student visibility verification failed");
await mkdir("output/teacher-handoff", { recursive: true });
const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
const csv = [
  ["№", "Оқушы", "Логин", "Құпиясөз", "Сынып", "Оқу жылы"],
  ...manifest.accounts.map((a, i) => [
    i + 1,
    a.name,
    a.login,
    "123456789",
    "4 А",
    "2025-2026",
  ]),
]
  .map((row) => row.map(quote).join(";"))
  .join("\r\n");
await writeFile(
  "output/teacher-handoff/4A_Oqushy_Loginderi_JEKE.csv",
  "\ufeff" + csv,
);
console.log(
  JSON.stringify({
    className: "4 А",
    students: manifest.accounts.length,
    measurements: records.length,
    schoolYear: "2025-2026",
    basis: "legacy",
    sourceIsDemo: true,
    exactSourceValues: exact,
    teacherVisible: true,
    studentIsolationVerified: true,
    passwordsSet: true,
  }),
);

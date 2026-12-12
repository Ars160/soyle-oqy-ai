import { loadFeatures } from "./features.js";
import { loadStudentLearning } from "./student-learning.js";
import { supabase as db, check, api } from "./supabase.js";
export async function loadWorkspace() {
  const session = check(await db.auth.getSession()).session;
  if (!session) return null;
  const profile = check(
    await db.from("profiles").select("*").eq("id", session.user.id).single(),
  );
  const results = await Promise.all([
    db.from("classes").select("*").order("name"),
    db.from("class_members").select("*"),
    db.from("profiles").select("*"),
    db.from("tasks").select("*").order("id"),
    db
      .from("submissions")
      .select("*")
      .order("created_at", { ascending: false }),
    db.from("reviews").select("*"),
    db.from("vocabulary").select("*"),
  ]);
  const [classes, members, profiles, tasks, submissions, reviews, vocabulary] =
    results.map(check);
  const features = await loadFeatures();
  let unassigned = [],
    unassignedError = "";
  if (profile.role === "teacher")
    try {
      unassigned =
        (await api("/students/unassigned", { method: "GET" })).profiles || [];
    } catch (error) {
      unassignedError = error.message;
    }
  const effectiveTasks =
    profile.role === "student"
      ? tasks.map((t) => {
          const o = features.overrides.find(
            (o) =>
              o.task_id === t.id && classes.some((c) => c.id === o.class_id),
          );
          return {
            ...t,
            image: o?.image_url || t.image,
            published: o?.published ?? true,
          };
        })
      : tasks;
  const workspace = {
    ...features,
    profile,
    login: session.user.email?.endsWith("@students.soyle.invalid")
      ? session.user.email.split("@")[0]
      : session.user.email || "",
    classes,
    members,
    profiles: [
      ...new Map([...profiles, ...unassigned].map((p) => [p.id, p])).values(),
    ],
    unassigned,
    unassignedError,
    tasks: effectiveTasks,
    submissions,
    reviews,
    vocabulary,
  };
  return { ...workspace, ...(await loadStudentLearning(workspace)) };
}
export async function saveSubmission(row, blob) {
  const ext = blob.type.includes("mp4")
    ? "mp4"
    : blob.type.includes("ogg")
      ? "ogg"
      : "webm";
  const path = `${row.student_id}/${crypto.randomUUID()}.${ext}`;
  check(
    await db.storage.from("audio").upload(path, blob, {
      contentType: blob.type.split(";")[0],
      upsert: false,
    }),
  );
  const result = await db
    .from("submissions")
    .insert({ ...row, audio_path: path })
    .select()
    .single();
  if (result.error) {
    await db.storage.from("audio").remove([path]);
    throw result.error;
  }
  return result.data;
}
export async function audioUrl(path) {
  return check(await db.storage.from("audio").createSignedUrl(path, 300))
    .signedUrl;
}

import {
  loadWorkspaceData,
  loadUnassignedStudents,
} from "./workspace-loader.js";
import { loadFeatures } from "./features.js";
import { loadStudentLearning } from "./student-learning.js";
import { supabase as db, check, api } from "./supabase.js";
export async function loadWorkspace() {
  const session = check(await db.auth.getSession()).session;
  if (!session) return null;
  return loadWorkspaceData({
    async loadBase() {
      const result = await Promise.all([
        db.from("profiles").select("*").eq("id", session.user.id).single(),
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
      const [
        profile,
        classes,
        members,
        profiles,
        tasks,
        submissions,
        reviews,
        vocabulary,
      ] = result.map(check);
      return {
        profile,
        classes,
        members,
        profiles,
        tasks,
        submissions,
        reviews,
        vocabulary,
        login: session.user.email?.endsWith("@students.soyle.invalid")
          ? session.user.email.split("@")[0]
          : session.user.email || "",
      };
    },
    loadFeatures,
    loadLearning: loadStudentLearning,
  });
}
export function loadUnassigned(workspace) {
  return loadUnassignedStudents(workspace, () =>
    api("/students/unassigned", { method: "GET" }),
  );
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

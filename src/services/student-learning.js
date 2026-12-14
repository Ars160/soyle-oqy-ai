import { supabase as db, check } from "./supabase.js";
export async function loadStudentLearning(w) {
  const tables = ["class_levels", "word_progress", "learning_rewards"];
  const rows = await Promise.all(tables.map((t) => db.from(t).select("*")));
  if (rows.some((r) => r.error && ["PGRST205", "42P01"].includes(r.error.code)))
    return {
      learningReady: false,
      levels: [],
      wordProgress: [],
      rewards: [],
      leaderboard: [],
    };
  const [levels, wordProgress, rewards] = rows.map(check);
  w = await w;
  const classroom =
    w.profile.role === "student"
      ? w.classes.find((c) =>
          w.members.some(
            (m) => m.class_id === c.id && m.student_id === w.profile.id,
          ),
        )
      : null;
  const leaderboard = classroom
    ? check(await db.rpc("class_leaderboard", { target_class: classroom.id }))
    : [];
  return { learningReady: true, levels, wordProgress, rewards, leaderboard };
}

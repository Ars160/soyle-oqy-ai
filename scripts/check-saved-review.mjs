// Explicitly user-approved real-work draft test. Never saves a review or points.
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
const credentials = JSON.parse(await readFile(".local-teacher.json", "utf8"));
const db = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: WebSocket },
  },
);
const login = await db.auth.signInWithPassword(credentials);
if (login.error) throw new Error("Teacher login failed");
const rows = await db
  .from("submissions")
  .select("*")
  .order("created_at", { ascending: false })
  .limit(10);
if (rows.error) throw new Error("Cannot read submissions");
const row = rows.data.find((r) => r.transcript?.trim());
if (!row) throw new Error("No work for draft check");
const before = await db
  .from("reviews")
  .select("*")
  .eq("submission_id", row.id)
  .maybeSingle();
const response = await fetch("http://127.0.0.1:3001/api/review-suggestion", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + login.data.session.access_token,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ submissionId: row.id, text: row.transcript }),
  signal: AbortSignal.timeout(80000),
});
const result = await response.json();
if (!response.ok) {
  console.log(JSON.stringify({ status: response.status, error: result.error }));
  process.exitCode = 1;
} else {
  const after = await db
    .from("reviews")
    .select("*")
    .eq("submission_id", row.id)
    .maybeSingle();
  if (
    before.error ||
    after.error ||
    JSON.stringify(before.data) !== JSON.stringify(after.data)
  )
    throw new Error("Saved review changed during draft check");
  console.log(
    JSON.stringify({
      status: response.status,
      kind: result.kind,
      scores: result.scores,
      imageAvailable: result.imageAvailable,
      feedbackCharacters: result.feedback.length,
      vocabularyCount: result.vocabulary.length,
      usage: result.usage,
      savedReviewUnchanged: true,
    }),
  );
}

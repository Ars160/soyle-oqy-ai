import WebSocket from "ws";
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
const { values } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string" } },
});
const password = process.env.TEACHER_PASSWORD;
if (!values.email || !values.name || !password || password.length < 10)
  throw new Error(
    "Use: TEACHER_PASSWORD env + npm run setup:teacher -- --email ... --name ... (password >=10 chars)",
  );
const db = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false }, realtime: { transport: WebSocket } },
);
const { data, error } = await db.auth.admin.createUser({
  email: values.email,
  password,
  email_confirm: true,
});
if (error) throw error;
const profile = await db
  .from("profiles")
  .insert({ id: data.user.id, full_name: values.name, role: "teacher" });
if (profile.error) {
  await db.auth.admin.deleteUser(data.user.id);
  throw profile.error;
}
console.log("Teacher created:", values.email);

import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;
export function check(result) {
  if (result.error) throw result.error;
  return result.data;
}
export async function api(path, { body, method = "POST" } = {}) {
  const session = check(await supabase.auth.getSession()).session;
  if (!session) throw new Error("Қайта кіріңіз.");
  const response = await fetch("/api" + path, {
    method,
    headers: {
      Authorization: "Bearer " + session.access_token,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Серверге қосылу мүмкін болмады." }));
  if (!response.ok) throw new Error(data.error || "Сервер қатесі");
  return data;
}

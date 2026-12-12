import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
test("hosting proxy trust is explicit and bounded", () => {
  assert.equal(createApp({}).get("trust proxy"), false);
  assert.equal(createApp({ TRUST_PROXY_HOPS: "1" }).get("trust proxy"), 1);
  assert.throws(() => createApp({ TRUST_PROXY_HOPS: "true" }));
});
test("unconfigured service has explicit health and rejects API access", async () => {
  const server = createApp({}).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    const root = "http://127.0.0.1:" + server.address().port;
    const health = await fetch(root + "/api/health").then((r) => r.json());
    assert.deepEqual(health, {
      ok: true,
      supabaseConfigured: false,
      aiConfigured: false,
    });
    const response = await fetch(root + "/api/transcribe", { method: "POST" });
    assert.equal(response.status, 503);
    assert.ok((await response.json()).error);
    const teacher = await fetch(root + "/api/teacher-submissions", {
      method: "POST",
    });
    assert.equal(teacher.status, 503);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

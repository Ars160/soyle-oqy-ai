import test from "node:test";
import assert from "node:assert/strict";
import {
  loadWorkspaceWithRecovery,
  restoreSession,
} from "../src/services/session-startup.js";
test("saved session stays loading until workspace resolves; no signed-out flash", async () => {
  let resolve;
  const pending = new Promise((r) => (resolve = r)),
    events = [];
  const result = restoreSession(() => pending, {
    loading: () => events.push("loading"),
    ready: (w) => events.push(w),
    failed: () => events.push("failed"),
  });
  assert.deepEqual(events, ["loading"]);
  const workspace = { profile: { role: "student" } };
  resolve(workspace);
  await result;
  assert.deepEqual(events, ["loading", workspace]);
});
test("confirmed signed-out session shows login only after restoration", async () => {
  const events = [];
  await restoreSession(async () => null, {
    loading: () => events.push("loading"),
    ready: (w) => events.push(w),
    failed: () => events.push("failed"),
  });
  assert.deepEqual(events, ["loading", null]);
});
test("network failure does not masquerade as signed-out; retry can restore session", async () => {
  const events = [],
    handlers = {
      loading: () => events.push("loading"),
      ready: () => events.push("ready"),
      failed: () => events.push("error"),
    };
  await restoreSession(async () => {
    throw new Error("network");
  }, handlers);
  assert.deepEqual(events, ["loading", "error"]);
  await restoreSession(
    async () => ({ profile: { role: "teacher" } }),
    handlers,
  );
  assert.deepEqual(events, ["loading", "error", "loading", "ready"]);
});
test("expired access token is refreshed once without signing out", async () => {
  let attempts = 0,
    refreshes = 0;
  const result = await loadWorkspaceWithRecovery(
    async () => {
      if (++attempts === 1) throw { code: "PGRST303", message: "JWT expired" };
      return { profile: { role: "teacher" } };
    },
    {
      refreshSession: async () => {
        refreshes++;
        return { data: { session: {} }, error: null };
      },
      signOut: () => assert.fail("valid refreshed session was signed out"),
    },
    () => assert.fail("valid refreshed session was redirected"),
  );
  assert.deepEqual(result, { profile: { role: "teacher" } });
  assert.equal(attempts, 2);
  assert.equal(refreshes, 1);
});
test("unrecoverable refresh opens login and signs out only this browser", async () => {
  const events = [];
  const result = await loadWorkspaceWithRecovery(
    async () => {
      throw new Error("JWT expired");
    },
    {
      refreshSession: async () => ({
        error: { code: "refresh_token_not_found" },
      }),
      signOut: async (options) => {
        events.push(options);
        return { error: null };
      },
    },
    () => events.push("login"),
  );
  assert.equal(result, null);
  assert.deepEqual(events, [{ scope: "local" }, "login"]);
});
test("repeated rejection after a refresh cannot loop", async () => {
  let attempts = 0,
    notices = 0;
  const result = await loadWorkspaceWithRecovery(
    async () => {
      attempts++;
      throw new Error("JWT expired");
    },
    {
      refreshSession: async () => ({ data: { session: {} }, error: null }),
      signOut: async () => ({ error: null }),
    },
    () => notices++,
  );
  assert.equal(result, null);
  assert.equal(attempts, 2);
  assert.equal(notices, 1);
});
test("network errors do not sign out before or after refresh", async () => {
  const offline = new Error("Failed to fetch");
  const auth = {
    refreshSession: async () => ({ error: offline }),
    signOut: () => assert.fail("network error caused sign-out"),
  };
  await assert.rejects(
    loadWorkspaceWithRecovery(
      async () => {
        throw offline;
      },
      auth,
      () => assert.fail(),
    ),
    (error) => error === offline,
  );
  await assert.rejects(
    loadWorkspaceWithRecovery(
      async () => {
        throw new Error("JWT expired");
      },
      auth,
      () => assert.fail(),
    ),
    (error) => error === offline,
  );
});

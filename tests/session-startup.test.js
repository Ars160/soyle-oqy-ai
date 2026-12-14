import test from "node:test";
import assert from "node:assert/strict";
import {
  loadWorkspaceData,
  loadUnassignedStudents,
} from "../src/services/workspace-loader.js";

test("workspace starts independent groups together and keeps class extras off startup", async () => {
  const started = [];
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const result = loadWorkspaceData({
    async loadBase() {
      started.push("base");
      await gate;
      return {
        profile: { role: "teacher" },
        tasks: [],
        profiles: [],
        classes: [],
      };
    },
    async loadFeatures() {
      started.push("features");
      await gate;
      return { overrides: [], measurements: [1] };
    },
    async loadLearning(base) {
      started.push("learning");
      await gate;
      await base;
      return { rewards: [2] };
    },
  });
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(started, ["base", "features", "learning"]);
  release();
  const w = await result;
  assert.deepEqual(w.measurements, [1]);
  assert.deepEqual(w.rewards, [2]);
  assert.equal(w.unassignedLoaded, false);
  assert.deepEqual(w.unassigned, []);
  await loadUnassignedStudents(w, async () => ({
    profiles: [{ id: "student", role: "student" }],
  }));
  assert.equal(w.unassignedLoaded, true);
  assert.equal(w.profiles[0].id, "student");
  await loadUnassignedStudents(w, () => {
    throw Error("must not repeat");
  });
  assert.equal(w.unassignedError, "");
});

test("parallel loading retains student publication rules and propagates access errors", async () => {
  const base = {
    profile: { role: "student" },
    profiles: [],
    classes: [{ id: "own" }],
    tasks: [{ id: "task", image: "/original" }],
  };
  const w = await loadWorkspaceData({
    loadBase: () => base,
    loadFeatures: () => ({
      overrides: [
        { class_id: "foreign", task_id: "task", image_url: "/wrong" },
        {
          class_id: "own",
          task_id: "task",
          image_url: "/own",
          published: false,
        },
      ],
    }),
    loadLearning: async (value) => {
      assert.equal(await value, base);
      return {};
    },
  });
  assert.equal(w.tasks[0].image, "/own");
  assert.equal(w.tasks[0].published, false);
  await loadUnassignedStudents(w, () => {
    throw Error("student must not call admin API");
  });
  assert.equal(w.unassignedError, "");
  await assert.rejects(
    loadWorkspaceData({
      loadBase: () => {
        throw Error("jwt expired");
      },
      loadFeatures: () => ({ overrides: [] }),
      loadLearning: async (value) => {
        await value;
        return {};
      },
    }),
    /jwt expired/,
  );
});

test("optional class API failure does not discard the loaded workspace", async () => {
  const w = {
    profile: { role: "teacher" },
    profiles: [{ id: "existing" }],
    unassigned: [],
  };
  await loadUnassignedStudents(w, async () => {
    throw Error("Server unavailable");
  });
  assert.equal(w.unassignedLoaded, true);
  assert.equal(w.unassignedError, "Server unavailable");
  assert.deepEqual(w.profiles, [{ id: "existing" }]);
});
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

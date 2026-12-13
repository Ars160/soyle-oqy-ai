// Do not show signed-out UI until restoring the saved session has finished.
export async function restoreSession(load, { loading, ready, failed }) {
  loading();
  try {
    ready(await load());
  } catch (error) {
    failed(error);
  }
}

const expiredCodes = new Set(["jwt_expired", "access_token_expired"]);
const endedCodes = new Set([
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
]);

function isExpired(error) {
  return (
    expiredCodes.has(error?.code) ||
    /\b(?:jwt|access token)\s+(?:has\s+)?expired\b/i.test(error?.message || "")
  );
}

function isEnded(error) {
  return (
    endedCodes.has(error?.code) || error?.name === "AuthSessionMissingError"
  );
}

// A rejected access token can remain cached. Refresh once, then recover
// this device only; transient errors still go to the usual retry screen.
export async function loadWorkspaceWithRecovery(load, auth, needsLogin) {
  async function returnToLogin() {
    const { error } = await auth.signOut({ scope: "local" });
    if (error && !isEnded(error)) throw error;
    needsLogin();
    return null;
  }

  try {
    return await load();
  } catch (error) {
    if (isEnded(error)) return returnToLogin();
    if (!isExpired(error)) throw error;
  }

  const { data, error } = await auth.refreshSession();
  if (error && !isEnded(error) && !isExpired(error)) throw error;
  if (error || !data?.session) return returnToLogin();
  try {
    return await load();
  } catch (retryError) {
    if (!isExpired(retryError) && !isEnded(retryError)) throw retryError;
    return returnToLogin();
  }
}

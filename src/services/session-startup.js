// Do not show signed-out UI until restoring the saved session has finished.
export async function restoreSession(load, { loading, ready, failed }) {
  loading();
  try {
    ready(await load());
  } catch (error) {
    failed(error);
  }
}

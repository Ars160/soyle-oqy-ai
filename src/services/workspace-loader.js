// Start independent data groups together. Authentication still completes first.
export async function loadWorkspaceData({
  loadBase,
  loadFeatures,
  loadLearning,
}) {
  const base = Promise.resolve().then(loadBase);
  const features = Promise.resolve().then(loadFeatures);
  const learning = Promise.resolve().then(() => loadLearning(base));
  const [workspace, extra, student] = await Promise.all([
    base,
    features,
    learning,
  ]);
  const tasks =
    workspace.profile.role === "student"
      ? workspace.tasks.map((task) => {
          const override = extra.overrides.find(
            (o) =>
              o.task_id === task.id &&
              workspace.classes.some((c) => c.id === o.class_id),
          );
          return {
            ...task,
            image: override?.image_url || task.image,
            published: override?.published ?? true,
          };
        })
      : workspace.tasks;
  return {
    ...workspace,
    ...extra,
    ...student,
    tasks,
    unassigned: [],
    unassignedError: "",
    unassignedLoaded: false,
  };
}

// This API may wait for a sleeping server. It is only needed on the class list.
export async function loadUnassignedStudents(workspace, request) {
  if (workspace.profile.role !== "teacher" || workspace.unassignedLoaded)
    return;
  try {
    const result = await request();
    workspace.unassigned = result.profiles || [];
    workspace.profiles = [
      ...new Map(
        [...workspace.profiles, ...workspace.unassigned].map((p) => [p.id, p]),
      ).values(),
    ];
  } catch (error) {
    workspace.unassignedError = error.message;
  }
  workspace.unassignedLoaded = true;
}

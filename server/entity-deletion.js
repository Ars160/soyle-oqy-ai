import { createHash } from "node:crypto";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const check = (r) => {
  if (r.error) throw r.error;
  return r.data;
};
export function registerEntityDeletion(app, admin) {
  const route = (method, path, handler) =>
    app[method](path, async (req, res) => {
      try {
        if (!admin) fail(503, "Сервердің Supabase кілті бапталмаған.");
        res.json(await handler(req));
      } catch (e) {
        if (!e.status) console.error("Entity deletion:", e.code || e.name);
        res
          .status(e.status || 502)
          .json({
            error: e.status
              ? e.message
              : "Жою аяқталмады. Бетті жаңартып, қалған деректерді тексеріңіз.",
          });
      }
    });
  async function ready() {
    const result = await admin.rpc("entity_deletion_ready");
    if (result.error || result.data !== true)
      fail(
        503,
        "Толық жоюды іске қосу үшін Supabase-та 009_entity_deletion.sql файлын орындау қажет. Әзірге ештеңе жойылған жоқ.",
      );
  }
  async function plan(req, kind, id) {
    if (!["class", "student"].includes(kind) || !uuid.test(id || ""))
      fail(400, "Жою нысаны дұрыс емес.");
    const self = check(
      await req.db
        .from("profiles")
        .select("role")
        .eq("id", req.user.id)
        .single(),
    );
    if (self?.role !== "teacher")
      fail(403, "Бұл әрекет тек мұғалімге арналған.");
    let entity,
      students = [];
    if (kind === "class") {
      entity = check(
        await req.db
          .from("classes")
          .select("*")
          .eq("id", id)
          .eq("teacher_id", req.user.id)
          .maybeSingle(),
      );
      if (!entity) fail(403, "Бұл сыныпты жоюға рұқсат жоқ.");
      const members =
        check(
          await admin
            .from("class_members")
            .select("student_id")
            .eq("class_id", id),
        ) || [];
      const ids = members.map((m) => m.student_id);
      students = ids.length
        ? check(
            await admin
              .from("profiles")
              .select("id,full_name,role")
              .in("id", ids),
          )
        : [];
      if (students.length !== ids.length)
        fail(409, "Оқушылар тізімі өзгерді. Бетті жаңартыңыз.");
    } else {
      entity = check(
        await admin.from("profiles").select("*").eq("id", id).maybeSingle(),
      );
      if (!entity || entity.role !== "student")
        fail(403, "Оқушы табылмады немесе жоюға рұқсат жоқ.");
      const member = check(
        await admin
          .from("class_members")
          .select("class_id")
          .eq("student_id", id)
          .maybeSingle(),
      );
      if (member) {
        const own = check(
          await req.db
            .from("classes")
            .select("id")
            .eq("id", member.class_id)
            .eq("teacher_id", req.user.id)
            .maybeSingle(),
        );
        if (!own) fail(403, "Бұл оқушыны жоюға рұқсат жоқ.");
      } else {
        const user = check(await admin.auth.admin.getUserById(id)).user;
        if (user?.app_metadata?.soyle_teacher_id !== req.user.id)
          fail(403, "Бұл оқушыны жоюға рұқсат жоқ.");
      }
      students = [entity];
    }
    if (students.some((s) => s.role !== "student" || s.id === req.user.id))
      fail(403, "Мұғалім аккаунтын бұл әрекетпен жоюға болмайды.");
    const ids = students.map((s) => s.id);
    const tables = [
      "submissions",
      "vocabulary",
      "exercises",
      "reading_measurements",
      "legacy_records",
      "learning_rewards",
    ];
    const groups = Object.fromEntries(
      await Promise.all(
        tables.map(async (table) => [
          table,
          ids.length
            ? check(await admin.from(table).select("*").in("student_id", ids))
            : [],
        ]),
      ),
    );
    const overrides =
      kind === "class"
        ? check(
            await admin.from("task_overrides").select("*").eq("class_id", id),
          )
        : [];
    const files = {
      audio: [
        ...new Set(groups.submissions.map((s) => s.audio_path).filter(Boolean)),
      ],
      assets: [
        ...new Set(
          [
            ...groups.legacy_records.map((s) => s.audio_path),
            ...overrides.map((o) => o.image_path),
          ].filter(Boolean),
        ),
      ],
    };
    // Restrict object deletion to the affected students' audio and the teacher's
    // asset namespace, even if a corrupted row contains somebody else's path.
    const validKey = (p) =>
      typeof p === "string" &&
      !p.split("/").some((s) => s === ".." || s === "." || !s);
    files.audio = files.audio.filter(
      (p) => validKey(p) && ids.includes(p.split("/")[0]),
    );
    files.assets = files.assets.filter(
      (p) => validKey(p) && [req.user.id, ...ids].includes(p.split("/")[0]),
    );
    for (const sid of ids) {
      let offset = 0;
      while (true) {
        const objects = check(
          await admin.storage.from("audio").list(sid, { limit: 100, offset }),
        );
        for (const object of objects)
          if (object.id && validKey(sid + "/" + object.name))
            files.audio.push(sid + "/" + object.name);
        if (objects.length < 100) break;
        offset += 100;
      }
    }
    files.audio = [...new Set(files.audio)].sort();
    files.assets.sort();
    // Retain asset objects still referenced outside this deletion scope.
    if (files.assets.length) {
      const [allLegacy, allOverrides] = await Promise.all([
        admin.from("legacy_records").select("id,audio_path"),
        admin.from("task_overrides").select("class_id,image_path"),
      ]);
      const deletedLegacy = new Set(groups.legacy_records.map((r) => r.id));
      const retained = new Set([
        ...check(allLegacy)
          .filter((r) => !deletedLegacy.has(r.id))
          .map((r) => r.audio_path),
        ...check(allOverrides)
          .filter((r) => kind !== "class" || r.class_id !== id)
          .map((r) => r.image_path),
      ]);
      files.assets = files.assets.filter((p) => !retained.has(p));
    }
    const counts = {
      students: students.length,
      works: groups.submissions.length,
      words: groups.vocabulary.length,
      measurements: groups.reading_measurements.length,
      exercises: groups.exercises.length,
      points: groups.learning_rewards.length,
    };
    const label = kind === "class" ? entity.name : entity.full_name;
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify({
          kind,
          id,
          label,
          students: ids.sort(),
          records: tables.map((t) => [t, groups[t].map((r) => r.id).sort()]),
          files,
        }),
      )
      .digest("hex");
    return { kind, id, label, students, files, counts, fingerprint };
  }
  route("post", "/api/deletions/preview", async (req) => {
    const p = await plan(req, req.body.kind, req.body.id);
    await ready();
    return {
      kind: p.kind,
      id: p.id,
      label: p.label,
      counts: p.counts,
      fingerprint: p.fingerprint,
    };
  });
  for (const [kind, resource] of [
    ["class", "classes"],
    ["student", "students"],
  ])
    route("delete", `/api/${resource}/:id`, async (req) => {
      const p = await plan(req, kind, req.params.id);
      if (
        req.body.confirmation !== p.label ||
        req.body.fingerprint !== p.fingerprint
      )
        fail(
          409,
          "Растау сәйкес емес немесе деректер өзгерді. Жою терезесін қайта ашыңыз.",
        );
      await ready();
      let removed = 0;
      try {
        // Supabase Auth requires owned Storage objects to be removed before a user.
        for (const [bucket, paths] of [
          ["audio", p.files.audio],
          ["learning-assets", p.files.assets],
        ])
          for (let i = 0; i < paths.length; i += 100)
            check(
              await admin.storage.from(bucket).remove(paths.slice(i, i + 100)),
            );
        for (const student of p.students) {
          check(await admin.auth.admin.deleteUser(student.id));
          removed++;
        }
        if (kind === "class")
          check(
            await admin
              .from("classes")
              .delete()
              .eq("id", p.id)
              .eq("teacher_id", req.user.id),
          );
      } catch (e) {
        console.error("Entity deletion incomplete:", e.code || e.name);
        fail(
          502,
          `${removed} оқушы аккаунты жойылды. Жою толық аяқталмады. Бетті жаңартып, қалған деректерді тексеріңіз. Өшірілген файлдар қалпына келмейді.`,
        );
      }
      return { ok: true, removedStudents: removed };
    });
}

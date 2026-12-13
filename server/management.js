const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { registerEntityDeletion } from "./entity-deletion.js";
import {
  validStudentLogin,
  validatePassword,
  validateName,
} from "../src/services/account-validation.js";
function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function result(response) {
  if (response.error) throw response.error;
  return response.data;
}
function name(value, max) {
  try {
    return validateName(value, max);
  } catch (error) {
    fail(400, error.message);
  }
}
export function registerManagement(app, admin) {
  registerEntityDeletion(app, admin);
  const route = (method, path, handler) =>
    app[method](path, async (req, res) => {
      try {
        if (!admin)
          fail(503, "Өзгерістер үшін сервердегі service_role кілтін баптаңыз.");
        const validId = path.startsWith("/api/tasks/")
          ? req.params.id.startsWith("CUSTOM-") &&
            uuid.test(req.params.id.slice(7))
          : uuid.test(req.params.id);
        if (!validId) fail(400, "Жазба идентификаторы дұрыс емес.");
        const payload = await handler(req);
        res.json(payload ?? { ok: true });
      } catch (error) {
        if (!error.status) console.error("Management:", error.code || "failed");
        res
          .status(
            error.status ||
              (error.code === "23505"
                ? 409
                : error.code === "23503"
                  ? 409
                  : 502),
          )
          .json({
            error: error.status
              ? error.message
              : error.code === "23505"
                ? "Мұндай жазба бар. Басқа атауды қолданыңыз."
                : error.code === "23503"
                  ? "Бұл жазбаға байланысты деректер бар. Оны жою мүмкін емес."
                  : "Өзгерісті сақтау мүмкін болмады. Қайталап көріңіз.",
          });
      }
    });
  const ownedClass = async (req, id) => {
    const row = result(
      await req.db
        .from("classes")
        .select("*")
        .eq("id", id)
        .eq("teacher_id", req.user.id)
        .maybeSingle(),
    );
    if (!row) fail(403, "Бұл сыныпты өзгертуге рұқсат жоқ.");
    return row;
  };
  const ownedStudent = async (req) => {
    const member = result(
      await admin
        .from("class_members")
        .select("class_id")
        .eq("student_id", req.params.id)
        .maybeSingle(),
    );
    if (!member) {
      const profile = result(
        await admin
          .from("profiles")
          .select("*")
          .eq("id", req.params.id)
          .maybeSingle(),
      );
      if (profile?.role !== "student")
        fail(403, "Бұл оқушыны өзгертуге рұқсат жоқ.");
      const auth = result(await admin.auth.admin.getUserById(req.params.id));
      if (
        auth?.user?.app_metadata?.soyle_teacher_id !== req.user.id ||
        profile?.role !== "student"
      )
        fail(403, "Бұл оқушыны өзгертуге рұқсат жоқ.");
      return null;
    }
    await ownedClass(req, member.class_id);
    return member;
  };
  const hasRows = async (table, column, id) => {
    const response = await admin
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq(column, id);
    result(response);
    return response.count > 0;
  };
  app.get("/api/students/unassigned", async (req, res) => {
    try {
      if (!admin)
        return res.status(503).json({
          error: "Сыныпсыз оқушыларды ашу үшін серверді баптау қажет.",
        });
      const self = result(
        await req.db
          .from("profiles")
          .select("role")
          .eq("id", req.user.id)
          .single(),
      );
      if (self?.role !== "teacher")
        return res.status(403).json({ error: "Мұғалім аккаунты қажет." });
      const profiles =
        result(
          await admin.from("profiles").select("*").eq("role", "student"),
        ) || [];
      const members =
        result(await admin.from("class_members").select("student_id")) || [];
      const unassigned = [];
      for (const p of profiles.filter(
        (p) => !members.some((m) => m.student_id === p.id),
      )) {
        const auth = result(await admin.auth.admin.getUserById(p.id));
        if (auth?.user?.app_metadata?.soyle_teacher_id === req.user.id)
          unassigned.push({
            ...p,
            login: auth.user.email?.split("@")[0] || "",
          });
      }
      res.json({ profiles: unassigned });
    } catch (error) {
      console.error("Unassigned students:", error.code || error.name);
      res.status(502).json({
        error: "Сыныпсыз оқушыларды жүктеу мүмкін болмады. Қайта көріңіз.",
      });
    }
  });
  route("patch", "/api/students/:id/assign", async (req) => {
    await ownedStudent(req);
    if (!uuid.test(req.body.classId || "")) fail(400, "Сынып таңдаңыз.");
    const target = await ownedClass(req, req.body.classId);
    if (target.archived_at) fail(409, "Архивтегі сыныпқа қосуға болмайды.");
    const user = result(await admin.auth.admin.getUserById(req.params.id)).user;
    result(
      await admin.auth.admin.updateUserById(req.params.id, {
        app_metadata: { ...user.app_metadata, soyle_teacher_id: req.user.id },
      }),
    );
    result(
      await admin
        .from("class_members")
        .upsert(
          { class_id: target.id, student_id: req.params.id },
          { onConflict: "student_id" },
        ),
    );
  });
  route("patch", "/api/profile/:id/password", async (req) => {
    if (req.params.id !== req.user.id)
      fail(403, "Тек өз құпиясөзіңізді өзгерте аласыз.");
    const profile = result(
      await req.db
        .from("profiles")
        .select("role")
        .eq("id", req.user.id)
        .single(),
    );
    if (profile?.role !== "teacher") fail(403, "Мұғалім аккаунты қажет.");
    try {
      validatePassword(req.body.password);
    } catch (error) {
      fail(400, error.message);
    }
    if (
      typeof req.body.currentPassword !== "string" ||
      !req.body.currentPassword
    )
      fail(400, "Қазіргі құпиясөзіңізді енгізіңіз.");
    const user = result(await admin.auth.admin.getUserById(req.user.id)).user;
    const verification = await req.db.auth.signInWithPassword({
      email: user.email,
      password: req.body.currentPassword,
    });
    if (verification.error || verification.data?.user?.id !== req.user.id)
      fail(400, "Қазіргі құпиясөз дұрыс емес.");
    result(
      await admin.auth.admin.updateUserById(req.user.id, {
        password: req.body.password,
      }),
    );
  });
  route("patch", "/api/profile/:id", async (req) => {
    if (req.params.id !== req.user.id) fail(403, "Рұқсат жоқ.");
    const profile = result(
      await req.db.from("profiles").select("*").eq("id", req.user.id).single(),
    );
    if (profile.role !== "teacher") fail(403, "Мұғалім аккаунты қажет.");
    result(
      await admin
        .from("profiles")
        .update({ full_name: name(req.body.name, 120) })
        .eq("id", req.user.id),
    );
  });
  route("patch", "/api/classes/:id/archive", async (req) => {
    await ownedClass(req, req.params.id);
    if (typeof req.body.archived !== "boolean")
      fail(400, "Архив күйі дұрыс емес.");
    result(
      await admin
        .from("classes")
        .update({
          archived_at: req.body.archived ? new Date().toISOString() : null,
        })
        .eq("id", req.params.id),
    );
  });
  route("patch", "/api/students/:id/archive", async (req) => {
    await ownedStudent(req);
    if (typeof req.body.archived !== "boolean")
      fail(400, "Архив күйі дұрыс емес.");
    result(
      await admin
        .from("profiles")
        .update({
          archived_at: req.body.archived ? new Date().toISOString() : null,
        })
        .eq("id", req.params.id)
        .eq("role", "student"),
    );
  });
  route("patch", "/api/classes/:id", async (req) => {
    const old = await ownedClass(req, req.params.id);
    const grade = Number(req.body.grade);
    if (!Number.isInteger(grade) || grade < 1 || grade > 4)
      fail(400, "Сынып деңгейі 1–4 аралығында болуы керек.");
    if (
      grade !== old.grade &&
      ((await hasRows("tasks", "class_id", old.id)) ||
        (await hasRows("submissions", "class_id", old.id)))
    )
      fail(
        409,
        "Сыныпта тапсырмалар немесе нәтижелер бар. Оқу деңгейін өзгерту үшін жаңа сынып ашыңыз.",
      );
    result(
      await admin
        .from("classes")
        .update({ name: name(req.body.name, 80), grade })
        .eq("id", old.id),
    );
  });
  const requireTeacher = async (req) => {
    const profile = result(await req.db.from("profiles").select("role").eq("id", req.user.id).maybeSingle());
    if (profile?.role !== "teacher") fail(403, "Мұғалім аккаунты қажет.");
  };
  route("get", "/api/students/:id/login", async (req) => {
    await requireTeacher(req);
    await ownedStudent(req);
    const { user } = result(await admin.auth.admin.getUserById(req.params.id));
    if (!user.email?.endsWith("@students.soyle.invalid"))
      fail(409, "Оқушы логинін жүктеу мүмкін болмады.");
    return { login: user.email.split("@")[0] };
  });
  route("patch", "/api/students/:id", async (req) => {
    await ownedStudent(req);
    const full_name = name(req.body.name, 120);
    const attributes = {};
    if (Object.hasOwn(req.body, "login")) {
      await requireTeacher(req);
      if (!validStudentLogin(req.body.login))
        fail(400, "Логин s әрпінен басталып, 4–31 таңбадан тұруы керек.");
      attributes.email = req.body.login + "@students.soyle.invalid";
      attributes.email_confirm = true;
    }
    if (req.body.password) {
      try {
        validatePassword(req.body.password);
      } catch (error) {
        fail(400, error.message);
      }
      attributes.password = req.body.password;
    }
    if (Object.keys(attributes).length) {
      const response = await admin.auth.admin.updateUserById(req.params.id, attributes);
      if (["email_exists", "user_already_exists", "23505"].includes(response.error?.code))
        fail(409, "Бұл логин басқа аккаунтта қолданылған.");
      if (response.error)
        fail(502, "Аккаунтты жаңарту мүмкін болмады. Логинді тексеріп, қайта көріңіз.");
    }
    result(
      await admin
        .from("profiles")
        .update({ full_name })
        .eq("id", req.params.id)
        .eq("role", "student"),
    );
  });
  const ownedWord = async (req) => {
    const word = result(
      await req.db
        .from("vocabulary")
        .select("*")
        .eq("id", req.params.id)
        .maybeSingle(),
    );
    if (!word) fail(404, "Сөз табылмады.");
    const member = result(
      await req.db
        .from("class_members")
        .select("class_id")
        .eq("student_id", word.student_id)
        .maybeSingle(),
    );
    if (!member) fail(403, "Сөзді өзгертуге рұқсат жоқ.");
    await ownedClass(req, member.class_id);
  };
  route("patch", "/api/vocabulary/:id", async (req) => {
    await ownedWord(req);
    if (!["new", "learning", "mastered"].includes(req.body.status))
      fail(400, "Сөз мәртебесін таңдаңыз.");
    if (typeof req.body.example !== "string" || req.body.example.length > 2000)
      fail(400, "Мысал 2000 таңбадан аспауы керек.");
    result(
      await admin
        .from("vocabulary")
        .update({
          word: name(req.body.word, 80),
          example: req.body.example.trim(),
          status: req.body.status,
        })
        .eq("id", req.params.id),
    );
  });
  route("delete", "/api/vocabulary/:id", async (req) => {
    await ownedWord(req);
    result(await admin.from("vocabulary").delete().eq("id", req.params.id));
  });
  const ownedTask = async (req) => {
    const task = result(
      await req.db
        .from("tasks")
        .select("*")
        .eq("id", req.params.id)
        .maybeSingle(),
    );
    if (!task || task.created_by !== req.user.id || !task.class_id)
      fail(403, "Бұл тапсырманы өзгертуге рұқсат жоқ.");
    await ownedClass(req, task.class_id);
    if (await hasRows("submissions", "task_id", task.id))
      fail(
        409,
        "Тапсырма бойынша жұмыстар бар. Оқу тарихын сақтау үшін жаңа тапсырма құрастырыңыз.",
      );
    return task;
  };
  route("patch", "/api/tasks/:id", async (req) => {
    await ownedTask(req);
    if (!["read", "speak"].includes(req.body.kind))
      fail(400, "Тапсырма түрін таңдаңыз.");
    result(
      await admin
        .from("tasks")
        .update({
          title: name(req.body.title, 120),
          content: name(req.body.content, 10000),
          kind: req.body.kind,
        })
        .eq("id", req.params.id),
    );
  });
  route("delete", "/api/tasks/:id", async (req) => {
    await ownedTask(req);
    const overrides =
      result(
        await admin
          .from("task_overrides")
          .select("*")
          .eq("task_id", req.params.id),
      ) || [];
    result(
      await admin.from("task_overrides").delete().eq("task_id", req.params.id),
    );
    const deleted = await admin.from("tasks").delete().eq("id", req.params.id);
    if (deleted.error && overrides.length)
      await admin.from("task_overrides").upsert(overrides);
    result(deleted);
    // The task is gone: remove only assets that no other record references.
    for (const imagePath of new Set(
      overrides.map((o) => o.image_path).filter(Boolean),
    )) {
      try {
        if (
          !(await hasRows("task_overrides", "image_path", imagePath)) &&
          !(await hasRows("legacy_records", "audio_path", imagePath))
        )
          await admin.storage.from("learning-assets").remove([imagePath]);
      } catch {
        console.error("Unused task asset cleanup failed");
      }
    }
  });
}

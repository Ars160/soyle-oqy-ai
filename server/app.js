import { validStudentLogin } from "../src/services/account-validation.js";
import WebSocket from "ws";
import express from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { createClient } from "@supabase/supabase-js";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { analyse } from "../src/services/analysis.js";
import { registerManagement } from "./management.js";
import { reviewSuggestionHandler } from "./review-suggestion.js";
import { validateName } from "../src/services/account-validation.js";
export function createApp(env = process.env) {
  const app = express();
  // Enable only on hosts with the configured number of trusted reverse proxies.
  if (env.TRUST_PROXY_HOPS) {
    const hops = Number(env.TRUST_PROXY_HOPS);
    if (!Number.isInteger(hops) || hops < 1 || hops > 5)
      throw new Error("TRUST_PROXY_HOPS must be an integer from 1 to 5");
    app.set("trust proxy", hops);
  }
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL,
    key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const auth =
    url && key
      ? createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
          realtime: { transport: WebSocket },
        })
      : null;
  const admin =
    url && env.SUPABASE_SERVICE_ROLE_KEY
      ? createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
          auth: { persistSession: false, autoRefreshToken: false },
          realtime: { transport: WebSocket },
        })
      : null;
  app.get("/api/health", (_req, res) =>
    res.json({
      ok: true,
      supabaseConfigured: !!auth,
      aiConfigured: !!env.OPENAI_API_KEY,
    }),
  );
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 60,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Сұраныс тым көп. Бір минуттан кейін қайта көріңіз." },
    }),
  );
  app.use("/api", async (req, res, next) => {
    if (!auth)
      return res.status(503).json({ error: "Supabase серверде бапталмаған." });
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token)
      return res.status(401).json({ error: "Алдымен жүйеге кіріңіз." });
    try {
      const { data, error } = await auth.auth.getUser(token);
      if (error && (!error.status || error.status >= 500)) {
        console.error(
          "Supabase auth connection:",
          error.name,
          error.status || "network",
        );
        return res.status(503).json({
          error:
            "Сервер Supabase-ке қосыла алмады. Интернетті және сервердің желіге рұқсатын тексеріңіз.",
        });
      }
      if (error || !data.user)
        return res
          .status(401)
          .json({ error: "Сессия аяқталды. Қайта кіріңіз." });
      req.user = data.user;
      req.db = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        realtime: { transport: WebSocket },
        global: { headers: { Authorization: "Bearer " + token } },
      });
      next();
    } catch {
      res.status(503).json({ error: "Авторизация сервисі қолжетімсіз." });
    }
  });
  const aiLimit = rateLimit({
    windowMs: 60000,
    limit: 5,
    keyGenerator: (req) => req.user.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error:
        "AI сұранысының минуттық лимиті жетті. Бір минуттан кейін қайта талдаңыз.",
    },
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 },
  });
  app.post(
    "/api/transcribe",
    aiLimit,
    (req, res, next) => {
      if (!env.OPENAI_API_KEY)
        return res.status(503).json({
          error:
            "AI әзірше қосылмаған. Мәтінді қолмен енгізіп, жұмысты сақтауға болады.",
        });
      next();
    },
    upload.single("audio"),
    async (req, res) => {
      if (
        !req.file ||
        !["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"].includes(
          req.file.mimetype.split(";")[0],
        )
      )
        return res
          .status(400)
          .json({ error: "Қолдау көрсетілетін аудио қажет (10 МБ дейін)." });
      try {
        const mime = req.file.mimetype.split(";")[0],
          ext =
            { "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav" }[
              mime
            ] || "webm";
        const form = new FormData();
        form.append(
          "file",
          new Blob([req.file.buffer], { type: mime }),
          "reading." + ext,
        );
        form.append("model", "gpt-4o-transcribe");
        form.append("language", "kk");
        const upstream = await fetch(
          "https://api.openai.com/v1/audio/transcriptions",
          {
            method: "POST",
            headers: { Authorization: "Bearer " + env.OPENAI_API_KEY },
            body: form,
            signal: AbortSignal.timeout(80000),
          },
        );
        const data = await upstream.json().catch(() => ({}));
        if (!upstream.ok) {
          console.error("Transcription upstream status:", upstream.status);
          return res.status(502).json({
            error:
              upstream.status === 429
                ? "AI лимиті немесе API балансы таусылған."
                : "AI сұранысты қабылдамады (HTTP " +
                  upstream.status +
                  "). Сервер баптауларын тексеріңіз.",
          });
        }
        if (!data.text?.trim())
          return res.status(422).json({ error: "Аудиодан сөз анықталмады." });
        res.json({ text: data.text.trim() });
      } catch (e) {
        res.status(502).json({
          error:
            e.name === "TimeoutError"
              ? "AI жауап беру уақыты аяқталды."
              : "AI сервисіне қосылу мүмкін болмады.",
        });
      }
    },
  );
  app.post("/api/students", async (req, res) => {
    if (!admin)
      return res.status(503).json({
        error: "Оқушы ашу үшін сервердегі service_role кілтін баптаңыз.",
      });
    const { classId, name, login, password } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      !/[\p{L}\p{N}]/u.test(name) ||
      name.length > 120 ||
      !validStudentLogin(login) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    )
      return res.status(400).json({
        error:
          "Аты-жөні, s әрпінен басталатын 4–31 таңбалы логин және кемінде 8 таңбалы құпиясөз қажет.",
      });
    const { data: classroom, error: classError } = await req.db
      .from("classes")
      .select("id")
      .eq("id", classId)
      .eq("teacher_id", req.user.id)
      .maybeSingle();
    if (classError || !classroom)
      return res.status(403).json({ error: "Бұл сыныпқа рұқсат жоқ." });
    let createdId;
    try {
      const { data, error } = await admin.auth.admin.createUser({
        email: login + "@students.soyle.invalid",
        password,
        email_confirm: true,
        app_metadata: { soyle_teacher_id: req.user.id },
      });
      if (error) throw error;
      createdId = data.user.id;
      const p = await admin
        .from("profiles")
        .insert({
          id: createdId,
          full_name: validateName(name),
          role: "student",
        });
      if (p.error) throw p.error;
      const m = await admin
        .from("class_members")
        .insert({ class_id: classId, student_id: createdId });
      if (m.error) throw m.error;
      res.status(201).json({ ok: true, login });
    } catch (e) {
      if (createdId) await admin.auth.admin.deleteUser(createdId);
      console.error("Student provisioning:", e.code || e.status || "failed");
      res.status(400).json({
        error:
          "Оқушы ашылмады. Логин бос екенін және база migration орындалғанын тексеріңіз.",
      });
    }
  });
  const teacherUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 8 },
  });
  app.post(
    "/api/teacher-submissions",
    teacherUpload.single("audio"),
    async (req, res) => {
      if (!admin)
        return res.status(503).json({ error: "Серверлік кілт бапталмаған." });
      const { studentId, classId, taskId, transcript } = req.body,
        seconds = Number(req.body.duration);
      if (
        !studentId ||
        !classId ||
        !taskId ||
        typeof transcript !== "string" ||
        (req.body.source &&
          !["manual", "speech-to-text"].includes(req.body.source)) ||
        transcript.length > 12000 ||
        !Number.isInteger(seconds) ||
        seconds < 1 ||
        seconds > 60 ||
        !req.file
      )
        return res
          .status(400)
          .json({ error: "Оқушы, тапсырма және аудио қажет." });
      const mime = req.file.mimetype.split(";")[0];
      if (!["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"].includes(mime))
        return res
          .status(400)
          .json({ error: "Аудио форматы қолдау көрсетілмейді." });
      const c = await req.db
        .from("classes")
        .select("*")
        .eq("id", classId)
        .eq("teacher_id", req.user.id)
        .maybeSingle();
      const m = await req.db
        .from("class_members")
        .select("*")
        .eq("class_id", classId)
        .eq("student_id", studentId)
        .maybeSingle();
      const t = await req.db
        .from("tasks")
        .select("*")
        .eq("id", taskId)
        .maybeSingle();
      if (
        c.error ||
        m.error ||
        t.error ||
        !c.data ||
        !m.data ||
        !t.data ||
        t.data.grade !== c.data.grade ||
        t.data.kind !== "read" ||
        (t.data.class_id && t.data.class_id !== classId)
      )
        return res.status(403).json({
          error: "Оқушы немесе мәтін таңдалған сыныпқа сәйкес келмейді.",
        });
      const ext =
          { "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav" }[
            mime
          ] || "webm",
        path = studentId + "/" + randomUUID() + "." + ext;
      const uploaded = await admin.storage
        .from("audio")
        .upload(path, req.file.buffer, { contentType: mime });
      if (uploaded.error)
        return res
          .status(502)
          .json({ error: "Аудионы сақтау мүмкін болмады." });
      const row = await admin
        .from("submissions")
        .insert({
          student_id: studentId,
          class_id: classId,
          task_id: taskId,
          audio_path: path,
          transcript,
          duration: seconds,
          source: req.body.source || "speech-to-text",
          analysis: transcript.trim()
            ? analyse(t.data.content, transcript, seconds)
            : null,
        })
        .select("id")
        .single();
      if (row.error) {
        await admin.storage.from("audio").remove([path]);
        return res
          .status(502)
          .json({ error: "Оқу нәтижесін сақтау мүмкін болмады." });
      }
      res.status(201).json({ id: row.data.id });
    },
  );
  app.post("/api/review-suggestion", aiLimit, reviewSuggestionHandler(env));
  registerManagement(app, admin);
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "API мекенжайы табылмады." }),
  );
  app.use(express.static(resolve("dist")));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
  app.use((err, _req, res, _next) => {
    console.error(err.code || err.name);
    res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      error:
        err.code === "LIMIT_FILE_SIZE"
          ? "Аудио 10 МБ-тан үлкен."
          : "Сұранысты өңдеу мүмкін болмады.",
    });
  });
  return app;
}

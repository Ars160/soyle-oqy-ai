import { supabase as db, check } from "./supabase.js";
import { featureState } from "../pages/features.js";
import { validateMonthlyGrade } from "./monitor-grades.js";
import { measurementValue } from "../pages/monitor-controls.js";
import { MONTHS, parseLegacy } from "./learning.js";
export async function loadFeatures() {
  const tables = [
    "exercises",
    "reading_measurements",
    "task_overrides",
    "legacy_records",
  ];
  const results = await Promise.all(tables.map((t) => db.from(t).select("*")));
  if (
    results.some(
      (r) => r.error && ["PGRST205", "42703", "42P01"].includes(r.error.code),
    )
  )
    return {
      featuresReady: false,
      exercises: [],
      measurements: [],
      overrides: [],
      legacy: [],
    };
  const [exercises, measurements, overrides, legacy] = results.map(check);
  const basisCheck = await db
    .from("reading_measurements")
    .select("measurement_basis")
    .limit(0);
  if (
    basisCheck.error &&
    !["42703", "PGRST204", "PGRST205"].includes(basisCheck.error.code)
  )
    check(basisCheck);
  const assessmentReady = !basisCheck.error;
  const gradeCheck = await db
    .from("reading_measurements")
    .select("teacher_grade")
    .limit(0);
  if (
    gradeCheck.error &&
    !["42703", "PGRST204", "PGRST205"].includes(gradeCheck.error.code)
  )
    check(gradeCheck);
  const gradingReady = !gradeCheck.error;
  await Promise.all(
    overrides.map(async (o) => {
      if (!o.image_path) return;
      const result = await db.storage
        .from("learning-assets")
        .createSignedUrl(o.image_path, 3600);
      // A missing optional picture must not prevent the whole workspace opening.
      if (!result.error) o.image_url = result.data?.signedUrl;
    }),
  );
  return {
    featuresReady: true,
    assessmentReady,
    gradingReady,
    exercises,
    measurements,
    overrides,
    legacy,
  };
}
export async function legacyAudioUrl(w, id) {
  const row = w.legacy.find((r) => r.id === id);
  if (!row?.audio_path) throw new Error("Архивтегі аудио табылмады.");
  return check(
    await db.storage
      .from("learning-assets")
      .createSignedUrl(row.audio_path, 300),
  ).signedUrl;
}
export function download(filename, data, type = "application/json") {
  const url = URL.createObjectURL(new Blob([data], { type })),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function uploadAsset(w, file) {
  const extension = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "audio/mp4": "mp4",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/webm": "webm",
  }[file.type.split(";")[0]];
  if (!extension) throw new Error("Файл форматы қолдау көрсетілмейді.");
  const path = `${w.profile.id}/${crypto.randomUUID()}.${extension}`;
  check(
    await db.storage
      .from("learning-assets")
      .upload(path, file, { contentType: file.type.split(";")[0] }),
  );
  return path;
}
async function oldAudio(id) {
  if (indexedDB.databases) {
    const databases = await indexedDB.databases();
    if (!databases.some((d) => d.name === "soyle-oqy-audio-v2")) return null;
  }
  return new Promise((resolve) => {
    const request = indexedDB.open("soyle-oqy-audio-v2");
    request.onupgradeneeded = () => {
      request.transaction.abort();
      resolve(null);
    };
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const store = request.result;
      if (!store.objectStoreNames.contains("clips")) {
        store.close();
        resolve(null);
        return;
      }
      const r = store.transaction("clips").objectStore("clips").get(id);
      r.onsuccess = () => {
        store.close();
        resolve(r.result || null);
      };
      r.onerror = () => {
        store.close();
        resolve(null);
      };
    };
  });
}
export async function featureAction(action, w) {
  if (action === "library-clear") {
    featureState.libraryGrade = "";
    featureState.libraryClass = "";
    featureState.libraryQuery = "";
    return;
  }
  if (action.startsWith("month:")) {
    const i = Number(action.slice(6));
    if (Number.isInteger(i) && i >= 0 && i < 8) featureState.monitorPoint = i;
    return;
  }
  if (action === "print") {
    window.print();
    return;
  }
  if (action === "export") {
    download(
      "soyle-backup-" + new Date().toISOString().slice(0, 10) + ".json",
      JSON.stringify(
        { version: 2, exportedAt: new Date().toISOString(), ...w },
        null,
        2,
      ),
    );
    return;
  }
  if (action === "monitor-csv") {
    const table = document.querySelector("#monitorTable");
    const basisLabel =
      table?.closest("form")?.dataset.basis === "correct_60s"
        ? "Өлшем: толық 60 секундта дұрыс оқылған сөз саны"
        : "Өлшем: айлық оқу көрсеткіші; 60 секундтық өлшем ретінде расталмаған";
    const rows = [...(table?.rows || [])].map((r) =>
      [...r.cells].map((c) => {
        const select = c.querySelector("select");
        return (
          c.querySelector("input")?.value ??
          (select
            ? select.value || select.dataset.calculated || ""
            : c.textContent)
        );
      }),
    );
    const quote = (v) =>
      '"' +
      (/^[=+@\-\t\r]/.test(v) ? "'" : "") +
      String(v).replaceAll('"', '""') +
      '"';
    download(
      "reading-monitor.csv",
      "\ufeff" +
        (featureState.demo ||
        table?.closest("form")?.dataset.source === "legacy-demo"
          ? "Үлгі деректер"
          : "Нақты деректер") +
        "\r\n" +
        quote(basisLabel) +
        "\r\n" +
        rows.map((r) => r.map(quote).join(";")).join("\r\n"),
      "text/csv;charset=utf-8",
    );
    return;
  }
  if (action === "legacy-local") {
    const raw = localStorage.getItem("soyle-oqy-v1");
    if (!raw)
      throw new Error(
        "Осы origin-де ескі деректер жоқ. Ескі сайттан JSON экспорттап, файлды таңдаңыз.",
      );
    const minuteResults = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("soyle") && key.includes("minute"))
        try {
          const value = JSON.parse(localStorage.getItem(key));
          if (Array.isArray(value)) minuteResults.push(...value);
        } catch {}
    }
    let monitorReal = {};
    try {
      monitorReal = JSON.parse(
        localStorage.getItem("soyle-monitor-real-v1") || "{}",
      );
    } catch {}
    featureState.legacy = parseLegacy(
      JSON.stringify({ db: JSON.parse(raw), minuteResults, monitorReal }),
    );
    return;
  }
}
export async function featureForm(form, data, w) {
  const type = form.dataset.form;
  if (
    ![
      "exercise",
      "exercise-review",
      "measurements",
      "card-image",
      "legacy",
    ].includes(type)
  )
    return false;
  if (!w.featuresReady)
    throw new Error("Алдымен 004_complete_features.sql орындаңыз.");
  if (type === "exercise") {
    const c = w.classes[0];
    if (!c) throw new Error("Сыныпқа тіркелу қажет.");
    check(
      await db.from("exercises").insert({
        student_id: w.profile.id,
        class_id: c.id,
        prompt: data.prompt,
        answer: data.answer.trim(),
      }),
    );
  }
  if (type === "exercise-review")
    check(
      await db
        .from("exercises")
        .update({ feedback: data.feedback, reviewed: true })
        .eq("id", form.dataset.id),
    );
  if (type === "measurements") {
    if (featureState.demo) throw new Error("Мысал деректер сақталмайды.");
    const cid = form.dataset.class,
      basis = w.assessmentReady ? form.dataset.basis || "legacy" : "legacy",
      year = Number(form.dataset.year || featureState.year),
      roster = w.members.filter((m) => m.class_id === cid),
      rows = [];
    if (!Number.isInteger(year) || year < 2020 || year > 2100)
      throw new Error("Оқу жылы 2020–2100 аралығындағы бүтін сан болуы керек.");
    for (const member of roster) {
      const gradeRaw = data[member.student_id + ":grade"];
      const grade =
        w.gradingReady && gradeRaw !== undefined
          ? validateMonthlyGrade(gradeRaw)
          : undefined;
      if (grade != null && data[member.student_id + ":5"] === "")
        throw new Error(
          "Мамыр бағасын сақтау үшін мамыр көрсеткішін енгізіңіз немесе бағаны тазалаңыз.",
        );
      for (const month of MONTHS) {
        let value = data[member.student_id + ":" + month];
        if (value === undefined && month === 5 && grade !== undefined) {
          const previous =
            w.measurements.find(
              (r) =>
                r.student_id === member.student_id &&
                r.school_year === year &&
                r.month === 5 &&
                (r.measurement_basis || "legacy") === basis,
            )?.teacher_grade ?? null;
          if (grade !== previous) {
            value =
              measurementValue(
                w,
                { year, measurementBasis: basis, measurementDraft: {} },
                { id: cid },
                member.student_id,
                5,
              ) ?? "";
            if (value === "")
              throw new Error(
                "Мамыр бағасын сақтау үшін алдымен мамыр көрсеткішін енгізіңіз.",
              );
          }
        }
        if (value === undefined) continue;
        if (value !== "") {
          const n = Number(value);
          if (!Number.isInteger(n) || n < 0 || n > 300)
            throw new Error(
              "Көрсеткіш 0–300 аралығындағы бүтін сан болуы керек.",
            );
          rows.push({
            student_id: member.student_id,
            class_id: cid,
            school_year: year,
            month,
            wpm: n,
            ...(w.assessmentReady ? { measurement_basis: basis } : {}),
            ...(w.gradingReady && month === 5
              ? {
                  teacher_grade:
                    grade === undefined
                      ? (w.measurements.find(
                          (r) =>
                            r.student_id === member.student_id &&
                            r.school_year === year &&
                            r.month === 5 &&
                            (r.measurement_basis || "legacy") === basis,
                        )?.teacher_grade ?? null)
                      : grade,
                }
              : {}),
            updated_at: new Date().toISOString(),
          });
        }
      }
    }
    if (rows.length)
      check(
        await db.from("reading_measurements").upsert(rows, {
          onConflict: w.assessmentReady
            ? "student_id,school_year,month,measurement_basis"
            : "student_id,school_year,month",
        }),
      );
    const clear = w.measurements
      .filter(
        (r) =>
          r.class_id === cid &&
          r.school_year === year &&
          (r.measurement_basis || "legacy") === basis &&
          data[r.student_id + ":" + r.month] === "",
      )
      .map((r) => r.id);
    if (clear.length)
      check(await db.from("reading_measurements").delete().in("id", clear));
    for (const key of Object.keys(featureState.measurementDraft))
      if (
        key.startsWith(`${cid}:${year}:`) &&
        (key.split(":")[4] || "legacy") === basis &&
        Object.hasOwn(data, key.split(":").slice(2, 4).join(":"))
      )
        delete featureState.measurementDraft[key];
  }
  if (type === "card-image") {
    const file = new FormData(form).get("image"),
      old = w.overrides.find(
        (o) =>
          o.class_id === form.dataset.class && o.task_id === form.dataset.task,
      );
    let image = old?.image_path || null;
    if (file?.size) {
      if (
        file.size > 1024 * 1024 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw new Error("PNG/JPEG/WebP, 1 МБ дейінгі сурет таңдаңыз.");
      image = await uploadAsset(w, file);
    }
    const saved = await db.from("task_overrides").upsert({
      class_id: form.dataset.class,
      task_id: form.dataset.task,
      image_path: image,
      published: data.published === "on",
    });
    // Uploaded files must not accumulate when the database write fails.
    if (saved.error && image && image !== old?.image_path)
      await db.storage.from("learning-assets").remove([image]);
    check(saved);
    // The storage policy permits removal only once no override references it.
    if (old?.image_path && old.image_path !== image)
      await db.storage.from("learning-assets").remove([old.image_path]);
  }
  if (type === "legacy") {
    const old = featureState.legacy;
    if (!old) throw new Error("Алдымен JSON таңдаңыз.");
    const membership = w.members.find((m) => m.student_id === data.studentId);
    if (!membership) throw new Error("Оқушы сіздің сыныбыңызға тіркелмеген.");
    const oldStudent = old.students.find((p) => String(p.id) === data.oldId);
    if (!oldStudent) throw new Error("Ескі оқушы табылмады.");
    const normalize = (s) =>
      String(s || "")
        .trim()
        .replace(/\s+/g, " ")
        .toLocaleLowerCase("kk-KZ");
    const jobs = [
      ...old.submissions.filter((r) => String(r.studentId) === data.oldId),
      ...(old.minuteResults || [])
        .filter(
          (r) => !r.demo && normalize(r.name) === normalize(oldStudent.name),
        )
        .map((r, i) => ({
          ...r,
          id: "minute-" + (r.id || i),
          text: r.transcript || "",
          taskId: r.taskId,
        })),
    ];
    for (const row of jobs) {
      const legacyId = "submission:" + String(row.id);
      if (
        w.legacy.some(
          (r) => r.student_id === data.studentId && r.legacy_id === legacyId,
        )
      )
        continue;
      const audio = await oldAudio(row.id);
      const audioPath = audio ? await uploadAsset(w, audio) : null;
      check(
        await db.from("legacy_records").insert({
          student_id: data.studentId,
          class_id: membership.class_id,
          legacy_id: legacyId,
          payload: {
            ...row,
            title:
              old.tasks?.find((t) => t.id === row.taskId)?.title ||
              row.title ||
              row.taskId,
          },
          audio_path: audioPath,
        }),
      );
    }
    const vocabulary = old.words
      .filter((r) => String(r.studentId) === data.oldId && r.approved)
      .map((r) => ({
        student_id: data.studentId,
        word: String(r.lemma || r.word || "").slice(0, 80),
        example: String(r.example || ""),
        status:
          r.status === "Меңгерілді"
            ? "mastered"
            : r.status === "Жаттығуда"
              ? "learning"
              : "new",
      }))
      .filter((r) => r.word);
    const unique = [...new Map(vocabulary.map((r) => [r.word, r])).values()];
    if (unique.length)
      check(
        await db.from("vocabulary").upsert(unique, {
          onConflict: "student_id,word",
          ignoreDuplicates: true,
        }),
      );
    const oldStudentName = old.students.find(
      (p) => String(p.id) === data.oldId,
    )?.name;
    const values = Object.entries(old.monitorReal || {}).find(
      ([name]) => String(name).trim() === String(oldStudentName).trim(),
    )?.[1];
    if (Array.isArray(values)) {
      const year = Number(data.schoolYear || 2025);
      if (!Number.isInteger(year) || year < 2020 || year > 2100)
        throw new Error("Invalid school year");
      const rows = MONTHS.flatMap((month, i) =>
        values[i] !== null &&
        values[i] !== "" &&
        Number.isInteger(Number(values[i])) &&
        Number(values[i]) >= 0 &&
        Number(values[i]) <= 300
          ? [
              {
                student_id: data.studentId,
                class_id: membership.class_id,
                school_year: year,
                month,
                wpm: Number(values[i]),
              },
            ]
          : [],
      );
      if (rows.length)
        check(
          await db.from("reading_measurements").upsert(rows, {
            onConflict: w.assessmentReady
              ? "student_id,school_year,month,measurement_basis"
              : "student_id,school_year,month",
            ignoreDuplicates: true,
          }),
        );
    }
  }
  return true;
}

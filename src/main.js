import {
  featureAction,
  featureForm,
  uploadAsset,
  legacyAudioUrl,
} from "./services/features.js";
import { featureState } from "./pages/features.js";
import { parseLegacy } from "./services/learning.js";
import { flow } from "./pages/original-flow.js";
import "./styles/base.css";
import "./styles/mvp.css";
import "./styles/design.css";
import "./styles/refinements.css";
import { measurementKey } from "./pages/monitor-controls.js";
import { shellHeader } from "./pages/design.js";
import { createViews, viewFilters } from "./pages/views.js";
import {
  bindStudentLoginEditor,
  classroomFilters,
  classroomView,
} from "./pages/classroom.js";
import { teacherState } from "./pages/teacher.js";
import "./styles/teacher.css";
import { friendlyError, feedbackMarkup } from "./services/feedback.js";
import { resolveLoginEmail } from "./services/login.js";
import "./styles/feedback.css";
import "./styles/student.css";
import "./styles/student-results.css";
import "./styles/word-study.css";
import "./styles/dictionary-layout.css";
import "./styles/student-profile.css";
import { studentState } from "./pages/student.js";
import {
  ownWords,
  missingWords,
  practiceWords,
  wordMastered,
} from "./services/student-model.js";
import { supabase, check, api } from "./services/supabase.js";
import {
  loadWorkspaceWithRecovery,
  restoreSession,
} from "./services/session-startup.js";
import { confirmEntityDeletion } from "./pages/delete-dialog.js";
import { selectImportedScope } from "./services/monitor-grades.js";
import {
  selectAvailableAnalyticsScope,
  availableAnalyticsScopes,
} from "./services/analytics-scopes.js";
import {
  loadWorkspace,
  loadUnassigned,
  saveSubmission,
  audioUrl,
} from "./services/repository.js";
import { AudioRecorder } from "./services/recorder.js";
import { installAudioPlayers } from "./pages/audio-player.js";
import "./styles/audio-player.css";
import { analyse } from "./services/analysis.js";
import { readRubric } from "./services/assessment.js";
import { reviewAiAction } from "./services/review-ai-client.js";
import { collectReviewVocabulary } from "./services/review-vocabulary.js";

const app = document.querySelector("#app");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const date = (v) => new Date(v).toLocaleString("kk-KZ");
let workspace = null,
  sessionPhase = supabase ? "loading" : "ready",
  page = "home",
  activeTask = null,
  recording = false,
  processing = false,
  blob = null,
  duration = 0,
  preview = null,
  transcript = "",
  source = "manual",
  error = "",
  notice = "",
  aiConfigured = false,
  selectedStudent = "",
  menuOpen = false;
const recorder = new AudioRecorder();
installAudioPlayers(
  app,
  async (id) => {
    if (id.startsWith("legacy:")) return legacyAudioUrl(workspace, id.slice(7));
    const submission = workspace?.submissions.find((s) => s.id === id);
    if (!submission?.audio_path) throw new Error("Аудио жазбасы табылмады.");
    return audioUrl(submission.audio_path);
  },
  showError,
);
let searchTimer;
const button = (text, action, cls = "") => {
  const disabled =
    (action === "record" && (recording || processing)) ||
    (action === "stop" && !recording) ||
    (action === "transcribe" && (!blob || recording || processing));
  return `<button type="button" data-action="${action}" class="${cls}" ${disabled ? "disabled" : ""}>${text}</button>`;
};
const field = (name, label, type = "text", extra = "") =>
  `<label>${label}<input name="${name}" type="${type}" required ${extra}></label>`;
const card = (title, body) =>
  `<section class="card"><h3>${title}</h3>${body}</section>`;
const metric = (value, label) =>
  `<div class="metric"><strong>${esc(value)}</strong><span>${label}</span></div>`;
const teacher = () => workspace?.profile.role === "teacher";
const name = (id) =>
  workspace.profiles.find((p) => p.id === id)?.full_name || "Оқушы";
const task = (id) => workspace.tasks.find((t) => t.id === id);
const review = (id) => workspace.reviews.find((r) => r.submission_id === id);
const backHistory = [];
let lastView = null,
  restoringView = false;
function viewSnapshot() {
  return {
    page,
    activeTask,
    selectedStudent,
    classroom: { ...classroomFilters },
    teacher: { ...teacherState },
    filters: { ...viewFilters },
    features: { ...featureState },
    flow: { ...flow },
    student: { ...studentState },
  };
}
function viewKey(s) {
  return [
    s.page,
    s.page === "class" ? s.classroom.classId : "",
    s.page === "analytics" ? s.teacher.classId + ":" + s.teacher.studentId : "",
    ["task", "minute-task"].includes(s.page) ? s.activeTask?.id : "",
    s.page === "vocab" ? s.student.tab : "",
    s.page === "lexicon" ? s.selectedStudent : "",
  ].join("|");
}
function render() {
  if (sessionPhase !== "ready") {
    app.className = "app auth-app";
    app.innerHTML = `<main id="main-content" class="session-startup"><section class="session-startup-card" role="${sessionPhase === "loading" ? "status" : "alert"}" aria-live="polite">${sessionPhase === "loading" ? '<span class="session-startup-spinner" aria-hidden="true"></span><h1>Кабинетің ашылып жатыр</h1><p>Бір сәт күте тұр…</p>' : `<h1>Кабинетті ашу мүмкін болмады</h1><p>${esc(error)}</p><button type="button" data-action="session:retry">Қайта көру</button>`}</section></main>`;
    return;
  }
  if (!workspace) {
    backHistory.length = 0;
    lastView = null;
  } else {
    const current = viewSnapshot();
    if (!restoringView && lastView && viewKey(lastView) !== viewKey(current)) {
      backHistory.push({ ...lastView, scroll: window.scrollY });
      if (backHistory.length > 50) backHistory.shift();
    }
    lastView = current;
    restoringView = false;
  }
  const { nav, login, setup, content } = createViews(
    {
      workspace,
      page,
      activeTask,
      recording,
      processing,
      blob,
      duration,
      preview,
      transcript,
      aiConfigured,
      selectedStudent,
      menuOpen,
    },
    { esc, date, button, field, card, metric, teacher, name, task, review },
  );
  app.className =
    "app " +
    (workspace ? "has-session role-" + workspace.profile.role : "auth-app") +
    (menuOpen ? " menu-open" : "");
  document.body.classList.toggle("navigation-open", menuOpen);
  app.innerHTML = `${shellHeader(workspace, page, esc)}<main id="main-content" class="content ${workspace ? "page-" + page.split(":")[0] : ""}">${feedbackMarkup(error || notice, !!error, esc)}${!supabase ? setup() : !workspace ? login() : content()}</main>${workspace ? nav() : ""}`;
  if (menuOpen) app.querySelector(".drawer-close")?.focus();
  hydrateClassExtras();
}
function hydrateClassExtras() {
  const current = workspace;
  if (
    page !== "class" ||
    classroomFilters.classId ||
    current?.profile.role !== "teacher" ||
    current.unassignedLoaded ||
    current.unassignedPending
  )
    return;
  current.unassignedPending = true;
  void loadUnassigned(current)
    .then(() => {
      if (workspace !== current || page !== "class" || classroomFilters.classId)
        return;
      const region = app.querySelector("[data-unassigned-region]");
      if (!region) return;
      const template = document.createElement("template");
      template.innerHTML = classroomView(current, { esc, field, button, name });
      region.replaceWith(
        template.content.querySelector("[data-unassigned-region]"),
      );
    })
    .catch((e) => {
      current.unassignedError = friendlyError(e);
    });
}
function showError(value, origin) {
  error = friendlyError(value);
  notice = "";
  app.querySelectorAll(".feedback-message").forEach((node) => node.remove());
  if (!origin?.isConnected)
    origin = app.querySelector('[data-action="transcribe"]');
  const target =
    origin?.closest("form") ||
    origin?.closest("section") ||
    app.querySelector("main");
  if (!target) return;
  target.insertAdjacentHTML("afterbegin", feedbackMarkup(error, true, esc));
  const message = target.querySelector(".feedback-message");
  message?.focus({ preventScroll: true });
  message?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
async function refresh(preservePlayback = false) {
  workspace = await loadWorkspace();
  const player = app.querySelector(".recording-player");
  if (
    preservePlayback &&
    player &&
    (player.querySelector("audio")?.getAttribute("src") ||
      player.querySelector("[data-player-toggle]")?.disabled)
  )
    return;
  render();
}
function clearRecording() {
  if (preview) URL.revokeObjectURL(preview);
  preview = null;
  blob = null;
  duration = 0;
  transcript = "";
  source = "manual";
  flow.analysis = null;
  flow.saved = false;
}
async function action(a) {
  if (a === "analytics:available") {
    if (!teacher()) throw new Error("Мұғалім аккаунты қажет.");
    const scope = availableAnalyticsScopes(workspace, teacherState)[0];
    if (scope) {
      teacherState.year = scope.year;
      teacherState.measurementBasis = scope.measurementBasis;
      render();
    }
    return;
  }
  if (a === "session:retry") return boot();
  if (await reviewAiAction(a, { root: app, api, esc })) return;
  if (a === "ui:back") {
    if (recording || processing)
      throw new Error("Алдымен жазбаны немесе талдауды аяқтаңыз.");
    if (
      blob &&
      !window.confirm(
        "Бұл жазба әлі жіберілмеген. Артқа қайтсаңыз, жазба жабылады. Жалғастырасыз ба?",
      )
    )
      return;
    const currentDraft = studentState.draft;
    const previous = backHistory.pop();
    clearRecording();
    menuOpen = false;
    error = "";
    notice = "";
    if (previous) {
      page = previous.page;
      activeTask = previous.activeTask;
      selectedStudent = previous.selectedStudent;
      Object.assign(classroomFilters, previous.classroom);
      Object.assign(teacherState, previous.teacher);
      Object.assign(viewFilters, previous.filters);
      Object.assign(featureState, previous.features);
      Object.assign(flow, previous.flow);
      Object.assign(studentState, previous.student);
      studentState.draft = currentDraft;
    } else page = "home";
    restoringView = true;
    render();
    window.scrollTo({ top: previous?.scroll || 0, behavior: "instant" });
    return;
  }
  if (a.startsWith("teacher:")) {
    if (!teacher()) throw new Error("Рұқсат жоқ.");
    const [, kind, id] = a.split(":");
    if (kind === "level-delete") {
      check(await supabase.from("class_levels").delete().eq("id", id));
      notice = "Деңгей жойылды.";
      await refresh();
      return;
    }
    if (kind === "class") {
      classroomFilters.studentArchive = false;
      classroomFilters.classId = id;
      classroomFilters.query = "";
      classroomFilters.archive = Boolean(
        workspace.classes.find((c) => c.id === id)?.archived_at,
      );
      page = "class";
    }
    if (kind === "classes") {
      classroomFilters.classId = "";
      classroomFilters.query = "";
      page = "class";
    }
    if (kind === "archive-list") {
      classroomFilters.archive = !classroomFilters.archive;
      classroomFilters.classId = "";
      page = "class";
    }
    if (kind === "archive-students") {
      classroomFilters.studentArchive = !classroomFilters.studentArchive;
    }
    if (kind === "analytics") {
      teacherState.classId = id;
      teacherState.studentId = "";
      selectImportedScope(workspace, teacherState, id);
      selectAvailableAnalyticsScope(workspace, teacherState);
      page = "analytics";
    }
    if (kind === "minute") {
      page = "minute";
    }
    if (kind === "copy-task") {
      const source = task(id);
      if (!source) throw new Error("Тапсырма табылмады.");
      flow.composerClass =
        source.class_id ||
        workspace.classes.find((c) => !c.archived_at)?.id ||
        "";
      flow.composerKind = source.kind;
      flow.composerTask = source.id;
      page = "add";
    }
    if (kind === "student") {
      teacherState.studentId = id;
      teacherState.classId =
        workspace.members.find((m) => m.student_id === id)?.class_id || "";
      selectImportedScope(workspace, teacherState, teacherState.classId);
      selectAvailableAnalyticsScope(workspace, teacherState);
      page = "analytics";
    }
    if (["class-archive", "student-archive"].includes(kind)) {
      const row = (
        kind === "class-archive" ? workspace.classes : workspace.profiles
      ).find((r) => r.id === id);
      await api(
        "/" +
          (kind === "class-archive" ? "classes" : "students") +
          "/" +
          id +
          "/archive",
        { method: "PATCH", body: { archived: !row.archived_at } },
      );
      notice = row.archived_at
        ? "Қалпына келтірілді."
        : "Архивке жіберілді. Оқу тарихы сақталды.";
      if (kind === "class-archive") classroomFilters.classId = "";
      await refresh();
      return;
    }
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  if (a === "ui:reset-filters") {
    for (const key of Object.keys(viewFilters)) viewFilters[key] = "";
    classroomFilters.classId = "";
    classroomFilters.query = "";
    render();
    return;
  }
  if (a === "ui:dismiss") {
    error = "";
    notice = "";
    app.querySelectorAll(".feedback-message").forEach((node) => node.remove());
    return;
  }
  const deletion = /^(class|student|vocab|task)-delete:(.+)$/.exec(a);
  if (deletion) {
    const [, kind, id] = deletion;
    const routes = {
      class: "classes",
      student: "students",
      vocab: "vocabulary",
      task: "tasks",
    };
    let deletionBody;
    if (kind === "class" || kind === "student") {
      if (!teacher()) throw new Error("Бұл әрекет тек мұғалімге арналған.");
      const preview = await api("/deletions/preview", { body: { kind, id } });
      const confirmation = await confirmEntityDeletion(preview);
      if (confirmation === null) return;
      deletionBody = { confirmation, fingerprint: preview.fingerprint };
    } else if (
      !window.confirm(
        "Жазбаны жоясыз ба? Бұл әрекетті кері қайтару мүмкін емес.",
      )
    )
      return;
    await api(`/${routes[kind]}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      body: deletionBody,
    });
    if (kind === "task") {
      clearRecording();
      page = "tasks";
    }
    if (kind === "class" || kind === "student") {
      backHistory.length = 0;
      lastView = null;
      page = "class";
      if (kind === "class") {
        classroomFilters.classId = "";
        teacherState.classId = "";
      }
      teacherState.studentId = "";
      selectedStudent = "";
      classroomFilters.query = "";
    }
    notice = "Жазба жойылды.";
    await refresh();
    return;
  }
  if (a === "ui:menu") {
    menuOpen = !menuOpen;
    render();
    return;
  }
  if (a === "stop") {
    recorder.stop();
    recording = false;
    render();
    return;
  }
  if (recording || processing)
    throw new Error("Алдымен жазуды немесе өңдеуді аяқтаңыз.");
  if (a.startsWith("learn:")) {
    const [, kind, value] = a.split(":");
    if (kind === "example") {
      if (!ownWords(workspace).some((w) => w.id === value)) return;
      const text = document.getElementById("word-example-" + value);
      const button = text
        ?.closest(".learner-word")
        ?.querySelector(".word-example-toggle");
      if (!text || !button) return;
      const expanded = button.getAttribute("aria-expanded") !== "true";
      text.classList.toggle("is-collapsed", !expanded);
      button.setAttribute("aria-expanded", String(expanded));
      button.textContent = expanded ? "Жасыру" : "Толық мысал";
      return;
    }
    if (kind === "refresh") {
      await refresh();
      return;
    }
    if (
      kind === "tab" &&
      ["words", "study", "review", "write"].includes(value)
    ) {
      studentState.tab = value;
      if (["study", "review"].includes(value)) {
        studentState.revealed = true;
        studentState.wordId = "";
      }
    }
    if (kind === "word") {
      if (!ownWords(workspace).some((v) => v.id === value))
        throw new Error("Сөз табылмады.");
      studentState.tab = wordMastered(
        workspace,
        ownWords(workspace).find((v) => v.id === value),
      )
        ? "review"
        : "study";
      studentState.wordId = value;
      studentState.revealed = true;
    }
    if (kind === "reveal") studentState.revealed = !studentState.revealed;
    if (["next", "previous"].includes(kind)) {
      const words = practiceWords(workspace, studentState.tab);
      const i = words.findIndex((v) => v.id === studentState.wordId);
      studentState.wordId =
        words[
          ((i < 0 ? (kind === "previous" ? 0 : -1) : i) +
            (kind === "previous" ? -1 : 1) +
            words.length) %
            words.length
        ]?.id || "";
      studentState.revealed = true;
    }
    studentState.result = null;
    render();
    if (kind === "reveal" && !studentState.revealed)
      app
        .querySelector('[data-form="word-practice"] [name="answer"]')
        ?.focus({ preventScroll: true });
    return;
  }
  if (
    ((studentState.draft.trim() && a === "logout") ||
      (blob &&
        (a === "logout" ||
          a === "record" ||
          a.startsWith("page:") ||
          a.startsWith("task:")))) &&
    !window.confirm(
      blob
        ? "Жіберілмеген аудио бар. Оны өшіріп, жалғастырасыз ба?"
        : "Жіберілмеген мәтінің бар. Сақтамай шығасың ба?",
    )
  )
    return;
  if (a.startsWith("feature:")) {
    await featureAction(a.slice(8), workspace);
    render();
    return;
  }
  if (a.startsWith("flow:")) {
    const [, kind, value] = a.split(":");
    if (kind === "grade") {
      flow.grade = Number(value);
      flow.classId =
        workspace.classes.find((c) => c.grade === flow.grade)?.id || "";
      flow.studentId = "";
      flow.taskId = "";
    }
    if (kind === "kind") {
      flow.kind = value;
      flow.taskId = "";
    }
    if (kind === "show") flow.taskId = value;
    if (kind === "preview") {
      const form = document.querySelector('[data-form="task"]');
      const d = new FormData(form);
      document.querySelector("#composerPreview").innerHTML = card(
        "Алдын ала қарау",
        `<h3>${esc(d.get("title"))}</h3><div class="sample">${esc(d.get("content"))}</div>`,
      );
      return;
    }
    render();
    return;
  }
  if (a === "logout") {
    menuOpen = false;
    check(await supabase.auth.signOut());
    workspace = null;
    Object.assign(studentState, {
      tab: "words",
      wordId: "",
      selected: [],
      draft: "",
      result: null,
      query: "",
      filter: "all",
      revealed: false,
    });
    clearRecording();
    page = "home";
    render();
    return;
  }
  if (a.startsWith("page:")) {
    menuOpen = false;
    clearRecording();
    page = a.slice(5);
    if (teacher() && page === "class") {
      classroomFilters.classId = "";
      classroomFilters.query = "";
      classroomFilters.archive = false;
    }
    if (teacher() && page === "analytics") {
      teacherState.classId = "";
      teacherState.studentId = "";
      selectAvailableAnalyticsScope(workspace, teacherState);
    }
    if (page === "exercises" && !teacher()) {
      page = "vocab";
      studentState.tab = "write";
    }
    if (page === "minute") {
      const c =
        workspace.classes.find((c) => c.id === flow.classId) ||
        workspace.classes[0];
      flow.grade = c?.grade || 1;
    }
    if (teacher() && page === "class") {
      // Refresh the roster before starting its optional API request, so it
      // is not requested once for the old workspace and again for the new one.
      await refresh();
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    if (
      ["home", "review", "class"].includes(page) ||
      (!teacher() &&
        [
          "leaderboard",
          "awards",
          "vocab",
          "progress",
          "results",
          "profile",
        ].includes(page))
    )
      await refresh(true);
    return;
  }
  if (a.startsWith("student:") || a.startsWith("lexicon:")) {
    if (teacher() && a.startsWith("student:")) {
      teacherState.studentId = a.slice(8);
      teacherState.classId =
        workspace.members.find((m) => m.student_id === teacherState.studentId)
          ?.class_id || "";
      page = "analytics";
      render();
      return;
    }
    selectedStudent = a.split(":")[1];
    page = a.startsWith("student:") ? "student-progress" : "lexicon";
    render();
    return;
  }
  if (a.startsWith("task:")) {
    clearRecording();
    activeTask = task(a.slice(5));
    page = "task";
    render();
    return;
  }
  if (a === "record") {
    if (page === "minute-task" && teacher() && !flow.studentId)
      throw new Error("Алдымен оқушыны таңдаңыз.");
    clearRecording();
    recording = true;
    render();
    try {
      const started = await recorder.start(
        (seconds) => {
          const el = document.querySelector("#clock");
          if (el)
            el.textContent =
              seconds < 0
                ? "Дайындал: " + -seconds
                : page === "minute-task"
                  ? seconds === 0
                    ? "01:00"
                    : "00:" + String(Math.max(0, 60 - seconds)).padStart(2, "0")
                  : seconds + " сек";
        },
        (b, s) => {
          blob = b;
          duration = s;
          recording = false;
          preview = URL.createObjectURL(b);
          render();
          if (page === "minute-task")
            void action("transcribe").catch((e) => {
              showError(e, app.querySelector('[data-action="transcribe"]'));
            });
        },
        {
          maxSeconds: page === "minute-task" ? 60 : 120,
          countdown: page === "minute-task" ? 3 : 0,
        },
      );
      recording = started === true;
    } catch (e) {
      recording = false;
      render();
      throw e;
    }
    render();
    return;
  }
  if (a === "transcribe") {
    if (!blob) throw new Error("Алдымен аудио жазыңыз.");
    transcript = document.querySelector("#transcript")?.value || "";
    processing = true;
    notice = "Аудио талданып жатыр…";
    render();
    try {
      const body = new FormData();
      body.append(
        "audio",
        blob,
        "reading." + (blob.type.includes("mp4") ? "mp4" : "webm"),
      );
      const result = await api("/transcribe", { body });
      transcript = result.text;
      source = "speech-to-text";
      notice = "Мәтін танылды. Тексеріп, жұмысты жіберіңіз.";
      if (page === "minute-task") {
        flow.analysis = { text: transcript, duration, demo: false };
      }
    } catch (e) {
      processing = false;
      notice = "";
      render();
      throw e;
    } finally {
      processing = false;
    }
    render();
    return;
  }
  if (a === "csv") {
    const rows = [
      [
        "Оқушы",
        "Тапсырма",
        "Күні",
        "Секунд",
        "Сөз/мин",
        "Сәйкестік %",
        "Мәтін көзі",
        "Тексерілген",
      ],
      ...workspace.submissions
        .filter((s) => !selectedStudent || s.student_id === selectedStudent)
        .map((s) => {
          const r = review(s.id),
            t = task(s.task_id),
            m =
              t.kind === "read" && (r?.corrected_text || s.transcript)
                ? analyse(
                    t.content,
                    r?.corrected_text ?? s.transcript,
                    s.duration,
                  )
                : null;
          return [
            name(s.student_id),
            t.title,
            date(s.created_at),
            s.duration,
            m?.wpm ?? "",
            m?.accuracy ?? "",
            s.source,
            r ? "Иә" : "Жоқ",
          ];
        }),
    ];
    const safe = (v) => {
      let text = String(v);
      if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const url = URL.createObjectURL(
      new Blob(
        ["\ufeff" + rows.map((row) => row.map(safe).join(";")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "soyle-results.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
bindStudentLoginEditor(app, api);

app.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  if (el.matches("a")) e.preventDefault();
  error = "";
  notice = "";
  el.disabled = true;
  try {
    await action(el.dataset.action);
  } catch (e) {
    showError(e, el);
  } finally {
    el.disabled = false;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menuOpen) {
    menuOpen = false;
    render();
    return;
  }
  if (menuOpen && e.key === "Tab") {
    const items = [
      ...app.querySelectorAll(".sidebar a,.sidebar button:not([disabled])"),
    ];
    const first = items[0],
      last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }
  const point = e.target.closest("circle[data-action]");
  if (point && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    point.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
app.addEventListener("input", (e) => {
  if (e.target.id === "transcript") {
    transcript = e.target.value;
    return;
  }
  if (e.target.matches("[data-student-draft]")) {
    studentState.draft = e.target.value;
    return;
  }
  if (
    e.target.matches(
      'input[type="search"][data-view-filter],input[type="search"][data-classroom-filter],input[type="search"][data-learning-filter]',
    )
  ) {
    const input = e.target;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (!input.isConnected || document.activeElement !== input) return;
      const attribute = input.dataset.learningFilter
        ? "data-learning-filter"
        : input.dataset.viewFilter
          ? "data-view-filter"
          : "data-classroom-filter";
      const key = input.getAttribute(attribute);
      const selection = [input.selectionStart, input.selectionEnd];
      (attribute === "data-learning-filter"
        ? studentState
        : attribute === "data-view-filter"
          ? viewFilters
          : classroomFilters)[key] = input.value;
      render();
      const replacement = app.querySelector(`[${attribute}="${key}"]`);
      replacement?.focus({ preventScroll: true });
      replacement?.setSelectionRange(...selection);
    }, 250);
    return;
  }
  if (!e.target.matches("[data-measurement]")) return;
  if (!e.target.name && e.target.dataset.measurementName)
    e.target.name = e.target.dataset.measurementName;
  const form = e.target.closest('form[data-form="measurements"]');
  if (!form || !workspace) return;
  const [studentId, month] = e.target.name.split(":"),
    year = Number(form.dataset.year),
    classId = form.dataset.class;
  const key = measurementKey(
      classId,
      year,
      studentId,
      month,
      form.dataset.basis || "legacy",
    ),
    raw = e.target.value;
  const saved =
    workspace.measurements.find(
      (r) =>
        r.student_id === studentId &&
        r.school_year === year &&
        r.month === (month === "grade" ? 5 : Number(month)) &&
        (r.measurement_basis || "legacy") === (form.dataset.basis || "legacy"),
    )?.[month === "grade" ? "teacher_grade" : "wpm"] ?? null;
  if ((raw === "" && saved === null) || (raw !== "" && Number(raw) === saved))
    delete featureState.measurementDraft[key];
  else featureState.measurementDraft[key] = raw;
  const dirty = Object.keys(featureState.measurementDraft).some(
    (k) =>
      k.startsWith(`${classId}:${year}:`) &&
      (k.split(":")[4] || "legacy") === (form.dataset.basis || "legacy"),
  );
  const status = form.querySelector(".save-state");
  status?.classList.toggle("is-dirty", dirty);
  const label = status?.querySelector("span");
  if (label)
    label.textContent = dirty
      ? "Сақталмаған өзгерістер бар."
      : "Өлшеулерді енгізген соң, сақтауды басыңыз.";
});
app.addEventListener("change", async (e) => {
  try {
    if (e.target.dataset.learningFilter) {
      const key = e.target.dataset.learningFilter;
      if (["query", "filter", "wordId"].includes(key))
        studentState[key] = e.target.value;
      if (key === "wordId") {
        studentState.result = null;
        studentState.revealed = true;
      }
      render();
      return;
    }
    if (e.target.dataset.learningWord) {
      const id = e.target.dataset.learningWord;
      if (!ownWords(workspace).some((w) => w.id === id))
        throw new Error("Сөз табылмады.");
      if (e.target.checked && !studentState.selected.includes(id)) {
        if (studentState.selected.length >= 5) {
          e.target.checked = false;
          throw new Error("Бір мәтінге ең көбі 5 сөз таңда.");
        }
        studentState.selected.push(id);
      } else
        studentState.selected = studentState.selected.filter((x) => x !== id);
      render();
      return;
    }
    if (e.target.dataset.classroomFilter) {
      classroomFilters[e.target.dataset.classroomFilter] = e.target.value;
      render();
      return;
    }
    if (e.target.dataset.teacherFilter) {
      const key = e.target.dataset.teacherFilter;
      teacherState[key] =
        key === "year" ? Number(e.target.value) : e.target.value;
      if (key === "classId") {
        teacherState.studentId = "";
        selectImportedScope(workspace, teacherState, teacherState.classId);
        selectAvailableAnalyticsScope(workspace, teacherState);
      }
      featureState.year = teacherState.year;
      render();
      return;
    }
    if (e.target.dataset.viewFilter) {
      viewFilters[e.target.dataset.viewFilter] = e.target.value;
      render();
      return;
    }
    if (e.target.dataset.flow) {
      const key = e.target.dataset.flow;
      flow[key] = e.target.value;
      if (key === "classId") {
        flow.grade =
          workspace.classes.find((c) => c.id === flow.classId)?.grade || 1;
        flow.studentId = "";
      }
      if (key === "composerKind" || key === "composerClass")
        flow.composerTask = "";
      if (key === "taskId" && e.target.value) {
        clearRecording();
        activeTask = task(e.target.value);
        page = "minute-task";
      }
      render();
      return;
    }
    if (e.target.dataset.feature) {
      const key = e.target.dataset.feature;
      const value =
        e.target.type === "checkbox"
          ? e.target.checked
          : key === "year"
            ? Number(e.target.value)
            : e.target.value;
      if (
        key === "year" &&
        (!Number.isInteger(value) || value < 2020 || value > 2100)
      )
        return;
      featureState[key] = value;
      if (key === "libraryGrade") featureState.libraryClass = "";
      if (key === "libraryClass" && value) {
        const selected = workspace.classes.find((c) => c.id === value);
        if (selected) featureState.libraryGrade = String(selected.grade);
      }
      if (["classId", "year", "monitorStudent", "demo"].includes(key))
        featureState.monitorPoint = -1;
      if (key === "classId") featureState.monitorStudent = "";
      if (key === "progressClass") featureState.progressStudent = "";
      render();
      return;
    }
    if (e.target.id === "legacyFile") {
      try {
        const f = e.target.files[0];
        if (f) featureState.legacy = parseLegacy(await f.text());
      } catch (err) {
        error = err.message;
      }
      render();
      return;
    }
    if (e.target.id === "studentFilter") {
      selectedStudent = e.target.value;
      render();
    }
    if (e.target.dataset.word) {
      try {
        check(
          await supabase
            .from("vocabulary")
            .update({ status: e.target.value })
            .eq("id", e.target.dataset.word),
        );
        await refresh();
      } catch (err) {
        e.target.value =
          workspace.vocabulary.find((word) => word.id === e.target.dataset.word)
            ?.status || "new";
        showError(err, e.target);
      }
    }
  } catch (err) {
    showError(err, e.target);
  }
});
app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target,
    data = Object.fromEntries(new FormData(form));
  if (
    form.dataset.form === "student-edit" &&
    form.dataset.loginState !== "ready"
  )
    return;
  if (form.dataset.submitting === "true") return;
  const submit = form.querySelector('button[type="submit"],button:not([type])');
  if (!submit) return;
  const submitLabel = submit.innerHTML;
  form.dataset.submitting = "true";
  form.setAttribute("aria-busy", "true");
  submit.disabled = true;
  submit.textContent = form.dataset.form === "login" ? "Кіру…" : "Сақталуда…";
  form.querySelectorAll(".feedback-message").forEach((node) => node.remove());
  error = "";
  notice = "";
  try {
    if (form.dataset.form === "word-practice") {
      if (!workspace.learningReady)
        throw new Error(
          "Сөз жаттау әзірге қосылмаған. Мұғалімге хабарласыңыз.",
        );
      const result = check(
        await supabase.rpc("practice_word", {
          word_id: form.dataset.id,
          answer: data.answer,
        }),
      );
      if (studentState.wordId === form.dataset.id) studentState.result = result;
      await refresh();
      app
        .querySelector(".study-feedback")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (form.dataset.form === "student-writing") {
      const selected = ownWords(workspace).filter((v) =>
        studentState.selected.includes(v.id),
      );
      if (!selected.length || selected.length > 5)
        throw new Error("Сөздігіңнен 1–5 сөз таңда.");
      if (!data.answer.trim()) throw new Error("Алдымен мәтініңді жаз.");
      const missing = missingWords(selected, data.answer);
      if (missing.length)
        throw new Error(
          "Мәтініңе мына сөздерді де қос: " +
            missing.map((v) => v.word).join(", "),
        );
      form.dataset.form = "exercise";
      try {
        await featureForm(
          form,
          {
            answer: data.answer.trim(),
            prompt: selected.map((v) => v.word).join(", "),
          },
          workspace,
        );
      } finally {
        form.dataset.form = "student-writing";
      }
      studentState.draft = "";
      notice =
        "Мәтінің мұғалімге жіберілді. Ұпай тексерілгеннен кейін бекітіледі.";
      await refresh();
      return;
    }
    const editing = {
      "class-edit": "classes",
      "student-edit": "students",
      "vocab-edit": "vocabulary",
      "task-edit": "tasks",
    }[form.dataset.form];
    if (form.dataset.form === "student-assign") {
      await api("/students/" + form.dataset.id + "/assign", {
        method: "PATCH",
        body: { classId: data.classId },
      });
      notice = "Оқушы сыныпқа қосылды.";
      await refresh();
      return;
    }
    if (form.dataset.form === "teacher-password") {
      if (data.password !== data.confirmPassword)
        throw new Error("Жаңа құпиясөздер сәйкес емес.");
      await api("/profile/" + workspace.profile.id + "/password", {
        method: "PATCH",
        body: {
          currentPassword: data.currentPassword,
          password: data.password,
        },
      });
      await supabase.auth.signOut();
      workspace = null;
      page = "home";
      notice = "Құпиясөз өзгерді. Жаңа құпиясөзбен қайта кіріңіз.";
      render();
      return;
    }
    if (form.dataset.form === "teacher-level") {
      const row = {
        class_id: form.dataset.class,
        title: data.title.trim(),
        description: data.description.trim(),
        min_points: Number(data.min_points),
      };
      if (
        !row.title ||
        !Number.isInteger(row.min_points) ||
        row.min_points < 0 ||
        row.min_points > 100000
      )
        throw new Error("Деңгей атауы мен ұпайын дұрыс енгізіңіз.");
      check(
        await (form.dataset.id
          ? supabase.from("class_levels").update(row).eq("id", form.dataset.id)
          : supabase.from("class_levels").insert(row)),
      );
      notice = "Деңгей сақталды.";
      await refresh();
      return;
    }
    if (form.dataset.form === "teacher-reward") {
      const reward = workspace.rewards.find((r) => r.id === form.dataset.id),
        points = Number(data.points);
      if (
        !reward ||
        !Number.isInteger(points) ||
        points < -1000 ||
        points > 1000 ||
        !["approved", "rejected"].includes(data.status)
      )
        throw new Error("Ұпай мен шешімді тексеріңіз.");
      check(
        await supabase
          .from("learning_rewards")
          .update({
            points: data.status === "approved" ? points : 0,
            status: data.status,
            feedback: data.feedback.trim(),
            reviewed_by: workspace.profile.id,
          })
          .eq("id", reward.id),
      );
      if (reward.source_type === "exercise")
        check(
          await supabase
            .from("exercises")
            .update({
              reviewed: data.status === "approved",
              feedback: data.feedback.trim(),
            })
            .eq("id", reward.source_id),
        );
      notice = "Шешім сақталды. Рейтинг жаңартылды.";
      await refresh();
      return;
    }
    if (form.dataset.form === "teacher-profile") {
      await api("/profile/" + workspace.profile.id, {
        method: "PATCH",
        body: data,
      });
      notice = "Профиль сақталды.";
      await refresh();
      return;
    }
    if (editing) {
      if (
        editing === "students" &&
        data.login === form.elements.login.defaultValue
      )
        delete data.login;
      await api(`/${editing}/${encodeURIComponent(form.dataset.id)}`, {
        method: "PATCH",
        body: data,
      });
      if (editing === "tasks") activeTask = { ...activeTask, ...data };
      notice = "Өзгерістер сақталды.";
      await refresh();
      return;
    }
    if (await featureForm(form, data, workspace)) {
      notice =
        form.dataset.form === "measurements"
          ? "Нақты деректер сақталды."
          : "Сақталды.";
      await refresh();
      return;
    }
    switch (form.dataset.form) {
      case "login": {
        check(
          await supabase.auth.signInWithPassword({
            email: resolveLoginEmail(data.login),
            password: data.password,
          }),
        );
        page = "home";
        break;
      }
      case "class":
        if (!data.name.trim()) throw new Error("Сынып атауын енгізіңіз.");
        check(
          await supabase.from("classes").insert({
            name: data.name.trim(),
            grade: Number(data.grade),
            teacher_id: workspace.profile.id,
          }),
        );
        break;
      case "student":
        await api("/students", { body: data });
        notice = "Оқушы аккаунты ашылды. Логин: " + data.login;
        break;
      case "task": {
        const c = workspace.classes.find((c) => c.id === data.classId);
        if (!c) throw new Error("Тапсырма үшін сынып таңдаңыз.");
        if (!data.title.trim() || !data.content.trim())
          throw new Error("Тақырып пен мәтінді толтырыңыз.");
        const id = "CUSTOM-" + crypto.randomUUID();
        const image = new FormData(form).get("image");
        let imagePath = null;
        if (image?.size) {
          if (
            image.size > 1024 * 1024 ||
            !["image/png", "image/jpeg", "image/webp"].includes(image.type)
          )
            throw new Error("PNG/JPEG/WebP, 1 МБ дейінгі сурет таңдаңыз.");
          imagePath = await uploadAsset(workspace, image);
        }
        check(
          await supabase.from("tasks").insert({
            id,
            title: data.title.trim(),
            content: data.content.trim(),
            image: task(data.sourceTask)?.image || null,
            kind: data.kind,
            grade: c.grade,
            class_id: c.id,
            created_by: workspace.profile.id,
            ...(Object.hasOwn(c, "archived_at")
              ? { target_student_id: data.targetStudentId || null }
              : {}),
          }),
        );
        if (imagePath)
          check(
            await supabase.from("task_overrides").insert({
              class_id: c.id,
              task_id: id,
              image_path: imagePath,
              published: true,
            }),
          );
        notice = "Тапсырма жарияланды.";
        break;
      }
      case "submission": {
        if (!blob || recording || processing)
          throw new Error("Алдымен аудио жазуды аяқтаңыз.");
        const c = workspace.classes[0];
        if (!c) throw new Error("Сыныпқа тіркелмегенсіз.");
        processing = true;
        transcript = data.transcript.trim();
        await saveSubmission(
          {
            student_id: workspace.profile.id,
            class_id: c.id,
            task_id: activeTask.id,
            transcript,
            duration,
            source,
            analysis:
              activeTask.kind === "read" && transcript
                ? analyse(activeTask.content, transcript, duration)
                : null,
          },
          blob,
        );
        clearRecording();
        page = "results";
        notice = "Жұмыс сақталды.";
        break;
      }
      case "minute-submission": {
        if (flow.saved)
          throw new Error(
            "Бұл жұмыс жіберілген. Жаңа жұмыс үшін қайта жазыңыз.",
          );
        if (page !== "minute-task" || !blob || recording || processing)
          throw new Error("Алдымен оқуды жазып, талдаудың аяқталуын күтіңіз.");
        const classroom =
          workspace.classes.find((c) => c.id === flow.classId) ||
          workspace.classes[0];
        if (!classroom) throw new Error("Сынып табылмады.");
        if (teacher() && !flow.studentId)
          throw new Error("Алдымен оқушыны таңдаңыз.");
        const text = String(data.transcript || "").trim();
        if (text.length > 12000)
          throw new Error("Мәтін 12000 таңбадан аспауы керек.");
        const actualSource =
          text === flow.analysis?.text?.trim() &&
          !flow.analysis?.demo &&
          source === "speech-to-text"
            ? "speech-to-text"
            : "manual";
        if (teacher()) {
          const body = new FormData();
          body.append(
            "audio",
            blob,
            "reading." + (blob.type.includes("mp4") ? "mp4" : "webm"),
          );
          body.append("studentId", flow.studentId);
          body.append("classId", classroom.id);
          body.append("taskId", activeTask.id);
          body.append("transcript", text);
          body.append("duration", String(duration));
          body.append("source", actualSource);
          await api("/teacher-submissions", { body });
        } else
          await saveSubmission(
            {
              student_id: workspace.profile.id,
              class_id: classroom.id,
              task_id: activeTask.id,
              transcript: text,
              duration,
              source: actualSource,
              analysis: text
                ? analyse(activeTask.content, text, duration)
                : null,
            },
            blob,
          );
        transcript = text;
        flow.analysis = text ? { text, duration, demo: false } : null;
        flow.saved = true;
        blob = null;
        notice = teacher()
          ? "Оқушының нәтижесі сақталды."
          : "Жазбаң мұғалімге жіберілді.";
        render();
        try {
          workspace = await loadWorkspace();
          render();
        } catch {
          showError(
            new Error(
              "Жұмыс сақталды, бірақ тізім жаңармады. Бетті кейін жаңартыңыз.",
            ),
          );
        }
        return;
      }
      case "review": {
        const s = workspace.submissions.find((s) => s.id === form.dataset.id),
          t = task(s.task_id);
        const reviewData = new FormData(form);
        const vocabulary = collectReviewVocabulary({
          manual: reviewData.getAll("candidate"),
          aiIds: reviewData.getAll("ai_candidate"),
          fields: data,
          text: data.text,
          existing: workspace.vocabulary.filter(
            (v) => v.student_id === s.student_id,
          ),
        });
        check(
          await supabase.from("reviews").upsert({
            submission_id: s.id,
            teacher_id: workspace.profile.id,
            corrected_text: data.text.trim(),
            feedback: data.feedback.trim(),
            analysis:
              t.kind === "read"
                ? analyse(t.content, data.text, s.duration)
                : null,
            ...(workspace.featuresReady
              ? {
                  rubric: {
                    ...readRubric(t, data),
                    ...(!review(s.id)?.rubric
                      ? {}
                      : review(s.id).rubric._version
                        ? { _legacy: review(s.id).rubric._legacy ?? null }
                        : { _legacy: review(s.id).rubric }),
                  },
                }
              : {}),
            updated_at: new Date().toISOString(),
          }),
        );
        if (vocabulary.length)
          check(
            await supabase.from("vocabulary").upsert(
              vocabulary.map((v) => ({
                student_id: s.student_id,
                ...v,
                status: "new",
              })),
              { onConflict: "student_id,word", ignoreDuplicates: true },
            ),
          );
        notice = "Тексеру сақталды.";
        break;
      }
      case "word":
        check(
          await supabase.from("vocabulary").upsert(
            {
              student_id: data.studentId,
              word: data.word.trim(),
              example: data.example.trim(),
            },
            { onConflict: "student_id,word" },
          ),
        );
        notice = "Сөз сақталды.";
        break;
    }
    await refresh();
  } catch (err) {
    processing = false;
    showError(err, form);
  } finally {
    processing = false;
    form.dataset.submitting = "false";
    form.removeAttribute("aria-busy");
    submit.disabled = false;
    submit.innerHTML = submitLabel;
  }
});
window.addEventListener("beforeunload", (e) => {
  if (
    recording ||
    blob ||
    studentState.draft.trim() ||
    Object.keys(featureState.measurementDraft).length
  ) {
    e.preventDefault();
    e.returnValue = "";
  }
});
async function boot() {
  if (!supabase) {
    render();
    return;
  }
  // A sleeping API host must not delay restoring the Supabase session.
  void fetch("/api/health", { signal: AbortSignal.timeout(10000) })
    .then((r) => r.json())
    .then((health) => {
      aiConfigured = !!health.aiConfigured;
    })
    .catch(() => {});
  const load = () =>
    loadWorkspaceWithRecovery(loadWorkspace, supabase.auth, () => {
      notice = "Кіру сессиясының мерзімі аяқталды. Қайта кіріңіз.";
    });
  await restoreSession(load, {
    loading() {
      sessionPhase = "loading";
      error = "";
      render();
    },
    ready(value) {
      workspace = value;
      sessionPhase = "ready";
      render();
    },
    failed(e) {
      error = friendlyError(e);
      sessionPhase = "error";
      render();
    },
  });
}
boot();

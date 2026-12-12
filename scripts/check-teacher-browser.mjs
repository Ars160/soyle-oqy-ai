// Real app interaction check in an isolated browser profile, using a temporary QA user.
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import WebSocket from "ws";
async function checkTeacherBrowser({ email, password }) {
  const output = path.resolve(".qa");
  await mkdir(output, { recursive: true });
  const chrome = spawn(
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      ...(process.argv.includes("--minute-flow")
        ? [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
          ]
        : []),
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=9345",
      `--user-data-dir=${path.join(output, "teacher-browser-profile")}`,
      "about:blank",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let ws, send;
  try {
    let version;
    for (let i = 0; i < 30; i++) {
      try {
        version = await fetch("http://127.0.0.1:9345/json/version", {
          signal: AbortSignal.timeout(1000),
        }).then((r) => r.json());
        break;
      } catch {
        await pause(200);
      }
    }
    if (!version) throw new Error("QA browser did not start");
    ws = new WebSocket(version.webSocketDebuggerUrl, {
      handshakeTimeout: 10000,
    });
    await new Promise((r, j) => {
      ws.once("open", r);
      ws.once("error", j);
    });
    let seq = 0;
    const pending = new Map();
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      if (m.id) {
        const cb = pending.get(m.id);
        pending.delete(m.id);
        if (cb) {
          clearTimeout(cb.timer);
          m.error
            ? cb.reject(new Error("Browser protocol error"))
            : cb.resolve(m.result);
        }
      }
    });
    send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("Browser timeout: " + method));
        }, 20000);
        pending.set(id, { resolve, reject, timer });
        ws.send(
          JSON.stringify({
            id,
            method,
            params,
            ...(sessionId ? { sessionId } : {}),
          }),
        );
      });
    const { targetId } = await send("Target.createTarget", {
      url: "about:blank",
    });
    const { sessionId } = await send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const evaluate = async (expression) => {
      const r = await send(
        "Runtime.evaluate",
        {
          expression,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true,
        },
        sessionId,
      );
      if (r.exceptionDetails) throw new Error("Browser script failed");
      return r.result.value;
    };
    const until = async (expression, label) => {
      for (let i = 0; i < 80; i++) {
        if (await evaluate(expression)) return;
        await pause(250);
      }
      throw new Error("UI check timed out: " + label);
    };
    const click = (selector) =>
      evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const fill = (selector, value) =>
      evaluate(
        `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`,
      );
    const submit = (selector) =>
      evaluate(
        `document.querySelector(${JSON.stringify(selector)}).requestSubmit()`,
      );
    const screenshot = async (name) => {
      const r = await send(
        "Page.captureScreenshot",
        { format: "png" },
        sessionId,
      );
      await writeFile(
        path.join(output, name + ".png"),
        Buffer.from(r.data, "base64"),
      );
    };
    await send(
      "Emulation.setDeviceMetricsOverride",
      { width: 390, height: 844, deviceScaleFactor: 1, mobile: true },
      sessionId,
    );
    await send("Page.navigate", { url: "http://localhost:5173" }, sessionId);
    await until("!!document.querySelector('[data-form=login]')", "login page");
    await fill("[name=login]", email);
    await fill("[name=password]", password);
    await submit("[data-form=login]");

    await until(
      "!!document.querySelector('.teacher-metrics')",
      "teacher dashboard",
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('.side-navigation button').length",
      ),
      5,
    );
    if (process.argv.includes("--minute-flow")) {
      let transcribed = 0,
        submitted = 0,
        lastSubmission = null;
      ws.on("message", async (raw) => {
        const m = JSON.parse(raw);
        if (m.method !== "Fetch.requestPaused" || m.sessionId !== sessionId)
          return;
        const isTranscribe = m.params.request.url.endsWith("/api/transcribe");
        if (isTranscribe) transcribed++;
        else {
          submitted++;
          lastSubmission = m.params.request.postData || "";
        }
        await send(
          "Fetch.fulfillRequest",
          {
            requestId: m.params.requestId,
            responseCode: isTranscribe ? 200 : 201,
            responseHeaders: [
              { name: "Content-Type", value: "application/json" },
            ],
            body: Buffer.from(
              JSON.stringify(
                isTranscribe
                  ? { text: "Күн жылы болды." }
                  : { id: "10000000-0000-4000-8000-000000000001" },
              ),
            ).toString("base64"),
          },
          sessionId,
        );
      });
      await send(
        "Fetch.enable",
        {
          patterns: [
            { urlPattern: "*/api/transcribe", requestStage: "Request" },
            {
              urlPattern: "*/api/teacher-submissions",
              requestStage: "Request",
            },
          ],
        },
        sessionId,
      );
      await click('[data-action="page:tasks"]');
      await until(
        "!!document.querySelector('[data-action=\"page:minute\"]')",
        "minute tab",
      );
      await click('[data-action="page:minute"]');
      await until(
        "!!document.querySelector('[data-flow=studentId]')",
        "minute setup",
      );
      await evaluate(
        "(()=>{const e=document.querySelector('[data-flow=studentId]');e.value=e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}));})()",
      );
      await evaluate(
        "(()=>{const e=document.querySelector('[data-flow=taskId]');e.value=e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}));})()",
      );
      await until(
        "!!document.querySelector('[data-action=record]')",
        "minute task",
      );
      await click("[data-action=record]");
      await until(
        "document.querySelector('#clock')?.textContent==='00:58'",
        "fake two-second recording",
      );
      await click("[data-action=stop]");
      await until(
        "!!document.querySelector('[data-form=minute-submission]')&&!document.querySelector('[data-form=minute-submission] button[type=submit]').disabled",
        "analysis ready",
      );
      assert.equal(transcribed, 1);
      assert.equal(submitted, 0);
      assert.equal(
        await evaluate(
          "!!document.querySelector('[data-action=\"flow:example\"]')",
        ),
        false,
      );
      await fill(
        "[data-form=minute-submission] [name=transcript]",
        "Күн жылы.",
      );
      for (const width of [390, 1440]) {
        await send(
          "Emulation.setDeviceMetricsOverride",
          {
            width,
            height: width === 390 ? 844 : 1000,
            deviceScaleFactor: 1,
            mobile: width === 390,
          },
          sessionId,
        );
        await evaluate(
          "document.querySelector('[data-form=minute-submission]').scrollIntoView({block:'center'})",
        );
        await screenshot("minute-before-send-" + width);
      }
      await submit("[data-form=minute-submission]");
      await until(
        "!document.querySelector('[data-form=minute-submission]')",
        "explicit send completed",
      );
      assert.equal(submitted, 1);
      assert.ok(lastSubmission.includes("manual"));
      await screenshot("minute-after-send-1440");
      console.log(
        JSON.stringify({
          syntheticMicrophone: true,
          transcriptionMocked: true,
          noAutomaticSubmission: true,
          explicitSubmissionOnce: true,
          manualTextPreserved: true,
          noDatabaseWrites: true,
        }),
      );
      return;
    }
    for (const width of [390, 1440]) {
      await send(
        "Emulation.setDeviceMetricsOverride",
        {
          width,
          height: width === 390 ? 844 : 1000,
          deviceScaleFactor: 1,
          mobile: width === 390,
        },
        sessionId,
      );
      await click(".profile-trigger");
      await until(
        "!!document.querySelector('[data-form=teacher-profile]')",
        "teacher profile",
      );
      await screenshot("teacher-live-profile-" + width);
      await click('[data-action="page:class"]');
      await until(
        "!!document.querySelector('.teacher-class-list')",
        "class list",
      );
      assert.equal(
        await evaluate("document.querySelectorAll('summary .icon').length"),
        0,
      );
      await screenshot("teacher-live-classes-" + width);
      const hasClass = await evaluate(
        `!!document.querySelector('[data-action^="teacher:class:"]')`,
      );
      if (hasClass) {
        await click('[data-action^="teacher:class:"]');
        await until(
          "!!document.querySelector('.teacher-roster')",
          "class members",
        );
        assert.equal(
          await evaluate("document.querySelectorAll('summary .icon').length"),
          0,
        );
        await screenshot("teacher-live-class-" + width);
        if (
          await evaluate(
            `!!document.querySelector('[data-action^="teacher:student:"]')`,
          )
        ) {
          await click('[data-action^="teacher:student:"]');
          await until(
            "!!document.querySelector('.teacher-filterbar')",
            "student analytics",
          );
          assert.ok(
            await evaluate(
              "!!document.querySelector('[data-teacher-filter=studentId]').value",
            ),
          );
          await screenshot("teacher-live-student-" + width);
          await click('[data-action="ui:back"]');
          await until(
            "!!document.querySelector('.teacher-roster')",
            "back to class",
          );
          await click('[data-action="ui:back"]');
          await until(
            "!!document.querySelector('.teacher-class-list')",
            "back to class list",
          );
        }
      }
      await click('[data-action="page:tasks"]');
      await until(
        "!!document.querySelector('.teacher-tabs')",
        "task categories",
      );
      await evaluate(
        "(()=>{const e=document.querySelector('[data-view-filter=taskKind]');e.value='minute';e.dispatchEvent(new Event('change',{bubbles:true}));})()",
      );
      await until(
        "document.querySelector('[data-view-filter=taskKind]').value==='minute'",
        "minute filter",
      );
      assert.ok(
        await evaluate(
          `!!document.querySelector('[data-action^="teacher:minute:"]')`,
        ),
      );
      await screenshot("teacher-live-tasks-" + width);
      await click('[data-action="page:add"]');
      await until("!!document.querySelector('[data-form=task]')", "composer");
      await click('[data-action="ui:back"]');
      await until(
        "!!document.querySelector('[data-view-filter=taskKind]')",
        "back to filtered tasks",
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-view-filter=taskKind]').value",
        ),
        "minute",
      );
      await click('[data-action="page:analytics"]');
      await until(
        "!!document.querySelector('.teacher-filterbar')",
        "analytics navigation",
      );
      if (process.argv.includes("--basis")) {
        await until(
          "!!document.querySelector('[data-teacher-filter=measurementBasis]')",
          "measurement schema ready",
        );
        assert.equal(
          await evaluate(
            "document.querySelector('[data-teacher-filter=measurementBasis]').value",
          ),
          "correct_60s",
        );
        await evaluate(
          "(()=>{const e=document.querySelector('[data-teacher-filter=classId]');e.value=e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}));})()",
        );
        assert.equal(
          await evaluate(
            "document.querySelector('[data-form=measurements]').dataset.basis",
          ),
          "correct_60s",
        );
        await evaluate(
          "(()=>{const e=document.querySelector('[data-teacher-filter=measurementBasis]');e.value='legacy';e.dispatchEvent(new Event('change',{bubbles:true}));})()",
        );
        assert.equal(
          await evaluate(
            "document.querySelector('[data-form=measurements]').dataset.basis",
          ),
          "legacy",
        );
        await screenshot("teacher-live-basis-legacy-" + width);
        await evaluate(
          "(()=>{const e=document.querySelector('[data-teacher-filter=measurementBasis]');e.value='correct_60s';e.dispatchEvent(new Event('change',{bubbles:true}));})()",
        );
        assert.equal(
          await evaluate(
            "document.querySelector('[data-form=measurements]').dataset.basis",
          ),
          "correct_60s",
        );
      }
      if (await evaluate("!!document.querySelector('.analytics-method')")) {
        await click(".analytics-method > summary");
        assert.equal(
          await evaluate("document.querySelector('.analytics-method').open"),
          true,
        );
        await evaluate(
          "document.querySelector('.analytics-method').scrollIntoView({block:'start'})",
        );
        await screenshot("teacher-live-calculation-" + width);
      }
      assert.equal(
        await evaluate("document.documentElement.scrollWidth>innerWidth"),
        false,
      );
      await click('[data-action="page:review"]');
      await until(
        "!!document.querySelector('[data-view-filter=reviewStatus]')",
        "review filters",
      );
      assert.ok(
        await evaluate(
          `(()=>{const b=document.querySelector('.filter-actions').getBoundingClientRect();const grid=document.querySelector('[data-view-filter=reviewStatus]').closest('.grid').getBoundingClientRect();return b.top-grid.bottom>=16})()`,
        ),
      );
      await screenshot("teacher-live-review-" + width);
      await click('[data-action^="page:review:"]');
      await until(
        "!!document.querySelector('[data-form=review]')",
        "open teacher review",
      );
      if (await evaluate("!!document.querySelector('.review-context-image')"))
        await until(
          "!!document.querySelector('.review-context-image') && document.querySelector('.review-context-image').naturalWidth>0",
          "task picture loads",
        );
      await evaluate(
        "document.querySelector('.review-context')?.scrollIntoView({block:'start'})",
      );
      await screenshot("teacher-live-review-picture-" + width);
      await evaluate(
        "document.querySelector('.recording-player').scrollIntoView({block:'center'})",
      );
      await pause(1500);
      await click("[data-player-toggle]");
      try {
        await until(
          "!document.querySelector('.recording-player audio').paused && document.querySelector('.recording-player audio').currentTime>0",
          "audio plays",
        );
      } catch (error) {
        await screenshot("teacher-audio-error");
        console.log(
          await evaluate(
            "(()=>{const a=document.querySelector('.recording-player audio');return {stage:document.querySelector('#app').dataset.audioStage,installed:document.querySelector('#app').dataset.audioPlayers,clicks:document.querySelector('#app').dataset.audioClicks,source:!!a.getAttribute('src'),disabled:document.querySelector('[data-player-toggle]').disabled,paused:a.paused,readyState:a.readyState,error:a.error?.code,status:document.querySelector('[data-player-status]').textContent}})()",
          ),
        );
        throw error;
      }
      await click("[data-player-toggle]");
      assert.equal(
        await evaluate(
          "document.querySelector('.recording-player audio').paused",
        ),
        true,
      );
      await click("[data-player-rate]");
      assert.equal(
        await evaluate(
          "document.querySelector('.recording-player audio').playbackRate",
        ),
        1.25,
      );
      await evaluate(
        "(()=>{const e=document.querySelector('[data-player-seek]');e.value=50;e.dispatchEvent(new Event('input',{bubbles:true}));})()",
      );
      assert.ok(
        await evaluate(
          "(()=>{const a=document.querySelector('.recording-player audio');const total=Number.isFinite(a.duration)?a.duration:Number(a.closest('.recording-player').dataset.duration);return a.currentTime>=total*.4&&a.currentTime<=total*.6})()",
        ),
      );
      await screenshot("teacher-live-audio-" + width);
    }
    console.log(
      JSON.stringify({
        teacherLogin: true,
        profile: true,
        classHierarchy: true,
        studentAnalytics: true,
        minuteTaskFilter: true,
        composer: true,
        mobileAndDesktop: true,
      }),
    );
  } finally {
    if (ws?.readyState === WebSocket.OPEN && send) {
      await send("Browser.close").catch(() => {});
    }
    ws?.close();
    chrome.kill();
  }
}

await checkTeacherBrowser(
  JSON.parse(await readFile(".local-teacher.json", "utf8")),
);

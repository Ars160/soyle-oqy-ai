// Real app interaction check in an isolated browser profile, using a temporary QA user.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import WebSocket from "ws";
export async function checkStudentBrowser({ email, password }) {
  const output = path.resolve(".qa");
  await mkdir(output, { recursive: true });
  const chrome = spawn(
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=9343",
      `--user-data-dir=${path.join(output, "student-browser-profile")}`,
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
        version = await fetch("http://127.0.0.1:9343/json/version", {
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
        { expression, returnByValue: true, awaitPromise: true },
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
      "!!document.querySelector('.learner-class-banner')",
      "student class",
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('.side-navigation button[data-action^=\"page:\"]').length",
      ),
      4,
    );
    await click(".profile-trigger");
    await until(
      "!!document.querySelector('.student-profile')",
      "profile opens",
    );
    assert.ok(
      await evaluate(
        `document.querySelector('.profile-info').textContent.includes(${JSON.stringify(email.split("@")[0])})`,
      ),
    );
    await screenshot("student-live-profile-390");
    await click('[data-action="page:home"]');
    await until(
      "!!document.querySelector('.learner-class-banner')",
      "return from profile",
    );
    await click('[data-action="page:leaderboard"]');
    await until(
      "document.querySelector('.leaderboard-row.is-me>b')?.textContent==='3'",
      "approved score",
    );
    await screenshot("student-live-leaderboard-390");
    await click('[data-action="page:vocab"]');
    await until("!!document.querySelector('.dictionary-tabs')", "dictionary");
    await click('[data-action="learn:tab:review"]');
    await until(
      "!!document.querySelector('[data-form=word-practice]')",
      "practice form",
    );
    await click('[data-action="learn:reveal"]');
    await until(
      "!document.querySelector('[data-form=word-practice] [name=answer]').disabled",
      "ready to type",
    );
    await fill("[data-form=word-practice] [name=answer]", "Wrong answer");
    await submit("[data-form=word-practice]");
    await until(
      "!!document.querySelector('.study-feedback.incorrect')",
      "incorrect answer feedback",
    );
    await fill("[data-form=word-practice] [name=answer]", "Қамқорлық");
    await submit("[data-form=word-practice]");
    await until(
      "!!document.querySelector('.study-feedback.correct')",
      "correct answer feedback",
    );
    await until(
      "document.querySelector('.study-counter').textContent.includes('1/3')",
      "correct streak counter",
    );
    await screenshot("student-live-study-390");
    await click('[data-action="learn:tab:write"]');
    await until(
      "!!document.querySelector('[data-form=student-writing]')",
      "writing form",
    );
    await click("[data-learning-word]");
    await fill("[data-student-draft]", "Табиғатқа қамқорлық жасаймын.");
    await submit("[data-form=student-writing]");
    await until(
      "document.querySelectorAll('.writing-history .card').length===2",
      "writing saved",
    );
    assert.equal(
      await evaluate("document.querySelector('[data-student-draft]').value"),
      "",
    );
    await screenshot("student-live-writing-390");
    await click('[data-action="page:awards"]');
    await until("!!document.querySelector('.reward-history')", "achievements");
    assert.ok(
      await evaluate(
        "document.querySelector('.reward-history').textContent.includes('Мұғалім тексеруін күтуде')",
      ),
    );
    await screenshot("student-live-awards-390");
    await send(
      "Emulation.setDeviceMetricsOverride",
      { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
      sessionId,
    );
    await click('[data-action="page:home"]');
    await until(
      "!!document.querySelector('.learner-class-banner')",
      "desktop class",
    );
    await screenshot("student-live-home-1440");
    console.log(
      JSON.stringify({
        realStudentLogin: true,
        fourSections: true,
        approvedRankVisible: true,
        practiceUI: true,
        writingUI: true,
        awardsUI: true,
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

import test from "node:test";
import assert from "node:assert/strict";
import { friendlyError, feedbackMarkup } from "../src/services/feedback.js";
test("errors explain recovery without exposing raw database failures", () => {
  assert.match(
    friendlyError({ code: "23505", message: "duplicate secret detail" }),
    /жазба бар/,
  );
  assert.match(
    friendlyError(new Error("Failed to fetch")),
    /деректер осы бетте сақталды/,
  );
  assert.match(friendlyError(new Error("AI HTTP 401")), /AI кілтін/);
  assert.match(
    friendlyError({ message: "Invalid login credentials" }),
    /құпиясөз қате/,
  );
});
test("feedback has accessible status, dismiss control and escaped text", () => {
  const html = feedbackMarkup("<script>", true, (s) =>
    s.replaceAll("<", "&lt;"),
  );
  assert.match(html, /role="alert"/);
  assert.match(html, /data-action="ui:dismiss"/);
  assert.ok(!html.includes("<script>"));
  assert.match(
    feedbackMarkup("OK", false, (s) => s),
    /role="status"/,
  );
});

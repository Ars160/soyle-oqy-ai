import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import postcss from "postcss";

// Print-only controls may be hidden; a screen/mobile rule must never repeat
// the imported print-window rule that hid every form on the site.
function hiddenScreenControls(css, from) {
  const failures = [];
  postcss.parse(css, { from }).walkRules((rule) => {
    const hides = rule.nodes?.some(
      (node) =>
        node.type === "decl" &&
        node.prop.toLowerCase() === "display" &&
        node.value.trim().toLowerCase() === "none",
    );
    if (!hides) return;
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (
        parent.type === "atrule" &&
        parent.name.toLowerCase() === "media" &&
        parent.params
          .split(",")
          .every((query) => /^\s*(?:only\s+)?print\b/i.test(query))
      )
        return;
    }
    for (const selector of rule.selectors) {
      if (
        /(?:^|[\s>+~])(?:button|input|select|textarea|label)$/i.test(selector)
      )
        failures.push(`${from}:${rule.source.start.line}: ${selector}`);
    }
  });
  return failures;
}

test("screen styles keep generic form controls visible", async () => {
  const directory = new URL("../src/styles/", import.meta.url);
  const files = (await readdir(directory)).filter((name) =>
    name.endsWith(".css"),
  );
  const failures = [];
  for (const file of files) {
    const css = await readFile(new URL(file, directory), "utf8");
    failures.push(...hiddenScreenControls(css, `src/styles/${file}`));
  }
  assert.deepEqual(
    failures,
    [],
    `Controls hidden outside print:\n${failures.join("\n")}`,
  );
});

test("visibility guard catches the print-window regression but allows print styles", () => {
  assert.equal(
    hiddenScreenControls(
      "button, select, input, textarea, label { display:none!important }",
      "regression.css",
    ).length,
    5,
  );
  assert.equal(
    hiddenScreenControls(
      "@media print { button, input { display:none } }",
      "print.css",
    ).length,
    0,
  );
  assert.equal(
    hiddenScreenControls(
      "@media (max-width:600px) { form button { display:none } }",
      "mobile.css",
    ).length,
    1,
  );
  assert.equal(
    hiddenScreenControls(
      "@media print, screen { input { display:none } }",
      "mixed.css",
    ).length,
    1,
  );
  assert.equal(
    hiddenScreenControls(
      "input[hidden], button.hidden { display:none }",
      "explicit.css",
    ).length,
    0,
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("suite bar uses the shared five-demo column layout", () => {
  const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
  assert.ok(css.includes("grid-template-columns:repeat(20,minmax(0,1fr))"));
  assert.ok(css.includes("li:nth-child(2){grid-column:span 9}"));
  assert.ok(!css.includes("grid-template-columns:repeat(6,minmax(0,1fr))"));
});

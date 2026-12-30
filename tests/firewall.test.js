import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const j = (...p) => p.join("");
const FORBIDDEN = [
  new RegExp(j("brook", "s"), "i"),
  new RegExp(j("jackson", "ville"), "i"),
  new RegExp(j("flor", "ida"), "i"),
  new RegExp(j("hv", "ac"), "i"),
  new RegExp(j("\\bm", "ep\\b"), "i"),
  new RegExp(j("building ", "solutions"), "i"),
  new RegExp(j("found", "ry"), "i"),
  new RegExp(j("f\\.o\\.", "g\\."), "i"),
  new RegExp(j("\\bap", "ex\\b"), "i"),
  new RegExp(j("verk", "nav"), "i"),
  new RegExp(j("ama", "zon"), "i"),
];

const ROOT = new URL("..", import.meta.url).pathname;
const SKIP_DIRS = new Set(["node_modules", ".git", ".wrangler", "dist"]);
const SKIP_FILES = new Set(["package-lock.json", "tests/firewall.test.js"]);
const TEXT = /\.(js|cjs|mjs|json|jsonc|md|html|css|yml|yaml|txt|svg)$|^LICENSE$|^_headers$|^\.gitignore$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(p, out);
    } else if (TEXT.test(name) && !SKIP_FILES.has(relative(ROOT, p))) {
      out.push(p);
    }
  }
  return out;
}

test("firewall: zero forbidden terms anywhere in repo text files", () => {
  const files = walk(ROOT);
  assert.ok(files.length >= 14, "expected to scan repo files, scanned " + files.length);
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    for (const re of FORBIDDEN) {
      if (re.test(text)) hits.push(relative(ROOT, f) + " matches " + re.source);
    }
  }
  assert.deepEqual(hits, []);
});

test("no emblem or logo image file is committed", () => {
  const images = [];
  function walkAll(dir) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walkAll(p);
      } else if (/\.(png|jpe?g|gif|webp|svg|ico)$/i.test(name)) {
        images.push(relative(ROOT, p));
      }
    }
  }
  walkAll(ROOT);
  assert.deepEqual(images.sort(), ["public/favicon-16x16.png", "public/favicon-32x32.png", "public/favicon.ico", "public/favicon.svg"].sort(), "only the shared emblem favicons and the social preview");
});

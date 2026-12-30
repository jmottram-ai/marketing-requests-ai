import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { handleRequest } from "../src/api.js";
import { SUITE_APPS, parseFrom, suiteTopHtml } from "../src/suite.js";
import { homeIconOrigin } from "../src/home-icons.js";
import { CONSENT_WORDING } from "../public/config.js";

const HTML = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const REG = readFileSync(new URL("../public/register.html", import.meta.url), "utf8");
const REGJS = readFileSync(new URL("../public/register.js", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
const MANIFEST = readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8");

test("header, suite bar, and shared controls match the portfolio look", () => {
  assert.match(HTML, /Marketing: Events, Requests &amp; Calendar/);
  assert.match(HTML, /Event planner · QR registration · Marketing calendar · Merch &amp; event resources · 100% synthetic data/);
  assert.match(HTML, /Updated Dec 30/);
  assert.match(HTML, />How this works</);
  assert.match(HTML, /Demo Mode · \$0/);
  assert.match(HTML, />GitHub</);
  assert.match(HTML, /src="https:\/\/jmottram-ai\.com\/brand\/site-emblem-dark\.svg"/);
  assert.match(HTML, /alt="Back to jmottram-ai\.com home"/);
  assert.match(HTML, /title="Back to jmottram-ai\.com home"/);
  assert.match(HTML, /href="https:\/\/jmottram-ai\.com"/);
  assert.deepEqual(SUITE_APPS.map((a) => a.label), ["Field Sales", "Service Coordinator", "Inventory", "Engagement", "Marketing"]);
  assert.ok(HTML.includes(suiteTopHtml()));
  assert.equal(parseFrom("inventory").id, "inventory");
  assert.match(CSS, /--bg:#0a1120/);
  assert.match(CSS, /@media \(max-width:820px\)/);
  assert.match(CSS, /@media \(max-width:359px\)\{\s*\.suite-item\{font-size:11px;min-height:44px/);
  assert.match(CSS, /\.suite-item\{flex:1;min-height:44px;min-width:44px;padding:0 8px;font-size:13\.5px\}/);
});

test("registration page keeps both consent boxes unchecked and uses the required wording", () => {
  assert.match(REGJS, /id=\\"reg-email-consent\\"[^>]*type=\\"checkbox\\"/);
  assert.match(REGJS, /id=\\"reg-sms-consent\\"[^>]*type=\\"checkbox\\"/);
  assert.doesNotMatch(REGJS, /reg-email-consent[^\\n]*checked/);
  assert.doesNotMatch(REGJS, /reg-sms-consent[^\\n]*checked/);
  assert.ok(REGJS.includes("CONSENT_WORDING.email"));
  assert.ok(REGJS.includes("CONSENT_WORDING.sms"));
  assert.equal(CONSENT_WORDING.email, "Yes, email me reminders about this event.");
  assert.equal(CONSENT_WORDING.sms, "Yes, text me reminders about this event at the number above. Message and data rates may apply. Reply STOP to opt out.");
  assert.match(REG, /Event registration/);
});

test("home screen manifest and icon proxy match the other demos", async () => {
  const m = JSON.parse(MANIFEST);
  assert.equal(m.name, "Marketing");
  assert.equal(homeIconOrigin("marketing.jmottram-ai.com"), "https://jmottram-ai.com");
  assert.equal(homeIconOrigin("localhost"), "https://visual-jmottram-ai-hub.jmottram-ai.workers.dev");
  const files = readdirSync(new URL("../public/", import.meta.url));
  for (const f of ["apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]) assert.ok(!files.includes(f), f);
});

test("local Host header skips the HTTPS redirect that Wrangler would loop", async () => {
  const local = await handleRequest(new Request("http://marketing.jmottram-ai.com/api/health", {
    headers: { host: "marketing.jmottram-ai.com", "cf-connecting-ip": "127.0.0.1" },
  }), {});
  assert.equal(local.status, 200);
  const prod = await handleRequest(new Request("http://marketing.jmottram-ai.com/api/health"), {});
  assert.equal(prod.status, 301);
  assert.equal(prod.headers.get("location"), "https://marketing.jmottram-ai.com/api/health");
});

test("worker serves health, registration pages, and demo drafts", async () => {
  const health = await handleRequest(new Request("https://example.test/api/health"), {});
  assert.equal(health.status, 200);
  const body = await health.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "marketing-requests-ai");

  const env = {
    ASSETS: {
      fetch: async (req) => {
        const path = new URL(req.url).pathname;
        if (path === "/register.html") return new Response(REG, { headers: { "content-type": "text/html" } });
        return new Response(HTML, { headers: { "content-type": "text/html" } });
      },
    },
  };
  const page = await handleRequest(new Request("https://marketing.jmottram-ai.com/register/EV-03?src=qr"), env);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Event registration/);

  const drafts = await handleRequest(new Request("https://example.test/api/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://marketing.jmottram-ai.com" },
    body: JSON.stringify({ mode: "demo", event: { id: "EV-03", name: "Preview", date: "2027-01-07", time: "17:30", location: "Northvale Hall", description: "Night" } }),
  }), {});
  assert.equal(drafts.status, 200);
  const data = await drafts.json();
  assert.equal(data.mode, "demo");
  assert.equal(data.posts.length, 3);
});

test("Live AI draft rewrite uses the visitor key once and never echoes it", async () => {
  let called = "";
  const mockFetch = async (url, init) => {
    called = url;
    assert.match(init.headers.authorization, /Bearer /);
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ posts: [{ id: "POST-EV-03-1", body: "Rewritten https://marketing.jmottram-ai.com/register/EV-03?src=linkedin" }] }) } }],
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const res = await handleRequest(new Request("https://example.test/api/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://marketing.jmottram-ai.com" },
    body: JSON.stringify({
      mode: "live",
      provider: "openai",
      apiKey: "sk-test-key-1234567890",
      event: { id: "EV-03", name: "Preview", date: "2027-01-07", time: "17:30", location: "Northvale Hall", description: "Night" },
    }),
  }), {}, mockFetch);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(called, "https://api.openai.com/v1/chat/completions");
  assert.doesNotMatch(text, /sk-test-key/);
});

test("People is live in the suite bar and its return banner works", () => {
  const people = SUITE_APPS.find((a) => a.id === "people");
  assert.equal(people.live, true);
  const link = '<a class="suite-item" data-app="people" href="https://people.jmottram-ai.com/?from=marketing" title="Employee Engagement" aria-label="Employee Engagement">Engagement</a>';
  assert.ok(HTML.includes(link));
  assert.ok(suiteTopHtml().includes(link));
  const from = parseFrom("people");
  assert.equal(from.label, "Engagement");
  const banner = suiteTopHtml(from);
  assert.ok(banner.includes("You came here from <strong>Employee Engagement</strong>"));
  assert.ok(banner.includes("Back to Employee Engagement"));
  assert.ok(HTML.includes("Switch to the Employee Engagement demo from the demo suite bar."));
});

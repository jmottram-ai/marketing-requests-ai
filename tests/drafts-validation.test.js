// Input validation for POST /api/drafts (security audit follow-up).
import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/api.js";
import { buildSeedState } from "../src/seed.js";

const post = (body) =>
  handleRequest(
    new Request("https://marketing.jmottram-ai.com/api/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://marketing.jmottram-ai.com" },
      body: JSON.stringify(body),
    }),
    {}
  );

const seed = buildSeedState();
const event = seed.events[0];
const posts = seed.posts.filter((p) => p.eventId === event.id);

test("a real event from the planner still drafts in Demo Mode", async () => {
  const res = await post({ event, posts, mode: "demo" });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.posts.length, 3);
});

test("an event without a date returns 400 instead of a 500", async () => {
  const res = await post({ event: { id: "EV-01" }, mode: "demo" });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "invalid_event");
});

test("malformed or impossible dates are rejected", async () => {
  for (const date of ["not-a-date", 12345, "2027-02-30", "2027-1-10", "<script>"]) {
    const res = await post({ event: { ...event, date }, mode: "demo" });
    assert.equal(res.status, 400, "date " + JSON.stringify(date));
  }
});

test("a non-string event id is rejected", async () => {
  const res = await post({ event: { ...event, id: { x: 1 } }, mode: "demo" });
  assert.equal(res.status, 400);
  const long = await post({ event: { ...event, id: "E".repeat(65) }, mode: "demo" });
  assert.equal(long.status, 400);
});

test("event text fields must be strings and are length-limited", async () => {
  const typed = await post({ event: { ...event, name: ["x"] }, mode: "demo" });
  assert.equal(typed.status, 400);
  const long = await post({ event: { ...event, description: "a".repeat(2001) }, mode: "demo" });
  assert.equal(long.status, 413);
});

test("posts must be a short array of objects with string fields", async () => {
  assert.equal((await post({ event, posts: "nope", mode: "demo" })).status, 400);
  assert.equal((await post({ event, posts: Array.from({ length: 13 }, () => posts[0]), mode: "demo" })).status, 400);
  assert.equal((await post({ event, posts: [{ id: "POST-EV-01-1", body: 42 }], mode: "demo" })).status, 400);
  assert.equal((await post({ event, posts: [{ ...posts[0], body: "b".repeat(2001) }], mode: "demo" })).status, 413);
});

test("invalid events are rejected before any Live AI provider call", async () => {
  const original = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("should not be called");
  };
  try {
    const res = await post({ event: { id: "EV-01" }, mode: "live", provider: "openai", apiKey: "synthetic-test-key-123456" });
    assert.equal(res.status, 400);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = original;
  }
});

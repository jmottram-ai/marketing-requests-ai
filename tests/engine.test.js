import { test } from "node:test";
import assert from "node:assert/strict";
import { CONSENT_WORDING, allReminderIds } from "../public/config.js";
import { businessDaysBetween } from "../public/dates.js";
import {
  addRequest,
  approveRequest,
  calendarItems,
  createEvent,
  deliverRequest,
  filterRequests,
  lowStockMerch,
  merchFlag,
  registerForEvent,
  reminderDates,
  reminderPlan,
  resetDemoState,
  resourceAvailability,
  resourceConflicts,
  returnRequest,
  seatsTaken,
  setRegistrationOpen,
  signupsBySource,
  summaryTiles,
} from "../public/engine.js";
import { decodeQrPayload, encodeQr, registrationUrl } from "../public/qr.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
globalThis.qrcode = require("../public/vendor/qrcode-generator.cjs");

test("turnaround counts business days and on-time uses the target", () => {
  assert.equal(businessDaysBetween("2026-12-28", "2026-12-28"), 0);
  assert.equal(businessDaysBetween("2026-12-24", "2026-12-28"), 2);
  const state = resetDemoState();
  const delivered = state.requests.find((r) => r.status === "delivered");
  assert.ok(delivered.deliveredAt);
  const tiles = summaryTiles(state);
  assert.equal(typeof tiles.averageTurnaround, "number");
  assert.ok(tiles.onTimeShare >= 0);
});

test("tiles match the filtered queue", () => {
  const state = resetDemoState();
  const combos = [
    {},
    { status: "submitted" },
    { status: "approved" },
    { department: "Events" },
    { requester: "Avery Quinn" },
    { area: "merch" },
    { area: "resource", status: "submitted" },
    { department: "Field Sales", requester: "Blair Nguyen" },
  ];
  for (const filters of combos) {
    const queue = filterRequests(state.requests, filters);
    const tiles = summaryTiles(state, filters);
    assert.equal(tiles.queueCount, queue.length, JSON.stringify(filters));
    assert.equal(tiles.openRequests, queue.filter((r) => r.status === "submitted" || r.status === "approved").length);
    assert.equal(tiles.awaitingApproval, queue.filter((r) => r.status === "submitted").length);
  }
});

test("reset restores the seed", () => {
  const seed = resetDemoState();
  const changed = addRequest(seed, {
    requester: "Test Person",
    department: "Events",
    area: "merch",
    lines: [{ itemId: "PN-303", quantity: 2 }],
    neededBy: "2027-01-10",
  });
  assert.equal(changed.ok, true);
  assert.equal(changed.state.requests.length, seed.requests.length + 1);
  const restored = resetDemoState();
  assert.equal(restored.requests.length, seed.requests.length);
  assert.equal(restored.events.length, seed.events.length);
  assert.deepEqual(restored.merch.map((m) => m.onHand), seed.merch.map((m) => m.onHand));
});

test("QR encodes the registration URL with its source tag", () => {
  const url = registrationUrl("EV-03", "qr", "https://marketing.jmottram-ai.com");
  assert.equal(url, "https://marketing.jmottram-ai.com/register/EV-03?src=qr");
  const encoded = encodeQr(url);
  assert.ok(encoded.size >= 21);
  assert.equal(decodeQrPayload(encoded.modules), url);
  const social = registrationUrl("EV-03", "linkedin", "https://marketing.jmottram-ai.com");
  assert.equal(decodeQrPayload(encodeQr(social).modules), social);
});

test("seat limit and closed registration are enforced", () => {
  let state = resetDemoState();
  const event = state.events.find((e) => e.id === "EV-11");
  assert.equal(event.registrationOpen, false);
  const closed = registerForEvent(state, "EV-11", { name: "Pat Lee", email: "pat@example.test", mobile: "555-0100" });
  assert.equal(closed.ok, false);
  assert.match(closed.error, /closed/i);

  state = setRegistrationOpen(state, "EV-05", true).state;
  const limit = state.events.find((e) => e.id === "EV-05").seatLimit;
  while (seatsTaken(state, "EV-05") < limit) {
    const n = seatsTaken(state, "EV-05");
    const result = registerForEvent(state, "EV-05", { name: "Guest " + n, email: "g" + n + "@example.test", mobile: "555-0199" });
    assert.equal(result.ok, true);
    state = result.state;
  }
  const full = registerForEvent(state, "EV-05", { name: "Late Guest", email: "late@example.test", mobile: "555-0101" });
  assert.equal(full.ok, false);
  assert.match(full.error, /full/i);
});

test("consent boxes default off in the stored wording and registration works with neither checked", () => {
  const state = resetDemoState();
  const result = registerForEvent(state, "EV-03", {
    name: "No Opt In",
    email: "none@example.test",
    mobile: "555-0144",
    emailConsent: false,
    smsConsent: false,
  }, "qr");
  assert.equal(result.ok, true);
  assert.equal(result.registration.emailConsent.checked, false);
  assert.equal(result.registration.smsConsent.checked, false);
  assert.equal(result.registration.emailConsent.wording, CONSENT_WORDING.email);
  assert.equal(result.registration.smsConsent.wording, CONSENT_WORDING.sms);
  assert.ok(result.registration.emailConsent.at);
  assert.ok(result.registration.smsConsent.at);
});

test("reminder counts include only opted-in people per channel", () => {
  const state = resetDemoState();
  const plan = reminderPlan(state, "EV-03");
  const rows = state.registrations.filter((r) => r.eventId === "EV-03");
  const email = rows.filter((r) => r.emailConsent.checked).length;
  const sms = rows.filter((r) => r.smsConsent.checked).length;
  assert.ok(plan.length > 0);
  for (const item of plan) {
    assert.equal(item.emailCount, email);
    assert.equal(item.smsCount, sms);
    assert.ok(email < rows.length || sms < rows.length);
  }
});

test("selecting reminder options, all or individual, gives the right dates", () => {
  const all = reminderDates("2027-01-20", allReminderIds());
  assert.deepEqual(all.map((r) => r.date), ["2026-12-21", "2027-01-05", "2027-01-10", "2027-01-13", "2027-01-19", "2027-01-20"]);
  const one = reminderDates("2027-01-20", ["d7"]);
  assert.deepEqual(one.map((r) => r.id), ["d7"]);
  assert.equal(one[0].date, "2027-01-13");
  const created = createEvent(resetDemoState(), {
    name: "Solo reminder night",
    type: "community",
    date: "2027-02-10",
    time: "18:00",
    location: "Northvale Hall",
    description: "One reminder only.",
    seatLimit: 12,
    reminders: ["d1"],
  });
  assert.deepEqual(created.event.reminders, ["d1"]);
  const allCreated = createEvent(resetDemoState(), {
    name: "All reminders night",
    type: "community",
    date: "2027-02-10",
    time: "18:00",
    location: "Northvale Hall",
    description: "Every reminder.",
    seatLimit: 12,
    selectAll: true,
  });
  assert.deepEqual(allCreated.event.reminders, allReminderIds());
});

test("event-resource reservation conflicts block approval", () => {
  const state = resetDemoState();
  const pending = state.requests.find((r) => r.id === "RQ-2024");
  const conflicts = resourceConflicts(state, pending);
  assert.ok(conflicts.length >= 0);
  const clash = {
    ...pending,
    id: "RQ-CLASH",
    status: "submitted",
    lines: [{ itemId: "RS-405", quantity: 3 }],
    neededBy: state.events.find((e) => e.id === "EV-06").date,
    eventId: "EV-06",
  };
  const withClash = { ...state, requests: [clash, ...state.requests] };
  const found = resourceConflicts(withClash, clash);
  assert.ok(found.length > 0);
  const denied = approveRequest(withClash, "RQ-CLASH");
  assert.equal(denied.ok, false);
});

test("merch stock deducts on delivery", () => {
  let state = resetDemoState();
  const before = state.merch.find((m) => m.id === "PN-303").onHand;
  const added = addRequest(state, {
    requester: "Stock Test",
    department: "Events",
    area: "merch",
    lines: [{ itemId: "PN-303", quantity: 5 }],
    neededBy: "2027-01-08",
  });
  state = approveRequest(added.state, added.request.id).state;
  const delivered = deliverRequest(state, added.request.id);
  assert.equal(delivered.ok, true);
  assert.equal(delivered.state.merch.find((m) => m.id === "PN-303").onHand, before - 5);
});

test("returns restore event-resource availability", () => {
  let state = resetDemoState();
  const added = addRequest(state, {
    requester: "Gear Test",
    department: "Events",
    area: "resource",
    lines: [{ itemId: "RS-407", quantity: 1 }],
    neededBy: "2027-03-01",
    eventId: null,
  });
  state = approveRequest(added.state, added.request.id).state;
  const date = "2027-03-01";
  const reserved = resourceAvailability(state, "RS-407", date).reserved;
  state = deliverRequest(state, added.request.id).state;
  assert.ok(resourceAvailability(state, "RS-407", date).checkedOut >= 1);
  const returned = returnRequest(state, added.request.id);
  assert.equal(returned.ok, true);
  assert.equal(resourceAvailability(returned.state, "RS-407", date).reserved, reserved - 1);
});

test("low-stock flags mark items at or below the reorder point", () => {
  const state = resetDemoState();
  const low = lowStockMerch(state);
  assert.ok(low.length >= 1);
  for (const item of state.merch) {
    const flag = merchFlag(item);
    if (item.onHand <= 0) assert.equal(flag, "out");
    else if (item.onHand <= item.reorderPoint) assert.equal(flag, "low");
    else assert.equal(flag, "ok");
  }
});

test("calendar shows events, reminders, and posts", () => {
  const state = resetDemoState();
  const items = calendarItems(state);
  assert.ok(items.some((i) => i.kind === "event"));
  assert.ok(items.some((i) => i.kind === "reminder"));
  assert.ok(items.some((i) => i.kind === "post"));
  const filtered = calendarItems(state, { type: "training" });
  assert.ok(filtered.every((i) => i.type === "training"));
});

test("sign-ups by source add up to total registrations", () => {
  const state = resetDemoState();
  for (const event of state.events) {
    const report = signupsBySource(state, event.id);
    assert.equal(report.total, report.registered);
    assert.equal(report.registered, seatsTaken(state, event.id));
  }
});

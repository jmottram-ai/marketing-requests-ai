import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { STORAGE_KEY } from "../public/config.js";
import { registerForEvent, seatsTaken, setRegistrationOpen, markAttended, restockMerch, createEvent } from "../public/engine.js";
import { loadState, saveState, snapshotState, clearState } from "../public/store.js";

const data = new Map();
globalThis.localStorage = {
  getItem: (key) => data.has(key) ? data.get(key) : null,
  setItem: (key, value) => { data.set(key, String(value)); },
  removeItem: (key) => { data.delete(key); },
};

beforeEach(() => data.clear());

let guestNumber = 0;
function guest() {
  guestNumber += 1;
  return { name: "Test Guest " + guestNumber, email: "guest" + guestNumber + "@example.com", mobile: "555-0100" };
}

function register(eventId = "EV-03") {
  const before = loadState();
  const result = registerForEvent(before, eventId, guest(), "qr");
  assert.equal(result.ok, true);
  saveState(result.state, before);
  return result.registration;
}

test("a stale planner write preserves registrations saved by another page", () => {
  const plannerBase = loadState();
  const plannerChange = setRegistrationOpen(plannerBase, "EV-03", false).state;
  const first = register();
  const second = register("EV-04");

  const saved = saveState(plannerChange, plannerBase);
  const stored = loadState();
  assert.equal(seatsTaken(stored, "EV-03"), 20);
  assert.equal(stored.events.find((e) => e.id === "EV-03").registrationOpen, false);
  assert.deepEqual(stored.registrations.find((r) => r.id === first.id), first);
  assert.deepEqual(stored.registrations.find((r) => r.id === second.id), second);
  assert.equal(stored.nextReg, stored.registrations.length + 1);
  assert.deepEqual(saved, stored);

  const third = register("EV-04");
  assert.notEqual(third.id, first.id);
  assert.equal(new Set(loadState().registrations.map((r) => r.id)).size, loadState().registrations.length);
});

test("stale writes preserve their own registrations and planner changes on both sides", () => {
  const base = loadState();
  saveState(base, base);
  const staleRegistration = registerForEvent(base, "EV-03", guest()).state;

  const plannerBase = loadState();
  const item = plannerBase.merch[0];
  let planner = createEvent(plannerBase, {
    name: "Test event", date: "2027-02-10", time: "10:00", location: "Northvale Hall",
    description: "Test", seatLimit: 2,
  }).state;
  planner = restockMerch(planner, item.id, 3).state;
  saveState(planner, plannerBase);
  saveState(staleRegistration, base);

  assert.equal(seatsTaken(loadState(), "EV-03"), 20);
  assert.ok(loadState().events.some((e) => e.name === "Test event"));
  assert.equal(loadState().merch[0].onHand, item.onHand + 3);

  const collidingBase = loadState();
  const a = registerForEvent(collidingBase, "EV-03", guest()).state;
  const b = registerForEvent(collidingBase, "EV-03", guest()).state;
  saveState(a, collidingBase);
  saveState(b, collidingBase);
  const rows = loadState().registrations;
  assert.equal(seatsTaken(loadState(), "EV-03"), 22);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.ok(loadState().nextReg > rows.length);
});

test("attendance changes merge and an explicit reset still restores the demo", () => {
  const base = loadState();
  const id = base.registrations[0].id;
  const changed = markAttended(base, id, !base.registrations[0].attended).state;
  const added = register();
  saveState(changed, snapshotState(base));
  let stored = loadState();
  assert.equal(stored.registrations.find((r) => r.id === id).attended, !base.registrations[0].attended);
  assert.ok(stored.registrations.some((r) => r.id === added.id));

  clearState();
  saveState(changed, base);
  stored = loadState();
  assert.equal(seatsTaken(stored, "EV-03"), 19);
  assert.ok(!stored.registrations.some((r) => r.email === added.email));
});

test("registration confirmation shows the seat count from saved state", async () => {
  const listeners = {};
  const windowListeners = {};
  const elements = {
    "register-card": { innerHTML: "" },
    "reg-form": { addEventListener: (type, fn) => { listeners[type] = fn; } },
    "reg-status": { textContent: "" },
    "reg-seats": { textContent: "" },
  };
  globalThis.document = { getElementById: (id) => elements[id] || null };
  globalThis.window = { addEventListener: (type, fn) => { windowListeners[type] = fn; } };
  globalThis.location = { pathname: "/register/EV-03", search: "?src=qr" };

  try {
    await import("../public/register.js?confirmation-test");
    assert.match(elements["register-card"].innerHTML, /Seats taken: 19 of 36/);

    // Another page changes saved data after this form was rendered.
    register();
    const input = guest();
    listeners.submit({
      preventDefault() {},
      target: {
        name: { value: input.name },
        email: { value: input.email },
        mobile: { value: input.mobile },
        company: { value: "" },
        emailConsent: { checked: false },
        smsConsent: { checked: false },
      },
    });
    assert.match(elements["register-card"].innerHTML, /You are registered/);
    assert.match(elements["register-card"].innerHTML, /Seats taken: 21 of 36/);
    assert.equal(seatsTaken(loadState(), "EV-03"), 21);

    register("EV-03");
    windowListeners.storage({ key: STORAGE_KEY, storageArea: globalThis.localStorage });
    assert.match(elements["register-card"].innerHTML, /You are registered/);
    assert.match(elements["register-card"].innerHTML, /Seats taken: 22 of 36/);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.location;
  }
});

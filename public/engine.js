// Pure event, registration, reminder, inventory, calendar, and tile math.
// Shared by the browser, the Worker, and Node tests.

import {
  CONSENT_WORDING,
  DEFAULT_TURNAROUND_TARGET,
  DEMO_DATE,
  REMINDER_OPTIONS,
  SOURCE_TAGS,
  allReminderIds,
  isOpenRequest,
  reminderById,
  statusById,
} from "./config.js";
import { addDays, businessDaysBetween, calendarDaysBetween } from "./dates.js";
import { buildDraftPosts, platformLabel, postKindLabel } from "./drafts.js";
import { buildSeedState } from "./seed.js";

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function resetDemoState() {
  return buildSeedState();
}

export function reminderDates(eventDate, reminderIds) {
  const ids = Array.isArray(reminderIds) ? reminderIds : [];
  return REMINDER_OPTIONS.filter((opt) => ids.includes(opt.id)).map((opt) => ({
    id: opt.id,
    label: opt.label,
    daysBefore: opt.daysBefore,
    date: addDays(eventDate, -opt.daysBefore),
  }));
}

export function normalizeReminders(input, selectAll = false) {
  if (selectAll) return allReminderIds();
  const ids = Array.isArray(input) ? input : [];
  return allReminderIds().filter((id) => ids.includes(id));
}

export function eventRegistrations(state, eventId) {
  return state.registrations.filter((r) => r.eventId === eventId);
}

export function seatsTaken(state, eventId) {
  return eventRegistrations(state, eventId).length;
}

export function eventById(state, eventId) {
  return state.events.find((e) => e.id === eventId) || null;
}

export function registrationGate(state, eventId) {
  const event = eventById(state, eventId);
  if (!event) return { ok: false, reason: "missing", message: "This event is not on the calendar." };
  if (!event.registrationOpen) return { ok: false, reason: "closed", message: "Registration for this event is closed." };
  if (seatsTaken(state, eventId) >= event.seatLimit) {
    return { ok: false, reason: "full", message: "This event is full. No more seats are available." };
  }
  return { ok: true, event, remaining: event.seatLimit - seatsTaken(state, eventId) };
}

function stamp(state, hour = 16) {
  return (state.demoDate || DEMO_DATE) + "T" + String(hour).padStart(2, "0") + ":00:00.000Z";
}

export function registerForEvent(state, eventId, input, source = "direct") {
  const gate = registrationGate(state, eventId);
  if (!gate.ok) return { ok: false, error: gate.message, reason: gate.reason, state };
  const name = String(input.name || "").trim();
  const email = String(input.email || "").trim();
  const mobile = String(input.mobile || "").trim();
  if (!name || !email || !mobile) return { ok: false, error: "Name, email, and mobile number are required.", state };
  const next = cloneState(state);
  const at = stamp(next, 12);
  const seq = next.nextReg || next.registrations.length + 1;
  const row = {
    id: "RG-" + String(seq).padStart(4, "0"),
    eventId,
    name,
    email,
    mobile,
    company: String(input.company || "").trim(),
    emailConsent: {
      checked: Boolean(input.emailConsent),
      wording: CONSENT_WORDING.email,
      at,
    },
    smsConsent: {
      checked: Boolean(input.smsConsent),
      wording: CONSENT_WORDING.sms,
      at,
    },
    source: source || "direct",
    registeredAt: at,
    attended: false,
  };
  next.registrations.push(row);
  next.nextReg = seq + 1;
  return { ok: true, state: next, registration: row };
}

export function setRegistrationOpen(state, eventId, open) {
  const next = cloneState(state);
  const event = next.events.find((e) => e.id === eventId);
  if (!event) return { ok: false, error: "Event not found.", state };
  event.registrationOpen = Boolean(open);
  return { ok: true, state: next };
}

export function markAttended(state, registrationId, attended = true) {
  const next = cloneState(state);
  const row = next.registrations.find((r) => r.id === registrationId);
  if (!row) return { ok: false, error: "Registration not found.", state };
  row.attended = Boolean(attended);
  return { ok: true, state: next };
}

export function attendanceCounts(state, eventId) {
  const rows = eventRegistrations(state, eventId);
  return { registered: rows.length, attended: rows.filter((r) => r.attended).length };
}

export function signupsBySource(state, eventId) {
  const rows = eventRegistrations(state, eventId);
  const counts = Object.fromEntries(SOURCE_TAGS.map((s) => [s.id, 0]));
  for (const row of rows) {
    const key = counts[row.source] == null ? "direct" : row.source;
    counts[key] += 1;
  }
  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  return { counts, total, registered: rows.length };
}

export function reminderPlan(state, eventId) {
  const event = eventById(state, eventId);
  if (!event) return [];
  const rows = eventRegistrations(state, eventId);
  const emailCount = rows.filter((r) => r.emailConsent?.checked).length;
  const smsCount = rows.filter((r) => r.smsConsent?.checked).length;
  return reminderDates(event.date, event.reminders).map((item) => ({
    ...item,
    emailCount,
    smsCount,
    simulated: true,
  }));
}

export function reminderOutbox(state, eventId) {
  const event = eventById(state, eventId);
  if (!event) return [];
  const rows = eventRegistrations(state, eventId);
  const out = [];
  for (const item of reminderDates(event.date, event.reminders)) {
    for (const row of rows) {
      if (row.emailConsent?.checked) {
        out.push({
          eventId,
          reminderId: item.id,
          date: item.date,
          channel: "email",
          to: row.email,
          name: row.name,
          simulated: true,
        });
      }
      if (row.smsConsent?.checked) {
        out.push({
          eventId,
          reminderId: item.id,
          date: item.date,
          channel: "sms",
          to: row.mobile,
          name: row.name,
          simulated: true,
        });
      }
    }
  }
  return out;
}

export function rosterCsv(state, eventId) {
  const rows = eventRegistrations(state, eventId);
  const header = ["Name", "Email", "Mobile", "Company", "Email consent", "SMS consent", "Source", "Attended", "Registered at"];
  const lines = [header.join(",")];
  for (const row of rows) {
    const cells = [
      row.name,
      row.email,
      row.mobile,
      row.company,
      row.emailConsent?.checked ? "yes" : "no",
      row.smsConsent?.checked ? "yes" : "no",
      row.source,
      row.attended ? "yes" : "no",
      row.registeredAt,
    ].map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"');
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}

export function createEvent(state, input) {
  const name = String(input.name || "").trim();
  const location = String(input.location || "").trim();
  const seatLimit = Number(input.seatLimit);
  if (!name || !input.date || !input.time || !location || !Number.isFinite(seatLimit) || seatLimit < 1) {
    return { ok: false, error: "Name, date, time, location, and a seat limit are required.", state };
  }
  const next = cloneState(state);
  const seq = next.nextEvent || next.events.length + 1;
  const event = {
    id: "EV-" + String(seq).padStart(2, "0"),
    name,
    type: input.type || "briefing",
    date: input.date,
    time: input.time,
    location,
    description: String(input.description || "").trim(),
    seatLimit,
    registrationOpen: input.registrationOpen !== false,
    reminders: normalizeReminders(input.reminders, input.selectAll),
    createdAt: stamp(next, 9),
  };
  next.events.push(event);
  next.nextEvent = seq + 1;
  const posts = buildDraftPosts(event);
  next.posts.push(...posts);
  return { ok: true, state: next, event, posts };
}

export function updateEventReminders(state, eventId, reminderIds, selectAll = false) {
  const next = cloneState(state);
  const event = next.events.find((e) => e.id === eventId);
  if (!event) return { ok: false, error: "Event not found.", state };
  event.reminders = normalizeReminders(reminderIds, selectAll);
  return { ok: true, state: next };
}

function requestWindow(state, request) {
  const event = request.eventId ? eventById(state, request.eventId) : null;
  const start = request.neededBy;
  const end = event ? event.date : request.neededBy;
  return { start, end: end < start ? start : end };
}

function rangesOverlap(a, b) {
  return a.start <= b.end && b.start <= a.end;
}

export function resourceHolds(state, itemId, ignoreRequestId = null) {
  return state.requests.filter((req) => {
    if (req.area !== "resource") return false;
    if (ignoreRequestId && req.id === ignoreRequestId) return false;
    if (!["approved", "delivered"].includes(req.status)) return false;
    return req.lines.some((line) => line.itemId === itemId);
  });
}

export function reservedQuantity(state, itemId, date, ignoreRequestId = null) {
  let qty = 0;
  for (const req of resourceHolds(state, itemId, ignoreRequestId)) {
    const window = requestWindow(state, req);
    if (date >= window.start && date <= window.end) {
      const line = req.lines.find((l) => l.itemId === itemId);
      qty += Number(line?.quantity || 0);
    }
  }
  return qty;
}

export function resourceAvailability(state, itemId, date) {
  const item = state.resources.find((r) => r.id === itemId);
  if (!item) return null;
  const reserved = reservedQuantity(state, itemId, date);
  return {
    itemId,
    date,
    owned: item.quantity,
    reserved,
    available: item.quantity - reserved,
    checkedOut: state.requests
      .filter((req) => req.area === "resource" && req.status === "delivered" && req.lines.some((l) => l.itemId === itemId))
      .reduce((s, req) => s + (req.lines.find((l) => l.itemId === itemId)?.quantity || 0), 0),
  };
}

export function resourceConflicts(state, request) {
  if (!request || request.area !== "resource") return [];
  const window = requestWindow(state, request);
  const conflicts = [];
  for (const line of request.lines) {
    const item = state.resources.find((r) => r.id === line.itemId);
    if (!item) continue;
    let cursor = window.start;
    while (cursor <= window.end) {
      const reserved = reservedQuantity(state, line.itemId, cursor, request.id);
      if (reserved + Number(line.quantity) > item.quantity) {
        conflicts.push({
          itemId: line.itemId,
          name: item.name,
          date: cursor,
          requested: Number(line.quantity),
          reserved,
          owned: item.quantity,
        });
        break;
      }
      cursor = addDays(cursor, 1);
    }
  }
  return conflicts;
}

export function checkedOutResources(state) {
  return state.requests.filter((req) => req.area === "resource" && req.status === "delivered");
}

export function merchFlag(item) {
  if (Number(item.onHand) <= 0) return "out";
  if (Number(item.onHand) <= Number(item.reorderPoint)) return "low";
  return "ok";
}

export function lowStockMerch(state) {
  return state.merch.filter((item) => merchFlag(item) !== "ok");
}

export function requestTurnaround(request) {
  if (!request?.deliveredAt) return null;
  if (request.status !== "delivered" && request.status !== "returned") return null;
  return businessDaysBetween(request.submittedAt, request.deliveredAt);
}

export function isOnTime(request, target = DEFAULT_TURNAROUND_TARGET) {
  const days = requestTurnaround(request);
  return days != null && days <= target;
}

export function filterRequests(requests, filters = {}) {
  return requests.filter((req) => {
    if (filters.status && filters.status !== "all" && req.status !== filters.status) return false;
    if (filters.department && filters.department !== "all" && req.department !== filters.department) return false;
    if (filters.requester && filters.requester !== "all" && req.requester !== filters.requester) return false;
    if (filters.area && filters.area !== "all" && req.area !== filters.area) return false;
    return true;
  });
}

export function summaryTiles(state, filters = {}) {
  const queue = filterRequests(state.requests, filters);
  const demoDate = state.demoDate || DEMO_DATE;
  const delivered = queue.filter((req) => req.status === "delivered" || req.status === "returned");
  const turnarounds = delivered.map(requestTurnaround).filter((n) => n != null);
  const average = turnarounds.length
    ? Math.round((turnarounds.reduce((s, n) => s + n, 0) / turnarounds.length) * 10) / 10
    : null;
  const target = Number(state.turnaroundTarget) || DEFAULT_TURNAROUND_TARGET;
  const onTimeCount = delivered.filter((req) => isOnTime(req, target)).length;
  return {
    openRequests: queue.filter((req) => isOpenRequest(req.status)).length,
    awaitingApproval: queue.filter((req) => statusById(req.status)?.awaiting).length,
    upcomingEvents: state.events.filter((e) => e.date >= demoDate).length,
    lowStockItems: lowStockMerch(state).length,
    averageTurnaround: average,
    onTimeShare: delivered.length ? Math.round((onTimeCount / delivered.length) * 100) : null,
    turnaroundTarget: target,
    queueCount: queue.length,
  };
}

export function addRequest(state, input) {
  const next = cloneState(state);
  const lines = (input.lines || []).filter((l) => l.itemId && Number(l.quantity) > 0);
  if (!String(input.requester || "").trim() || !input.department || !input.neededBy || !lines.length) {
    return { ok: false, error: "Requester, department, needed-by date, and at least one item are required.", state };
  }
  const seq = next.nextRequest || 2026;
  const request = {
    id: "RQ-" + seq,
    requester: String(input.requester).trim(),
    department: input.department,
    area: input.area === "resource" ? "resource" : "merch",
    lines: lines.map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })),
    neededBy: input.neededBy,
    eventId: input.eventId || null,
    notes: String(input.notes || "").trim(),
    status: "submitted",
    declineReason: "",
    submittedAt: next.demoDate || DEMO_DATE,
    deliveredAt: null,
    returnedAt: null,
    history: [{ at: stamp(next, 9), status: "submitted", note: "Request submitted", by: String(input.requester).trim() }],
  };
  next.requests.unshift(request);
  next.nextRequest = seq + 1;
  return { ok: true, state: next, request };
}

export function approveRequest(state, requestId) {
  const req = state.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: "Request not found.", state };
  if (req.status !== "submitted") return { ok: false, error: "Only submitted requests can be approved.", state };
  if (req.area === "resource") {
    const conflicts = resourceConflicts(state, req);
    if (conflicts.length) {
      const c = conflicts[0];
      const free = Math.max(0, c.owned - c.reserved);
      const why = c.requested > c.owned
        ? "only " + c.owned + " " + c.name + " exist in total"
        : "only " + free + " of " + c.owned + " " + c.name + " are free on " + c.date;
      return { ok: false, error: "Can't approve: " + c.requested + " requested, but " + why + ".", conflicts, state };
    }
  }
  const next = cloneState(state);
  const row = next.requests.find((r) => r.id === requestId);
  row.status = "approved";
  row.history.push({ at: stamp(next), status: "approved", note: "Approved", by: "Demo operator" });
  return { ok: true, state: next };
}

export function declineRequest(state, requestId, reason) {
  const text = String(reason || "").trim();
  if (!text) return { ok: false, error: "A decline reason is required.", state };
  const next = cloneState(state);
  const row = next.requests.find((r) => r.id === requestId);
  if (!row) return { ok: false, error: "Request not found.", state };
  if (row.status !== "submitted" && row.status !== "approved") {
    return { ok: false, error: "This request can no longer be declined.", state };
  }
  row.status = "declined";
  row.declineReason = text;
  row.history.push({ at: stamp(next), status: "declined", note: text, by: "Demo operator" });
  return { ok: true, state: next };
}

export function deliverRequest(state, requestId) {
  const req = state.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: "Request not found.", state };
  if (req.status !== "approved") return { ok: false, error: "Approve the request before delivery.", state };
  const next = cloneState(state);
  const row = next.requests.find((r) => r.id === requestId);
  if (row.area === "merch") {
    for (const line of row.lines) {
      const item = next.merch.find((m) => m.id === line.itemId);
      if (!item) return { ok: false, error: "Merch item is missing.", state };
      if (item.onHand < line.quantity) return { ok: false, error: "Not enough " + item.name + " on hand.", state };
    }
    for (const line of row.lines) {
      next.merch.find((m) => m.id === line.itemId).onHand -= line.quantity;
    }
  }
  row.status = "delivered";
  row.deliveredAt = next.demoDate || DEMO_DATE;
  row.history.push({ at: stamp(next), status: "delivered", note: "Delivered", by: "Demo operator" });
  return { ok: true, state: next };
}

export function returnRequest(state, requestId) {
  const req = state.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: "Request not found.", state };
  if (req.area !== "resource") return { ok: false, error: "Only event resources are returned.", state };
  if (req.status !== "delivered") return { ok: false, error: "Deliver the resources before marking them returned.", state };
  const next = cloneState(state);
  const row = next.requests.find((r) => r.id === requestId);
  row.status = "returned";
  row.returnedAt = next.demoDate || DEMO_DATE;
  row.history.push({ at: stamp(next), status: "returned", note: "Resources returned", by: "Demo operator" });
  return { ok: true, state: next };
}

export function restockMerch(state, itemId, quantity) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty < 1) return { ok: false, error: "Restock quantity must be at least 1.", state };
  const next = cloneState(state);
  const item = next.merch.find((m) => m.id === itemId);
  if (!item) return { ok: false, error: "Item not found.", state };
  item.onHand += qty;
  return { ok: true, state: next };
}

export function setTurnaroundTarget(state, days) {
  const n = Number(days);
  if (!Number.isFinite(n) || n < 1 || n > 30) return { ok: false, error: "Target must be 1 to 30 business days.", state };
  const next = cloneState(state);
  next.turnaroundTarget = Math.round(n);
  return { ok: true, state: next };
}

export function calendarItems(state, filters = {}) {
  const type = filters.type && filters.type !== "all" ? filters.type : null;
  const items = [];
  for (const event of state.events) {
    if (type && event.type !== type) continue;
    items.push({ kind: "event", date: event.date, eventId: event.id, title: event.name, type: event.type });
    for (const rem of reminderDates(event.date, event.reminders)) {
      items.push({ kind: "reminder", date: rem.date, eventId: event.id, title: rem.label + " reminder · " + event.name, type: event.type });
    }
  }
  for (const post of state.posts) {
    const event = eventById(state, post.eventId);
    if (!event) continue;
    if (type && event.type !== type) continue;
    items.push({
      kind: "post",
      date: post.publishDate,
      eventId: event.id,
      postId: post.id,
      title: platformLabel(post.platform) + " · " + postKindLabel(post.kind),
      type: event.type,
    });
  }
  return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind.localeCompare(b.kind)));
}

export function updatePost(state, postId, patch) {
  const next = cloneState(state);
  const post = next.posts.find((p) => p.id === postId);
  if (!post) return { ok: false, error: "Draft not found.", state };
  if (patch.body != null) post.body = String(patch.body);
  if (patch.status) post.status = patch.status;
  if (patch.platform) post.platform = patch.platform;
  if (patch.publishDate) post.publishDate = patch.publishDate;
  return { ok: true, state: next };
}

export function requestAgeDays(request, demoDate = DEMO_DATE) {
  const end = request.deliveredAt || request.returnedAt || demoDate;
  return Math.max(0, calendarDaysBetween(request.submittedAt, end));
}

export { reminderById };

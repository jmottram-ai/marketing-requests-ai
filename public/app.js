import {
  CONSENT_WORDING,
  DEPARTMENTS,
  EVENT_TYPES,
  REMINDER_OPTIONS,
  POST_STATUSES,
  REQUEST_STATUSES,
  SOURCE_TAGS,
  VIEWS,
  eventTypeById,
  STORAGE_KEY,
} from "./config.js";
import { monthMatrix } from "./dates.js";
import { platformLabel, postKindLabel } from "./drafts.js";
import {
  addRequest,
  approveRequest,
  attendanceCounts,
  calendarItems,
  checkedOutResources,
  createEvent,
  declineRequest,
  deliverRequest,
  eventById,
  eventRegistrations,
  filterRequests,
  lowStockMerch,
  markAttended,
  merchFlag,
  reminderOutbox,
  reminderPlan,
  requestTurnaround,
  resetDemoState,
  resourceAvailability,
  resourceConflicts,
  restockMerch,
  returnRequest,
  rosterCsv,
  seatsTaken,
  setRegistrationOpen,
  setTurnaroundTarget,
  signupsBySource,
  summaryTiles,
  updatePost,
} from "./engine.js";
import { qrSvg, registrationUrl } from "./qr.js";
import { clearState, loadState, mergeState, saveState, snapshotState } from "./store.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ui = {
  view: "events",
  eventId: null,
  filters: { status: "all", department: "all", requester: "all", area: "all" },
  calType: "all",
  calMonth: "2026-12",
  invTab: "merch",
  availDate: null,
  message: "",
};

let state = loadState();
let savedState = snapshotState(state);
if (!ui.eventId) ui.eventId = state.events.find((e) => e.date >= state.demoDate)?.id || state.events[0]?.id;
if (!ui.availDate) ui.availDate = state.demoDate;

function syncState() {
  const latest = loadState();
  if (JSON.stringify(latest) === JSON.stringify(savedState)) return false;
  state = mergeState(savedState, state, latest);
  savedState = snapshotState(latest);
  return true;
}

function persist() {
  state = saveState(state, savedState);
  savedState = snapshotState(state);
}

function origin() {
  return location.origin;
}

function setMessage(text) {
  ui.message = text || "";
}

function renderKpis() {
  const tiles = summaryTiles(state, ui.filters);
  $("kpi-strip").innerHTML = [
    kpi("Open requests", tiles.openRequests, "Submitted or approved, still in motion", ""),
    kpi("Awaiting approval", tiles.awaitingApproval, "Need a yes or a decline reason", "k-risk"),
    kpi("Upcoming events", tiles.upcomingEvents, "On or after the demo date", "k-turns"),
    kpi("Low-stock items", tiles.lowStockItems, "Merch at or below the reorder point", "k-obs"),
  ].join("");
  $("turnaround-note").textContent = tiles.averageTurnaround == null
    ? "No delivered requests in this filter yet."
    : "Average turnaround " + tiles.averageTurnaround + " business days · " + tiles.onTimeShare + "% delivered within " + tiles.turnaroundTarget + " days.";
}

function kpi(label, value, sub, extra) {
  return '<article class="kpi ' + extra + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div><div class="sub2">' + esc(sub) + "</div></article>";
}

function renderViews() {
  $("view-seg").innerHTML = VIEWS.map((v) =>
    '<button type="button" role="tab" data-view="' + v.id + '" class="' + (ui.view === v.id ? "active" : "") + '" aria-selected="' + (ui.view === v.id) + '">' + esc(v.label) + "</button>"
  ).join("");
  for (const v of VIEWS) $("view-" + v.id).hidden = ui.view !== v.id;
}

function eventOptions(selected) {
  return '<option value="">No linked event</option>' + state.events.map((e) =>
    '<option value="' + e.id + '"' + (e.id === selected ? " selected" : "") + ">" + esc(e.name) + "</option>"
  ).join("");
}

function renderEvents() {
  const event = eventById(state, ui.eventId) || state.events[0];
  ui.eventId = event?.id;
  const list = state.events.slice().sort((a, b) => a.date.localeCompare(b.date)).map((e) => {
    const taken = seatsTaken(state, e.id);
    return '<button type="button" class="event-pick' + (e.id === ui.eventId ? " selected" : "") + '" data-event="' + e.id + '"><strong>' + esc(e.name) + "</strong><span>" + esc(e.date) + " · " + taken + "/" + e.seatLimit + (e.registrationOpen ? "" : " · closed") + "</span></button>";
  }).join("");

  const reminderBoxes = REMINDER_OPTIONS.map((opt) =>
    '<label class="check"><input type="checkbox" name="reminder" value="' + opt.id + '" /> ' + esc(opt.label) + "</label>"
  ).join("");

  let detail = "";
  if (event) {
    const taken = seatsTaken(state, event.id);
    const att = attendanceCounts(state, event.id);
    const qrLink = registrationUrl(event.id, "qr", origin());
    const sources = signupsBySource(state, event.id);
    const plan = reminderPlan(state, event.id);
    const roster = eventRegistrations(state, event.id);
    detail =
      '<div class="card">' +
      "<h2>" + esc(event.name) + "</h2>" +
      '<p class="hint">' + esc(eventTypeById(event.type)?.label || event.type) + " · " + esc(event.date) + " · " + esc(event.time) + " · " + esc(event.location) + "</p>" +
      "<p>" + esc(event.description) + "</p>" +
      '<p><strong>Seats taken:</strong> ' + taken + " of " + event.seatLimit + " · Registration " + (event.registrationOpen ? "open" : "closed") + "</p>" +
      '<p><strong>Attended:</strong> ' + att.attended + " of " + att.registered + " registered</p>" +
      '<div class="row-actions">' +
      '<button type="button" class="ghost" id="btn-toggle-reg">' + (event.registrationOpen ? "Close registration" : "Reopen registration") + "</button>" +
      '<button type="button" class="ghost" id="btn-csv">Export roster CSV</button>' +
      "</div>" +
      '<div class="qr-box"><div id="qr-svg">' + qrSvg(qrLink) + "</div>" +
      '<label for="qr-link">Registration link for flyers<input id="qr-link" type="text" readonly value="' + esc(qrLink) + '" /></label>' +
      '<div class="row-actions"><button type="button" class="ghost" id="btn-copy-link">Copy link</button><button type="button" class="ghost" id="btn-qr-png">Download QR PNG</button></div>' +
      '<p class="hint">The QR opens the public registration page with the flyer source tag. Print it; nothing is posted anywhere.</p></div>' +
      "<h3>Sign-ups by source</h3><ul class=\"plain\">" +
      SOURCE_TAGS.map((s) => "<li>" + esc(s.label) + ": " + sources.counts[s.id] + "</li>").join("") +
      "<li>Total: " + sources.total + "</li></ul>" +
      "<h3>Reminder timeline</h3>" +
      '<p class="notice">Reminders are simulated only. Nothing is ever emailed or texted.</p>' +
      (plan.length ? "<ul class=\"plain\">" + plan.map((p) => "<li>" + esc(p.date) + " · " + esc(p.label) + " · email " + p.emailCount + " · SMS " + p.smsCount + "</li>").join("") + "</ul>" : "<p class=\"hint\">No reminders selected for this event.</p>") +
      "<h3>Simulated outbox</h3>" +
      '<p class="hint">' + reminderOutbox(state, event.id).length + " messages would be queued. None are sent.</p>" +
      "<h3>Roster</h3>" +
      '<div class="table-scroll short"><table><thead><tr><th class="l">Name</th><th class="l">Email</th><th class="l">Consent</th><th class="l">Source</th><th class="l">Check-in</th></tr></thead><tbody>' +
      roster.map((r) => "<tr><td class=\"l\">" + esc(r.name) + "</td><td class=\"l\">" + esc(r.email) + "</td><td class=\"l\">Email: " + (r.emailConsent.checked ? "yes" : "no") + " · SMS: " + (r.smsConsent.checked ? "yes" : "no") + "</td><td class=\"l\">" + esc(r.source) + "</td><td class=\"l\"><button type=\"button\" class=\"ghost small\" data-attend=\"" + r.id + "\">" + (r.attended ? "Attended" : "Mark attended") + "</button></td></tr>").join("") +
      "</tbody></table></div></div>";
  }

  $("view-events").innerHTML =
    (ui.message ? '<div class="notice" role="status">' + esc(ui.message) + "</div>" : "") +
    '<div class="split">' +
    '<div class="card"><div class="card-head"><h2>Events</h2></div><div class="event-list">' + list + "</div></div>" +
    '<div class="card"><h2>Create an event</h2>' +
    '<form id="event-form" class="stack-form">' +
    '<label for="ev-name">Event name<input id="ev-name" required /></label>' +
    '<label for="ev-type">Type<select id="ev-type">' + EVENT_TYPES.map((t) => '<option value="' + t.id + '">' + esc(t.label) + "</option>").join("") + "</select></label>" +
    '<label for="ev-date">Date<input id="ev-date" type="date" required /></label>' +
    '<label for="ev-time">Time<input id="ev-time" type="time" required value="10:00" /></label>' +
    '<label for="ev-location">Location<input id="ev-location" required placeholder="Fictional venue" /></label>' +
    '<label for="ev-desc">Description<textarea id="ev-desc" rows="3" required></textarea></label>' +
    '<label for="ev-seats">Seat limit<input id="ev-seats" type="number" min="1" value="30" required /></label>' +
    '<label class="check" for="ev-open"><input id="ev-open" type="checkbox" checked /> Registration open</label>' +
    "<fieldset><legend>Reminder schedule</legend>" +
    '<label class="check" for="ev-all"><input id="ev-all" type="checkbox" /> Select all</label>' +
    reminderBoxes +
    "</fieldset>" +
    '<button type="submit" class="primary">Create event</button>' +
    "</form></div></div>" + detail;
}

function itemName(area, id) {
  const list = area === "resource" ? state.resources : state.merch;
  return list.find((i) => i.id === id)?.name || id;
}

function renderInventory() {
  const requesters = [...new Set(state.requests.map((r) => r.requester))].sort();
  const queue = filterRequests(state.requests, ui.filters);
  const merchRows = state.merch.map((item) => {
    const flag = merchFlag(item);
    const flagText = flag === "out" ? "Out of stock" : flag === "low" ? "Low stock" : "In stock";
    return "<tr><td class=\"l\">" + esc(item.name) + "</td><td>" + item.onHand + "</td><td>" + item.reorderPoint + "</td><td class=\"l\">" + esc(item.location) + "</td><td>$" + item.unitCost.toFixed(2) + "</td><td class=\"l\"><span class=\"flag flag-" + flag + "\">" + flagText + "</span></td><td class=\"l\"><button type=\"button\" class=\"ghost small\" data-restock=\"" + item.id + "\">Restock</button></td></tr>";
  }).join("");
  const resourceRows = state.resources.map((item) => {
    const avail = resourceAvailability(state, item.id, ui.availDate);
    return "<tr><td class=\"l\">" + esc(item.name) + "</td><td>" + item.quantity + "</td><td>" + avail.reserved + "</td><td>" + avail.available + "</td><td>" + avail.checkedOut + "</td><td class=\"l\">" + esc(item.location) + "</td></tr>";
  }).join("");
  const checked = checkedOutResources(state).map((req) =>
    "<li>" + esc(req.id) + " · " + req.lines.map((l) => l.quantity + " " + itemName("resource", l.itemId)).join(", ") +
    ' <button type="button" class="ghost small" data-return="' + req.id + '">Mark returned</button></li>'
  ).join("") || "<li>None checked out.</li>";

  const merchOpts = state.merch.map((i) => '<option value="' + i.id + '">' + esc(i.name) + "</option>").join("");
  const resOpts = state.resources.map((i) => '<option value="' + i.id + '">' + esc(i.name) + "</option>").join("");

  $("view-inventory").innerHTML =
    (ui.message ? '<div class="notice" role="status">' + esc(ui.message) + "</div>" : "") +
    '<div class="card"><div class="card-head"><h2>Request queue</h2>' +
    '<div class="table-filters">' +
    '<label class="sr-only" for="flt-status">Filter by status</label><select id="flt-status"><option value="all">All statuses</option>' + REQUEST_STATUSES.map((s) => '<option value="' + s.id + '"' + (ui.filters.status === s.id ? " selected" : "") + ">" + esc(s.label) + "</option>").join("") + "</select>" +
    '<label class="sr-only" for="flt-dept">Filter by department</label><select id="flt-dept"><option value="all">All departments</option>' + DEPARTMENTS.map((d) => '<option' + (ui.filters.department === d ? " selected" : "") + ">" + esc(d) + "</option>").join("") + "</select>" +
    '<label class="sr-only" for="flt-req">Filter by requester</label><select id="flt-req"><option value="all">All requesters</option>' + requesters.map((d) => '<option' + (ui.filters.requester === d ? " selected" : "") + ">" + esc(d) + "</option>").join("") + "</select>" +
    '<label class="sr-only" for="flt-area">Filter by area</label><select id="flt-area"><option value="all">Both areas</option><option value="merch"' + (ui.filters.area === "merch" ? " selected" : "") + ">Merch</option><option value=\"resource\"" + (ui.filters.area === "resource" ? " selected" : "") + ">Event resources</option></select>" +
    "</div></div>" +
    '<div class="table-scroll"><table class="queue-table"><colgroup><col><col><col><col><col><col><col></colgroup><thead><tr><th class="l">Requester</th><th class="l">Dept</th><th class="l">Items</th><th class="l">Needed</th><th class="l">Status</th><th>Turnaround</th><th class="l">Actions</th></tr></thead><tbody>' +
    queue.map((req) => {
      const conflicts = req.area === "resource" && req.status === "submitted" ? resourceConflicts(state, req) : [];
      const turn = requestTurnaround(req);
      return "<tr><td class=\"l\">" + esc(req.requester) + "</td><td class=\"l\">" + esc(req.department) + "</td><td class=\"l\">" + req.lines.map((l) => l.quantity + " " + esc(itemName(req.area, l.itemId))).join(", ") + (conflicts.length ? ' <span class="flag flag-out">Conflict</span>' : "") + "</td><td class=\"l\">" + esc(req.neededBy) + "</td><td class=\"l\">" + esc(req.status) + (req.declineReason ? " · " + esc(req.declineReason) : "") + "</td><td>" + (turn == null ? "—" : turn + "d") + "</td><td class=\"l\">" +
        (req.status === "submitted" ? '<button type="button" class="ghost small" data-approve="' + req.id + '">Approve</button> <button type="button" class="ghost small" data-decline="' + req.id + '">Decline</button>' : "") +
        (req.status === "approved" ? '<button type="button" class="ghost small" data-deliver="' + req.id + '">Deliver</button>' : "") +
        (req.status === "delivered" && req.area === "resource" ? '<button type="button" class="ghost small" data-return="' + req.id + '">Return</button>' : "") +
        "</td></tr>";
    }).join("") +
    "</tbody></table></div></div>" +
    '<div class="card"><h2>New request</h2><form id="req-form" class="stack-form">' +
    '<label for="rq-name">Requester<input id="rq-name" required /></label>' +
    '<label for="rq-dept">Department<select id="rq-dept">' + DEPARTMENTS.map((d) => "<option>" + esc(d) + "</option>").join("") + "</select></label>" +
    '<label for="rq-area">Area<select id="rq-area"><option value="merch">Merch and promo</option><option value="resource">Event resources</option></select></label>' +
    '<label for="rq-item">Item<select id="rq-item">' + merchOpts + "</select></label>" +
    '<label for="rq-qty">Quantity<input id="rq-qty" type="number" min="1" value="1" required /></label>' +
    '<label for="rq-needed">Needed by<input id="rq-needed" type="date" required /></label>' +
    '<label for="rq-event">Linked event<select id="rq-event">' + eventOptions("") + "</select></label>" +
    '<label for="rq-notes">Notes<textarea id="rq-notes" rows="2"></textarea></label>' +
    '<button type="submit" class="primary">Submit request</button></form></div>' +
    '<div class="card"><div class="card-head"><h2>Merch and promo products</h2><p class="hint">Given away. Stock goes down when a request is delivered.</p></div>' +
    '<div class="table-scroll short"><table><thead><tr><th class="l">Item</th><th>On hand</th><th>Reorder</th><th class="l">Location</th><th>Unit cost</th><th class="l">Flag</th><th class="l">Action</th></tr></thead><tbody>' + merchRows + "</tbody></table></div></div>" +
    '<div class="card"><div class="card-head"><h2>Event resources</h2><p class="hint">Lent and returned. Availability is shown for the date you pick.</p></div>' +
    '<label for="avail-date">Availability date<input id="avail-date" type="date" value="' + esc(ui.availDate) + '" /></label>' +
    '<div class="table-scroll short"><table><thead><tr><th class="l">Item</th><th>Owned</th><th>Reserved</th><th>Available</th><th>Checked out</th><th class="l">Location</th></tr></thead><tbody>' + resourceRows + "</tbody></table></div>" +
    "<h3>Checked-out items</h3><ul class=\"plain\">" + checked + "</ul></div>";

  const areaSel = $("rq-area");
  const itemSel = $("rq-item");
  if (areaSel && itemSel) {
    areaSel.addEventListener("change", () => {
      itemSel.innerHTML = areaSel.value === "resource" ? resOpts : merchOpts;
    });
  }
}

function renderCalendar() {
  const [year, month] = ui.calMonth.split("-").map(Number);
  const cells = monthMatrix(year, month - 1);
  const items = calendarItems(state, { type: ui.calType });
  const byDate = {};
  for (const item of items) (byDate[item.date] ||= []).push(item);
  const monthLabel = new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  $("view-calendar").innerHTML =
    '<div class="card"><div class="card-head"><h2>Marketing calendar</h2>' +
    '<div class="table-filters">' +
    '<button type="button" class="ghost" id="cal-prev">Previous month</button>' +
    "<strong>" + esc(monthLabel) + "</strong>" +
    '<button type="button" class="ghost" id="cal-next">Next month</button>' +
    '<label class="sr-only" for="cal-type">Filter by type</label><select id="cal-type"><option value="all">All types</option>' + EVENT_TYPES.map((t) => '<option value="' + t.id + '"' + (ui.calType === t.id ? " selected" : "") + ">" + esc(t.label) + "</option>").join("") + "</select>" +
    "</div></div>" +
    '<div class="cal-month" role="grid" aria-label="Month view">' +
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => '<div class="cal-dow">' + d + "</div>").join("") +
    cells.map((date) => {
      if (!date) return '<div class="cal-cell empty"></div>';
      const dayItems = byDate[date] || [];
      return '<div class="cal-cell' + (date === state.demoDate ? " today" : "") + '"><div class="cal-day">' + Number(date.slice(8)) + "</div>" +
        dayItems.map((item) => '<button type="button" class="cal-item cal-' + item.kind + '" data-open-event="' + item.eventId + '">' + esc(item.title) + "</button>").join("") +
        "</div>";
    }).join("") +
    "</div>" +
    '<div class="cal-list"><h3>List view</h3>' +
    items.filter((i) => i.date.startsWith(ui.calMonth)).map((item) =>
      '<button type="button" class="cal-item cal-' + item.kind + '" data-open-event="' + item.eventId + '">' + esc(item.date) + " · " + esc(item.title) + "</button>"
    ).join("") +
    "</div></div>";
}

function renderSocial() {
  $("view-social").innerHTML =
    '<div class="card"><div class="card-head"><div><h2>Social media drafts</h2><p class="hint">Labels only. Nothing connects to or posts on any real account. Published means simulated.</p></div>' +
    '<div class="seg" id="draft-mode-seg" role="group" aria-label="Draft mode"><button type="button" data-mode="demo" class="active">$0 Demo Mode</button><button type="button" data-mode="live">Live AI (BYOK)</button></div></div>' +
    '<div class="byok-row hidden" id="draft-byok">' +
    '<label for="byok-provider">Provider<select id="byok-provider"><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="xai">xAI</option></select></label>' +
    '<label class="grow" for="byok-key">API key <span class="opt">(used once, never stored)</span><input id="byok-key" type="password" autocomplete="off" /></label>' +
    "</div>" +
    state.events.slice().sort((a, b) => a.date.localeCompare(b.date)).map((event) => {
      const posts = state.posts.filter((p) => p.eventId === event.id);
      return '<article class="post-event"><h3>' + esc(event.name) + '</h3><button type="button" class="ghost small" data-rewrite="' + event.id + '">Rewrite drafts</button>' +
        posts.map((post) =>
          '<div class="post-card"><label for="post-' + post.id + '">' + esc(platformLabel(post.platform)) + " · " + esc(postKindLabel(post.kind)) + " · " + esc(post.publishDate) +
          '<textarea id="post-' + post.id + '" data-post="' + post.id + '" rows="3">' + esc(post.body) + "</textarea></label>" +
          '<div class="qr-mini">' + qrSvg(post.link, 96) + "</div>" +
          '<p class="hint">Status: ' + esc(POST_STATUSES.find((s) => s.id === post.status)?.label || post.status) + "</p>" +
          '<div class="row-actions"><button type="button" class="ghost small" data-save-post="' + post.id + '">Save edit</button>' +
          '<button type="button" class="ghost small" data-approve-post="' + post.id + '">Approved</button>' +
          '<button type="button" class="ghost small" data-publish-post="' + post.id + '">Published (simulated)</button></div></div>'
        ).join("") + "</article>";
    }).join("") + "</div>";
}

function renderAll() {
  syncState();
  renderKpis();
  renderViews();
  renderEvents();
  renderInventory();
  renderCalendar();
  renderSocial();
}

function downloadPng(text, filename) {
  const svg = qrSvg(text, 512);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(img, 0, 0, 512, 512);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename;
    a.click();
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function fieldSelector(el) {
  if (!el || el.nodeType !== 1) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  const form = el.closest("form[id]");
  if (form && el.getAttribute("name")) {
    return "#" + CSS.escape(form.id) + ' [name="' + CSS.escape(el.getAttribute("name")) + '"]' +
      (el.hasAttribute("value") ? '[value="' + CSS.escape(el.getAttribute("value")) + '"]' : "");
  }
  return null;
}

function renderExternalChanges() {
  const fields = [];
  for (const el of document.querySelectorAll("#event-form input, #event-form select, #event-form textarea, #req-form input, #req-form select, #req-form textarea")) {
    const selector = fieldSelector(el);
    if (selector) fields.push({ selector, value: el.value, checked: el.checked, checkbox: el.type === "checkbox" });
  }
  for (const el of document.querySelectorAll("[data-post]")) {
    const post = state.posts.find((item) => item.id === el.dataset.post);
    if (post && el.value !== post.body) fields.push({ selector: fieldSelector(el), value: el.value });
  }

  const active = document.activeElement;
  const focusSelector = fieldSelector(active);
  let selection = null;
  if (active && typeof active.selectionStart === "number") {
    try { selection = [active.selectionStart, active.selectionEnd, active.selectionDirection]; } catch { /* Not a text field. */ }
  }
  const social = document.querySelector("#draft-mode-seg");
  const mode = social?.querySelector("button.active")?.dataset.mode;
  const provider = $("byok-provider")?.value;
  const apiKey = $("byok-key")?.value || "";
  const target = $("ctrl-target");
  const editingTarget = active === target;

  if (!syncState()) return;
  renderAll();

  for (const field of fields) {
    if (!field.selector) continue;
    const el = document.querySelector(field.selector);
    if (!el) continue;
    if (field.checkbox) el.checked = field.checked;
    else el.value = field.value;
    if (el.id === "rq-area") el.dispatchEvent(new Event("change"));
  }
  if (mode) {
    document.querySelectorAll("#draft-mode-seg button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    $("draft-byok")?.classList.toggle("hidden", mode !== "live");
  }
  if ($("byok-provider") && provider != null) $("byok-provider").value = provider;
  if ($("byok-key")) $("byok-key").value = apiKey;
  if (target && !editingTarget) target.value = String(state.turnaroundTarget || 5);

  if (focusSelector) {
    const el = document.querySelector(focusSelector);
    if (el && el !== document.activeElement) el.focus({ preventScroll: true });
    if (el && selection) {
      try { el.setSelectionRange(...selection); } catch { /* Not a text field. */ }
    }
  }
}

window.addEventListener("storage", (e) => {
  if (e.key !== null && e.key !== STORAGE_KEY) return;
  try {
    if (e.storageArea && e.storageArea !== localStorage) return;
  } catch {
    return;
  }
  renderExternalChanges();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) renderExternalChanges();
});

document.addEventListener("click", (e) => {
  syncState();
  const viewBtn = e.target.closest("#view-seg button[data-view]");
  if (viewBtn) { ui.view = viewBtn.dataset.view; renderAll(); return; }
  const pick = e.target.closest("[data-event]");
  if (pick) { ui.eventId = pick.dataset.event; ui.view = "events"; renderAll(); return; }
  const open = e.target.closest("[data-open-event]");
  if (open) { ui.eventId = open.dataset.openEvent; ui.view = "events"; renderAll(); return; }
  if (e.target.id === "btn-reset") {
    state = clearState();
    savedState = snapshotState(state);
    ui.eventId = state.events[0].id;
    setMessage("Demo data restored.");
    renderAll();
    return;
  }
  if (e.target.id === "btn-toggle-reg") {
    const event = eventById(state, ui.eventId);
    if (!event) { renderAll(); return; }
    const result = setRegistrationOpen(state, event.id, !event.registrationOpen);
    if (result.ok) { state = result.state; persist(); renderAll(); }
    return;
  }
  if (e.target.id === "btn-csv") {
    const blob = new Blob([rosterCsv(state, ui.eventId)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = ui.eventId + "-roster.csv";
    a.click();
    return;
  }
  if (e.target.id === "btn-copy-link") {
    const link = $("qr-link")?.value || "";
    navigator.clipboard?.writeText(link);
    setMessage("Registration link copied.");
    renderAll();
    return;
  }
  if (e.target.id === "btn-qr-png") {
    downloadPng(registrationUrl(ui.eventId, "qr", origin()), ui.eventId + "-qr.png");
    return;
  }
  const attend = e.target.closest("[data-attend]");
  if (attend) {
    const row = state.registrations.find((r) => r.id === attend.dataset.attend);
    if (!row) { renderAll(); return; }
    const result = markAttended(state, attend.dataset.attend, !row.attended);
    if (result.ok) { state = result.state; persist(); renderAll(); }
    return;
  }
  const approve = e.target.closest("[data-approve]");
  if (approve) {
    const result = approveRequest(state, approve.dataset.approve);
    setMessage(result.ok ? "Request approved." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
    return;
  }
  const decline = e.target.closest("[data-decline]");
  if (decline) {
    const reason = prompt("Reason for declining this request?");
    if (reason == null) return;
    syncState();
    const result = declineRequest(state, decline.dataset.decline, reason);
    setMessage(result.ok ? "Request declined." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
    return;
  }
  const deliver = e.target.closest("[data-deliver]");
  if (deliver) {
    const result = deliverRequest(state, deliver.dataset.deliver);
    setMessage(result.ok ? "Request delivered." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
    return;
  }
  const ret = e.target.closest("[data-return]");
  if (ret) {
    const result = returnRequest(state, ret.dataset.return);
    setMessage(result.ok ? "Resources marked returned." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
    return;
  }
  const restock = e.target.closest("[data-restock]");
  if (restock) {
    const qty = Number(prompt("Simulated purchase quantity?", "24"));
    syncState();
    const result = restockMerch(state, restock.dataset.restock, qty);
    setMessage(result.ok ? "Simulated restock recorded." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
    return;
  }
  if (e.target.id === "cal-prev" || e.target.id === "cal-next") {
    const [y, m] = ui.calMonth.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + (e.target.id === "cal-next" ? 1 : -1), 1));
    ui.calMonth = d.toISOString().slice(0, 7);
    renderAll();
    return;
  }
  const savePost = e.target.closest("[data-save-post]");
  if (savePost) {
    const body = document.querySelector('[data-post="' + savePost.dataset.savePost + '"]')?.value;
    const result = updatePost(state, savePost.dataset.savePost, { body });
    if (result.ok) { state = result.state; persist(); renderAll(); }
    return;
  }
  const apprPost = e.target.closest("[data-approve-post]");
  if (apprPost) {
    const result = updatePost(state, apprPost.dataset.approvePost, { status: "approved" });
    if (result.ok) { state = result.state; persist(); renderAll(); }
    return;
  }
  const pubPost = e.target.closest("[data-publish-post]");
  if (pubPost) {
    const result = updatePost(state, pubPost.dataset.publishPost, { status: "published" });
    if (result.ok) { state = result.state; persist(); setMessage("Marked published in the demo only. Nothing was posted."); renderAll(); }
    return;
  }
  const rewrite = e.target.closest("[data-rewrite]");
  if (rewrite) {
    rewriteDrafts(rewrite.dataset.rewrite);
  }
  const modeBtn = e.target.closest("#draft-mode-seg button[data-mode]");
  if (modeBtn) {
    $("draft-mode-seg").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === modeBtn));
    $("draft-byok").classList.toggle("hidden", modeBtn.dataset.mode !== "live");
  }
});

document.addEventListener("change", (e) => {
  syncState();
  if (e.target.id === "flt-status") { ui.filters.status = e.target.value; renderAll(); }
  if (e.target.id === "flt-dept") { ui.filters.department = e.target.value; renderAll(); }
  if (e.target.id === "flt-req") { ui.filters.requester = e.target.value; renderAll(); }
  if (e.target.id === "flt-area") { ui.filters.area = e.target.value; renderAll(); }
  if (e.target.id === "cal-type") { ui.calType = e.target.value; renderAll(); }
  if (e.target.id === "avail-date") { ui.availDate = e.target.value; renderAll(); }
  if (e.target.id === "ctrl-target") {
    const result = setTurnaroundTarget(state, e.target.value);
    if (result.ok) { state = result.state; persist(); renderAll(); }
  }
  if (e.target.id === "ev-all") {
    document.querySelectorAll('#event-form input[name="reminder"]').forEach((box) => { box.checked = e.target.checked; });
  }
  if (e.target.name === "reminder") {
    const boxes = [...document.querySelectorAll('#event-form input[name="reminder"]')];
    const all = $("ev-all");
    if (all) all.checked = boxes.length > 0 && boxes.every((box) => box.checked);
  }
});

document.addEventListener("submit", (e) => {
  syncState();
  if (e.target.id === "event-form") {
    e.preventDefault();
    const reminders = [...document.querySelectorAll('#event-form input[name="reminder"]:checked')].map((b) => b.value);
    const result = createEvent(state, {
      name: $("ev-name").value,
      type: $("ev-type").value,
      date: $("ev-date").value,
      time: $("ev-time").value,
      location: $("ev-location").value,
      description: $("ev-desc").value,
      seatLimit: $("ev-seats").value,
      registrationOpen: $("ev-open").checked,
      reminders,
      selectAll: $("ev-all").checked,
    });
    setMessage(result.ok ? "Event created with three draft posts." : result.error);
    if (result.ok) { state = result.state; ui.eventId = result.event.id; persist(); }
    renderAll();
  }
  if (e.target.id === "req-form") {
    e.preventDefault();
    const result = addRequest(state, {
      requester: $("rq-name").value,
      department: $("rq-dept").value,
      area: $("rq-area").value,
      lines: [{ itemId: $("rq-item").value, quantity: $("rq-qty").value }],
      neededBy: $("rq-needed").value,
      eventId: $("rq-event").value || null,
      notes: $("rq-notes").value,
    });
    setMessage(result.ok ? "Request submitted." : result.error);
    if (result.ok) { state = result.state; persist(); }
    renderAll();
  }
});

async function rewriteDrafts(eventId) {
  syncState();
  const event = eventById(state, eventId);
  const posts = state.posts.filter((p) => p.eventId === eventId);
  const live = $("draft-mode-seg")?.querySelector("button.active")?.dataset.mode === "live";
  const payload = { event, posts, mode: live ? "live" : "demo" };
  if (live) {
    payload.provider = $("byok-provider").value;
    payload.apiKey = $("byok-key").value.trim();
  }
  try {
    const res = await fetch("/api/drafts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (!res.ok) { setMessage(data.error?.message || "Could not rewrite drafts."); renderAll(); return; }
    syncState();
    for (const post of data.posts || []) {
      const result = updatePost(state, post.id, { body: post.body });
      if (result.ok) state = result.state;
    }
    persist();
    setMessage(live ? "Live AI rewrote the drafts. The key was not stored." : "Demo Mode restored the template drafts.");
    renderAll();
  } catch {
    setMessage("Draft rewrite needs the local Worker. Demo Mode templates are already on the calendar.");
    renderAll();
  }
}

$("ctrl-target").value = String(state.turnaroundTarget || 5);
renderAll();

(() => {
  const header = document.querySelector("header");
  if (header) {
    const sync = () => document.documentElement.style.setProperty("--site-header-h", header.offsetHeight + "px");
    sync();
    if ("ResizeObserver" in window) new ResizeObserver(sync).observe(header);
    else window.addEventListener("resize", sync);
  }
  const img = document.querySelector("img.site-emblem");
  if (!img) return;
  const fallback = () => {
    const link = img.closest("a.site-emblem-link");
    if (!link || link.classList.contains("site-emblem-fallback")) return;
    const text = document.createElement("span");
    text.className = "site-emblem-fallback-text";
    text.textContent = img.getAttribute("alt") || "";
    img.replaceWith(text);
    link.classList.add("site-emblem-fallback");
  };
  img.addEventListener("error", fallback);
  if (img.complete && img.naturalWidth === 0) fallback();
})();

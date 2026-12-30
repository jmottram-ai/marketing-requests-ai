import { CONSENT_WORDING, DEMO_DATE, STORAGE_KEY } from "./config.js";
import { eventById, registerForEvent, registrationGate, seatsTaken } from "./engine.js";
import { parseRegisterRoute } from "./qr.js";
import { loadState, saveState, snapshotState } from "./store.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const card = document.getElementById("register-card");
let confirmed = false;

function route() {
  return parseRegisterRoute(location.pathname, location.search) || { eventId: "", source: "direct" };
}

function headerFor(state, event) {
  const taken = seatsTaken(state, event.id);
  return "<h2>" + esc(event.name) + "</h2>" +
    "<p class=\"hint\">" + esc(event.date) + " · " + esc(event.time) + " · " + esc(event.location) + "</p>" +
    "<p>" + esc(event.description) + "</p>" +
    "<p class=\"hint\" id=\"reg-seats\">Seats taken: " + taken + " of " + event.seatLimit + "</p>";
}

function renderConfirmation() {
  const saved = loadState();
  const event = eventById(saved, route().eventId);
  if (!event) {
    confirmed = false;
    render();
    return;
  }
  card.innerHTML = headerFor(saved, event) + "<div class=\"ok-box\" role=\"status\">You are registered. Reminders, if you asked for them, are simulated in this demo and are never sent.</div>";
}

function render() {
  const state = loadState();
  const { eventId, source } = route();
  const event = eventById(state, eventId);
  if (!event) {
    card.innerHTML = "<h2>Event not found</h2><p class=\"hint\">This registration link does not match a planned event.</p>";
    return;
  }
  const gate = registrationGate(state, eventId);
  const head = headerFor(state, event);
  if (!gate.ok) {
    card.innerHTML = head + "<div class=\"error-box\" role=\"status\">" + esc(gate.message) + "</div>";
    return;
  }
  card.innerHTML = head +
    "<form id=\"reg-form\" class=\"reg-form\">" +
    "<label for=\"reg-name\">Name<input id=\"reg-name\" name=\"name\" type=\"text\" required autocomplete=\"name\" /></label>" +
    "<label for=\"reg-email\">Email<input id=\"reg-email\" name=\"email\" type=\"email\" required autocomplete=\"email\" /></label>" +
    "<label for=\"reg-mobile\">Mobile number<input id=\"reg-mobile\" name=\"mobile\" type=\"tel\" required autocomplete=\"tel\" /></label>" +
    "<label for=\"reg-company\">Company <span class=\"opt\">(optional)</span><input id=\"reg-company\" name=\"company\" type=\"text\" autocomplete=\"organization\" /></label>" +
    "<label class=\"check\" for=\"reg-email-consent\"><input id=\"reg-email-consent\" name=\"emailConsent\" type=\"checkbox\" /> " + esc(CONSENT_WORDING.email) + "</label>" +
    "<label class=\"check\" for=\"reg-sms-consent\"><input id=\"reg-sms-consent\" name=\"smsConsent\" type=\"checkbox\" /> " + esc(CONSENT_WORDING.sms) + "</label>" +
    "<p class=\"hint\">You can register with neither box checked. That simply means no reminders. Demo date " + esc(DEMO_DATE) + ". Nothing is emailed or texted.</p>" +
    "<button type=\"submit\" class=\"primary\">Register</button>" +
    "<p class=\"hint\" id=\"reg-status\" role=\"status\"></p>" +
    "</form>";
  document.getElementById("reg-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const before = loadState();
    const base = snapshotState(before);
    const result = registerForEvent(before, eventId, {
      name: form.name.value,
      email: form.email.value,
      mobile: form.mobile.value,
      company: form.company.value,
      emailConsent: form.emailConsent.checked,
      smsConsent: form.smsConsent.checked,
    }, source);
    const status = document.getElementById("reg-status");
    if (!result.ok) {
      status.textContent = result.error;
      render();
      return;
    }
    saveState(result.state, base);
    confirmed = true;
    renderConfirmation();
  });
}

function refreshRegistration() {
  if (confirmed) {
    renderConfirmation();
    return;
  }
  const saved = loadState();
  const { eventId } = route();
  const event = eventById(saved, eventId);
  const form = document.getElementById("reg-form");
  const seats = document.getElementById("reg-seats");
  if (event && form && seats && registrationGate(saved, eventId).ok) {
    // Update the count without discarding what the guest has typed.
    seats.textContent = "Seats taken: " + seatsTaken(saved, eventId) + " of " + event.seatLimit;
    return;
  }
  render();
}

window.addEventListener("storage", (e) => {
  if (e.key !== null && e.key !== STORAGE_KEY) return;
  try {
    if (e.storageArea && e.storageArea !== localStorage) return;
  } catch {
    return;
  }
  refreshRegistration();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) refreshRegistration();
});

render();

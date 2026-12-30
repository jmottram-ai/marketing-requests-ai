import { STORAGE_KEY } from "./config.js";
import { resetDemoState } from "./engine.js";

export const snapshotState = (state) => JSON.parse(JSON.stringify(state));
const copy = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isRecords = (value) => Array.isArray(value) && value.every((item) => isObject(item) && item.id != null);
const counters = new Set(["nextEvent", "nextReg", "nextRequest", "nextPost"]);

// Keep the current session usable when the browser blocks storage or its quota is full.
let fallback = null;

function valid(parsed) {
  return parsed && Array.isArray(parsed.events) && Array.isArray(parsed.requests);
}

export function loadState() {
  if (fallback) return copy(fallback);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return resetDemoState();
    const parsed = JSON.parse(raw);
    if (!valid(parsed)) return resetDemoState();
    return parsed;
  } catch {
    return resetDemoState();
  }
}

function registrationNumber(row) {
  const match = /^RG-(\d+)$/.exec(String(row?.id || ""));
  return match ? Number(match[1]) : 0;
}

function mergeRecords(base, local, latest, key) {
  const before = new Map(base.map((item) => [item.id, item]));
  const mine = new Map(local.map((item) => [item.id, item]));
  const current = new Map(latest.map((item) => [item.id, item]));
  const merged = [];
  for (const item of latest) {
    if (!before.has(item.id)) {
      merged.push(copy(item));
    } else if (mine.has(item.id)) {
      merged.push(mergeState(before.get(item.id), mine.get(item.id), item, key));
    }
  }
  const added = [];
  const used = new Set([...latest, ...local].map((item) => item.id));
  let next = Math.max(0, ...[...latest, ...local].map((item) => key === "registrations" ? registrationNumber(item) : 0)) + 1;
  for (const item of local) {
    if (before.has(item.id)) continue;
    if (!current.has(item.id)) {
      added.push(copy(item));
    } else if (!same(item, current.get(item.id)) && key === "registrations") {
      // Two stale registration pages can choose the same id. Keep both guests.
      const row = copy(item);
      while (used.has("RG-" + String(next).padStart(4, "0"))) next += 1;
      row.id = "RG-" + String(next).padStart(4, "0");
      used.add(row.id);
      next += 1;
      added.push(row);
    }
  }
  return key === "requests" ? [...added, ...merged] : [...merged, ...added];
}

// Apply only this writer's changes to the latest saved state.
export function mergeState(base, local, latest, key = "") {
  if (key === "" && (base?.resetId || null) !== (latest?.resetId || null)) {
    // Respect an explicit reset made in another tab.
    return copy(latest);
  }
  if (same(local, base)) return copy(latest);
  if (same(latest, base) || same(local, latest)) return copy(local);

  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(latest)) {
    if (isRecords(base) && isRecords(local) && isRecords(latest)) return mergeRecords(base, local, latest, key);
    return copy(local);
  }
  if (isObject(base) && isObject(local) && isObject(latest)) {
    const result = {};
    for (const field of new Set([...Object.keys(latest), ...Object.keys(local), ...Object.keys(base)])) {
      const value = mergeState(base[field], local[field], latest[field], field);
      if (value !== undefined) result[field] = value;
    }
    return result;
  }
  if (typeof base === "number" && typeof local === "number" && typeof latest === "number") {
    if (counters.has(key)) return Math.max(local, latest);
    if (key === "onHand") return Math.max(0, latest + (local - base));
  }
  return copy(local);
}

export function refreshState(state, base) {
  return mergeState(base, state, loadState());
}

export function saveState(state, base) {
  let latest = null;
  let merged = state;
  try {
    latest = loadState();
  } catch {
    // Fall through to the in-memory session below.
  }
  if (latest) {
    // A stale caller without a snapshot still must not overwrite saved registrations.
    const original = base || resetDemoState();
    merged = mergeState(original, state, latest);
    const registrations = Array.isArray(merged.registrations) ? merged.registrations : [];
    if (Array.isArray(merged.registrations)) {
      const max = registrations.reduce((value, row) => Math.max(value, registrationNumber(row)), 0);
      if ((merged.nextReg || 0) <= max) merged.nextReg = max + 1;
    }
  }
  try {
    if (fallback) throw new Error("Storage unavailable");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Private mode can block storage; the session still works in memory.
    fallback = copy(merged);
  }
  return merged;
}

export function clearState() {
  const fresh = resetDemoState();
  fresh.resetId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
  fallback = null;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage failures on reset.
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* Ignore. */ }
    fallback = copy(fresh);
  }
  return fresh;
}

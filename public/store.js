import { STORAGE_KEY } from "./config.js";
import { resetDemoState } from "./engine.js";

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return resetDemoState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.events) || !Array.isArray(parsed.requests)) return resetDemoState();
    return parsed;
  } catch {
    return resetDemoState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode can block storage; the session still works in memory.
  }
}

export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures on reset.
  }
  return resetDemoState();
}

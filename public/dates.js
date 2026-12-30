export function parseIsoDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

export function calendarDaysBetween(startIso, endIso) {
  return Math.round((parseIsoDate(endIso) - parseIsoDate(startIso)) / 86400000);
}

export function isWeekend(iso) {
  const day = parseIsoDate(iso).getUTCDay();
  return day === 0 || day === 6;
}

/** Business days from submission to delivery. Same calendar day is 0. Weekends are skipped. */
export function businessDaysBetween(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const start = String(startIso).slice(0, 10);
  const end = String(endIso).slice(0, 10);
  if (end < start) return 0;
  let count = 0;
  let cursor = start;
  while (cursor < end) {
    cursor = addDays(cursor, 1);
    if (!isWeekend(cursor)) count += 1;
  }
  return count;
}

export function monthMatrix(year, monthIndex) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const startPad = first.getUTCDay();
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push(null);
  for (let d = 1; d <= days; d += 1) {
    cells.push(formatIsoDate(new Date(Date.UTC(year, monthIndex, d))));
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

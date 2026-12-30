// Registration URLs and in-browser QR codes. The encoder is the vendored MIT library.
// No external QR API is called.

import { PUBLIC_ORIGIN } from "./config.js";

export const SOURCE_QUERY = "src";

export function normalizeSource(raw) {
  const id = String(raw || "").trim().toLowerCase();
  if (["qr", "linkedin", "facebook", "instagram", "direct"].includes(id)) return id;
  return "direct";
}

export function registrationPath(eventId, source = "qr") {
  return "/register/" + encodeURIComponent(eventId) + "?" + SOURCE_QUERY + "=" + encodeURIComponent(normalizeSource(source));
}

export function registrationUrl(eventId, source = "qr", origin = PUBLIC_ORIGIN) {
  return String(origin || PUBLIC_ORIGIN).replace(/\/$/, "") + registrationPath(eventId, source);
}

export function parseRegisterRoute(pathname, search = "") {
  const m = String(pathname || "").match(/^\/register\/([^/]+)\/?$/);
  if (!m) return null;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return { eventId: decodeURIComponent(m[1]), source: normalizeSource(params.get(SOURCE_QUERY)) };
}

function encoder() {
  const qrcode = globalThis.qrcode;
  if (typeof qrcode !== "function") throw new Error("QR encoder is not loaded.");
  return qrcode;
}

export function encodeQr(text) {
  const qr = encoder()(0, "M");
  qr.addData(String(text));
  qr.make();
  const size = qr.getModuleCount();
  const modules = [];
  for (let r = 0; r < size; r += 1) {
    const row = [];
    for (let c = 0; c < size; c += 1) row.push(qr.isDark(r, c));
    modules.push(row);
  }
  return { text: String(text), size, modules };
}

export function qrSvg(text, sizePx = 196) {
  const { size, modules } = encodeQr(text);
  const quiet = 2;
  const dim = size + quiet * 2;
  let cells = "";
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) cells += '<rect x="' + (c + quiet) + '" y="' + (r + quiet) + '" width="1" height="1"/>';
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + " " + dim + '" width="' + sizePx + '" height="' + sizePx + '" role="img" aria-label="QR code for the registration link" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><g fill="#0a1120">' + cells + "</g></svg>";
}

/** Reads the byte-mode payload back out of a module matrix so tests can prove the URL. */
export function decodeQrPayload(modules) {
  const size = modules.length;
  const version = (size - 17) / 4;
  if (!Number.isInteger(version) || version < 1) return null;
  const bits = [];
  let dir = -1;
  let row = size - 1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (;;) {
      for (let c = 0; c < 2; c += 1) {
        const cc = col - c;
        if (!isFunctionModule(version, size, row, cc)) bits.push(modules[row][cc] ? 1 : 0);
      }
      row += dir;
      if (row < 0 || row >= size) {
        row -= dir;
        dir = -dir;
        break;
      }
    }
  }
  // Mask is unknown here; try all 8 masks and keep the first valid byte payload.
  for (let mask = 0; mask < 8; mask += 1) {
    const unmasked = modules.map((line, r) => line.map((dark, c) => (isFunctionModule(version, size, r, c) ? dark : Boolean(dark) !== maskBit(mask, r, c))));
    const payload = readBytePayload(unmasked, version);
    if (payload) return payload;
  }
  return null;
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function isFunctionModule(version, size, r, c) {
  if (r < 9 && c < 9) return true;
  if (r < 9 && c >= size - 8) return true;
  if (r >= size - 8 && c < 9) return true;
  if (r === 6 || c === 6) return true;
  if (version >= 2) {
    const centers = alignmentCenters(version);
    for (const ar of centers) {
      for (const ac of centers) {
        if ((ar < 9 && ac < 9) || (ar < 9 && ac > size - 10) || (ar > size - 10 && ac < 9)) continue;
        if (Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) return true;
      }
    }
  }
  if (version >= 7 && ((r < 6 && c >= size - 11) || (c < 6 && r >= size - 11))) return true;
  return false;
}

function alignmentCenters(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (count * 2 - 2)) * 2;
  const centers = [6];
  for (let pos = size - 7; centers.length < count; pos -= step) centers.splice(1, 0, pos);
  return centers;
}

// Data codewords and block counts for error-correction level M, versions 1-10.
const M_BLOCKS = {
  1: [16, 1], 2: [28, 1], 3: [44, 1], 4: [64, 2], 5: [86, 2],
  6: [108, 4], 7: [124, 4], 8: [154, 4], 9: [182, 5], 10: [216, 5],
};

function readBytePayload(modules, version) {
  const spec = M_BLOCKS[version];
  if (!spec) return null;
  const size = modules.length;
  const bits = [];
  let dir = -1;
  let row = size - 1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (;;) {
      for (let k = 0; k < 2; k += 1) {
        const cc = col - k;
        if (!isFunctionModule(version, size, row, cc)) bits.push(modules[row][cc] ? 1 : 0);
      }
      row += dir;
      if (row < 0 || row >= size) {
        row -= dir;
        dir = -dir;
        break;
      }
    }
  }
  const [dataCount, blockCount] = spec;
  const raw = [];
  for (let i = 0; i + 8 <= bits.length && raw.length < dataCount; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b += 1) v = (v << 1) | bits[i + b];
    raw.push(v);
  }
  const shortLen = Math.floor(dataCount / blockCount);
  const longBlocks = dataCount % blockCount;
  const blocks = Array.from({ length: blockCount }, (_, i) => {
    const len = shortLen + (i >= blockCount - longBlocks ? 1 : 0);
    return { len, bytes: [] };
  });
  let idx = 0;
  for (let i = 0; i < shortLen + (longBlocks ? 1 : 0); i += 1) {
    for (let b = 0; b < blockCount; b += 1) {
      if (i < blocks[b].len && idx < raw.length) blocks[b].bytes.push(raw[idx++]);
    }
  }
  const data = blocks.flatMap((b) => b.bytes);
  const dataBits = [];
  for (const byte of data) {
    for (let i = 7; i >= 0; i -= 1) dataBits.push((byte >> i) & 1);
  }
  const take = (n, from) => {
    let v = 0;
    for (let i = 0; i < n; i += 1) v = (v << 1) | (dataBits[from + i] || 0);
    return v;
  };
  if (dataBits.length < 12) return null;
  const mode = take(4, 0);
  if (mode !== 4) return null;
  const lenBits = version >= 10 ? 16 : 8;
  const len = take(lenBits, 4);
  if (len <= 0 || 4 + lenBits + len * 8 > dataBits.length) return null;
  let out = "";
  for (let i = 0; i < len; i += 1) out += String.fromCharCode(take(8, 4 + lenBits + i * 8));
  return /^[\x20-\x7e]+$/.test(out) ? out : null;
}

import { isAllowedOrigin } from "./origin.js";
import { HOME_ICON_SOURCES, serveHomeIcon } from "./home-icons.js";
/**
 * Cloudflare Worker: JSON API for Marketing Events & Materials AI.
 * Static UI and shared modules are served by the Assets binding (./public).
 *
 *   GET  /api/health
 *   POST /api/drafts  { event, posts?, mode?: "demo"|"live", provider?, apiKey?, model? }
 */
import { serveHome } from "./suite.js";
import { MERCH, RESOURCES } from "./seed.js";
import { demoDrafts, runLiveDrafts, DraftError, PROVIDERS, DEFAULT_MODELS } from "./live.js";
import { APP_NAME, DEMO_DATE } from "./config.js";

export const MAX_BODY_BYTES = 32000;

const HSTS_HEADER = "max-age=31536000; includeSubDomains";

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://marketing.jmottram-ai.com/</loc>
  </url>
</urlset>
`;

const ROBOTS_TXT = `User-agent: *
Allow: /
Sitemap: https://marketing.jmottram-ai.com/sitemap.xml
`;

function isLocalhost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function requestHostname(request, url) {
  const host = (request.headers.get("host") || url.host || "").split(":")[0].toLowerCase();
  return host.replace(/^\[|\]$/g, "");
}

function isLocalRequest(request, url) {
  // Wrangler rewrites the request URL and Host to the custom domain even on localhost.
  // The connecting IP stays loopback, so local HTTP is not bounced into a redirect loop.
  const ip = request.headers.get("cf-connecting-ip") || "";
  return isLocalhost(url.hostname) || isLocalhost(requestHostname(request, url)) || ip === "127.0.0.1" || ip === "::1";
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cache-control": "no-store",
  "strict-transport-security": HSTS_HEADER,
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...SECURITY_HEADERS },
  });
}
const fail = (code, message, status = 400) => json({ error: { code, message } }, status);

async function parseJsonBody(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return { error: fail("body_too_large", "Request body is too large.", 413) };
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return { error: fail("body_too_large", "Request body is too large.", 413) };
    if (!raw.trim()) return { body: {} };
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { error: fail("invalid_json", "Request body must be a JSON object.") };
    }
    return { body };
  } catch {
    return { error: fail("invalid_json", "Request body must be valid JSON.") };
  }
}

export const MAX_EVENT_FIELD_CHARS = 2000;
export const MAX_EVENT_ID_CHARS = 64;
export const MAX_POSTS = 12;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Type-checks and length-limits the event and posts a caller sends to /api/drafts. */
export function validateDraftEvent(event, posts) {
  if (typeof event.id !== "string" || !event.id.trim() || event.id.length > MAX_EVENT_ID_CHARS)
    return fail("invalid_event", "event.id must be a short string.");
  if (!isRealIsoDate(event.date)) return fail("invalid_event", "event.date must be a real date in YYYY-MM-DD format.");
  for (const field of ["name", "time", "location", "description", "type"]) {
    if (event[field] === undefined || event[field] === null) continue;
    if (typeof event[field] !== "string") return fail("invalid_event", "event." + field + " must be a string.");
    if (event[field].length > MAX_EVENT_FIELD_CHARS)
      return fail("event_too_long", "event." + field + " is limited to " + MAX_EVENT_FIELD_CHARS + " characters.", 413);
  }
  if (posts !== undefined && posts !== null) {
    if (!Array.isArray(posts) || posts.length > MAX_POSTS) return fail("invalid_posts", "posts must be a short array.");
    for (const p of posts) {
      if (!p || typeof p !== "object" || Array.isArray(p)) return fail("invalid_posts", "Each post must be an object.");
      for (const field of ["id", "kind", "platform", "body", "link"]) {
        if (p[field] === undefined || p[field] === null) continue;
        if (typeof p[field] !== "string") return fail("invalid_posts", "post." + field + " must be a string.");
        if (p[field].length > MAX_EVENT_FIELD_CHARS)
          return fail("posts_too_long", "post." + field + " is limited to " + MAX_EVENT_FIELD_CHARS + " characters.", 413);
      }
    }
  }
  return null;
}

export function isWorkersDevHost(hostname) {
  return hostname.toLowerCase().endsWith(".workers.dev");
}

const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2L3 7v10l9 5 9-5V7l-9-5Z" fill="#0b1630" stroke="#38bdf8" stroke-width="2"/><circle cx="12" cy="7" r="2.5" fill="#22c55e"/></svg>';

function decorateResponse(res, url, isMainPage = false) {
  if (!isWorkersDevHost(url.hostname)) return res;
  const headers = new Headers(res.headers);
  headers.set("x-robots-tag", "noindex, follow");
  if (isMainPage) {
    headers.set("link", '<https://marketing.jmottram-ai.com/>; rel="canonical"');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export async function handleDrafts(request, fetchImpl = fetch) {
  if (!isAllowedOrigin(request)) return fail("origin_not_allowed", "This request did not come from an allowed site.", 403);
  const parsed = await parseJsonBody(request);
  if (parsed.error) return parsed.error;
  const body = parsed.body;
  const event = body.event && typeof body.event === "object" && !Array.isArray(body.event) ? body.event : null;
  if (!event || !event.id) return fail("missing_event", "Provide the event to draft posts for.");
  const invalid = validateDraftEvent(event, body.posts);
  if (invalid) return invalid;

  const mode = body.mode === undefined ? "demo" : body.mode;
  if (mode !== "demo" && mode !== "live") return fail("invalid_mode", "mode must be 'demo' or 'live'.");

  if (mode === "demo") return json(demoDrafts(event));

  try {
    const live = await runLiveDrafts({
      provider: body.provider || "openai",
      apiKey: body.apiKey,
      model: body.model,
      event,
      posts: body.posts,
    }, fetchImpl);
    return json(live);
  } catch (err) {
    if (err instanceof DraftError) return fail(err.code, err.message, err.status);
    return fail("draft_failed", "Live AI draft request failed.", 502);
  }
}

async function serveRegister(request, env) {
  const assetReq = new Request(new URL("/register.html", request.url), { method: "GET", headers: request.headers });
  return env.ASSETS.fetch(assetReq);
}

export async function handleRequest(request, env, fetchImpl = fetch) {
  {
    const iconUrl = new URL(request.url);
    if (HOME_ICON_SOURCES.has(iconUrl.pathname)) return serveHomeIcon(request, iconUrl, env, fetchImpl || fetch);
  }
  const url = new URL(request.url);
  if (url.protocol === "http:" && !isLocalRequest(request, url)) {
    const target = new URL(request.url);
    target.protocol = "https:";
    return decorateResponse(
      new Response(null, {
        status: 301,
        headers: {
          location: target.toString(),
          "strict-transport-security": HSTS_HEADER,
          "x-content-type-options": "nosniff",
        },
      }),
      url
    );
  }
  const path = url.pathname;
  if (path === "/index.html" && (request.method === "GET" || request.method === "HEAD")) {
    return decorateResponse(
      new Response(null, {
        status: 301,
        headers: {
          location: "/",
          "cache-control": "public, max-age=3600",
          "strict-transport-security": HSTS_HEADER,
          "x-content-type-options": "nosniff",
          "referrer-policy": "strict-origin-when-cross-origin",
        },
      }),
      url,
      true
    );
  }
  if (path === "/favicon.ico" && (request.method === "GET" || request.method === "HEAD")) {
    return decorateResponse(
      new Response(request.method === "HEAD" ? null : FAVICON_SVG, {
        status: 200,
        headers: {
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "public, max-age=86400",
          "strict-transport-security": HSTS_HEADER,
          "x-content-type-options": "nosniff",
        },
      }),
      url
    );
  }
  if (path === "/sitemap.xml" && (request.method === "GET" || request.method === "HEAD")) {
    return decorateResponse(
      new Response(request.method === "HEAD" ? null : SITEMAP_XML, {
        status: 200,
        headers: {
          "content-type": "application/xml; charset=utf-8",
          "cache-control": "public, max-age=3600",
          "strict-transport-security": HSTS_HEADER,
          "x-content-type-options": "nosniff",
        },
      }),
      url
    );
  }
  if (path === "/robots.txt" && (request.method === "GET" || request.method === "HEAD")) {
    return decorateResponse(
      new Response(request.method === "HEAD" ? null : ROBOTS_TXT, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=3600",
          "strict-transport-security": HSTS_HEADER,
          "x-content-type-options": "nosniff",
        },
      }),
      url
    );
  }

  if (path === "/api/health" && request.method === "GET") {
    return decorateResponse(
      json({
        ok: true,
        service: "marketing-requests-ai",
        name: APP_NAME,
        demoDate: DEMO_DATE,
        merchItems: MERCH.length,
        resourceItems: RESOURCES.length,
        providers: PROVIDERS,
        defaultModels: DEFAULT_MODELS,
      }),
      url
    );
  }

  if (path === "/api/drafts" && request.method === "POST") {
    return decorateResponse(await handleDrafts(request, fetchImpl), url);
  }

  if (path.startsWith("/api/")) {
    return decorateResponse(fail("not_found", "API endpoint not found.", 404), url);
  }

  if (env?.ASSETS?.fetch) {
    if (path === "/register" || path.startsWith("/register/")) {
      return decorateResponse(await serveRegister(request, env), url, true);
    }
    const assetRes = path === "/" ? await serveHome(request, env, url) : await env.ASSETS.fetch(request);
    return decorateResponse(assetRes, url, path === "/");
  }
  return decorateResponse(new Response("Not Found", { status: 404 }), url);
}

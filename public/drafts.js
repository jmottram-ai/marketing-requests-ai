// Demo Mode social drafts. Templates only. Nothing is posted to any real account.

import { POST_KINDS, PLATFORMS } from "./config.js";
import { addDays } from "./dates.js";
import { registrationUrl } from "./qr.js";

export function platformLabel(id) {
  return PLATFORMS.find((p) => p.id === id)?.label || id;
}

export function postKindLabel(id) {
  return POST_KINDS.find((k) => k.id === id)?.label || String(id || "").replace(/_/g, " ");
}

export function buildDraftPosts(event, origin) {
  const linkFor = (platform) => registrationUrl(event.id, platform, origin);
  return POST_KINDS.map((kind, idx) => {
    const publishDate = addDays(event.date, -kind.daysBefore);
    const link = linkFor(kind.platform);
    let body = "";
    if (kind.id === "announcement") {
      body = event.name + " is on the calendar for " + event.date + " at " + event.location + ". Save a seat: " + link;
    } else if (kind.id === "last_seats") {
      body = "Last seats for " + event.name + " on " + event.date + ". Register here: " + link;
    } else {
      body = event.name + " is tomorrow at " + event.time + ", " + event.location + ". Final registration: " + link;
    }
    return {
      id: "POST-" + event.id + "-" + (idx + 1),
      eventId: event.id,
      kind: kind.id,
      platform: kind.platform,
      body,
      publishDate,
      status: "draft",
      link,
      source: kind.platform,
    };
  });
}

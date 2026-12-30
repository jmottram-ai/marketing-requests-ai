// Synthetic events, registrations, merch, resources, and requests for Northline Company.
// Dates are offsets from DEMO_DATE so the seeded demo never goes stale.

import {
  CONSENT_WORDING,
  DEMO_DATE,
  allReminderIds,
} from "./config.js";
import { addDays } from "./dates.js";
import { buildDraftPosts } from "./drafts.js";

export const MERCH = [
  { id: "PM-101", name: "Company overview brochure", type: "printed", onHand: 420, reorderPoint: 120, location: "Cage A · Shelf 1", unitCost: 1.85 },
  { id: "PM-102", name: "Product sell sheet", type: "printed", onHand: 860, reorderPoint: 200, location: "Cage A · Shelf 1", unitCost: 0.42 },
  { id: "PM-103", name: "Full-line catalog", type: "printed", onHand: 95, reorderPoint: 40, location: "Cage A · Shelf 2", unitCost: 6.4 },
  { id: "BN-201", name: "Retractable banner", type: "banner", onHand: 6, reorderPoint: 4, location: "Event locker 1", unitCost: 86 },
  { id: "SH-301", name: "Staff polo shirt", type: "shirt", onHand: 42, reorderPoint: 24, location: "Promo cage · Rack 1", unitCost: 18.5 },
  { id: "HT-302", name: "Trucker hat", type: "hat", onHand: 18, reorderPoint: 30, location: "Promo cage · Rack 2", unitCost: 9.75 },
  { id: "PN-303", name: "Logo pen", type: "pen", onHand: 640, reorderPoint: 150, location: "Promo cage · Bin A", unitCost: 0.68 },
  { id: "DW-304", name: "Insulated tumbler", type: "drinkware", onHand: 76, reorderPoint: 24, location: "Promo cage · Bin B", unitCost: 11.2 },
  { id: "DW-305", name: "Steel water bottle", type: "drinkware", onHand: 33, reorderPoint: 20, location: "Promo cage · Bin B", unitCost: 8.9 },
  { id: "PM-104", name: "Case study one-pager", type: "printed", onHand: 48, reorderPoint: 80, location: "Cage A · Shelf 2", unitCost: 0.55 },
];

export const RESOURCES = [
  { id: "RS-401", name: "6-foot folding table", type: "table", quantity: 12, location: "Event cage · Bay 1" },
  { id: "RS-402", name: "Banquet chair", type: "chair", quantity: 80, location: "Event cage · Bay 1" },
  { id: "RS-403", name: "10x10 pop-up tent", type: "tent", quantity: 4, location: "Event cage · Bay 2" },
  { id: "RS-404", name: "Branded table throw", type: "throw", quantity: 8, location: "Event cage · Bay 2" },
  { id: "RS-405", name: "Pop-up display wall", type: "display", quantity: 3, location: "Event cage · Bay 3" },
  { id: "RS-406", name: "A/V kit with mic and speaker", type: "av", quantity: 3, location: "Event cage · Bay 3" },
  { id: "RS-407", name: "Rolling cooler", type: "cooler", quantity: 6, location: "Event cage · Bay 4" },
];

const FIRST = ["Avery", "Blair", "Casey", "Drew", "Eden", "Finley", "Gray", "Harper", "Indigo", "Jules", "Kai", "Logan", "Maren", "Noel", "Oakley", "Parker", "Quinn", "Remy", "Sage", "Tatum"];
const LAST = ["Quinn", "Nguyen", "Holt", "Patel", "Walsh", "Shaw", "Molina", "Singh", "Cole", "Romero", "Bennett", "Cho", "Diaz", "Ellis", "Frost", "Grant", "Hayes", "Ibarra", "Jensen", "Keene"];
const COMPANIES = ["Northline guest", "Cedar & Co.", "Lumenfield Partners", "Westbridge Supply", "Harborline Works", ""];
const SOURCES = ["qr", "linkedin", "facebook", "instagram", "direct", "qr", "linkedin", "direct"];

function stamp(iso, hour = 9) {
  return iso + "T" + String(hour).padStart(2, "0") + ":15:00.000Z";
}

function consent(checked, channel, at) {
  return { checked, wording: CONSENT_WORDING[channel], at };
}

const EVENT_ROWS = [
  ["EV-01", "Year-end customer open house", "open_house", -18, "16:00", "Northline Hall", 40, false, allReminderIds(), "Past open house with check-in recorded."],
  ["EV-02", "Field team product briefing", "briefing", -6, "09:30", "Westfield Training Room", 28, false, ["d7", "d1", "d0"], "Past briefing. Attendance is on the roster."],
  ["EV-03", "New catalog preview night", "briefing", 8, "17:30", "Northline Hall", 36, true, allReminderIds(), "Walk through the new catalog with customers."],
  ["EV-04", "Partner lunch and tabletop", "partner", 14, "11:30", "Riverbend Pavilion", 24, true, ["d15", "d7", "d1", "d0"], "Lunch for channel partners."],
  ["EV-05", "Hands-on installer training", "training", 21, "08:30", "Westfield Training Room", 20, true, ["d10", "d7", "d1"], "Morning training with a seat cap."],
  ["EV-06", "Community night on the lawn", "community", 32, "18:00", "Riverbend Pavilion", 50, true, allReminderIds(), "Open community evening with demos."],
  ["EV-07", "Quarterly customer briefing", "briefing", 41, "10:00", "Northline Hall", 32, true, ["d30", "d15", "d1", "d0"], "Roadmap and service updates."],
  ["EV-08", "Spring open house", "open_house", 55, "15:00", "Northline Hall", 45, true, allReminderIds(), "Afternoon open house for invited accounts."],
  ["EV-09", "Partner planning workshop", "partner", 68, "09:00", "Westfield Training Room", 18, true, ["d15", "d10", "d7"], "Working session with partner leads."],
  ["EV-10", "Installer refresher day", "training", 77, "08:00", "Westfield Training Room", 22, true, ["d30", "d7", "d0"], "Refresher for certified installers."],
  ["EV-11", "Neighborhood community night", "community", 86, "17:00", "Riverbend Pavilion", 40, false, ["d15", "d1"], "Registration is closed while the program is finalized."],
];

function buildEvents() {
  return EVENT_ROWS.map((row) => {
    const [id, name, type, offset, time, location, seatLimit, registrationOpen, reminders, description] = row;
    const date = addDays(DEMO_DATE, offset);
    return {
      id,
      name,
      type,
      date,
      time,
      location,
      description,
      seatLimit,
      registrationOpen,
      reminders: [...reminders],
      createdAt: stamp(addDays(date, -40), 8),
    };
  });
}

function buildRegistrations(events) {
  const out = [];
  let n = 1;
  for (const event of events) {
    const past = event.date < DEMO_DATE;
    const count = past ? 22 : 16 + (Number(event.id.slice(3)) % 12);
    const take = Math.min(count, event.seatLimit);
    for (let i = 0; i < take; i += 1) {
      const first = FIRST[(n + i) % FIRST.length];
      const last = LAST[(n * 3 + i) % LAST.length];
      const emailOn = i % 3 !== 2;
      const smsOn = i % 4 === 0 || i % 4 === 1;
      const source = SOURCES[(n + i) % SOURCES.length];
      const registeredAt = stamp(addDays(event.date, -12 + (i % 8)), 10 + (i % 6));
      out.push({
        id: "RG-" + String(n).padStart(4, "0"),
        eventId: event.id,
        name: first + " " + last,
        email: (first + "." + last + n + "@example.test").toLowerCase(),
        mobile: "555-01" + String(10 + (n % 80)).padStart(2, "0"),
        company: COMPANIES[i % COMPANIES.length],
        emailConsent: consent(emailOn, "email", registeredAt),
        smsConsent: consent(smsOn, "sms", registeredAt),
        source,
        registeredAt,
        attended: past ? i % 5 !== 0 : false,
      });
      n += 1;
    }
  }
  return out;
}

const REQUEST_ROWS = [
  ["RQ-2001", "Avery Quinn", "Field Sales", "merch", [["PM-101", 80], ["PN-303", 100]], -40, 6, "EV-01", "delivered", "Leave-behinds for the open house."],
  ["RQ-2002", "Casey Holt", "Customer Success", "merch", [["PM-102", 120]], -36, 5, null, "delivered", "Sell sheets for renewal visits."],
  ["RQ-2003", "Eden Walsh", "Events", "resource", [["RS-401", 6], ["RS-402", 40], ["RS-404", 6]], -20, 4, "EV-01", "returned", "Tables and throws for the open house."],
  ["RQ-2004", "Blair Nguyen", "Field Sales", "merch", [["HT-302", 20], ["DW-304", 12]], -28, 7, "EV-02", "delivered", "Hats and tumblers for the briefing."],
  ["RQ-2005", "Gray Molina", "Product", "merch", [["PM-103", 20]], -22, 6, "EV-02", "delivered", "Catalogs for the product briefing."],
  ["RQ-2006", "Eden Walsh", "Events", "resource", [["RS-405", 2], ["RS-406", 1]], -10, 3, "EV-02", "returned", "Display and A/V for the briefing."],
  ["RQ-2007", "Harper Singh", "Product", "merch", [["PM-104", 40], ["BN-201", 2]], -8, 5, "EV-03", "approved", "One-pagers and banners for preview night."],
  ["RQ-2008", "Finley Shaw", "Events", "resource", [["RS-401", 8], ["RS-402", 36], ["RS-407", 2]], -7, 4, "EV-03", "approved", "Floor set for preview night."],
  ["RQ-2009", "Drew Patel", "Customer Success", "merch", [["PN-303", 80]], -5, 4, "EV-03", "submitted", "Pens for the preview night table."],
  ["RQ-2010", "Jules Romero", "Finance", "merch", [["PM-101", 30]], -4, 6, null, "submitted", "Brochures for the budget roadshow."],
  ["RQ-2011", "Eden Walsh", "Events", "resource", [["RS-403", 2], ["RS-401", 4]], -3, 5, "EV-04", "submitted", "Tents and tables for the partner lunch."],
  ["RQ-2012", "Indigo Cole", "People", "merch", [["SH-301", 16]], -12, 8, null, "approved", "Shirts for the recruiting table."],
  ["RQ-2013", "Avery Quinn", "Field Sales", "merch", [["DW-305", 18]], -9, 5, "EV-04", "declined", "Bottles declined; tumblers already approved on another request."],
  ["RQ-2014", "Casey Holt", "Customer Success", "merch", [["PM-102", 60]], -2, 5, "EV-06", "submitted", "Sell sheets for community night."],
  ["RQ-2015", "Finley Shaw", "Events", "resource", [["RS-405", 2], ["RS-406", 2], ["RS-403", 3]], -6, 6, "EV-06", "approved", "Displays, A/V, and tents for community night."],
  ["RQ-2016", "Gray Molina", "Product", "merch", [["PM-103", 15], ["PM-104", 25]], -1, 7, "EV-07", "submitted", "Catalogs and case studies for the quarterly briefing."],
  ["RQ-2017", "Blair Nguyen", "Field Sales", "resource", [["RS-404", 4], ["RS-401", 4]], -11, 5, "EV-04", "approved", "Throws and tables for partner lunch. Overlaps preview-night tables if both stay approved."],
  ["RQ-2018", "Harper Singh", "Product", "merch", [["BN-201", 1]], -14, 4, "EV-05", "delivered", "Banner for training day, already handed over."],
  ["RQ-2019", "Indigo Cole", "People", "merch", [["PN-303", 50], ["HT-302", 10]], -15, 6, null, "delivered", "Welcome-kit pens and hats."],
  ["RQ-2020", "Eden Walsh", "Events", "resource", [["RS-402", 20], ["RS-407", 2]], -18, 3, "EV-05", "approved", "Chairs and coolers for training."],
  ["RQ-2021", "Jules Romero", "Finance", "merch", [["PM-101", 25]], -16, 5, null, "declined", "Declined; print run already covered by sales."],
  ["RQ-2022", "Drew Patel", "Customer Success", "resource", [["RS-406", 1]], -19, 4, "EV-08", "submitted", "A/V kit for the spring open house."],
  ["RQ-2023", "Avery Quinn", "Field Sales", "merch", [["DW-304", 20], ["SH-301", 8]], -13, 6, "EV-08", "approved", "Tumblers and shirts for the open house team."],
  ["RQ-2024", "Finley Shaw", "Events", "resource", [["RS-401", 10], ["RS-402", 50]], -21, 5, "EV-08", "submitted", "Full floor set for the spring open house."],
  ["RQ-2025", "Casey Holt", "Customer Success", "merch", [["PM-102", 40]], -24, 5, "EV-01", "delivered", "Sell sheets used at the year-end open house."],
];

function buildRequests() {
  return REQUEST_ROWS.map((row) => {
    const [id, requester, department, area, lines, submittedAgo, turnaroundHint, eventId, status, notes] = row;
    const submittedAt = addDays(DEMO_DATE, submittedAgo);
    const linked = eventId ? EVENT_ROWS.find((e) => e[0] === eventId) : null;
    const neededBy = linked ? addDays(DEMO_DATE, linked[3]) : addDays(submittedAt, turnaroundHint);
    const deliveredAt = status === "delivered" || status === "returned" ? addDays(submittedAt, Math.min(turnaroundHint, 5)) : null;
    const history = [{ at: stamp(submittedAt, 8), status: "submitted", note: "Request submitted", by: requester }];
    if (status !== "submitted") {
      history.push({ at: stamp(addDays(submittedAt, 1), 10), status: status === "declined" ? "declined" : "approved", note: status === "declined" ? notes : "Approved", by: "Riley Chen" });
    }
    if (status === "delivered" || status === "returned") {
      history.push({ at: stamp(deliveredAt, 14), status: "delivered", note: "Delivered", by: "Riley Chen" });
    }
    if (status === "returned") {
      history.push({ at: stamp(addDays(deliveredAt, 2), 16), status: "returned", note: "Resources returned", by: "Riley Chen" });
    }
    return {
      id,
      requester,
      department,
      area,
      lines: lines.map(([itemId, quantity]) => ({ itemId, quantity })),
      neededBy,
      eventId,
      notes,
      status,
      declineReason: status === "declined" ? notes : "",
      submittedAt,
      deliveredAt,
      returnedAt: status === "returned" ? addDays(deliveredAt, 2) : null,
      history,
    };
  });
}

function applyDeliveredMerch(merch, requests) {
  const next = merch.map((item) => ({ ...item }));
  for (const req of requests) {
    if (req.area !== "merch" || (req.status !== "delivered" && req.status !== "returned")) continue;
    for (const line of req.lines) {
      const item = next.find((m) => m.id === line.itemId);
      if (item) item.onHand = Math.max(0, item.onHand - line.quantity);
    }
  }
  return next;
}

export function buildSeedState() {
  const events = buildEvents();
  const registrations = buildRegistrations(events);
  const requests = buildRequests();
  const posts = events.flatMap((event) => buildDraftPosts(event));
  return {
    demoDate: DEMO_DATE,
    turnaroundTarget: 5,
    nextEvent: 12,
    nextReg: registrations.length + 1,
    nextRequest: 2026,
    nextPost: posts.length + 1,
    events,
    registrations,
    requests,
    merch: applyDeliveredMerch(MERCH, requests),
    resources: RESOURCES.map((item) => ({ ...item })),
    posts,
  };
}

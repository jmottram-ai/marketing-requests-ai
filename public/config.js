// Single source of truth for statuses, fields, item types, reminder choices, and consent wording.
// Add a status, field, or item type here and the views, forms, filters, and tests pick it up.

export const COMPANY_NAME = "Northvale Works";
export const APP_NAME = "Marketing: Events, Requests & Calendar";
export const APP_SHORT_NAME = "Marketing";
export const STORAGE_KEY = "marketing-events-v1";
export const DEMO_DATE = "2026-12-30";
export const DEFAULT_TURNAROUND_TARGET = 5;
export const PUBLIC_ORIGIN = "https://marketing.jmottram-ai.com";

export const EVENT_TYPES = [
  { id: "open_house", label: "Open house" },
  { id: "briefing", label: "Customer briefing" },
  { id: "training", label: "Training" },
  { id: "partner", label: "Partner gathering" },
  { id: "community", label: "Community night" },
];

export const REMINDER_OPTIONS = [
  { id: "d30", label: "30 days", daysBefore: 30 },
  { id: "d15", label: "15 days", daysBefore: 15 },
  { id: "d10", label: "10 days", daysBefore: 10 },
  { id: "d7", label: "1 week", daysBefore: 7 },
  { id: "d1", label: "Day before", daysBefore: 1 },
  { id: "d0", label: "Day of", daysBefore: 0 },
];

export const CONSENT_WORDING = {
  email: "Yes, email me reminders about this event.",
  sms: "Yes, text me reminders about this event at the number above. Message and data rates may apply. Reply STOP to opt out.",
};

export const REQUEST_STATUSES = [
  { id: "submitted", label: "Submitted", open: true, awaiting: true, merch: true, resource: true },
  { id: "approved", label: "Approved", open: true, awaiting: false, merch: true, resource: true },
  { id: "declined", label: "Declined", open: false, awaiting: false, merch: true, resource: true },
  { id: "delivered", label: "Delivered", open: false, awaiting: false, merch: true, resource: true },
  { id: "returned", label: "Returned", open: false, awaiting: false, merch: false, resource: true },
];

export const DEPARTMENTS = [
  "Field Sales",
  "Customer Success",
  "Events",
  "Product",
  "People",
  "Finance",
];

export const MERCH_TYPES = [
  { id: "printed", label: "Brochures and print" },
  { id: "banner", label: "Banners" },
  { id: "shirt", label: "Shirts" },
  { id: "hat", label: "Hats" },
  { id: "pen", label: "Pens" },
  { id: "drinkware", label: "Drinkware" },
];

export const RESOURCE_TYPES = [
  { id: "table", label: "Tables" },
  { id: "chair", label: "Chairs" },
  { id: "tent", label: "Tents" },
  { id: "throw", label: "Table throws" },
  { id: "display", label: "Pop-up displays" },
  { id: "av", label: "A/V kits" },
  { id: "cooler", label: "Coolers" },
];

export const REQUEST_AREAS = [
  { id: "merch", label: "Merch and promo" },
  { id: "resource", label: "Event resources" },
];

export const EVENT_FIELDS = [
  { id: "name", label: "Event name", type: "text", required: true },
  { id: "type", label: "Type", type: "select", required: true },
  { id: "date", label: "Date", type: "date", required: true },
  { id: "time", label: "Time", type: "time", required: true },
  { id: "location", label: "Location", type: "text", required: true },
  { id: "description", label: "Description", type: "textarea", required: true },
  { id: "seatLimit", label: "Seat limit", type: "number", required: true },
  { id: "registrationOpen", label: "Registration open", type: "checkbox", required: false },
];

export const REQUEST_FIELDS = [
  { id: "requester", label: "Requester", type: "text", required: true },
  { id: "department", label: "Department", type: "select", required: true },
  { id: "neededBy", label: "Needed by", type: "date", required: true },
  { id: "eventId", label: "Linked event", type: "select", required: false },
  { id: "notes", label: "Notes", type: "textarea", required: false },
];

export const REGISTRATION_FIELDS = [
  { id: "name", label: "Name", type: "text", required: true },
  { id: "email", label: "Email", type: "email", required: true },
  { id: "mobile", label: "Mobile number", type: "tel", required: true },
  { id: "company", label: "Company", type: "text", required: false },
];

export const POST_KINDS = [
  { id: "announcement", label: "Announcement", daysBefore: 21, platform: "linkedin" },
  { id: "last_seats", label: "Last seats", daysBefore: 5, platform: "facebook" },
  { id: "tomorrow", label: "Tomorrow", daysBefore: 1, platform: "instagram" },
];

export const PLATFORMS = [
  { id: "linkedin", label: "LinkedIn" },
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
];

export const POST_STATUSES = [
  { id: "draft", label: "Draft" },
  { id: "approved", label: "Approved" },
  { id: "published", label: "Published (simulated)" },
];

export const SOURCE_TAGS = [
  { id: "qr", label: "QR flyer" },
  { id: "linkedin", label: "LinkedIn post" },
  { id: "facebook", label: "Facebook post" },
  { id: "instagram", label: "Instagram post" },
  { id: "direct", label: "Direct link" },
];

export const VIEWS = [
  { id: "events", label: "Event planner" },
  { id: "inventory", label: "Inventory" },
  { id: "calendar", label: "Calendar" },
  { id: "social", label: "Social drafts" },
];

export function statusById(id) {
  return REQUEST_STATUSES.find((s) => s.id === id) || null;
}

export function isOpenRequest(id) {
  return Boolean(statusById(id)?.open);
}

export function reminderById(id) {
  return REMINDER_OPTIONS.find((r) => r.id === id) || null;
}

export function eventTypeById(id) {
  return EVENT_TYPES.find((t) => t.id === id) || null;
}

export function sourceById(id) {
  return SOURCE_TAGS.find((s) => s.id === id) || SOURCE_TAGS.find((s) => s.id === "direct");
}

export function allReminderIds() {
  return REMINDER_OPTIONS.map((r) => r.id);
}

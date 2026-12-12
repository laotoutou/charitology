import { getModule } from "./modules.mjs";

// These dates document something that already happened, not a next action.
// Show an earlier date without inferring a missed deadline or attendance.
const historical = new Set(["communications", "assets"]);
const finished = new Set([
  "done", "closed", "cancelled", "archived", "completed", "superseded",
  "grant-seeking:submitted", "grant-seeking:decided", "finance:reconciled",
  "accounting:reconciled", "fundraising:reconciled", "fundraising:acknowledged",
  "outcomes:included", "feedback:responded", "feedback:published",
  "reporting:issued", "governance:recorded", "administration:verified",
]);

// Call only after applying workspace, program, feedback and snapshot visibility.
// A compact projection lets Home filter every visible date (up to 2,000 records)
// without sending record bodies, source history or approval details.
export function dashboardHandoffs(visible, timeZone, now = new Date()) {
  const calendar = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  });
  function dayAt(value) {
    const parts = Object.fromEntries(calendar.formatToParts(value).map(p => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  const today = dayAt(now);
  // Advance the civil date, independent of local daylight-saving transitions.
  const end = new Date(today + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 7);
  const through = end.toISOString().slice(0, 10);
  const items = [];
  for (const { id, moduleId, ownerId, status, data } of visible) {
    if (historical.has(moduleId) || finished.has(status) || finished.has(moduleId + ":" + status)) continue;
    const module = getModule(moduleId);
    const field = module.dateField && module.fields.find(f => f.key === module.dateField);
    const date = field && data[field.key];
    if (typeof date !== "string" || !Number.isFinite(Date.parse(date))) continue;
    const day = field.type === "datetime" ? dayAt(new Date(date)) : date;
    if (day > through) continue;
    const occurrence = (moduleId === "volunteers" && data.kind === "shift") ||
      (moduleId === "events" && data.kind === "session");
    items.push({ id, moduleId, title: data.title, ownerId: ownerId ?? null, status, date, day, occurrence });
  }
  // Put today's work first, followed by the next week, then recent past dates.
  // Compare actual instants for repeated hours and use the ID to break ties.
  items.sort((a, b) => {
    const past = a.day < today;
    if (past !== (b.day < today)) return past ? 1 : -1;
    if (a.day !== b.day) return (a.day < b.day ? -1 : 1) * (past ? -1 : 1);
    const aTimed = a.date.length > 10, bTimed = b.date.length > 10;
    if (aTimed !== bTimed) return aTimed ? 1 : -1;
    return (aTimed && Date.parse(a.date) - Date.parse(b.date)) || a.id.localeCompare(b.id);
  });
  return { today, through, timeZone, items };
}

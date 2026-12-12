import { can, formatDate, stateLabel } from "./model.js";

const PAGE_SIZE = 8;
const periods = new Map([
  ["all", "All"], ["today", "Today"], ["next", "Next 7 days"], ["earlier", "Earlier"],
]);

// Keep filters local to this Home view. No search terms or record titles are
// written to a URL, browser storage or another service.
export function handoffQueue({ handoffs, modules, actor, role, ownerName, recordHref, node, field, button, tag, link }) {
  const panel = node("section", { class: "panel handoff-queue", "aria-labelledby": "handoff-heading" },
    node("div", { class: "section-header" },
      node("h2", { id: "handoff-heading" }, "The next handoffs")));
  const unknown = () => {
    panel.append(node("p", { class: "fine" }, "The handoff list is unavailable. Refresh the overview to check your records."));
    return { panel, total: "—" };
  };
  if (!Array.isArray(handoffs?.items)) return unknown();
  const { today, timeZone, through } = handoffs;
  const byId = new Map(modules.map(m => [m.id, m]));
  const rows = [];
  for (const item of handoffs.items) {
    const module = byId.get(item.moduleId);
    if (!module) continue;
    const dateField = module.fields?.find(f => f.key === module.dateField);
    if (!dateField) return unknown();
    rows.push({ item, module, dateField,
      period: item.day === today ? "today" : item.day < today ? "earlier" : "next" });
  }
  panel.append(node("p", { class: "fine" },
    `Today is ${formatDate(today)} in ${timeZone}. Includes dates through ${formatDate(through)} and earlier open work.`));
  if (!rows.length) {
    panel.append(node("p", {}, "No open handoffs with dates in this range."));
    return { panel, total: 0 };
  }
  const clock = new Intl.DateTimeFormat(undefined, {
    timeZone, month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset",
  });
  const query = node("input", { type: "search", placeholder: "Find a title", autocomplete: "off" });
  const option = (value, label) => node("option", { value }, label);
  const owner = node("select", {}, option("", "All owners"), option("mine", "Assigned to me"),
    option("unassigned", "Unassigned"));
  const desks = new Map(rows.map(({ module }) => [module.id, module.title]));
  const desk = node("select", {}, option("", "All desks"),
    [...desks].sort((a,b) => a[1].localeCompare(b[1])).map(([id, title]) => option(id, title)));
  const times = node("div", { class: "handoff-periods", role: "group", "aria-label": "Filter by date" });
  const chips = new Map();
  const count = node("p", { class: "fine handoff-count", role: "status", "aria-atomic": "true", tabindex: "-1" });
  const list = node("ul", { class: "list-plain", "aria-label": "Matching handoffs" });
  let period = "all", page = 0;
  function move(delta) {
    page += delta;
    render();
    count.focus();
  }
  const previous = button("Previous", () => move(-1), "small subtle");
  const next = button("Next", () => move(1), "small subtle");
  const position = node("span", { class: "fine" });
  const pages = node("div", { class: "actions handoff-pages" }, previous, position, next);
  function change() {
    page = 0;
    render();
  }
  const clear = button("Clear filters", () => {
    query.value = owner.value = desk.value = "";
    period = "all";
    change();
    query.focus();
  }, "small subtle");
  for (const key of periods.keys()) {
    const control = button("", () => { period = key; change(); }, "small subtle");
    chips.set(key, control);
    times.append(control);
  }
  query.addEventListener("input", change);
  owner.addEventListener("change", change);
  desk.addEventListener("change", change);
  panel.append(times, node("div", { class: "handoff-filters" },
    field("Record title", query), field("Owner", owner), field("Working desk", desk)),
    node("div", { class: "handoff-results" }, count, clear), list, pages);
  function render() {
    const term = query.value.trim().toLocaleLowerCase();
    const matches = rows.filter(({ item }) =>
      (!desk.value || desk.value === item.moduleId) &&
      (!owner.value || (owner.value === "mine" ? item.ownerId === actor : !item.ownerId)) &&
      (!term || item.title.toLocaleLowerCase().includes(term)));
    for (const [key, control] of chips) {
      const total = key === "all" ? matches.length : matches.filter(row => row.period === key).length;
      control.textContent = `${periods.get(key)} (${total})`;
      control.setAttribute("aria-pressed", String(key === period));
    }
    const results = period === "all" ? matches : matches.filter(row => row.period === period);
    const total = results.length;
    const start = page * PAGE_SIZE;
    const shown = results.slice(start, start + PAGE_SIZE);
    clear.hidden = !(query.value || owner.value || desk.value || period !== "all");
    count.textContent = total
      ? `Showing ${start + 1}–${start + shown.length} of ${total} ${total === 1 ? "handoff" : "handoffs"}`
      : "No handoffs match these filters.";
    list.hidden = !total;
    list.replaceChildren(...shown.map(({ item, module, dateField, period: when }) => {
      const date = dateField.type === "datetime" ? clock.format(new Date(item.date)) : formatDate(item.date);
      return node("li", {},
        node("div", { class: "row" }, link(item.title, recordHref(module.id, item.id)),
          tag(when === "next" ? "Upcoming" : periods.get(when), when === "today" ? "accent" : "")),
        node("small", {}, dateField.label + " · ", node("time", { datetime: item.date }, date)),
        node("small", {}, `${module.title} · ${stateLabel(module, item.status)} · ${ownerName(item.ownerId)}`),
        item.occurrence === true && ["volunteers", "events"].includes(module.id) && can(module, "write", role)
          ? link("Review places", "#participation/" + encodeURIComponent(item.id),
              { class: "handoff-roster", "aria-label": "Review places for " + item.title })
          : null);
    }));
    pages.hidden = total <= PAGE_SIZE;
    previous.disabled = page === 0;
    next.disabled = start + shown.length >= total;
    position.textContent = `Page ${page + 1} of ${Math.ceil(total / PAGE_SIZE)}`;
  }
  render();
  return { panel, total: rows.length };
}

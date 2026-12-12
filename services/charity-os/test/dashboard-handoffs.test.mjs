import test from "node:test";
import assert from "node:assert/strict";
import { dashboardHandoffs } from "../lib/dashboard-handoffs.mjs";
import { createHandler } from "../lib/handler.mjs";

const zone = "America/New_York";
const now = new Date("2026-11-02T01:40:00Z"); // Nov 1 in the workspace.
const task = (id, dueAt, status = "active") => ({
  id, moduleId: "projects", status, ownerId: "coordinator",
  data: { title: id, dueAt, notes: "Private field" },
});

test("today follows the organization across midnight and a repeated hour, mixed with date-only deadlines", () => {
  const { today, through, items } = dashboardHandoffs([
    task("first-next-day", "2026-11-02T05:00:00Z"),
    task("earlier", "2026-10-31T20:00:00-04:00"),
    task("after-horizon", "2026-11-09T05:00:00Z"),
    task("second-hour", "2026-11-01T01:30:00-05:00"),
    task("last-included", "2026-11-09T04:59:59Z"),
    task("first-hour", "2026-11-01T01:30:00-04:00"),
    task("today-in-the-org", "2026-11-02T02:10:00Z"),
    { id: "renew", moduleId: "memberships", status: "active", data: { title: "Renewal", renewalDate: "2026-11-01" } },
    task("oldest", "2026-09-01T00:00:00Z"),
  ], zone, now);
  assert.equal(today, "2026-11-01");
  assert.equal(through, "2026-11-08");
  assert.deepEqual(items.map(i => i.id), ["renew", "first-hour", "second-hour", "today-in-the-org",
    "first-next-day", "last-included", "earlier", "oldest"]);
  assert.equal(items[0].ownerId, null);
  assert.equal(JSON.stringify(items).includes("Private field"), false);
});

test("closed work, completed shifts, recorded consent, undated tasks and historical receipts stay out", () => {
  const startAt = now.toISOString();
  const rows = [
    task("done", startAt, "done"), task("unknown", null), task("missing", undefined),
    { moduleId: "volunteers", status: "completed", data: { startAt } },
    { moduleId: "volunteers", id: "shift", status: "assigned", data: { kind: "shift", title: "Shift", startAt } },
    { moduleId: "events", status: "cancelled", data: { startAt } },
    { moduleId: "communications", status: "active", data: { consentAt: startAt } },
    { moduleId: "assets", status: "received", data: { receivedDate: "2026-11-01" } },
    { moduleId: "grant-seeking", status: "submitted", data: { deadlineAt: startAt } },
    { moduleId: "reporting", status: "issued", data: { issueDate: "2026-11-01" } },
  ];
  assert.deepEqual(dashboardHandoffs(rows, zone, now).items.map(row => [row.id, row.occurrence]), [["shift", true]]);
});

test("the full workspace remains searchable even when the first 50 records are earlier tasks", () => {
  const rows = Array.from({ length: 1999 }, (_, n) => task("past-" + n, "2026-10-15T13:00:00Z"));
  rows.push(task("today", now.toISOString()));
  const { items } = dashboardHandoffs(rows, zone, now);
  assert.equal(items.length, 2000);
  assert.equal(items[0].id, "today");
  assert.equal(new Set(items.map(i => i.id)).size, rows.length);
});

test("the compact HTTP overview honors program, role and snapshot checks and excludes private fields", async () => {
  const created = new Date("2025-07-08T15:30:00Z");
  const snapshot = { ...task("same-program", created.toISOString(), "approved"),
    revision: 1, updatedAt: created.toISOString() };
  snapshot.data.programId = "my-program";
  snapshot.data.title = "Visible snapshot";
  const row = { id: snapshot.id, org_id: "unit", module_id: "projects", revision: 2, status: "review",
    created_at: created, updated_at: created, data: { ...snapshot.data, title: "Hidden revision" }, snapshot };
  const records = [
    row,
    { ...row, id: "hidden", snapshot: null },
    { ...row, id: "other-program", data: { ...row.data, programId: "outside" } },
    { ...row, id: "old-program", snapshot: { ...snapshot, data: { ...snapshot.data, programId: "outside" } } },
  ];
  const reader = { user_id: "person", role: "board_reader", program_ids: ["my-program"] };
  const connection = { async query(sql) {
    if (sql.startsWith("SELECT * FROM os_members")) return { rows: [reader] };
    if (sql.startsWith("SELECT * FROM os_orgs")) return { rows: [{ id: "unit", time_zone: zone }] };
    if (sql.startsWith("SELECT * FROM os_records")) return { rows: records };
    assert.fail("Unexpected query: " + sql);
  } };
  const handle = createHandler({
    settings: { origin: "https://fixture.invalid", secret: "x".repeat(40) },
    db: { tx: (_id, _org, cb) => cb(connection) },
    auth: { api: { getSession: () => ({ user: { id: "person" }, session: { id: "fixture" } }) } },
  });
  const url = "https://fixture.invalid/api/orgs/unit/dashboard";
  const response = await handle(new Request(url + "?view=handoffs"));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.counts.projects, 1);
  assert.equal(body.handoffs.timeZone, zone);
  assert.deepEqual(body.handoffs.items.map(i => i.title), ["Visible snapshot"]);
  assert.equal(body.recent[0].title, "Visible snapshot");
  assert.doesNotMatch(JSON.stringify(body), /Private field|Hidden revision|outside|my-program|other-program/);
  assert.equal("due" in body, false);
  const old = await (await handle(new Request(url))).json();
  assert.equal(old.due[0].data.title, "Visible snapshot");
});

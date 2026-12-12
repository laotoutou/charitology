import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { attendanceWorksheetDownload, attendanceWorksheetHtml, readAttendanceWorksheet } from "./attendance-worksheet.js";
import { learningTestDOM } from "./learning-test-dom.js";

function mountedWorksheet(t) {
  const packet = {
    format: "charitology-os-offline-events-attendance", version: 1, packetId: "a".repeat(32),
    coverage: "whole-occurrence", issueSeal: "a".repeat(43),
    occurrence: { moduleId: "events", kind: "session", startAt: "2026-01-01T12:00:00Z", endAt: "2026-01-01T14:00:00Z", timeZone: "UTC" },
    counts: { reportedAttendance: null, registeredCount: null, walkInCount: null },
  };
  const packetBase64 = Buffer.from(JSON.stringify(packet)).toString("base64");
  const { html, name } = attendanceWorksheetDownload({ ok: true, kind: "offline-worksheet", packetBase64 });
  assert.equal(name, "charity-os-attendance-aaaaaaaa.html");
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /<script src=|fetch\(|<link rel=/);
  assert.throws(() => attendanceWorksheetHtml({ ok: true, kind: "offline-worksheet", packetBase64: packetBase64 + '"' }));
  const dom = learningTestDOM();
  t.after(dom.restore);
  const elements = Object.fromEntries([...html.matchAll(/<([a-z]+)[^>]* id="([^"]+)"/g)].map(([, tag, id]) => {
    const element = dom.document.createElement(tag);
    element.validity = { badInput: false };
    return [id, element];
  }));
  const downloads = [], removed = [], names = [];
  const document = {
    querySelector: () => ({ content: packetBase64 }),
    getElementById: id => elements[id],
    createElement: tag => {
      if (tag !== "a") return dom.document.createElement(tag);
      return { click() { names.push(this.download); }, remove() {} };
    },
    body: { append() {} },
  };
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1], {
    document, TextDecoder, Blob, Uint8Array, atob, setTimeout: fn => fn(),
    URL: { createObjectURL: blob => { downloads.push(blob); return "blob:fictional"; }, revokeObjectURL: url => removed.push(url) },
  });
  const choose = async file => {
    elements.saved.files = [file];
    await elements.saved.emit("change");
  };
  const submit = () => elements.attendance.emit("submit");
  return { inputs: elements, packet, submit, downloads, names, removed, choose };
}

test("the generated offline HTML saves a sealed zero and leaves blank counts unknown", async t => {
  const { packet, inputs, submit, downloads, names, removed } = mountedWorksheet(t);
  inputs.reportedAttendance.value = "0";
  inputs.walkInCount.value = "1.5";
  await submit();
  assert.equal(downloads.length, 0);
  assert.match(inputs.status.textContent, /whole number/);
  inputs.walkInCount.value = "";
  await submit();
  assert.deepEqual(JSON.parse(await downloads[0].text()), { ...packet, counts: { ...packet.counts, reportedAttendance: 0 } });
  assert.equal(names[0], "charity-os-attendance-aaaaaaaa.json");
  assert.deepEqual(removed, ["blob:fictional"]);
  assert.match(inputs.schedule.textContent, /2026.* to .*2026.*UTC/);
});

test("offline recovery previews all counts before replacement, preserves unknowns and round-trips exact bytes", async t => {
  const { inputs, submit, downloads, choose } = mountedWorksheet(t);
  inputs.reportedAttendance.value = "0";
  inputs.registeredCount.value = "32";
  await submit();
  inputs.reportedAttendance.value = "9";
  inputs.walkInCount.value = "4";
  await choose(downloads[0]);
  assert.equal(inputs.comparison.hidden, false);
  assert.match(inputs.counts.textContent, /Attendance90Registrations3232Walk-ins4Unknown/);
  assert.equal(inputs.reportedAttendance.value, "9");
  await inputs.cancel.click();
  assert.equal(inputs.comparison.hidden, true);
  assert.equal(inputs.walkInCount.value, "4");
  await choose(downloads[0]);
  await inputs.apply.click();
  assert.equal(inputs.reportedAttendance.value, "0");
  assert.equal(inputs.registeredCount.value, "32");
  assert.equal(inputs.walkInCount.value, "");
  assert.equal(inputs.reportedAttendance.focused, true);
  await submit();
  assert.equal(await downloads[1].text(), await downloads[0].text());
});

test("wrong worksheet, ambiguous JSON, untrusted fields, bad counts and late files never replace current totals", async t => {
  const { inputs, packet, submit, downloads, choose } = mountedWorksheet(t);
  inputs.reportedAttendance.value = "44";
  await submit();
  const original = await downloads[0].text();
  inputs.reportedAttendance.value = "5";
  for (const file of [
    original.replace(packet.packetId, "b".repeat(32)),
    original.replace(packet.issueSeal, "z".repeat(43)),
    original.replace("2026-01-01", "2026-01-02"),
    original.replace('"reportedAttendance": 44', '"reportedAttendance": 1, "reportedAttendance": 44'),
    original.replace('"registeredCount": null', '"unexpected": 0, "registeredCount": null'),
    original.replace("44", "1.75"), original.replace("44", "-0"), original.replace("44", "1000000001"),
    "{}", "not JSON", "x".repeat(2049),
  ]) {
    await choose(new Blob([file]));
    assert.equal(inputs.comparison.hidden, true);
    await inputs.apply.click();
    assert.equal(inputs.reportedAttendance.value, "5");
  }
  let resolve;
  const pending = choose({ size: downloads[0].size, arrayBuffer: () => new Promise(done => { resolve = done; }) });
  await choose(new Blob(["invalid"]));
  resolve(await downloads[0].arrayBuffer());
  await pending;
  assert.equal(inputs.comparison.hidden, true);
  await choose(downloads[0]);
  inputs.reportedAttendance.value = "12";
  await inputs.reportedAttendance.emit("input");
  await inputs.apply.click();
  assert.equal(inputs.comparison.hidden, true);
  assert.equal(inputs.reportedAttendance.value, "12");
});

test("worksheet file recovery preserves the exact original bytes and rejects oversized files before reading", async () => {
  const raw = Uint8Array.from([0xef,0xbb,0xbf,0xff,0x0a]);
  const file = await readAttendanceWorksheet(new File([raw], "fictional-failed.json"));
  assert.equal(file.packetBase64, Buffer.from(raw).toString("base64"));
  assert.deepEqual(new Uint8Array(await file.original().arrayBuffer()), raw);
  await assert.rejects(readAttendanceWorksheet({
    size: 2049, arrayBuffer() { throw Error("An oversized file should never be read"); },
  }), /up to 2 KiB/);
});

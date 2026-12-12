const WORKSHEET_BYTES = 2048;
const WORKSHEET_FORMAT = "charitology-os-offline-events-attendance";

function base64Bytes(value) {
  if (typeof value !== "string" || !value.length || value.length > 4 * Math.ceil(WORKSHEET_BYTES / 3))
    throw new Error("The worksheet download could not be verified.");
  const binary = atob(value);
  if (binary.length > WORKSHEET_BYTES || btoa(binary) !== value)
    throw new Error("The worksheet download could not be verified.");
  return Uint8Array.from(binary, letter => letter.charCodeAt(0));
}

export async function readAttendanceWorksheet(file) {
  if (!file || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > WORKSHEET_BYTES)
    throw new Error("Choose one JSON worksheet up to 2 KiB. Your original file is kept.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length !== file.size) throw new Error("This file changed while it was being read. Choose it again.");
  const packetBase64 = btoa(String.fromCharCode(...bytes));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const fileSha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
  return Object.freeze({
    packetBase64,
    fileSha256,
    original: () => new Blob([bytes], { type: "application/json" }),
  });
}

export function saveAttendanceWorksheet(name, blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export function attendanceWorksheetHtml(response) {
  return attendanceWorksheetDownload(response).html;
}

export function attendanceWorksheetDownload(response) {
  if (response?.ok !== true || response.kind !== "offline-worksheet")
    throw new Error("The worksheet download could not be verified.");
  const { packetBase64 } = response;
  const packet = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(base64Bytes(packetBase64)));
  if (packet?.format !== WORKSHEET_FORMAT || packet.version !== 1 ||
      !/^[a-f0-9]{32}$/.test(packet.packetId ?? "") ||
      typeof packet.issueSeal !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(packet.issueSeal) ||
      packet.occurrence?.moduleId !== "events" || packet.occurrence.kind !== "session" ||
      !["reportedAttendance", "registeredCount", "walkInCount"].every(key => packet.counts?.[key] === null))
    throw new Error("The blank Events worksheet could not be verified.");
  const script = "(" + runOfflineWorksheet.toString() + ")();";
  const name = "charity-os-attendance-" + packet.packetId.slice(0, 8) + ".html";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="worksheet" content="${packetBase64}">
<title>Charity OS attendance worksheet</title>
<style>
html{color-scheme:light dark;--paper:#f6f3ec;--ink:#1a1915;--accent:#8b1e2d;--line:#c2bbaa}
@media(prefers-color-scheme:dark){html{--paper:#1a1916;--ink:#efebe3;--accent:#ee98a2;--line:#635d53}}
body{background:var(--paper);color:var(--ink);font:1rem/1.55 system-ui,sans-serif;max-width:38rem;margin:auto;padding:1.25rem;overflow-wrap:anywhere}
h1{font:600 clamp(1.75rem,6vw,2.5rem)/1.1 Georgia,serif;margin:.5rem 0}
header{font-weight:600;color:var(--accent)}
label{display:block;margin:.85rem 0}input,button,summary{font:inherit;padding:.55rem;box-sizing:border-box;min-height:44px;max-width:100%}
input{display:block;margin-top:.3rem;width:100%}button,summary{cursor:pointer;font-weight:600}
button{margin-top:.35rem;border:1px solid var(--accent);border-radius:.35rem;color:var(--accent);background:transparent}
button[type=submit],#apply{color:var(--paper);background:var(--accent)}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
details{margin:1.25rem 0;padding:.4rem .75rem;border:1px solid var(--line);border-radius:.35rem}
summary{padding-inline:0}table{width:100%;font-size:.92rem;border-collapse:collapse}th,td{text-align:left;padding:.5rem .25rem;border-bottom:1px solid var(--line)}
</style>
</head><body>
<header>Charity OS · Offline worksheet ${packet.packetId.slice(0, 8)}</header>
<h1>Record whole-event attendance</h1>
<p id="schedule"></p>
<details id="recovery">
<summary>Continue from a saved JSON file</summary>
<p>Choose a file saved by this exact worksheet. Review the totals before replacing your entries. This works offline. Charity OS checks the session again when you return online.</p>
<label>Saved worksheet JSON<input id="saved" type="file" accept=".json,application/json"></label>
<p id="review-status" role="status" aria-atomic="true"></p>
<div id="comparison" hidden>
<table><caption>Review all three totals</caption>
<thead><tr><th scope="col">Count</th><th scope="col">Here</th><th scope="col">Saved</th></tr></thead>
<tbody id="counts"></tbody></table>
<button type="button" id="apply">Replace entries with saved totals</button>
<button type="button" id="cancel">Keep current entries</button>
</div>
</details>
<p>Use 0 when you counted zero people. Leave unknown counts blank. Save a JSON file before closing this page. Keep the original HTML to reopen your counts later.</p>
<form id="attendance">
<label>Total attendance<input id="reportedAttendance" type="number" min="0" max="1000000000" step="1" inputmode="numeric"></label>
<label>Total registrations (optional)<input id="registeredCount" type="number" min="0" max="1000000000" step="1" inputmode="numeric"></label>
<label>Walk-ins (optional)<input id="walkInCount" type="number" min="0" max="1000000000" step="1" inputmode="numeric"></label>
<button type="submit">Save worksheet JSON</button>
</form>
<p id="status" role="status">When you are online, open the same event in Charity OS and review the saved JSON file.</p>
<noscript>Enable JavaScript to save the worksheet from this offline page.</noscript>
<script>${script}</script>
</body></html>`;
  return { name, html };
}

function runOfflineWorksheet() {
  const encoded = document.querySelector('meta[name="worksheet"]').content;
  const packet = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(encoded), letter => letter.charCodeAt(0)),
  ));
  const { startAt, endAt, timeZone } = packet.occurrence;
  const schedule = document.getElementById("schedule");
  const clock = new Intl.DateTimeFormat(undefined, {
    timeZone, year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "shortOffset",
  });
  schedule.textContent = clock.format(new Date(startAt)) + " to " + clock.format(new Date(endAt)) + " · " + timeZone;
  const status = document.getElementById("status");
  const keys = ["reportedAttendance", "registeredCount", "walkInCount"];
  const saved = document.getElementById("saved");
  const review = document.getElementById("review-status");
  const comparison = document.getElementById("comparison");
  const rows = document.getElementById("counts");
  const values = () => keys.map(key => document.getElementById(key).value);
  let selection = 0, candidate = null;
  function clearReview(message, keepFile = false) {
    selection++;
    candidate = null;
    if (!keepFile) saved.value = "";
    comparison.hidden = true;
    rows.replaceChildren();
    review.textContent = message;
  }
  saved.addEventListener("change", async () => {
    const file = saved.files?.[0];
    clearReview("", true);
    const current = selection;
    if (!file) return;
    if (file.size < 1 || file.size > 2048) {
      clearReview("Choose a saved worksheet JSON file up to 2 KiB.");
      return;
    }
    review.textContent = "Checking the file on this device…";
    try {
      const bytes = await file.arrayBuffer();
      if (current !== selection) return;
      if (bytes.byteLength !== file.size) throw new Error();
      const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      const data = JSON.parse(raw);
      const counts = {};
      for (const key of keys) {
        const value = data.counts[key];
        if (value !== null && (!Number.isSafeInteger(value) || value < 0 || value > 1000000000)) throw new Error();
        counts[key] = value;
      }
      // Recreate the exact output this worksheet would have saved. Reject
      // another issue, ambiguous JSON, extra fields or changes to session data.
      if (JSON.stringify({ ...packet, counts }, null, 2) + "\n" !== raw) throw new Error();
      const before = values();
      keys.forEach((key, index) => {
        const row = document.createElement("tr");
        const label = document.createElement("th");
        label.scope = "row";
        label.textContent = ["Attendance", "Registrations", "Walk-ins"][index];
        const here = document.createElement("td"), incoming = document.createElement("td");
        here.textContent = document.getElementById(key).validity.badInput ? "Invalid" : before[index] || "Unknown";
        incoming.textContent = String(counts[key] ?? "Unknown");
        row.append(label, here, incoming);
        rows.append(row);
      });
      candidate = { counts, before };
      comparison.hidden = false;
      review.textContent = "File matches this worksheet. Unknown totals will leave boxes blank.";
    } catch {
      if (current === selection) clearReview("Use the original JSON saved by this worksheet. Your entries are unchanged.");
    }
  });
  document.getElementById("apply").addEventListener("click", () => {
    if (!candidate) return;
    if (values().some((value, i) => value !== candidate.before[i])) {
      clearReview("Your entries changed. Choose the saved file again to compare.");
      saved.focus();
      return;
    }
    for (const key of keys) document.getElementById(key).value = String(candidate.counts[key] ?? "");
    clearReview("");
    document.getElementById("recovery").open = false;
    status.textContent = "Saved totals restored on this device. Check the entries and save a new JSON file if you make changes.";
    document.getElementById("reportedAttendance").focus();
  });
  document.getElementById("cancel").addEventListener("click", () => {
    clearReview("Your entries are unchanged.");
    saved.focus();
  });
  for (const key of keys) document.getElementById(key).addEventListener("input", () => {
    clearReview(review.textContent ? "Choose the saved file again to compare it with your current entries." : "");
    status.textContent = "Save a JSON file to keep your latest entries.";
  });
  document.getElementById("attendance").addEventListener("submit", event => {
    event.preventDefault();
    const counts = {};
    for (const key of keys) {
      const field = document.getElementById(key);
      if (field.validity.badInput || (field.value !== "" && !/^[0-9]{1,10}$/.test(field.value))) {
        status.textContent = "Enter a whole number from 0 through 1,000,000,000 or leave the box blank.";
        field.focus();
        return;
      }
      const count = field.value === "" ? null : Number(field.value);
      if (count !== null && count > 1000000000) {
        status.textContent = "Use at most 1,000,000,000 in each box.";
        field.focus();
        return;
      }
      counts[key] = count;
    }
    const blob = new Blob([JSON.stringify({ ...packet, counts }, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "charity-os-attendance-" + packet.packetId.slice(0, 8) + ".json";
    document.body.append(anchor);
    try { anchor.click(); }
    finally {
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    status.textContent = "Your browser has the worksheet download. Keep this JSON and review it in Charity OS when you are online.";
  });
}

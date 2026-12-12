// Popup: the full Giver's Checklist and a lookup pre-filled from the current
// tab's title. activeTab means the extension sees the tab only when you click it.
const SITE_SETTING = "__CHARITOLOGY_SITE__";
const SITE = SITE_SETTING.startsWith("__")
  ? "https://charitology.com"
  : SITE_SETTING;
const api = globalThis.browser ?? globalThis.chrome;

const list = document.getElementById("checklist");
const count = document.getElementById("count");
const input = document.getElementById("q");
const topic = document.getElementById("topic");
const questions = document.getElementById("questions");
const copy = document.getElementById("copy");
const copyStatus = document.getElementById("copy-status");
const review = document.getElementById("open-review");
const rows = [];
// Keep this order aligned with the IDs in src/data/checklist.json. Each
// follow-up turns a broad checklist item into one question someone can ask.
const prompts = [
  ["priorities", "Which part of the problem would this gift address?"],
  ["funding", "What would change if this gift did not arrive?"],
  ["outcomes", "What changed for people, and how was that measured?"],
  [
    "outcomes",
    "How can people report a problem, and who acts on that feedback?",
  ],
  ["priorities", "How did people affected by the issue help choose this work?"],
  [
    "funding",
    "What does it cost to achieve one result, including support costs?",
  ],
  ["funding", "Could the team move the money if needs change?"],
  ["outcomes", "How long did the change last, and when was it last checked?"],
  [
    "priorities",
    "How many people need this help, and how many can be reached?",
  ],
  ["funding", "What funding is already committed, and what gap remains?"],
];
let queryEdited = false;
input.addEventListener("input", () => {
  queryEdited = true;
  document.getElementById("lookup-manual").hidden = true;
});
document.getElementById("method").href = `${SITE}/method/#checklist`;
const coverageLink = document.getElementById("coverage");
if (coverageLink) coverageLink.href = `${SITE}/record/charity-index/coverage/`;

function renderChecklist(items) {
  for (const [index, item] of items.entries()) {
    const li = document.createElement("li");
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", updateChecklist);
    const q = document.createElement("span");
    q.className = "q";
    q.textContent = item.question;
    const detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent = item.detail;
    label.append(box, q);
    li.append(label, detail);
    list.append(li);
    const [group, prompt] = prompts[index] ?? ["all", item.question];
    rows.push({ li, box, group, prompt });
  }
  document.getElementById("controls").hidden = rows.length === 0;
  updateChecklist();
}

function updateChecklist() {
  const filter = topic.value || "all";
  const visible = rows.filter(({ li, group }) => {
    li.hidden = filter !== "all" && filter !== group;
    return !li.hidden;
  });
  const open = visible.filter(({ box }) => !box.checked);
  count.textContent = `${visible.length - open.length} of ${visible.length} answered`;
  document.getElementById("open-summary").textContent = open.length
    ? `Review ${open.length} open ${open.length === 1 ? "question" : "questions"}`
    : "All questions in this view are checked";
  questions.value = open
    .map(({ prompt }, i) => `${i + 1}. ${prompt}`)
    .join("\n\n");
  copyStatus.textContent = "";
  copy.hidden =
    questions.hidden =
    document.getElementById("copy-help").hidden =
      open.length === 0;
  if (open.length === 0) {
    review.open = false;
    copyStatus.textContent = "Uncheck an item to return it to your list.";
  }
}

topic.addEventListener("change", updateChecklist);
copy.addEventListener("click", async () => {
  const text = questions.value;
  if (!text || copy.disabled) return;
  copy.disabled = true;
  try {
    await navigator.clipboard.writeText(text);
    if (text === questions.value) copyStatus.textContent = "Questions copied.";
  } catch {
    if (text !== questions.value) return;
    questions.focus();
    questions.select();
    copyStatus.textContent =
      "Use your device’s Copy command on the selected text.";
  } finally {
    copy.disabled = false;
  }
});

// Never inspect the current URL or read a list of hidden sites. Restore only
// the host explicitly selected from the same four hosts as the manifest.
const restore = document.getElementById("restore");
const host = document.getElementById("host");
const restored = document.getElementById("restore-status");
host.addEventListener("change", () => {
  restored.textContent = "";
});
restore.addEventListener("click", async () => {
  if (restore.disabled) return;
  const name = host.value;
  if (
    ![
      "www.gofundme.com",
      "gofundme.com",
      "www.justgiving.com",
      "www.every.org",
    ].includes(name)
  )
    return;
  restore.disabled = host.disabled = true;
  try {
    await api.storage.local.remove(`hidden:${name}`);
    restored.textContent = `Reload a supported page on ${name} to see the card.`;
  } catch {
    restored.textContent =
      "Could not restore this card. Check extension access and try again.";
  } finally {
    restore.disabled = host.disabled = false;
  }
});

fetch("checklist.json")
  .then((r) => r.json())
  .then(renderChecklist)
  .catch(() => {
    count.textContent = "Checklist unavailable";
  });

(async () => {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const title = (tab?.title ?? "")
      .replace(/\s*[|·–—-]\s*(GoFundMe|JustGiving|Every\.org).*$/i, "")
      .replace(/^(Donate to|Fundraiser for|Fundraiser by [^:]+:)\s*/i, "")
      .trim();
    // Keep complete Unicode code points within the local lookup's 120-unit cap.
    let bounded = "";
    for (const point of title) {
      if (bounded.length + point.length > 120) break;
      const code = point.codePointAt(0);
      bounded += code >= 0xd800 && code <= 0xdfff ? "\uFFFD" : point;
    }
    if (!queryEdited) input.value = bounded;
  } catch {
    /* no tab access: leave the field empty */
  }
  if (
    !queryEdited &&
    (!document.activeElement ||
      document.activeElement.tagName === "BODY" ||
      document.activeElement === input)
  ) {
    input.focus();
    input.select();
  }
})();

let opening = false;
document.getElementById("lookup").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (opening) return;
  const status = document.getElementById("lookup-status");
  const manual = document.getElementById("lookup-manual");
  manual.hidden = true;
  const submittedText = input.value;
  const q = submittedText.trim();
  if (q.length > 120) {
    status.textContent =
      "Use at most 120 characters. Your text has not been sent.";
    return;
  }
  let url;
  try {
    // Fragments are consumed locally; the HTTP query remains empty.
    url = `${SITE}/tools/charity-lookup/${q ? `#q=${encodeURIComponent(q)}` : ""}`;
  } catch {
    status.textContent =
      "This text contains an invalid character. Edit it and try again.";
    return;
  }
  manual.href = url;
  opening = true;
  status.textContent = "Opening the lookup…";
  try {
    if (!api?.tabs?.create) throw new Error("Tab access unavailable");
    await api.tabs.create({ url });
    window.close();
  } catch {
    if (input.value === submittedText) {
      status.textContent =
        "Could not open a new tab. Your text is still here; try the direct link.";
      manual.hidden = false;
    } else {
      status.textContent =
        "Opening failed after the text changed. Submit the current text again.";
    }
  } finally {
    opening = false;
  }
});

import { DEFAULT_DATA, analyzeCanvas } from "./constructCanvas.js";

const storageKey = "construct-canvas:v1";

const fields = {
  projectTitle: document.querySelector("#projectTitle"),
  question: document.querySelector("#questionInput"),
  constructs: document.querySelector("#constructInput"),
  context: document.querySelector("#contextInput")
};

const els = {
  buildButton: document.querySelector("#buildButton"),
  sampleButton: document.querySelector("#sampleButton"),
  resetButton: document.querySelector("#resetButton"),
  copyButton: document.querySelector("#copyButton"),
  downloadMarkdownButton: document.querySelector("#downloadMarkdownButton"),
  downloadCsvButton: document.querySelector("#downloadCsvButton"),
  scoreValue: document.querySelector("#scoreValue"),
  rowCount: document.querySelector("#rowCount"),
  gapCount: document.querySelector("#gapCount"),
  scoreLabel: document.querySelector("#scoreLabel"),
  summaryText: document.querySelector("#summaryText"),
  statusText: document.querySelector("#statusText"),
  mapBoard: document.querySelector("#mapBoard"),
  variableTableBody: document.querySelector("#variableTableBody"),
  gapList: document.querySelector("#gapList"),
  promptGrid: document.querySelector("#promptGrid"),
  exportPreview: document.querySelector("#exportPreview")
};

let latestAnalysis = null;

loadInitialState();
render();

els.buildButton.addEventListener("click", () => {
  render();
  saveState();
});

els.sampleButton.addEventListener("click", () => {
  setFields(DEFAULT_DATA);
  render("Loaded the sample canvas.");
  saveState();
});

els.resetButton.addEventListener("click", () => {
  setFields({ projectTitle: "", question: "", constructs: "", context: "" });
  render("Cleared local inputs.");
  localStorage.removeItem(storageKey);
});

for (const field of Object.values(fields)) {
  field.addEventListener("input", () => {
    render();
    saveState();
  });
}

els.copyButton.addEventListener("click", async () => {
  await copyMarkdown();
});

els.downloadMarkdownButton.addEventListener("click", () => {
  downloadFile(`${fileSlug() || "construct-canvas"}.md`, latestAnalysis.markdown, "text/markdown");
});

els.downloadCsvButton.addEventListener("click", () => {
  downloadFile(`${fileSlug() || "construct-canvas"}-variables.csv`, latestAnalysis.csv, "text/csv");
});

function loadInitialState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    setFields(saved && Object.keys(saved).length ? saved : DEFAULT_DATA);
  } catch {
    setFields(DEFAULT_DATA);
  }
}

function currentData() {
  return {
    projectTitle: fields.projectTitle.value,
    question: fields.question.value,
    constructs: fields.constructs.value,
    context: fields.context.value
  };
}

function setFields(data) {
  fields.projectTitle.value = data.projectTitle || "";
  fields.question.value = data.question || "";
  fields.constructs.value = data.constructs || "";
  fields.context.value = data.context || "";
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(currentData()));
}

function render(message = "") {
  latestAnalysis = analyzeCanvas(currentData());

  els.scoreValue.textContent = String(latestAnalysis.score);
  els.rowCount.textContent = String(latestAnalysis.rows.length);
  els.gapCount.textContent = String(latestAnalysis.gaps.length);
  els.scoreLabel.textContent = latestAnalysis.scoreLabel;
  els.summaryText.textContent = latestAnalysis.summary;
  els.statusText.textContent = message || `Canvas updated with ${latestAnalysis.rows.length} construct(s).`;
  els.exportPreview.value = latestAnalysis.markdown;

  renderMap(latestAnalysis);
  renderTable(latestAnalysis.rows);
  renderGaps(latestAnalysis.gaps);
  renderPrompts(latestAnalysis.prompts);
}

function renderMap(analysis) {
  const groups = [
    ["Context", analysis.rows.filter((row) => row.role === "context")],
    ["Predictors", analysis.rows.filter((row) => row.role === "predictor" || row.role === "moderator")],
    ["Controls", analysis.rows.filter((row) => row.role === "control" || row.role === "mediator")],
    ["Outcomes", analysis.rows.filter((row) => row.role === "outcome")]
  ];

  els.mapBoard.innerHTML = groups
    .map(([label, rows]) => {
      const chips = rows.length
        ? rows.map((row) => `<span class="chip">${escapeHtml(row.construct || "Unnamed")}</span>`).join("")
        : `<span class="chip muted">Not marked</span>`;
      return `<div class="map-lane"><strong>${label}</strong><div>${chips}</div></div>`;
    })
    .join('<div class="map-arrow" aria-hidden="true">→</div>');
}

function renderTable(rows) {
  if (!rows.length) {
    els.variableTableBody.innerHTML =
      '<tr><td colspan="5" class="empty">No construct rows yet.</td></tr>';
    return;
  }
  els.variableTableBody.innerHTML = rows
    .map(
      (row) => `<tr data-testid="variable-row">
        <td>${escapeHtml(row.construct || "Unnamed")}</td>
        <td><span class="role role--${row.role}">${escapeHtml(row.role)}</span></td>
        <td>${escapeHtml(row.measure || "Missing")}</td>
        <td>${escapeHtml(row.direction || "Not stated")}</td>
        <td>${row.flags.length ? row.flags.map((flag) => `<span class="flag">${escapeHtml(flag)}</span>`).join("") : '<span class="ok">ok</span>'}</td>
      </tr>`
    )
    .join("");
}

function renderGaps(gaps) {
  els.gapList.innerHTML = gaps.length
    ? gaps.map((gap) => `<li>${escapeHtml(gap)}</li>`).join("")
    : '<li class="ok">No major structural gaps detected by the checklist.</li>';
}

function renderPrompts(prompts) {
  els.promptGrid.innerHTML = prompts
    .map(
      (prompt) => `<article class="prompt-card">
        <strong>${escapeHtml(prompt.category)}</strong>
        <p>${escapeHtml(prompt.text)}</p>
      </article>`
    )
    .join("");
}

async function copyMarkdown() {
  const text = latestAnalysis.markdown;
  try {
    await navigator.clipboard.writeText(text);
    els.statusText.textContent = "Markdown copied.";
  } catch {
    els.exportPreview.focus();
    els.exportPreview.select();
    document.execCommand("copy");
    els.statusText.textContent = "Markdown selected for copying.";
  }
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  els.statusText.textContent = `Downloaded ${filename}.`;
}

function fileSlug() {
  return (fields.projectTitle.value || "construct-canvas")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 64);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

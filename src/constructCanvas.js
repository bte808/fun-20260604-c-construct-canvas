export const DEFAULT_DATA = {
  projectTitle: "Error-reflection logs and transfer problem gains",
  question:
    "In a 10-week statistics course, do weekly error-reflection logs predict improvement on transfer problems after controlling for prior quiz score?",
  constructs:
    [
      "error reflection quality | predictor | rubric score from weekly learning log | higher quality -> larger gain | coded from student-owned practice notes",
      "prior quiz score | control | average score across the first two quizzes | adjusts baseline skill | numeric course artifact",
      "transfer problem gain | outcome | posttest minus pretest on unfamiliar word problems | primary learning outcome | example score, not real course data",
      "workshop attendance | control | count of optional problem-solving sessions attended | adjusts exposure | recorded weekly"
    ].join("\n"),
  context:
    "Example-only classroom research plan. Unit of analysis is one student. Sample is 32 students in one course section. The notes are anonymized before coding. Timeline: quiz baseline in weeks 1-2, reflection logs in weeks 3-9, transfer posttest in week 10."
};

const ROLE_ALIASES = new Map([
  ["predictor", "predictor"],
  ["independent", "predictor"],
  ["exposure", "predictor"],
  ["cause", "predictor"],
  ["x", "predictor"],
  ["outcome", "outcome"],
  ["dependent", "outcome"],
  ["response", "outcome"],
  ["y", "outcome"],
  ["control", "control"],
  ["covariate", "control"],
  ["confound", "control"],
  ["confounder", "control"],
  ["moderator", "moderator"],
  ["mediator", "mediator"],
  ["context", "context"],
  ["sample", "context"]
]);

const VAGUE_TERMS = [
  "understand",
  "understanding",
  "engagement",
  "quality",
  "better",
  "improve",
  "learning",
  "motivation",
  "success",
  "performance",
  "effective"
];

export function normalizeInput(data = {}) {
  return {
    projectTitle: String(data.projectTitle || "").trim(),
    question: String(data.question || "").trim(),
    constructs: String(data.constructs || "").trim(),
    context: String(data.context || "").trim()
  };
}

export function parseConstructs(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const delimiter = line.includes("|") ? "|" : line.includes("\t") ? "\t" : ",";
      const parts = line.split(delimiter).map((part) => part.trim());
      const [construct = "", role = "", measure = "", direction = "", notes = ""] = parts;
      return buildRow({
        id: `v${index + 1}`,
        construct,
        originalRole: role,
        role: normalizeRole(role),
        measure,
        direction,
        notes,
        raw: line
      });
    });
}

export function analyzeCanvas(data) {
  const normalized = normalizeInput(data);
  const rows = parseConstructs(normalized.constructs);
  const counts = countRoles(rows);
  const gaps = collectGaps(normalized, rows, counts);
  const prompts = buildPrompts(normalized, rows, counts);
  const score = scoreCanvas(normalized, rows, counts, gaps);
  const summary = summarize(normalized, rows, counts, gaps, score);

  return {
    ...normalized,
    rows,
    counts,
    gaps,
    prompts,
    score,
    scoreLabel: scoreLabel(score),
    summary,
    markdown: exportMarkdown({
      ...normalized,
      rows,
      counts,
      gaps,
      prompts,
      score,
      scoreLabel: scoreLabel(score),
      summary
    }),
    csv: exportCsv(rows)
  };
}

export function exportMarkdown(analysis) {
  const lines = [
    `# ${analysis.projectTitle || "Construct Canvas"}`,
    "",
    `Readiness: ${analysis.score}/100 (${analysis.scoreLabel})`,
    "",
    "## Research question",
    analysis.question || "Not supplied.",
    "",
    "## Sample, context, and design notes",
    analysis.context || "Not supplied.",
    "",
    "## Operational definitions",
    "| Construct | Role | Measure | Expected direction | Notes | Flags |",
    "| --- | --- | --- | --- | --- | --- |"
  ];

  for (const row of analysis.rows) {
    lines.push(
      `| ${cell(row.construct)} | ${cell(row.role)} | ${cell(row.measure)} | ${cell(row.direction)} | ${cell(row.notes)} | ${cell(row.flags.join("; ") || "ok")} |`
    );
  }

  lines.push("", "## Design gaps");
  if (analysis.gaps.length) {
    for (const gap of analysis.gaps) lines.push(`- ${gap}`);
  } else {
    lines.push("- No major structural gaps detected by the checklist.");
  }

  lines.push("", "## Validity prompts");
  for (const prompt of analysis.prompts) {
    lines.push(`- ${prompt.category}: ${prompt.text}`);
  }

  lines.push(
    "",
    "## Use boundary",
    "This canvas is a planning aid for study design discussion. It does not validate a causal claim, replace a methods textbook, or certify data quality."
  );

  return lines.join("\n");
}

export function exportCsv(rows) {
  const header = ["construct", "role", "measure", "direction", "notes", "flags"];
  const body = rows.map((row) =>
    [row.construct, row.role, row.measure, row.direction, row.notes, row.flags.join("; ")].map(csvCell).join(",")
  );
  return [header.join(","), ...body].join("\n");
}

function buildRow(row) {
  const flags = [];
  if (!row.construct) flags.push("missing construct");
  if (!row.originalRole) flags.push("missing role");
  if (row.role === "unknown") flags.push("unknown role");
  if (!row.measure) flags.push("missing measure");
  if (hasVagueTerm(row.construct) && row.measure.length < 18) flags.push("vague construct needs observable measure");
  if ((row.role === "predictor" || row.role === "outcome") && !row.direction) {
    flags.push("missing expected direction");
  }
  if (row.measure && !/[0-9]|score|scale|count|rubric|rate|time|category|coded|survey|test|pre|post/i.test(row.measure)) {
    flags.push("measure may need unit or scale");
  }
  return { ...row, flags };
}

function normalizeRole(role) {
  const key = String(role || "").trim().toLowerCase();
  return ROLE_ALIASES.get(key) || "unknown";
}

function countRoles(rows) {
  const counts = {
    predictor: 0,
    outcome: 0,
    control: 0,
    moderator: 0,
    mediator: 0,
    context: 0,
    unknown: 0
  };
  for (const row of rows) counts[row.role] = (counts[row.role] || 0) + 1;
  return counts;
}

function collectGaps(data, rows, counts) {
  const gaps = [];
  if (data.question.length < 24) gaps.push("Research question is too short to anchor variables.");
  if (!/[?]/.test(data.question)) gaps.push("Research question does not read like a checkable question.");
  if (rows.length < 2) gaps.push("Add at least one predictor and one outcome.");
  if (!counts.predictor) gaps.push("No predictor or exposure is marked.");
  if (!counts.outcome) gaps.push("No outcome or response variable is marked.");
  if (!counts.control) gaps.push("No control or confounder is listed.");
  if (!/(sample|participant|student|case|unit|dataset|section|class|patient|respondent|observation)/i.test(data.context)) {
    gaps.push("Sample or unit of analysis is not explicit.");
  }
  if (!/(week|month|before|after|pre|post|baseline|timeline|longitudinal|cross-sectional|session)/i.test(data.context)) {
    gaps.push("Timing or study sequence is not explicit.");
  }

  const missingMeasures = rows.filter((row) => !row.measure).length;
  if (missingMeasures) gaps.push(`${missingMeasures} construct(s) lack an operational measure.`);

  const vagueRows = rows.filter((row) => row.flags.includes("vague construct needs observable measure"));
  if (vagueRows.length) gaps.push("Some broad constructs need a more observable measurement rule.");

  const unknownRoles = rows.filter((row) => row.role === "unknown").length;
  if (unknownRoles) gaps.push(`${unknownRoles} row(s) use an unrecognized role label.`);

  if (!/(ethic|privacy|anonym|consent|de-ident|irb|permission)/i.test(data.context)) {
    gaps.push("Ethics, consent, privacy, or de-identification notes are missing.");
  }
  return gaps;
}

function buildPrompts(data, rows, counts) {
  const prompts = [];
  const firstVague = rows.find((row) => hasVagueTerm(`${row.construct} ${row.measure}`));
  prompts.push({
    category: "Construct validity",
    text: firstVague
      ? `For "${firstVague.construct}", what would two independent observers record in the same way?`
      : "Name the observable behavior, artifact, or score that represents each construct."
  });
  prompts.push({
    category: "Internal validity",
    text: counts.control
      ? "Check whether each control is measured before the outcome and is not accidentally caused by the predictor."
      : "List one plausible confounder and how it will be observed before interpreting the predictor."
  });
  prompts.push({
    category: "External validity",
    text: /sample|participant|student|case|unit|dataset|section|class/i.test(data.context)
      ? "State which learners, materials, or settings this sample should not be generalized beyond."
      : "Define the population or course setting before sharing the design as reusable evidence."
  });
  prompts.push({
    category: "Analysis plan",
    text: counts.predictor && counts.outcome
      ? "Write the smallest comparison or model that links the predictor to the outcome and names the unit of analysis."
      : "First identify at least one predictor-outcome pair; then choose a descriptive comparison or model."
  });

  for (const row of rows.filter((entry) => entry.flags.length).slice(0, 3)) {
    prompts.push({
      category: "Row repair",
      text: `Repair "${row.construct || row.raw}" by addressing: ${row.flags.join(", ")}.`
    });
  }
  return prompts;
}

function scoreCanvas(data, rows, counts, gaps) {
  let score = 12;
  if (data.projectTitle.length >= 8) score += 8;
  if (data.question.length >= 40) score += 14;
  if (/[?]/.test(data.question)) score += 6;
  if (counts.predictor) score += 12;
  if (counts.outcome) score += 14;
  if (counts.control) score += 8;
  if (/(sample|participant|student|case|unit|dataset|section|class|observation)/i.test(data.context)) score += 10;
  if (/(week|month|before|after|pre|post|baseline|timeline|session)/i.test(data.context)) score += 8;
  if (/(ethic|privacy|anonym|consent|de-ident|irb|permission)/i.test(data.context)) score += 6;

  const rowCompleteness = rows.length
    ? rows.reduce((total, row) => total + (row.flags.length ? Math.max(0, 4 - row.flags.length) : 5), 0) / rows.length
    : 0;
  score += Math.round(rowCompleteness * 4);
  score -= Math.max(0, gaps.length - 2) * 4;
  return Math.max(0, Math.min(100, score));
}

function scoreLabel(score) {
  if (score >= 82) return "Strong draft";
  if (score >= 62) return "Workable draft";
  if (score >= 38) return "Needs sharpening";
  return "Early sketch";
}

function summarize(data, rows, counts, gaps, score) {
  const pieces = [];
  if (counts.predictor && counts.outcome) pieces.push(`${counts.predictor} predictor(s) linked to ${counts.outcome} outcome(s)`);
  if (counts.control) pieces.push(`${counts.control} control(s) named`);
  if (gaps.length) pieces.push(`${gaps.length} checklist gap(s) remain`);
  if (!rows.length) pieces.push("add variables to begin");
  return `${scoreLabel(score)}: ${pieces.join("; ") || "ready for methods discussion"}.`;
}

function hasVagueTerm(text) {
  const lower = String(text || "").toLowerCase();
  return VAGUE_TERMS.some((term) => lower.includes(term));
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function cell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\n/g, " ")
    .trim();
}

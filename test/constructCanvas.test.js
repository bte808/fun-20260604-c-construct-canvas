import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DATA,
  analyzeCanvas,
  exportCsv,
  exportMarkdown,
  parseConstructs
} from "../src/constructCanvas.js";

test("parses pipe-delimited construct rows", () => {
  const rows = parseConstructs("motivation | predictor | weekly survey score | positive | student self-report");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].construct, "motivation");
  assert.equal(rows[0].role, "predictor");
  assert.equal(rows[0].measure, "weekly survey score");
});

test("default canvas is a strong methods-planning draft", () => {
  const analysis = analyzeCanvas(DEFAULT_DATA);
  assert.equal(analysis.rows.length, 4);
  assert.equal(analysis.counts.predictor, 1);
  assert.equal(analysis.counts.outcome, 1);
  assert.ok(analysis.score >= 82);
  assert.ok(analysis.markdown.includes("Operational definitions"));
});

test("flags missing outcomes and vague measures", () => {
  const analysis = analyzeCanvas({
    projectTitle: "Vague course idea",
    question: "Does engagement help?",
    constructs: "engagement | predictor | | positive | weekly class",
    context: "Students in one course."
  });
  assert.ok(analysis.gaps.some((gap) => gap.includes("No outcome")));
  assert.ok(analysis.rows[0].flags.includes("missing measure"));
  assert.ok(analysis.score < 70);
});

test("exports markdown and csv without losing flagged rows", () => {
  const analysis = analyzeCanvas(DEFAULT_DATA);
  const markdown = exportMarkdown(analysis);
  const csv = exportCsv(analysis.rows);
  assert.ok(markdown.includes("Validity prompts"));
  assert.ok(csv.startsWith("construct,role,measure"));
  assert.ok(csv.includes("transfer problem gain"));
});

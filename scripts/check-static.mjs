import fs from "node:fs";
import path from "node:path";
import { DEFAULT_DATA, analyzeCanvas, exportMarkdown } from "../src/constructCanvas.js";

const root = process.cwd();
const required = [
  "index.html",
  "src/app.js",
  "src/constructCanvas.js",
  "src/styles.css",
  "README.md",
  "LICENSE",
  "favicon.svg"
];

const failures = [];
for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) failures.push(`Missing ${file}`);
}

const index = read("index.html");
for (const asset of ["src/styles.css", "src/app.js", "favicon.svg"]) {
  if (!index.includes(asset)) failures.push(`index.html does not reference ${asset}`);
}

const allText = required.map(read).join("\n");
const forbidden = [
  "/" + "Users" + "/",
  "gh" + "o_",
  "TO" + "DO",
  "node" + "_modules"
];
for (const token of forbidden) {
  if (allText.includes(token)) failures.push(`Forbidden text found: ${token}`);
}

const analysis = analyzeCanvas(DEFAULT_DATA);
if (analysis.rows.length < 4) failures.push("Default sample needs at least four constructs");
if (analysis.score < 82) failures.push("Default sample should read as a strong draft");
if (!analysis.gaps.some((gap) => /Ethics|privacy|consent|de-identification/.test(gap)) && analysis.gaps.length > 4) {
  failures.push("Default sample has too many unresolved gaps");
}
if (!exportMarkdown(analysis).includes("This canvas is a planning aid")) {
  failures.push("Markdown export is missing the use boundary");
}

const readme = read("README.md");
for (const source of [
  "https://github.com/topics/academic-writing",
  "https://github.com/topics/research",
  "https://news.ycombinator.com/show"
]) {
  if (!readme.includes(source)) failures.push(`README is missing inspiration source ${source}`);
}
for (const phrase of ["not replace a methods textbook", "example-only", "local-first"]) {
  if (!readme.includes(phrase)) failures.push(`README is missing boundary phrase: ${phrase}`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log("Static checks passed");

function read(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

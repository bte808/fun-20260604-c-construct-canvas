import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const port = Number(process.env.PORT || 5254);
const debugPort = Number(process.env.DEBUG_PORT || 9374);
const screenshotPath = process.env.SAVE_SCREENSHOT || "";

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${port}`);
  const safePath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(root, safePath));
  if (!filePath.startsWith(root)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  try {
    const body = await fs.readFile(filePath);
    response.writeHead(200, { "content-type": contentType(filePath) });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
});

await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));

const chrome = spawn(findChrome(), [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=/tmp/construct-canvas-${Date.now()}`,
  `http://127.0.0.1:${port}/index.html`
], { stdio: "ignore" });

try {
  const tab = await waitForTab(debugPort);
  const cdp = await connect(tab.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html` });
  await delay(500);

  const desktop = await evaluate(cdp, () => ({
    title: document.title,
    rows: document.querySelectorAll("[data-testid='variable-row']").length,
    gaps: document.querySelectorAll("[data-testid='gap-list'] li").length,
    prompts: document.querySelectorAll("[data-testid='prompt-grid'] article").length,
    score: Number(document.querySelector("#scoreValue").textContent),
    report: document.querySelector("#exportPreview").value,
    overflow: document.documentElement.scrollWidth > window.innerWidth
  }));
  assert(desktop.title === "Construct Canvas", "desktop title mismatch");
  assert(desktop.rows >= 4, "desktop sample rows did not render");
  assert(desktop.prompts >= 4, "desktop prompts did not render");
  assert(desktop.score >= 82, "desktop score should be strong for the sample");
  assert(desktop.report.includes("Operational definitions"), "desktop export missing definitions");
  assert(!desktop.overflow, "desktop layout has horizontal overflow");

  if (screenshotPath) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await fs.mkdir(path.dirname(path.join(root, screenshotPath)), { recursive: true });
    await fs.writeFile(path.join(root, screenshotPath), Buffer.from(shot.data, "base64"));
  }

  await cdp.send("Runtime.evaluate", {
    expression: `
      document.querySelector("#projectTitle").value = "Lab notebook intervention";
      document.querySelector("#questionInput").value = "Do structured lab notebook prompts reduce measurement errors in an introductory physics lab?";
      document.querySelector("#constructInput").value = "notebook prompt completion | predictor | weekly checklist percentage | higher completion -> fewer errors | recorded per lab team\\nmeasurement error count | outcome | count of instructor-marked measurement errors | primary outcome | per submitted report\\nlab section | control | enrolled section label | adjusts instructor and schedule | categorical";
      document.querySelector("#contextInput").value = "Example-only class project. Unit of analysis is one lab team. Sample is 18 teams across two sections. Baseline report occurs before prompts; final report occurs after four lab sessions. Reports are de-identified before coding.";
      document.querySelector("#buildButton").click();
    `,
    awaitPromise: true
  });
  await delay(250);

  const interaction = await evaluate(cdp, () => ({
    title: document.querySelector("#projectTitle").value,
    rows: document.querySelectorAll("[data-testid='variable-row']").length,
    score: Number(document.querySelector("#scoreValue").textContent),
    report: document.querySelector("#exportPreview").value,
    status: document.querySelector("#statusText").textContent
  }));
  assert(interaction.title === "Lab notebook intervention", "custom title did not stick");
  assert(interaction.rows === 3, "custom input rows did not render");
  assert(interaction.score >= 70, "custom input should be a workable draft");
  assert(interaction.report.includes("measurement error count"), "custom export missing outcome");
  assert(/Canvas updated with 3 construct/.test(interaction.status), "status did not update for custom input");

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true
  });
  await cdp.send("Page.reload", { ignoreCache: true });
  await delay(500);

  const mobile = await evaluate(cdp, () => ({
    rows: document.querySelectorAll("[data-testid='variable-row']").length,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    titleVisible: Boolean(document.querySelector("h1")?.getBoundingClientRect().height),
    buttonWidth: document.querySelector("#buildButton").getBoundingClientRect().width
  }));
  assert(mobile.rows >= 3, "mobile did not render rows");
  assert(!mobile.overflow, "mobile layout has horizontal overflow");
  assert(mobile.titleVisible, "mobile title is not visible");
  assert(mobile.buttonWidth <= 390, "mobile button exceeds viewport");

  console.log("Browser verification passed");
} finally {
  chrome.kill("SIGTERM");
  server.close();
}

function findChrome() {
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error("No Chrome-compatible browser found");
}

async function waitForTab(portNumber) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const tabs = await getJson(`http://127.0.0.1:${portNumber}/json`);
      const tab = tabs.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl);
      if (tab) return tab;
    } catch {
      await delay(100);
    }
  }
  throw new Error("Timed out waiting for browser tab");
}

function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result || {});
    }
  });

  return new Promise((resolve, reject) => {
    socket.addEventListener("open", () => {
      resolve({
        send(method, params = {}) {
          const id = nextId;
          nextId += 1;
          socket.send(JSON.stringify({ id, method, params }));
          return new Promise((innerResolve, innerReject) => {
            pending.set(id, { resolve: innerResolve, reject: innerReject });
          });
        }
      });
    });
    socket.addEventListener("error", reject);
  });
}

async function evaluate(cdp, fn) {
  const result = await cdp.send("Runtime.evaluate", {
    expression: `(${fn.toString()})()`,
    returnByValue: true,
    awaitPromise: true
  });
  return result.result.value;
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (response) => {
      let body = "";
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    }).on("error", reject);
  });
}

function contentType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  if (filePath.endsWith(".png")) return "image/png";
  return "text/plain; charset=utf-8";
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

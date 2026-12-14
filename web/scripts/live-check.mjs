// End-to-end check of the live model on the sampling page (the real model if exported, else the demo): load the model in the browser, generate
// with temperature 0, and compare the text with the greedy continuation that export_onnx.py verified in Python.
//   npm run build && node scripts/live-check.mjs [screenshot.png]
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve("out");
// BASE_PATH=/storybox-lab: serve the site under that prefix, as GitHub Pages does (build with the same BASE_PATH)
const PREFIX = process.env.BASE_PATH ?? "";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".onnx": "application/octet-stream" };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  p = !PREFIX ? p : p.startsWith(PREFIX + "/") ? p.slice(PREFIX.length) : "/-outside-base-path-";
  if (p.endsWith("/")) p += "index.html";
  try {
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream", "content-length": body.length });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}${PREFIX}`;
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));

await page.goto(`${base}/nb4/sampling/#live`, { waitUntil: "networkidle" });
const REAL = existsSync(join(ROOT, "data/model/meta.json"));
if (!REAL) {
  await page.locator("button:has-text('demo')").first().click();
  await page.waitForTimeout(500);
}
await page.locator('#live [data-predict-option="1"]').click();
await page.locator("button:has-text('Load the model')").click();
await page.locator("#live button:has-text('Next token')").waitFor({ timeout: 60000 });
// this check is about the model, not the guided steps: show all controls
await page.locator("#live button:has-text('Skip the steps')").click();
const meta = JSON.parse(await readFile(join(ROOT, REAL ? "data/model/meta.json" : "data/model-demo/meta.json"), "utf8"));
const expected = meta.verification[0]; // "Once upon a time", greedy, 40 tokens (int8 model, as in the browser)

await page.locator("#live input:not([type=range])").first().fill(expected.prompt);
// temperature 0 = greedy: set the slider with the keyboard
const slider = page.locator("#live input[type=range]").first();
await slider.focus();
for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowLeft");
await page.locator("#live button:has-text('Write 60 tokens')").click();
await page.waitForTimeout(200);
await page.locator("#live button:has-text('Write 60 tokens')").waitFor({ timeout: 120000 });
const text = await page.locator("#live .leading-\\[1\\.9\\]").innerText();
await page.screenshot({ path: process.argv[2] ?? "live.png", fullPage: false, clip: await page.locator("#live").boundingBox() });
await browser.close();
server.close();

const generated = text.slice(expected.prompt.length).replace(/end of story/, "").trim();
const onnxRef = expected.onnx.trim();
const ok = generated.replace(/\s+/g, " ").startsWith(onnxRef.replace(/\s+/g, " ").slice(0, 60));
console.log("model   :", REAL ? "real (data/model)" : "demo (data/model-demo)");
console.log("browser :", JSON.stringify(generated.slice(0, 160)));
console.log("python  :", JSON.stringify(onnxRef.slice(0, 160)));
if (errors.length) console.log("errors:", errors);
console.log(ok && !errors.length ? "OK: the browser reproduces the ONNX greedy continuation" : "MISMATCH or errors");
process.exit(ok && !errors.length ? 0 : 1);

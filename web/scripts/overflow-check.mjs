import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";
const ROOT = resolve("out");
// BASE_PATH=/storybox-lab: serve the site under that prefix, as GitHub Pages does (build with the same BASE_PATH)
const PREFIX = process.env.BASE_PATH ?? "";
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  p = !PREFIX ? p : p.startsWith(PREFIX + "/") ? p.slice(PREFIX.length) : "/-outside-base-path-";
  if (p.endsWith("/")) p += "index.html";
  try { const b = await readFile(join(ROOT, p)); res.writeHead(200, { "content-type": T[extname(p)] ?? "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0);
const browser = await chromium.launch({ channel: "msedge", headless: true });
for (const path of process.argv.slice(2)) {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.goto(`http://localhost:${server.address().port}${PREFIX}${path}`, { waitUntil: "networkidle" });
  const demo = page.locator("button:has-text('demo')").first();
  if (await demo.count()) { await demo.click(); await page.waitForTimeout(600); }
  for (let i = 0; i < 30; i++) { const o = page.locator('[data-predict-option="0"]').first(); if (!(await o.count())) break; await o.click(); await page.waitForTimeout(50); }
  await page.waitForTimeout(500);
  const res = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.right > window.innerWidth + 1 && r.width > 0) {
        // skip elements inside a horizontally scrollable container
        let p = el.parentElement, scroll = false;
        while (p) { const s = getComputedStyle(p).overflowX; if (s === "auto" || s === "scroll" || s === "hidden") { scroll = true; break; } p = p.parentElement; }
        if (!scroll) out.push(`${el.tagName.toLowerCase()}.${(el.className?.baseVal ?? el.className ?? "").toString().slice(0, 60)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
      }
    }
    return { docW: document.documentElement.scrollWidth, items: out.slice(0, 12) };
  });
  console.log(path, "scrollWidth", res.docW);
  res.items.forEach((x) => console.log("  ", x));
  await page.close();
}
await browser.close();
server.close();

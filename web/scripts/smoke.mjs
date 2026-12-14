// Smoke test + screenshots of the built site (out/), with the locally installed Edge (no browser download).
//   npm run build && node scripts/smoke.mjs [outdir]
// Fails (exit 1) on any console error or page error. Screenshots: full pages in light and dark, every scene in
// lecture mode.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve("out");
// BASE_PATH=/storybox-lab: serve the site under that prefix, as GitHub Pages does (build with the same BASE_PATH)
const PREFIX = process.env.BASE_PATH ?? "";
const SHOTS = resolve(process.argv[2] ?? "screenshots");
const PAGES = (process.env.PAGES ?? "/,/nb1/,/nb3/,/nb4/,/nb2/,/glossary/,/instructors/,/nb3/minhash/,/nb2/attention/,/nb2/heads/,/nb1/bigram/,/nb1/descent/,/nb4/rope/,/nb4/runs/,/nb4/sampling/").split(",");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".txt": "text/plain" };

const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  p = !PREFIX ? p : p.startsWith(PREFIX + "/") ? p.slice(PREFIX.length) : "/-outside-base-path-";
  if (p.endsWith("/")) p += "index.html";
  try {
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
}).listen(0);
const base = `http://localhost:${server.address().port}${PREFIX}`;

await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];

for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.WIDTH ?? 1440), height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => localStorage.setItem("sbl:theme", t), theme);
  for (const path of PAGES) {
    const page = await ctx.newPage();
    page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(`${theme} ${path}: ${m.text()}`));
    // a 404 under /data/ is the page probing for run data that has not been exported yet: expected (but not in a
    // BASE_PATH check, where any 404 can be a URL that misses the prefix)
    page.on("response", (r) => r.status() >= 400 && !(r.status() === 404 && r.url().includes("/data/") && !PREFIX) && errors.push(`${theme} ${path}: HTTP ${r.status()} ${r.url().replace(base, "")}`));
    page.on("pageerror", (e) => errors.push(`${theme} ${path}: ${e.message}`));
    const resp = await page.goto(base + path, { waitUntil: "networkidle" });
    if (!resp || resp.status() !== 200) {
      errors.push(`${path}: HTTP ${resp?.status()}`);
      continue;
    }
    // without real data, load the demo data (if the page offers it)
    if (process.env.DEMO) {
      const demo = page.locator("button:has-text('demo')").first();
      if (await demo.count()) {
        await demo.click();
        await page.waitForTimeout(800);
      }
    }
    // answer every prediction (first option) so that the widgets unlock, then open every "What to notice"
    for (let i = 0; i < 30; i++) {
      const opt = page.locator('[data-predict-option="0"]').first();
      if (!(await opt.count())) break;
      await opt.click({ timeout: 3000 });
      await page.waitForTimeout(60);
    }
    for (const b of await page.locator("button:has-text('Show the run')").all()) await b.click({ timeout: 3000 }).catch(() => {});
    for (const b of await page.locator("[data-notice-toggle][aria-expanded='false']").all()) await b.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
    const name = path === "/" ? "home" : path.replaceAll("/", "-").replace(/^-|-$/g, "");
    await page.screenshot({ path: join(SHOTS, `${name}-${theme}${process.env.WIDTH ? "-" + process.env.WIDTH : ""}.png`), fullPage: true });

    if (theme === "light" && /^\/nb\d+\/.+/.test(path)) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);
      const first = await page.locator(".scene[id]").first().getAttribute("id");
      await page.evaluate((id) => document.getElementById(id)?.scrollIntoView(), first);
      await page.waitForTimeout(600);
      await page.keyboard.press("p");
      await page.waitForTimeout(300);
      const n = await page.locator(".scene[id]").count();
      for (let s = 0; s < n; s++) {
        await page.screenshot({ path: join(SHOTS, `${name}-lecture-${s + 1}.png`) });
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(250);
      }
    }
    await page.close();
  }
  await ctx.close();
}

await browser.close();
server.close();
if (errors.length) {
  console.error(`${errors.length} error(s):\n` + errors.join("\n"));
  process.exit(1);
}
console.log(`ok: ${PAGES.length} pages, screenshots in ${SHOTS}`);

// Walk through every guided step of every page the way a student would (click, drag, hover), and check that each
// step is ticked and each takeaway opens. Proves that every instruction is doable and detected.
// The runs and sampling pages use the demo data when the real data is not there.
//   npm run build && node scripts/guide-check.mjs [screenshot-dir]
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve("out");
// BASE_PATH=/storybox-lab: serve the site under that prefix, as GitHub Pages does (build with the same BASE_PATH)
const PREFIX = process.env.BASE_PATH ?? "";
const SHOTS = process.argv[2];
const T = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm", ".onnx": "application/octet-stream" };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  p = !PREFIX ? p : p.startsWith(PREFIX + "/") ? p.slice(PREFIX.length) : "/-outside-base-path-";
  if (p.endsWith("/")) p += "index.html";
  try {
    const b = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": T[extname(p)] ?? "application/octet-stream", "content-length": b.length });
    res.end(b);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const BASE = `http://localhost:${server.address().port}${PREFIX}`;

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
if (SHOTS) await mkdir(SHOTS, { recursive: true });

const wait = (ms) => page.waitForTimeout(ms);
const results = [];

async function open(path) {
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  const demo = page.locator("button:has-text('demo')").first();
  if (await demo.count()) {
    await demo.click();
    await wait(800);
  }
}

async function scene(id, actions, { predict = true } = {}) {
  const s = page.locator(`#${id}`);
  await s.scrollIntoViewIfNeeded();
  if (predict) await s.locator('[data-predict-option="0"]').first().click();
  await wait(200);
  let ok = true;
  try {
    await actions(s);
  } catch (e) {
    ok = false;
    errors.push(`${id}: ${e.message.split("\n")[0]}`);
  }
  await wait(500);
  const steps = await s.locator("aside[aria-label^='Try this'] li").count();
  const ticked = await s.locator("aside[aria-label^='Try this'] li span:text-is('✓')").count();
  const opened = (await s.locator("[data-takeaway='open']").count()) > 0;
  if (SHOTS) await s.screenshot({ path: join(SHOTS, `guide-${id}.png`) });
  results.push({ id, steps, ticked, takeaway: opened, ok: ok && steps > 0 && ticked === steps && opened });
}
const slide = async (s, label, v) => {
  await s.getByLabel(label, { exact: true }).fill(String(v));
  await wait(450);
};
const hoverChart = async (s, frac) => {
  const svg = s.locator("figure svg[role='img']").first();
  const box = await svg.boundingBox();
  await page.mouse.move(box.x + 58 + frac * (box.width - 76), box.y + box.height / 2);
  await wait(250);
};
/** answer every question on a variant card with its first option, then show the run */
const card = async (s, name) => {
  const c = s.locator(`[data-guide-target='card-${name}']`);
  for (let i = 0; i < 3; i++) {
    const o = c.locator('[data-predict-option="0"]').first();
    if (!(await o.count())) break;
    await o.click();
    await wait(80);
  }
  await c.getByRole("button", { name: /Show the run/ }).click();
  await wait(300);
};

// ---------------------------------------------------------------------------------------------------- RoPE
await open("/nb4/rope/");
await scene("order", async (s) => {
  await s.getByRole("button", { name: /Swap/ }).click();
  await wait(300);
  await s.getByRole("button", { name: "Shuffle" }).click();
  await wait(200);
  await s.getByRole("button", { name: "Shuffle" }).click();
  await wait(300);
  await s.getByRole("switch", { name: /With RoPE/ }).click();
  await s.getByRole("button", { name: "Shuffle" }).click();
});
await scene("clock", async (s) => {
  await slide(s, "query position m", 15);
  await s.getByRole("button", { name: "Move both +10" }).click();
  await wait(1900);
  await slide(s, "key position n", 2);
  await slide(s, "query position m", 5);
  await slide(s, "query position m", 80);
  await slide(s, "key position n", 77);
  await s.getByRole("radio", { name: "pair 3" }).click();
  await slide(s, "query position m", 0);
  await slide(s, "query position m", 100);
});
await scene("speeds", async (s) => {
  await s.getByRole("button", { name: /Play/ }).click();
  await wait(3600);
  await s.getByRole("button", { name: /Pause/ }).click();
  await hoverChart(s, 0.4);
  await s.getByRole("switch", { name: /position vector/ }).click();
  await wait(300);
  await s.getByRole("switch", { name: /position vector/ }).click();
  await wait(300);
  await s.getByRole("radio", { name: "pair 0" }).click();
});
await scene("values", async (s) => {
  await slide(s, "position of “dog” in text B", 100);
  await s.getByRole("switch", { name: /Rotate the values/ }).click();
  await slide(s, "position of “dog” in text B", 150);
});
await scene("code", async (s) => {
  await s.locator("svg text").filter({ hasText: /^pair 1$/ }).hover();
  await wait(300);
  await slide(s, "position m", 10);
  await slide(s, "position m", 30);
  await s.locator("td").nth(3).hover();
});

// ---------------------------------------------------------------------------------------------------- sampling
await open("/nb4/sampling/");
await scene("temperature", async (s) => {
  await slide(s, "temperature", 0.5);
  await slide(s, "temperature", 1.5);
  await slide(s, "temperature", 0);
  await slide(s, "temperature", 1);
  await s.getByRole("button", { name: /The dog wagged its/ }).click();
});
await scene("topk", async (s) => {
  await slide(s, "k: keep the k most likely tokens", 5);
  await slide(s, "k: keep the k most likely tokens", 100);
  await s.getByRole("radio", { name: "top-p" }).click();
});
await scene("compound", async (s) => {
  const marked = s.locator("span[title^='ranked']").filter({ has: page.locator("xpath=self::*[contains(@style,'k-soft')]") });
  const n = await marked.count();
  if (n) await marked.first().hover();
  else await s.locator("span[style*='k-soft']").first().hover();
  await wait(300);
  await s.getByRole("radio", { name: "0.7", exact: true }).click();
  await wait(200);
  await s.getByRole("radio", { name: "5", exact: true }).click();
});
await scene("live", async (s) => {
  await s.getByRole("button", { name: "Load the model" }).click();
  await s.getByRole("button", { name: "Next token" }).waitFor({ timeout: 60000 });
  for (let i = 0; i < 3; i++) {
    await s.getByRole("button", { name: "Next token" }).click();
    await wait(500);
  }
  await s.getByRole("button", { name: "Write 60 tokens" }).click();
  await s.getByRole("button", { name: "Write 60 tokens" }).waitFor({ timeout: 120000 });
  await slide(s, "temperature", 1.5);
  await s.getByRole("button", { name: "Reset" }).click();
  await wait(300);
  await s.getByRole("button", { name: "Write 60 tokens" }).click();
  await wait(300);
  await s.getByRole("button", { name: "Write 60 tokens" }).waitFor({ timeout: 120000 });
});

// ---------------------------------------------------------------------------------------------------- runs
await open("/nb4/runs/");
await scene(
  "read",
  async (s) => {
    await hoverChart(s, 0.03);
    await hoverChart(s, 0.98);
    await hoverChart(s, 0.5);
  },
  { predict: false },
);
await scene("noise", (s) => card(s, "seed1"), { predict: false });
await scene(
  "data",
  async (s) => {
    await card(s, "raw");
    await card(s, "half_tokens");
  },
  { predict: false },
);
await scene(
  "optim",
  async (s) => {
    for (const n of ["lr_xhigh", "no_warmup", "const_lr"]) await card(s, n);
  },
  { predict: false },
);
await scene(
  "systems",
  async (s) => {
    for (const n of ["sys_mb4", "sys_fp32"]) await card(s, n);
  },
  { predict: false },
);

// ---------------------------------------------------------------------------------------------------- MinHash (NB3)
await open("/nb3/minhash/");
const variant = async (s, v) => {
  await s.locator(`[data-variant='${v}']`).first().click();
  await wait(300);
};
await scene("exact", async (s) => {
  await variant(s, "case");
  await variant(s, "name");
  const box = s.getByLabel("the copy", { exact: true });
  await box.fill((await box.inputValue()).replace("ball", "kite"));
});
await scene("shingles", async (s) => {
  await variant(s, "sentence");
  await variant(s, "name");
  await variant(s, "other");
});
await scene("minhash", async (s) => {
  for (const v of [3, 10, 20, 40]) await slide(s, "hash function", v);
  for (let i = 0; i < 3; i++) {
    await s.getByRole("button", { name: "Draw 128 new hash functions" }).click();
    await wait(250);
  }
  await variant(s, "sentence");
});
await scene("lsh", async (s) => {
  await s.locator("[data-preset='64x2']").click();
  await wait(300);
  await s.locator("[data-preset='4x32']").click();
  await wait(300);
  await slide(s, "bands b", 16); // rows drop to 128 / 16 = 8: passes both marks
});
await scene("real", async (s) => {
  await s.locator("tr[data-kind='name_swap']").click();
  await wait(300);
  await s.getByRole("button", { name: "Show another pair" }).click();
  await wait(300);
  await s.locator("[data-preset='64x2']").click();
  await wait(600);
  await slide(s, "check threshold", 0.5);
});

// ---------------------------------------------------------------------------------------------------- attention (NB2)
await open("/nb2/attention/");
const radio = async (s, name) => {
  await s.getByRole("radio", { name, exact: true }).first().click();
  await wait(300);
};
const cellClick = async (s, t, j) => {
  await s.locator(`[data-cell='${t}-${j}']`).first().click();
  await wait(300);
};
await scene("average", async (s) => {
  await cellClick(s, 3, 0);
  await cellClick(s, 0, 0);
  await s.getByRole("switch", { name: "hide the future" }).click();
});
await scene("scores", async (s) => {
  await cellClick(s, 5, 3);
  await slide(s, /score of the chosen cell/, 4.5); // 1.9 → 4.5
  await cellClick(s, 3, 5);
  await cellClick(s, 4, 2);
  await slide(s, /score of the chosen cell/, 8);
});
await scene("scale", async (s) => {
  await s.getByRole("switch", { name: "divide by √d_h" }).click();
  await wait(300);
  await radio(s, "512");
  await s.getByRole("switch", { name: "divide by √d_h" }).click();
  await wait(300);
  await radio(s, "8");
});
await scene("values", async (s) => {
  await slide(s, "scale the scores", 0);
  await slide(s, "scale the scores", 5);
  await radio(s, "Lily");
});
await scene("heads", async (s) => {
  await radio(s, "4 heads");
  await s.locator("[data-head='2']").click();
  await wait(300);
  await radio(s, "8 heads");
});

// ---------------------------------------------------------------------------------------------- trained heads (NB2)
await open("/nb2/heads/");
const SENT = "Tom and Sue went to the park. Tom saw a dog.";
await scene("maps", async (s) => {
  await s.locator("[data-head='2-5']").waitFor({ timeout: 90000 }); // the model loads once (9.7 MB)
  await s.locator("[data-head='2-5']").click();
  await wait(300);
  await s.locator(`[data-char='${SENT.indexOf("park") + 2}']`).click();
  await wait(300);
  await s.locator("[data-head='1-3']").click();
  await wait(300);
  await s.locator("[data-head='0-4']").click();
});
const NAME_T = "Once upon a time, there was a girl named Zorbina. Zorbina liked to play outside. One day, Zorbina found a ball.";
await scene("copy", async (s) => {
  await s.locator("[data-char='5']").waitFor({ timeout: 90000 });
  await wait(2500); // the first analysis
  await s.locator(`[data-char='${NAME_T.indexOf("Zorbina", 50) + 1}']`).click();
  await wait(300);
  await s.getByRole("switch", { name: "layer 5, head 7" }).click();
  await s.locator("aside[aria-label^='Try this'] li span:text-is('✓')").nth(1).waitFor({ timeout: 60000 }); // the analysis with the head off
  await s.getByRole("switch", { name: "layer 5, head 7" }).click();
  await wait(300);
  await s.getByLabel("the name", { exact: true }).fill("Blixo");
  await s.locator("aside[aria-label^='Try this'] li span:text-is('✓')").nth(2).waitFor({ timeout: 60000 });
});
await scene("ablations", async (s) => {
  for (let i = 0; i < 2; i++) {
    await s.getByTitle(/down$/).first().click();
    await wait(200);
  }
  await s.getByRole("button", { name: "Show the results" }).click();
  await wait(300);
  await s.locator("li[data-variant='float32']").click();
});

// ---------------------------------------------------------------------------------------------------- bigram (NB1)
await open("/nb1/bigram/");
const tap = async (s, sel) => {
  await s.locator(sel).first().click();
  await wait(300);
};
await scene("words", async (s) => {
  await s.getByText("most frequent words:").first().waitFor({ timeout: 20000 }); // the counts load once
  await slide(s, "the k most frequent words", 1);
  await slide(s, "the k most frequent words", 2);
  await slide(s, "the k most frequent words", 3);
  await slide(s, "the k most frequent words", 4);
});
await scene("counts", async (s) => {
  await tap(s, "[data-row='q']");
  await tap(s, "[data-row=' ']");
  await tap(s, "[data-row='h']");
});
await scene("sample", async (s) => {
  for (let i = 0; i < 5; i++) {
    await s.getByRole("button", { name: "Next character" }).click();
    await wait(150);
  }
  await s.getByRole("button", { name: "Write the rest" }).click();
  await wait(300);
  await s.getByRole("button", { name: "New story" }).click();
  await wait(200);
  await s.getByRole("button", { name: "Write the rest" }).click();
});
const QUEEN = "Once upon a time, there was a queen.";
await scene("bits", async (s) => {
  await radio(s, "every character equally likely");
  await radio(s, "character frequencies");
  await radio(s, "bigram");
  await tap(s, `[data-char='${QUEEN.indexOf("queen") + 1}']`);
  await s.getByLabel("the text", { exact: true }).fill("The jazzy xylophone played quickly.");
  await wait(300);
});
await scene("alpha", async (s) => {
  await slide(s, /^α:/, -3.5);
  await slide(s, /^α:/, 0);
  await radio(s, "2,000");
  await slide(s, /^α:/, -1);
});

// ---------------------------------------------------------------------------------------------------- gradient descent (NB1)
await open("/nb1/descent/");
await scene("lr", async (s) => {
  for (const v of [0.1, 0.5, 0.9, 1.1]) await slide(s, "learning rate η", v);
});
await scene("softmax", async (s) => {
  await slide(s, "logit of u", 4);
  await s.getByRole("button", { name: "+5 to every logit" }).click();
  await wait(300);
  await s.getByRole("switch", { name: /naive float32/ }).click();
  await wait(200);
  await s.getByRole("button", { name: "u = 100" }).click();
  await wait(300);
  await s.getByRole("switch", { name: /naive float32/ }).click();
});
await scene("train", async (s) => {
  await s.getByRole("button", { name: "Train" }).waitFor({ timeout: 20000 });
  await s.getByRole("button", { name: "Train" }).click();
  await s.getByText(/^5\d\d \/ 2000|^[6-9]\d\d \/ 2000|^\d{4} \/ 2000/).waitFor({ timeout: 30000 });
  await tap(s, "[data-map='learned'] [data-row='q']");
  await radio(s, "0.01");
  await s.getByRole("button", { name: "Train" }).click();
  await s.getByText(/^5\d\d \/ 2000|^[6-9]\d\d \/ 2000|^\d{4} \/ 2000/).waitFor({ timeout: 30000 });
  await radio(s, "1");
  await s.getByRole("button", { name: "Train" }).click();
  await s.getByText(/^5\d\d \/ 2000|^[6-9]\d\d \/ 2000|^\d{4} \/ 2000/).waitFor({ timeout: 30000 });
}, { predict: true });

await browser.close();
server.close();
console.table(results);
if (errors.length) console.log("errors:", errors);
const allOk = results.every((r) => r.ok) && !errors.length;
console.log(allOk ? `OK: all ${results.reduce((a, r) => a + r.steps, 0)} guided steps on ${results.length} scenes are doable and detected` : "FAILED");
process.exit(allOk ? 0 : 1);

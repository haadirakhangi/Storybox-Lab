// After `next build` (static export): the client router prefetches segment payloads under flat names such as
// "<route>/__next.nb4.rope.__PAGE__.txt", but the export writes them nested, as
// "<route>/__next.nb4/rope/__PAGE__.txt". A plain static host then answers 404 and every link click falls back to a
// full page load. Copy each nested payload to its flat name as well (at any depth).
import { copyFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const OUT = "out";
let n = 0;

async function filesUnder(dir, parts = []) {
  const out = [];
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) out.push(...(await filesUnder(p, [...parts, name])));
    else out.push({ path: p, parts: [...parts, name] });
  }
  return out;
}

async function walk(dir) {
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if (!(await stat(p)).isDirectory()) continue;
    if (name.startsWith("__next.")) {
      for (const f of await filesUnder(p)) {
        if (!f.path.endsWith(".txt")) continue;
        await copyFile(f.path, join(dir, [name, ...f.parts].join(".")));
        n++;
      }
    } else if (name !== "_next") {
      await walk(p);
    }
  }
}

await walk(OUT);
console.log(`postbuild: ${n} prefetch payload(s) flattened`);

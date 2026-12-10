import { cp, readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const dist = new URL("../dist/", import.meta.url);
const src = new URL("../public/", import.meta.url);
await mkdir(dist, { recursive: true });
await cp(src, dist, { recursive: true });
const hash = createHash("sha256");
for (const name of (await readdir(src, { recursive: true })).sort()) {
  if (/\.(js|mjs|css|png|webmanifest)$/.test(name))
    hash.update(await readFile(new URL(name.replaceAll("\\", "/"), src)));
}
hash.update(await readFile(new URL("../server/journal.html", import.meta.url)));
const version = hash.digest("hex").slice(0, 12);
const sw = new URL("sw.js", dist);
await writeFile(
  sw,
  (await readFile(sw, "utf8")).replace(
    "paani-shell-v1",
    "paani-shell-" + version,
  ),
);
console.log("Built Paani offline shell " + version);

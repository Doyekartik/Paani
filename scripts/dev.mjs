import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import journal from "../api/journal.js";
import unlock from "../api/unlock.js";
import reminders from "../api/reminders.js";
import { newSession } from "../server/access.mjs";
import { randomBytes } from "node:crypto";
const port = Number(process.env.PORT || 4173),
  origin = "http://127.0.0.1:" + port;
const preview = !process.env.PAANI_PASSWORD;
if (preview) process.env.PAANI_PASSWORD = randomBytes(32).toString("hex");
const root = resolve("dist");
const mime = {
  ".png": "image/png",
  ".css": "text/css",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".webmanifest": "application/manifest+json",
};
http
  .createServer(async (req, res) => {
    try {
      if (req.headers.host !== "127.0.0.1:" + port) {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url, origin),
        chunks = [];
      for await (const c of req) chunks.push(c);
      const r = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      let result;
      if (
        ["/", "/today", "/today.html", "/api/journal"].includes(url.pathname)
      ) {
        if (preview) r.headers.set("cookie", "paani_session=" + newSession());
        result = await journal.fetch(r);
      } else if (url.pathname === "/api/unlock") result = await unlock.fetch(r);
      else if (url.pathname.startsWith("/api/push/")) {
        if (preview) r.headers.set("cookie", "paani_session=" + newSession());
        result = await reminders.fetch(r);
      } else {
        const file = resolve(root, "." + decodeURIComponent(url.pathname));
        if (!file.startsWith(root + sep) || !mime[extname(file)]) {
          res.writeHead(404).end();
          return;
        }
        result = new Response(await readFile(file), {
          headers: {
            "Content-Type": mime[extname(file)],
            "Cache-Control": "no-cache",
          },
        });
      }
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log(
      "Paani is ready at " + origin + (preview ? " (local preview)" : ""),
    ),
  );

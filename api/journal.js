import { readFile } from "node:fs/promises";
import { html, password, signedIn, signInPage } from "../server/access.mjs";
export default {
  async fetch(req) {
    if (!["GET", "HEAD"].includes(req.method))
      return new Response(null, { status: 405 });
    try {
      password();
    } catch {
      return html(
        signInPage(
          "Set the owner password in the deployment environment to unlock this journal.",
        ),
        503,
      );
    }
    if (!signedIn(req))
      return html(
        signInPage(undefined, new URL(req.url).searchParams.get("review")),
        401,
      );
    const page = await readFile(
      new URL("../server/journal.html", import.meta.url),
      "utf8",
    );
    return html(page);
  },
};

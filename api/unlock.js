import {
  html,
  json,
  password,
  matches,
  sameOrigin,
  newSession,
  sessionDays,
  privateHeaders,
  signInPage,
} from "../server/access.mjs";
export default {
  async fetch(req) {
    if (req.method !== "POST")
      return json({ error: "Use the sign-in form." }, 405);
    if (!sameOrigin(req)) return json({ error: "Open Paani to sign in." }, 403);
    let key;
    try {
      key = password();
    } catch {
      return json({ error: "Set the deployment password first." }, 503);
    }
    const form = await req.formData(),
      review = form.get("review") || "";
    if (!matches(form.get("password"), key))
      return html(
        signInPage("That password didn’t match. Try again.", review),
        401,
      );
    const suffix = /^\d{4}-\d{2}-\d{2}$/.test(review)
      ? "?review=" + review
      : "";
    const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/today.html" + suffix,
        "Set-Cookie":
          "paani_session=" +
          newSession() +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
          sessionDays * 86400 +
          secure,
      },
    });
  },
};

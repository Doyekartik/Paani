import { createHmac, createHash, timingSafeEqual } from "node:crypto";
export const sessionDays = 180;
export function password() {
  const value = process.env.PAANI_PASSWORD;
  if (!value || value.length < 20)
    throw Error("Configure PAANI_PASSWORD with at least 20 characters.");
  return value;
}
export function matches(a, b) {
  const digest = (s) => createHash("sha256").update(String(s)).digest();
  return timingSafeEqual(digest(a), digest(b));
}
export const sign = (value) =>
  createHmac("sha256", password()).update(value).digest("base64url");
export function newSession(now = Date.now()) {
  const expires = String(now + sessionDays * 86400000);
  return expires + "." + sign("journal:" + expires);
}
export function signedIn(req, now = Date.now()) {
  const value = req.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("paani_session="))
    ?.slice(14);
  if (!value) return false;
  const [expires, signature] = value.split(".");
  return (
    /^\d{13}$/.test(expires) &&
    Number(expires) > now &&
    matches(signature, sign("journal:" + expires))
  );
}
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie",
};
export const json = (body, status = 200) =>
  Response.json(body, { status, headers: privateHeaders });
export function sameOrigin(req) {
  return req.headers.get("origin") === new URL(req.url).origin;
}
export function signInPage(
  message = "Unlock your personal hydration journal.",
  review = "",
) {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f3f5f8"><title>Unlock Paani</title><link rel="stylesheet" href="/paani.css"><link rel="apple-touch-icon" href="/art/icon-180.png"></head><body class="auth"><main><span class="appmark">≈</span><h1>Unlock Paani</h1><p>' +
    message +
    '</p><form method="post" action="/api/unlock"><input type="hidden" name="review" value="' +
    (/^\d{4}-\d{2}-\d{2}$/.test(review) ? review : "") +
    '"><label>Journal password<input type="password" name="password" autocomplete="current-password" required></label><button class="primary">Unlock journal</button></form></main></body></html>'
  );
}
export function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}

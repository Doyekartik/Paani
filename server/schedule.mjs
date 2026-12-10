import { createHash } from "node:crypto";
import { sign } from "./access.mjs";
export const cron = "CRON_TZ=Asia/Kolkata 0 0,8,10,12,14,16,18,20 * * *";
export function origin(env = process.env) {
  const site =
    env.APP_ORIGIN ||
    (env.VERCEL_PROJECT_PRODUCTION_URL &&
      "https://" + env.VERCEL_PROJECT_PRODUCTION_URL);
  if (!site) throw Error("Set APP_ORIGIN to your production HTTPS origin.");
  const u = new URL(site);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error("APP_ORIGIN must be an HTTPS origin.");
  return u.origin;
}
export function scheduleConfig(env = process.env) {
  if (env.VERCEL_ENV === "preview")
    throw Error("Enable notifications from your production installation.");
  if (!env.QSTASH_TOKEN || !env.QSTASH_URL)
    throw Error("Connect QStash to activate scheduled reminders.");
  const destination = origin(env) + "/api/push/dispatch";
  return {
    destination,
    id:
      "paani-" +
      createHash("sha256").update(destination).digest("hex").slice(0, 20),
  };
}
export const dispatchToken = () => sign("reminder-dispatch-v1");
export async function ensureSchedule(env = process.env, transport = fetch) {
  const { destination, id } = scheduleConfig(env);
  const endpoint = new URL("/v2/schedules/" + destination, env.QSTASH_URL);
  if (endpoint.protocol !== "https:") throw Error("QSTASH_URL must use HTTPS.");
  const res = await transport(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + env.QSTASH_TOKEN,
      "Upstash-Cron": cron,
      "Upstash-Schedule-Id": id,
      "Upstash-Method": "POST",
      "Upstash-Forward-Authorization": "Bearer " + dispatchToken(),
      "Upstash-Retries": "3",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!res.ok) throw Error("QStash could not save the reminder schedule.");
  const data = await res.json();
  if (data.scheduleId !== id)
    throw Error("QStash did not confirm the reminder schedule.");
  return id;
}

import webpush from "web-push";
import { reminder } from "../lib/reminders.mjs";
export function validState(s) {
  const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  return (
    s &&
    isDate(s.day) &&
    (s.reviewed === "" || isDate(s.reviewed)) &&
    ["total", "goal", "lastDrink", "left"].every(
      (k) => Number.isSafeInteger(s[k]) && s[k] >= 0,
    ) &&
    s.goal > 0 &&
    s.goal <= 10000 &&
    s.left <= 2200
  );
}
export async function send(sub, message, keys, origin) {
  try {
    await webpush.sendNotification(sub, JSON.stringify(message), {
      timeout: 8000,
      TTL: message.tag === "daily-review" ? 21600 : 1800,
      topic: message.tag,
      urgency: "normal",
      vapidDetails: { ...keys, subject: origin },
    });
    return "sent";
  } catch (err) {
    if ([404, 410].includes(err.statusCode)) return "expired";
    throw Error("The push provider could not accept the notification.");
  }
}
export async function dispatch(
  store,
  origin,
  now = new Date(),
  deliver = send,
) {
  const ids = await store.ids();
  const counts = { checked: ids.length, sent: 0, failed: 0 };
  for (const id of ids) {
    const device = await store.read(id);
    if (!device) continue;
    const message = reminder(device.state, now);
    if (!message || !(await store.claim(id, message.slot))) continue;
    try {
      const result = await deliver(
        device.sub,
        message,
        await store.keys(),
        origin,
      );
      if (result === "expired") await store.remove(id, device.sub);
      else counts.sent++;
    } catch {
      counts.failed++;
      await store.release(id, message.slot);
    }
  }
  return counts;
}

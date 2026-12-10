import { signedIn, matches, sameOrigin, json } from "../server/access.mjs";
import { createStore } from "../server/store.mjs";
import {
  dispatchToken,
  ensureSchedule,
  origin,
  scheduleConfig,
} from "../server/schedule.mjs";
import { dispatch, send, validState } from "../server/notifications.mjs";
import { validSubscription } from "../lib/reminders.mjs";
export default {
  async fetch(req) {
    const url = new URL(req.url),
      op = url.searchParams.get("op") || url.pathname.split("/").at(-1);
    try {
      if (op === "dispatch") {
        if (req.method !== "POST")
          return json({ error: "POST required." }, 405);
        if (
          !matches(
            req.headers.get("authorization"),
            "Bearer " + dispatchToken(),
          )
        )
          return json({ error: "Unauthorized." }, 401);
        const counts = await dispatch(createStore(), origin());
        return json(counts, counts.failed ? 503 : 200);
      }
      if (!signedIn(req))
        return json(
          { error: "Unlock your journal again to reconnect reminders." },
          401,
        );
      if (op === "key" && req.method === "GET") {
        scheduleConfig();
        return json({ key: (await createStore().keys()).publicKey });
      }
      if (req.method !== "POST") return json({ error: "POST required." }, 405);
      if (
        !sameOrigin(req) ||
        !req.headers.get("content-type")?.startsWith("application/json")
      )
        return json({ error: "Open the journal to make changes." }, 403);
      const body = await req.json().catch(() => null);
      if (!body || !/^[-0-9a-f]{36}$/.test(body.id))
        return json({ error: "Invalid device." }, 400);
      const db = createStore(),
        { id, state, subscription } = body;
      if (op === "disable") {
        await db.remove(id);
        return json({ ok: true });
      }
      if (op === "test") {
        const device = await db.read(id);
        if (!device)
          return json({ error: "Reconnect reminders on this device." }, 410);
        const result = await send(
          device.sub,
          {
            tag: "test",
            title: "Paani reminders are connected",
            body: "Your iPhone can receive water and check-in reminders.",
            url: "/today.html",
          },
          await db.keys(),
          origin(),
        );
        if (result === "expired") {
          await db.remove(id, device.sub);
          return json(
            { error: "Your subscription expired. Reconnect reminders." },
            410,
          );
        }
        return json({ ok: true });
      }
      if (!["state", "subscribe"].includes(op))
        return json({ error: "Unknown action." }, 404);
      if (!validState(state))
        return json({ error: "Invalid reminder state." }, 400);
      if (op === "state") {
        if (!(await db.update(id, state)))
          return json({ error: "Reconnect reminders on this device." }, 410);
      } else {
        if (!validSubscription(subscription))
          return json({ error: "Unsupported push subscription." }, 400);
        await ensureSchedule();
        await db.subscribe(id, subscription, state);
      }
      return json({ ok: true });
    } catch (err) {
      const expected =
        /^(Set |Connect QStash|Enable notifications from|APP_ORIGIN |QStash |Configure PAANI_PASSWORD)/;
      return json(
        {
          error: expected.test(err.message)
            ? err.message
            : "Reminder service unavailable. Try again when online or check the deployment settings.",
        },
        503,
      );
    }
  },
};

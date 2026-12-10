import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { exportJournal, readBackup, mergeBackup } from "../public/backup.mjs";
import { dayKey, initial, summary } from "../public/model.mjs";
import { dispatch, validState } from "../server/notifications.mjs";
import { ensureSchedule, cron, dispatchToken } from "../server/schedule.mjs";
import { newSession, signedIn } from "../server/access.mjs";
import journal from "../api/journal.js";
import unlock from "../api/unlock.js";
import reminders from "../api/reminders.js";
process.env.PAANI_PASSWORD = randomBytes(32).toString("hex");
const host = "https://journal.example";
test("login protects the journal, preserves a midnight review, and only accepts same-origin forms", async () => {
  const d = "2026-12-09";
  const locked = await journal.fetch(
    new Request(host + "/today.html?review=" + d),
  );
  assert.equal(locked.status, 401);
  assert.match(await locked.text(), new RegExp(d));
  assert.match(locked.headers.get("cache-control"), /no-store/);
  const post = (origin) =>
    new Request(host + "/api/unlock", {
      method: "POST",
      headers: { Origin: origin },
      body: new URLSearchParams({
        password: process.env.PAANI_PASSWORD,
        review: d,
      }),
    });
  assert.equal(
    (await unlock.fetch(post("https://elsewhere.example"))).status,
    403,
  );
  const res = await unlock.fetch(post(host));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/today.html?review=" + d);
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  const req = new Request(host, { headers: { cookie: cookie.split(";")[0] } });
  assert.equal(signedIn(req), true);
  assert.equal((await journal.fetch(req)).status, 200);
  assert.equal(
    signedIn(
      new Request(host, {
        headers: { cookie: "paani_session=" + newSession(0) },
      }),
    ),
    false,
  );
  assert.equal(
    (await reminders.fetch(new Request(host + "/api/push/key"))).status,
    401,
  );
  assert.equal(
    (
      await reminders.fetch(
        new Request(host + "/api/push/dispatch", { method: "POST" }),
      )
    ).status,
    401,
  );
});
test("backup merges unique events, preserves device identity and rejects unsafe input", () => {
  const st = initial(),
    d = dayKey(),
    id = st.device;
  st.events.push(
    { day: d, type: "fill", id: crypto.randomUUID(), ml: 2200, at: 1 },
    { day: d, type: "refill", id: crypto.randomUUID(), ml: 2200, at: 2 },
  );
  const b = readBackup(exportJournal(st));
  assert.equal(mergeBackup(st, b), 0);
  assert.equal(st.device, id);
  assert.equal(summary(st, d).jug, 2200);
  assert.equal(summary(st, d).left, 2200);
  assert.throws(() =>
    readBackup({
      ...exportJournal(st),
      events: [{ ...st.events[0], day: "<bad>" }],
    }),
  );
});
test("QStash registers one stable schedule and forwards only the scoped dispatch credential", async () => {
  const env = {
    APP_ORIGIN: host,
    QSTASH_URL: "https://scheduler.example",
    QSTASH_TOKEN: "fixture",
  };
  const capture = [];
  const transport = async (u, o) => {
    capture.push([u, o]);
    return Response.json({ scheduleId: o.headers["Upstash-Schedule-Id"] });
  };
  assert.equal(
    await ensureSchedule(env, transport),
    await ensureSchedule(env, transport),
  );
  const [u, o] = capture[0];
  assert.equal(u.pathname, "/v2/schedules/" + host + "/api/push/dispatch");
  assert.equal(o.headers["Upstash-Cron"], cron);
  assert.equal(
    o.headers["Upstash-Forward-Authorization"],
    "Bearer " + dispatchToken(),
  );
  await assert.rejects(
    ensureSchedule({ ...env, VERCEL_ENV: "preview" }, transport),
  );
});
test("dispatch deduplicates retries, releases temporary failures and retires expired subscriptions", async () => {
  const now = new Date("2026-12-10T02:30:00Z"),
    state = {
      day: "2026-12-10",
      total: 0,
      goal: 3000,
      left: 0,
      lastDrink: 0,
      reviewed: "",
    };
  assert.ok(validState(state));
  const claims = new Set(),
    devices = new Set(["phone"]);
  const db = {
    ids: async () => [...devices],
    read: async () => ({ state, sub: {} }),
    keys: async () => ({}),
    claim: async (id, k) => (claims.has(k) ? false : !!claims.add(k)),
    release: async (id, k) => claims.delete(k),
    remove: async (id) => devices.delete(id),
  };
  assert.equal(
    (
      await dispatch(db, host, now, async () => {
        throw Error();
      })
    ).failed,
    1,
  );
  assert.equal((await dispatch(db, host, now, async () => "sent")).sent, 1);
  assert.equal(
    (await dispatch(db, host, now, async () => assert.fail())).sent,
    0,
  );
  claims.clear();
  await dispatch(db, host, now, async () => "expired");
  assert.equal(devices.size, 0);
});

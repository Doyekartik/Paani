import test from "node:test";
import assert from "node:assert/strict";
import { summary, dayKey, validateReview } from "../public/model.mjs";
import { reminder } from "../lib/reminders.mjs";
const a = "2026-12-09",
  b = "2026-12-10";
test("a fill adds no intake, a day carries partial water, and repeated review replaces the tally", () => {
  const st = {
    events: [
      { day: a, type: "fill", at: 1 },
      { day: a, type: "sip", ml: 400, at: 2 },
      { day: a, type: "glass", ml: 200, at: 3 },
    ],
  };
  assert.equal(summary(st, a).total, 600);
  assert.equal(summary(st, b).left, 1800);
  st.events.push(
    { day: b, type: "empty", at: 4 },
    { day: b, type: "fill", at: 5 },
    { day: b, type: "sip", ml: 300, at: 6 },
    { day: b, type: "fill", at: 7 },
  );
  let s = summary(st, b);
  assert.equal(s.total, 2100);
  assert.equal(s.topups, 300);
  assert.equal(s.fills, 1);
  for (let i = 0; i < 2; i++)
    st.events.push({ day: b, type: "review", fills: 1, left: 1900, at: 8 + i });
  s = summary(st, b);
  assert.equal(s.total, 2400);
  assert.equal(s.left, 1900);
  assert.equal(s.reviewed, true);
  assert.equal(validateReview({ ...s, opening: 0, topups: 0 }, 0, 1), false);
});
test("midnight in India reviews yesterday and daytime nudges respect sleep, goal and recent intake", () => {
  const now = new Date("2026-12-09T18:30:00Z"),
    s = { day: b, total: 0, goal: 3000, lastDrink: 0, left: 0 };
  assert.equal(dayKey(now), b);
  assert.match(reminder(s, now).url, /2026-12-09/);
  assert.equal(reminder({ ...s, reviewed: a }, now), null);
  const morning = new Date("2026-12-10T02:30:00Z");
  assert.match(reminder(s, morning).title, /Refill/);
  assert.equal(reminder({ ...s, total: 3000 }, morning), null);
  assert.equal(reminder({ ...s, lastDrink: +morning - 60000 }, morning), null);
  assert.equal(reminder(s, new Date("2026-12-09T21:30:00Z")), null);
});

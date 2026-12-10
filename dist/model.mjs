export const CAPACITY = 2200;
export const ZONE = "Asia/Kolkata";
const dates = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const dayKey = (date = new Date()) => dates.format(date);
export const shiftDay = (day, offset) =>
  new Date(Date.parse(day + "T12:00:00Z") + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export const initial = () => ({
  goal: 3000,
  started: dayKey(),
  events: [],
  device: crypto.randomUUID(),
  reminders: false,
});
export function summary(state, day) {
  let left = 0,
    opening = 0,
    fills = 0,
    topups = 0,
    jug = 0,
    glasses = 0,
    reviewed = false;
  for (const e of [...state.events].sort(
    (a, b) => a.day.localeCompare(b.day) || a.at - b.at,
  )) {
    if (e.day > day) break;
    const current = e.day === day;
    if (e.type === "review") {
      if (current) {
        fills = e.fills;
        jug = Math.max(0, opening + fills * CAPACITY + topups - e.left);
        reviewed = true;
      }
      left = e.left;
    } else if (e.type === "refill") {
      if (current) {
        jug += left;
        fills++;
      }
      left = CAPACITY;
    } else if (e.type === "fill") {
      if (current) {
        if (left === 0) fills++;
        else topups += CAPACITY - left;
      }
      left = CAPACITY;
    } else if (e.type === "empty" || e.type === "sip") {
      const used = e.type === "empty" ? left : Math.min(left, e.ml);
      if (current) jug += used;
      left -= used;
    } else if (e.type === "glass" && current) glasses += e.ml;
    if (!current) opening = left;
  }
  return {
    left,
    opening,
    fills,
    topups,
    jug,
    glasses,
    total: jug + glasses,
    reviewed,
  };
}
export function validateReview(s, fills, left) {
  return (
    Number.isInteger(fills) &&
    fills >= 0 &&
    fills <= 50 &&
    Number.isInteger(left) &&
    left >= 0 &&
    left <= CAPACITY &&
    left <= s.opening + fills * CAPACITY + s.topups
  );
}
let dbPromise;
function db() {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("paani-journal", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("journal");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
export async function change(mutator) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("journal", "readwrite");
    const store = tx.objectStore("journal");
    const req = store.get("state");
    let state, failure;
    req.onsuccess = () => {
      try {
        state = req.result ?? initial();
        mutator?.(state);
        store.put(state, "state");
      } catch (err) {
        failure = err;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(state);
    tx.onabort = () => reject(failure || tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

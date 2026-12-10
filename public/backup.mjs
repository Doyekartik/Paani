import { dayKey } from "./model.mjs";
export function exportJournal(state) {
  return {
    format: "paani-journal",
    version: 1,
    started: state.started,
    goal: state.goal,
    events: state.events,
  };
}
function dateValid(day) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(day + "T12:00:00Z");
  return Number.isFinite(+d) && d.toISOString().startsWith(day);
}
const integer = (v, min, max) =>
  Number.isSafeInteger(v) && v >= min && v <= max;
export function readBackup(value) {
  if (
    value?.format !== "paani-journal" ||
    value.version !== 1 ||
    !dateValid(value.started) ||
    value.started > dayKey() ||
    !integer(value.goal, 1, 10000) ||
    !Array.isArray(value.events) ||
    value.events.length > 100000
  )
    throw Error("Choose a valid Paani journal backup.");
  const seen = new Set();
  const events = value.events.map((e) => {
    if (
      !e ||
      typeof e.id !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(e.id) ||
      seen.has(e.id) ||
      !dateValid(e.day) ||
      e.day < value.started ||
      e.day > dayKey() ||
      !integer(e.at, 0, 8640000000000000)
    )
      throw Error("The backup contains an invalid entry.");
    seen.add(e.id);
    const base = { id: e.id, day: e.day, type: e.type, at: e.at };
    if (
      e.type === "review" &&
      integer(e.fills, 0, 50) &&
      integer(e.left, 0, 2200)
    )
      return { ...base, fills: e.fills, left: e.left };
    if (
      ["fill", "refill", "empty", "sip", "glass"].includes(e.type) &&
      integer(e.ml, 1, e.type === "glass" ? 10000 : 2200)
    )
      return {
        ...base,
        ml: e.ml,
        topup: e.type === "fill" && e.topup === true,
      };
    throw Error("The backup has an unknown entry or invalid amount.");
  });
  return { started: value.started, goal: value.goal, events };
}
export function mergeBackup(st, backup) {
  const seen = new Set(st.events.map((e) => e.id)),
    added = backup.events.filter((e) => !seen.has(e.id));
  st.events = st.events.concat(added).sort((a, b) => a.at - b.at);
  st.started = st.started < backup.started ? st.started : backup.started;
  st.goal = backup.goal;
  return added.length;
}

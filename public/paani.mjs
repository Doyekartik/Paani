import {
  CAPACITY,
  ZONE,
  change,
  dayKey,
  shiftDay,
  summary,
  validateReview,
} from "./model.mjs";
import { icons, icon } from "./icons.mjs";
import { exportJournal, readBackup, mergeBackup } from "./backup.mjs";
const $ = (q) => document.querySelector(q),
  fmt = (n) => n.toLocaleString("en-IN"),
  ml = (n) => fmt(n) + " ml";
const label = (day, long = false) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
    timeZone: ZONE,
  });
const modal = $("#modal"),
  body = $("#dialog-body"),
  notify = $("#toast");
let state,
  today = dayKey(),
  page = "today",
  timer,
  syncQueue = Promise.resolve(),
  registration,
  pushKey,
  checkShown = "",
  undoId;
const bus =
  "BroadcastChannel" in window ? new BroadcastChannel("paani-changes") : null;
function toast(message, id) {
  clearTimeout(timer);
  undoId = id;
  notify.replaceChildren(document.createTextNode(message));
  if (id) {
    const undo = document.createElement("button");
    undo.textContent = "Undo";
    undo.dataset.action = "undo";
    notify.append(undo);
  }
  notify.classList.add("show");
  timer = setTimeout(() => notify.classList.remove("show"), id ? 7500 : 4500);
}
function button(action, name, symbol, cls = "primary") {
  return (
    '<button class="' +
    cls +
    '" data-action="' +
    action +
    '">' +
    (symbol ? icon(symbol) : "") +
    name +
    "</button>"
  );
}
function show(html) {
  body.innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.setAttribute(
    "aria-label",
    body.querySelector("h2")?.textContent || "Journal",
  );
}
function render() {
  today = dayKey();
  const s = summary(state, today);
  $("#date").textContent = label(today, true);
  $("#intake").textContent = fmt(s.total);
  $("#target").textContent = ml(state.goal);
  const pc = Math.round((s.total / state.goal) * 100);
  $("#percent").textContent = pc + "%";
  $("#progress").style.strokeDasharray = Math.min(100, pc) + " 100";
  $(".track").setAttribute("aria-valuenow", Math.min(100, pc));
  $("#jug-state").textContent =
    s.left === 0
      ? "Empty"
      : s.left === CAPACITY
        ? "Full · 2,200 ml"
        : ml(s.left) + " left";
  $("#jug-actions").innerHTML = s.left
    ? button("empty", "Finished jug", "check") +
      button("level", "Update level", null, "secondary")
    : button("fill", "Fill my jug", "plus");
  $("#today").hidden = page !== "today";
  $("#history").hidden = page !== "history";
  $("#title").textContent = page === "today" ? "Today" : "History";
  document
    .querySelectorAll("[data-page]")
    .forEach((b) =>
      b.setAttribute(
        "aria-current",
        b.dataset.page === page ? "page" : "false",
      ),
    );
  const entries = state.events
    .filter((e) => e.day === today)
    .slice()
    .reverse();
  $("#log-sub").textContent =
    s.fills +
    " full " +
    (s.fills === 1 ? "fill" : "fills") +
    " · " +
    ml(s.jug) +
    " from jug · " +
    ml(s.glasses) +
    " from other drinks";
  $("#log").innerHTML = entries.length
    ? entries
        .map((e) => {
          const name = {
            glass: "Glass logged",
            sip: "Drank from jug",
            empty: "Finished jug",
            refill: "Finished and refilled",
            fill: e.topup ? "Jug topped up" : "Jug filled",
            review: "Daily check-in saved",
          }[e.type];
          const val = ["glass", "sip", "empty", "refill"].includes(e.type)
            ? "+" + ml(e.ml)
            : e.type === "review"
              ? "Reviewed"
              : ml(e.ml) + " filled";
          const time = new Date(e.at).toLocaleTimeString("en-IN", {
            hour: "numeric",
            minute: "2-digit",
            timeZone: ZONE,
          });
          return (
            '<div class="log-row"><span class="row-icon">' +
            icon(
              e.type === "review"
                ? "moon"
                : e.type === "glass"
                  ? "glass"
                  : "jug",
            ) +
            "</span><div><strong>" +
            name +
            "</strong><small>" +
            time +
            '</small></div><span class="amount">' +
            val +
            "</span></div>"
          );
        })
        .join("")
    : '<div class="empty-log"><i>' +
      icon("list") +
      "</i>Your fills and drinks will appear here.</div>";
  if (page === "history") {
    const days = new Set(state.events.map((e) => e.day));
    for (let i = 0; i < 7; i++) {
      const d = shiftDay(today, -i);
      if (d >= state.started) days.add(d);
    }
    days.add(today);
    $("#history").innerHTML =
      "<h2>Daily totals</h2><p>Select a day to review your jug and glasses.</p>" +
      Array.from(days)
        .sort()
        .reverse()
        .map((d) => {
          const h = summary(state, d);
          return (
            '<button class="history-row" data-review="' +
            d +
            '"><span class="row-icon">' +
            icon("calendar") +
            "</span><span><strong>" +
            label(d) +
            "</strong><small>" +
            h.fills +
            " full fills · " +
            (h.reviewed ? "Checked in" : "Open") +
            '</small></span><span class="amount">' +
            ml(h.total) +
            "</span></button>"
          );
        })
        .join("");
  }
}
function snapshot() {
  const d = dayKey(),
    s = summary(state, d),
    y = shiftDay(d, -1);
  return {
    day: d,
    total: s.total,
    goal: state.goal,
    left: s.left,
    reviewed: s.reviewed ? d : summary(state, y).reviewed ? y : "",
    lastDrink: Math.max(
      0,
      ...state.events
        .filter(
          (e) =>
            e.day === d && ["empty", "sip", "glass", "refill"].includes(e.type),
        )
        .map((e) => e.at),
    ),
  };
}
async function api(action, data) {
  const res = await fetch("/api/push/" + action, {
    method: data ? "POST" : "GET",
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    const error = Error(
      detail.error || "Could not reach the reminder service.",
    );
    error.status = res.status;
    throw error;
  }
  return res.json();
}
function sync() {
  if (state.reminders)
    syncQueue = syncQueue
      .catch(() => {})
      .then(() => api("state", { id: state.device, state: snapshot() }))
      .catch(async (err) => {
        if (err.status === 410) {
          state = await change((st) => {
            st.reminders = false;
          });
          toast("Saved. Open Reminders to reconnect this device.");
        } else if (err.status === 401) {
          toast("Saved. Reopen Paani online to unlock reminder sync.");
        } else
          toast("Saved on this device. Reminder sync will retry when online.");
      });
}
async function save(fn) {
  state = await change(fn);
  render();
  bus?.postMessage("updated");
  sync();
}
async function log(type, amount) {
  const id = crypto.randomUUID();
  await save((st) => {
    const d = dayKey(),
      s = summary(st, d);
    if (type === "fill" && s.left === CAPACITY)
      throw Error("Your jug is already full.");
    if ((type === "empty" || type === "refill") && !s.left)
      throw Error("Your jug is already empty.");
    if (type === "sip" && amount > s.left)
      throw Error("That exceeds the water left in your jug.");
    const volume =
      type === "empty" || type === "refill"
        ? s.left
        : type === "fill"
          ? CAPACITY - s.left
          : amount;
    st.events.push({
      id,
      type,
      ml: volume,
      at: Date.now(),
      day: d,
      topup: type === "fill" && s.left > 0,
    });
  });
  modal.close();
  toast(
    type === "fill"
      ? "Jug fill recorded."
      : type === "refill"
        ? "Jug finished and refilled."
        : type === "empty"
          ? "Finished jug recorded."
          : ml(amount) + " logged.",
    id,
  );
}
function review(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today || d < state.started)
    d = today;
  const s = summary(state, d);
  show(
    '<h2>Daily check-in</h2><p class="modal-copy">' +
      label(d, true) +
      ' · India time</p><p class="note">Count each full 2,200 ml fill, including the first. Enter what was still in your jug at the end of this day.</p><form id="review-form"><label>Full fills for the day<input name="fills" type="number" min="0" max="50" step="1" inputmode="numeric" required value="' +
      s.fills +
      '"></label><label>Water left in the jug (ml)<input name="left" type="number" min="0" max="2200" step="1" inputmode="numeric" required value="' +
      s.left +
      '"></label><small>Carried in ' +
      ml(s.opening) +
      " · Top-ups " +
      ml(s.topups) +
      " · Other drinks " +
      ml(s.glasses) +
      '</small><output class="review-total"></output><p class="err" role="alert"></p><button class="primary">Save check-in</button></form>',
  );
  const form = $("#review-form");
  function values() {
    return [+form.elements.fills.value, +form.elements.left.value];
  }
  function preview() {
    const [f, l] = values();
    form.querySelector("output").textContent = validateReview(s, f, l)
      ? "Day total · " + ml(s.opening + f * CAPACITY + s.topups - l + s.glasses)
      : "Check the fill count and remaining amount.";
  }
  preview();
  form.oninput = preview;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const [fills, left] = values();
    try {
      const id = crypto.randomUUID();
      await save((st) => {
        if (!validateReview(summary(st, d), fills, left))
          throw Error(
            "Water left exceeds the water available. Check your fill count.",
          );
        st.events.push({
          id,
          day: d,
          type: "review",
          at: Date.now(),
          fills,
          left,
        });
      });
      modal.close();
      toast("Check-in saved for " + label(d) + ".", id);
    } catch (err) {
      form.querySelector(".err").textContent = err.message;
    }
  };
}
function amountForm(kind) {
  const s = summary(state, today),
    goal = kind === "goal",
    level = kind === "level";
  show(
    "<h2>" +
      (goal ? "Daily drinks goal" : level ? "Jug level" : "Log a drink") +
      '</h2><p class="modal-copy">' +
      (goal
        ? "Choose a target for all drinks across your day."
        : level
          ? "Enter the amount still in your jug after drinking."
          : "Choose where the drink came from to keep your jug level accurate.") +
      '</p><form id="amount-form">' +
      (!goal && !level
        ? '<label>Drink source<select name="source"><option value="glass">Separate glass or other drink</option><option value="sip">From my jug</option></select></label>'
        : "") +
      "<label>" +
      (goal ? "Daily goal" : level ? "Water remaining" : "Amount") +
      ' (ml)<input name="amount" type="number" inputmode="numeric" required step="1" min="' +
      (level ? 0 : 1) +
      '" max="' +
      (level ? s.left : goal ? 10000 : 10000) +
      '" value="' +
      (goal ? state.goal : level ? s.left : "") +
      '" placeholder="e.g. 250"></label><p class="err" role="alert"></p><button class="primary">' +
      (goal ? "Save goal" : level ? "Save level" : "Add drink") +
      "</button></form>" +
      (level
        ? '<div class="formstack">' +
          button("refill", "Finished and refilled", "jug", "secondary") +
          (s.left < CAPACITY
            ? button("topup", "Topped up to 2,200 ml", "plus", "secondary")
            : "") +
          "</div>"
        : "") +
      (goal
        ? '<div class="formstack">' +
          button("guide", "Where the goal comes from", "info", "secondary") +
          "</div>"
        : ""),
  );
  const f = $("#amount-form");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const n = Number(f.elements.amount.value);
    try {
      if (goal) {
        await save((st) => (st.goal = n));
        modal.close();
        toast("Daily goal updated.");
      } else if (level) {
        const fresh = summary(await change(), dayKey());
        if (fresh.left !== s.left)
          throw Error("Jug level changed. Reopen the level control.");
        if (n === s.left) {
          modal.close();
          return;
        }
        await log("sip", s.left - n);
      } else await log(f.elements.source.value, n);
    } catch (err) {
      f.querySelector(".err").textContent = err.message;
    }
  };
}
function guidance() {
  show(
    '<div class="guide"><h2>Your hydration guide</h2><p>For men aged 19–30, the reference intake is 3.7 L of total water daily. About 3 L came from drinks and 0.7 L from food in the reference data.</p><p>Your starting drinks goal is 3,000 ml. One full jug and four 200 ml glasses make 3,000 ml. Tea, coffee and milk count too.</p><p>Thirst, heat, exercise and sweat change how much you need. Spread drinks through the day. You can leave a goal unfinished.</p><p>Research hasn’t found that creatine loading itself causes dehydration. Paani adds no fixed extra water for creatine.</p><p><a href="https://www.nationalacademies.org/read/10925/chapter/6" target="_blank" rel="noopener">Water intake reference</a> <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7871530/" target="_blank" rel="noopener">Creatine review</a></p>' +
      button("goal", "Edit daily goal", "edit") +
      "</div>",
  );
}
async function settings() {
  show(
    '<h2>Reminders</h2><p class="modal-copy">From 8 am to 8 pm India time, Paani checks every two hours. It skips drink nudges after a recent drink or once you reach your goal.</p><p class="note">At midnight, review the day that just ended. If you miss it, your check-in will be ready next time you open Paani.</p><div class="formstack" id="push-controls"><small>Checking device support…</small></div>',
  );
  const el = $("#push-controls");
  const iphone =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if (
    iphone &&
    !matchMedia("(display-mode: standalone)").matches &&
    !navigator.standalone
  ) {
    el.innerHTML =
      "<strong>Install on iPhone</strong><span>In Safari, tap Share → Add to Home Screen. Open Paani from its icon, then tap the bell to enable reminders. Requires iOS 16.4 or later.</span>";
    return;
  }
  if (
    !("PushManager" in window) ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  ) {
    el.textContent =
      "This browser does not support Web Push. On iPhone, use Paani from the Home Screen on iOS 16.4 or later.";
    return;
  }
  try {
    registration = await workerReady;
    if (!registration) throw Error();
    pushKey = (await api("key")).key;
    const sub = await registration.pushManager.getSubscription();
    if (Notification.permission === "denied")
      el.textContent =
        "Notifications are blocked. Allow Paani notifications in your device settings, then reopen this panel.";
    else if (sub && state.reminders)
      el.innerHTML =
        button("test", "Send a test notification", "bell") +
        button("disable", "Turn off reminders", null, "secondary");
    else el.innerHTML = button("enable", "Enable reminders", "bell");
  } catch (err) {
    el.textContent =
      err.message || "Connect to the internet and reopen Reminders.";
  }
}
async function enable() {
  const bytes = Uint8Array.from(
    atob(pushKey.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
  // Invoke subscription directly during the button gesture on iOS.
  const sub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes,
  });
  await api("subscribe", {
    id: state.device,
    state: snapshot(),
    subscription: sub.toJSON(),
  });
  await save((st) => (st.reminders = true));
  await settings();
  toast("Reminders enabled on this device.");
}
async function action(a) {
  if (a === "backup") {
    show(
      '<h2>Journal backup</h2><p class="modal-copy">Save a copy of your entries and daily goal in Files. You can restore it on another Paani installation.</p><div class="formstack">' +
        button("download", "Save backup", "archive") +
        '<label>Restore from Files<input id="backup-file" type="file" accept="application/json,.json"></label><p class="err" role="alert"></p></div>',
    );
    $("#backup-file").onchange = async (e) => {
      try {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 25 * 1024 * 1024)
          throw Error("This file is too large.");
        const backup = readBackup(JSON.parse(await file.text()));
        const existing = new Set(state.events.map((event) => event.id));
        const count = backup.events.filter(
          (event) => !existing.has(event.id),
        ).length;
        show(
          '<h2>Restore journal?</h2><p class="modal-copy">Add ' +
            count +
            " new entries and set your goal to " +
            ml(backup.goal) +
            '. Your current entries will be kept.</p><div class="formstack"><button class="primary" id="restore">Restore backup</button></div>',
        );
        $("#restore").onclick = async (e) => {
          e.currentTarget.disabled = true;
          try {
            await save((st) => mergeBackup(st, backup));
            modal.close();
            toast("Backup restored.");
          } catch {
            show(
              "<h2>Restore failed</h2><p>Check device storage and try again.</p>",
            );
          }
        };
      } catch (err) {
        body.querySelector(".err").textContent = err.message;
      }
    };
    return;
  }
  if (a === "download") {
    const file = new File(
      [JSON.stringify(exportJournal(state))],
      "paani-" + dayKey() + ".json",
      { type: "application/json" },
    );
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Paani journal" });
      } catch (err) {
        if (err.name !== "AbortError") throw err;
      }
    } else {
      const url = URL.createObjectURL(file),
        link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    return;
  }
  if (a === "fill" || a === "topup") return log("fill");
  if (a === "empty" || a === "refill") return log(a);
  if (a === "glass200" || a === "glass300")
    return log("glass", Number(a.slice(5)));
  if (["custom", "goal", "level"].includes(a)) return amountForm(a);
  if (a === "review") return review(today);
  if (a === "guide") return guidance();
  if (a === "settings") return settings();
  if (a === "enable") return enable();
  if (a === "test") {
    await api("test", { id: state.device });
    toast("Test sent. Check your notifications.");
    return;
  }
  if (a === "disable") {
    await api("disable", { id: state.device });
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    await save((st) => (st.reminders = false));
    return settings();
  }
  if (a === "undo") {
    const id = undoId;
    await save((st) => {
      if (st.events.at(-1)?.id !== id)
        throw Error(
          "A newer entry has been saved. Use daily check-in to correct the total.",
        );
      st.events.pop();
    });
    toast("Last entry undone.");
  }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !state) return;
  if (b.id === "close") {
    modal.close();
    return;
  }
  if (b.dataset.page) {
    page = b.dataset.page;
    render();
    return;
  }
  if (b.dataset.review) return review(b.dataset.review);
  if (!b.dataset.action) return;
  b.disabled = true;
  try {
    await action(b.dataset.action);
  } catch (err) {
    const msg =
      err.name === "NotAllowedError"
        ? "Allow notifications in device settings to enable reminders."
        : err.message || "Could not save. Please try again.";
    if (modal.open) {
      let p = body.querySelector(".action-error");
      if (!p) {
        p = document.createElement("p");
        p.className = "err action-error";
        body.append(p);
      }
      p.textContent = msg;
    } else toast(msg);
  } finally {
    b.disabled = false;
  }
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      modal.close();
  }
});
function missed() {
  const y = shiftDay(today, -1);
  if (
    !modal.open &&
    y >= state.started &&
    !summary(state, y).reviewed &&
    checkShown !== y
  ) {
    checkShown = y;
    review(y);
  }
}
async function refresh() {
  state = await change();
  render();
  missed();
}
const workerReady =
  "serviceWorker" in navigator
    ? navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => navigator.serviceWorker.ready)
        .catch(() => null)
    : Promise.resolve(null);
icons();

try {
  state = await change();
  render();
  const d = new URL(location.href).searchParams.get("review");
  if (d) {
    review(d);
    history.replaceState(null, "", "/today.html");
  } else missed();
  sync();
} catch {
  show(
    "<h2>Storage unavailable</h2><p>Allow this site to use device storage, then reload Paani to start logging drinks.</p>",
  );
}
bus?.addEventListener("message", refresh);
window.addEventListener("online", sync);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state) refresh().then(sync);
});
setInterval(() => {
  if (state && today !== dayKey()) refresh();
}, 15000);

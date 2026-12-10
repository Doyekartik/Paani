const allowedPushHosts = [
  "web.push.apple.com",
  "push.apple.com",
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
];
export function validSubscription(sub) {
  try {
    const u = new URL(sub.endpoint);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      allowedPushHosts.some(
        (h) => u.hostname === h || u.hostname.endsWith("." + h),
      ) &&
      /^[A-Za-z0-9_-]{86,88}$/.test(sub.keys.p256dh) &&
      /^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth)
    );
  } catch {
    return false;
  }
}
export function reminder(state, now = new Date()) {
  const india = new Date(now.getTime() + 19800000),
    day = india.toISOString().slice(0, 10),
    hour = india.getUTCHours();
  const slot = day + "-" + hour;
  if (hour === 0) {
    const yesterday = new Date(india.getTime() - 86400000)
      .toISOString()
      .slice(0, 10);
    if (state.reviewed === yesterday) return null;
    return {
      slot,
      tag: "daily-review",
      title: "How much did you drink yesterday?",
      body: "Confirm your jug fills and how much was left. Your glasses are already counted.",
      url: "/today.html?review=" + yesterday,
    };
  }
  if (
    hour < 8 ||
    hour > 20 ||
    hour % 2 ||
    now.getTime() - state.lastDrink < 60 * 60000 ||
    (state.day === day && state.total >= state.goal)
  )
    return null;
  return {
    slot,
    tag: "drink",
    title: state.left ? "Time for a water break?" : "Refill your jug?",
    body: state.left
      ? "Take a sip if you’re thirsty. Tap to log a drink."
      : "Fill your 2.2 L jug to keep water handy today.",
    url: "/today.html",
  };
}

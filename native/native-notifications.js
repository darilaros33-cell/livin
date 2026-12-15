import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { StatusBar } from "@capacitor/status-bar";

const isNative = Capacitor.isNativePlatform();
if (isNative) {
  StatusBar.setOverlaysWebView({ overlay: false }).catch(err => console.warn("LIVIN status bar:", err));
}


function stableId(value) {
  let hash = 2166136261;
  for (const ch of String(value)) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2000000000 + 1;
}

function nextDate(dayKey, time) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function upcomingDays(count = 21) {
  const now = new Date();
  return Array.from({ length: count }, (_, offset) => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return { date, key: `${y}-${m}-${d}`, weekday: date.getDay() };
  });
}

function reminder(title, body, key, at) {
  if (!(at instanceof Date) || at.getTime() <= Date.now()) return null;
  return {
    id: stableId(key),
    title,
    body,
    schedule: { at, allowWhileIdle: true },
    extra: { livinReminder: true, reminderKey: key, type: key.split(":")[0], itemId: key.split(":")[1] },
    sound: "default",
  };
}

function collect(data) {
  const notices = [];
  const days = upcomingDays(21);
  for (const task of data.tasks || []) {
    if (task.completed || !task.due || !task.time) continue;
    const at = nextDate(task.due, task.time);
    const n = reminder("Time for your task", task.title || "You have a task scheduled.", `task:${task.id}:${task.due}:${task.time}`, at);
    if (n) notices.push(n);
  }
  for (const item of data.routine || []) {
    if (item.paused || !item.time) continue;
    const weekdays = Array.isArray(item.weekdays) ? item.weekdays : [0,1,2,3,4,5,6];
    for (const day of days) {
      if (!weekdays.includes(day.weekday)) continue;
      const at = nextDate(day.key, item.time);
      const n = reminder("Time for your routine", item.title || "Your routine is ready.", `routine:${item.id}:${day.key}`, at);
      if (n) notices.push(n);
    }
  }
  for (const habit of data.habits || []) {
    if (habit.paused || !habit.time) continue;
    for (const day of days) {
      const frequency = habit.frequency || "Daily";
      const due = frequency === "Daily" ||
        (frequency === "Weekdays" && day.weekday >= 1 && day.weekday <= 5) ||
        (frequency === "Weekends" && (day.weekday === 0 || day.weekday === 6)) ||
        (frequency === "Weekly" && day.weekday === 0);
      if (!due || (habit.checkins || []).includes(day.key)) continue;
      const at = nextDate(day.key, habit.time);
      const n = reminder("Time for your habit", habit.title || "Your habit reminder is here.", `habit:${habit.id}:${day.key}`, at);
      if (n) notices.push(n);
    }
  }
  return notices.slice(0, 450);
}

async function permissionState() {
  if (!isNative) return "unavailable";
  const result = await LocalNotifications.checkPermissions();
  return result.display || "prompt";
}

async function enable() {
  if (!isNative) return { enabled: false, reason: "native-only" };
  let state = await permissionState();
  if (state !== "granted") {
    const result = await LocalNotifications.requestPermissions();
    state = result.display;
  }
  return { enabled: state === "granted", permission: state };
}

async function sync(data) {
  if (!isNative || !data) return;
  const existing = await LocalNotifications.getPending();
  const reminderIds = (existing.notifications || []).filter(item => item.extra?.livinReminder).map(item => ({ id: item.id }));
  if (reminderIds.length) await LocalNotifications.cancel({ notifications: reminderIds });
  if (data.notificationsEnabled !== true) return;
  const state = await permissionState();
  if (state !== "granted") return;
  const pending = collect(data);
  if (pending.length) await LocalNotifications.schedule({ notifications: pending });
}

async function scheduleFocusComplete(at) {
  if (!isNative || await permissionState() !== "granted") return;
  await LocalNotifications.cancel({ notifications: [{ id: stableId("livin-focus-complete") }] });
  await LocalNotifications.schedule({ notifications: [{
    id: stableId("livin-focus-complete"),
    title: "Focus session complete",
    body: "Your focus session is finished. Take a moment to reset.",
    schedule: { at, allowWhileIdle: true },
    extra: { livinFocusComplete: true, type: "timer" },
    sound: "default",
  }] });
}

async function cancelFocusComplete() {
  if (!isNative) return;
  await LocalNotifications.cancel({ notifications: [{ id: stableId("livin-focus-complete") }] });
}

window.LIVINNativeNotifications = {
  isNative,
  enable,
  sync,
  permissionState,
  scheduleFocusComplete,
  cancelFocusComplete,
};
LocalNotifications.addListener("localNotificationActionPerformed", action => {
  window.dispatchEvent(new CustomEvent("livin-open-reminder", { detail: action.notification.extra || {} }));
});
window.dispatchEvent(new Event("livin-native-notifications-ready"));

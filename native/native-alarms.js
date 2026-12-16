import { Capacitor, registerPlugin } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

const NativeAlarm = registerPlugin("LivinAlarm");
const native = Capacitor.isNativePlatform();
const api = {
  isNative: native,
  async ensurePermissions() {
    if (!native) return { native: false };
    let p = await LocalNotifications.checkPermissions();
    if (p.display === "prompt") p = await LocalNotifications.requestPermissions();
    let exact = await NativeAlarm.canScheduleExactAlarms();
    if (!exact.allowed && !localStorage.getItem("livin-exact-alarm-requested")) {
      localStorage.setItem("livin-exact-alarm-requested", "1");
      exact = await NativeAlarm.requestExactAlarmAccess();
    }
    return { native: true, notifications: p.display, exact: !!exact.allowed };
  },
  async requestExactAccess() { return native ? NativeAlarm.requestExactAlarmAccess() : { allowed:false }; },
  async listSounds() { return native ? NativeAlarm.listSounds() : { sounds:[] }; },
  async pickAudio() { return native ? NativeAlarm.pickAudio() : { cancelled:true }; },
  async save(alarm) { if (native) return NativeAlarm.saveAlarm({ alarm }); return { saved:false }; },
  async remove(id) { if (native) return NativeAlarm.deleteAlarm({ id }); return { deleted:false }; },
  async sync(alarms) { if (native) return NativeAlarm.syncAlarms({ alarms }); },
  async getStored() { return native ? NativeAlarm.getAlarms() : { alarms:[] }; },
  async openSettings() { if (native) return NativeAlarm.openAppSettings(); }
};
window.LIVINNativeAlarms = api;
window.dispatchEvent(new Event("livin-native-alarms-ready"));
if (native) api.ensurePermissions().then(result => {
  window.dispatchEvent(new CustomEvent("livin-permissions-ready", { detail: result }));
}).catch(err => console.warn("LIVIN permissions:", err));

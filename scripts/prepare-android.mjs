import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const webDir = path.join(root, "www");
fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });

for (const name of ["index.html", "manifest.json", "sw.js", "assets"]) {
  const source = path.join(root, name);
  if (fs.existsSync(source)) {
    fs.cpSync(source, path.join(webDir, name), { recursive: true });
  }
}

await build({
  entryPoints: ["native/native-notifications.js"],
  outfile: path.join(webDir, "native-notifications.js"),
  bundle: true,
  platform: "browser",
  format: "iife",
  target: ["es2020"],
});

const htmlPath = path.join(webDir, "index.html");
let html = fs.readFileSync(htmlPath, "utf8");
const marker = '<script src="./native-notifications.js"></script>';\nconst alarmMarker = '<script src="./native-alarms.js"></script>';
if (!html.includes(marker)) {
  html = html.replace("</head>", `  ${marker}\n</head>`);
}
if (!html.includes(alarmMarker)) html = html.replace("</head>", `  ${alarmMarker}\\n</head>`);\nfs.writeFileSync(htmlPath, html);

const androidJavaRoot = path.join(root, "android", "app", "src", "main", "java");
function findMainActivity(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === "MainActivity.java") {
      return full;
    }
  }
  return null;
}
const mainActivityPath = findMainActivity(androidJavaRoot);
if (!mainActivityPath) {
  throw new Error("Could not locate Capacitor MainActivity.java for the Android inset fix.");
}
let mainActivity = fs.readFileSync(mainActivityPath, "utf8");
if (!mainActivity.includes("LIVIN_WINDOW_INSETS_FIX")) {
  mainActivity = mainActivity.replace(
    /^(package [^;]+;\s*)/m,
    "$1\nimport android.os.Bundle;\nimport android.view.View;\n"
  );
  const onCreateCall = "super.onCreate(savedInstanceState);";
  if (!mainActivity.includes(onCreateCall)) {
    throw new Error("Capacitor MainActivity does not contain the expected onCreate lifecycle call.");
  }
  const insetSetup = `
      // LIVIN_WINDOW_INSETS_FIX: keep the app header below Android's status bar.
      final View content = findViewById(android.R.id.content);
      getWindow().getDecorView().setOnApplyWindowInsetsListener((view, insets) -> {
        int topInset = insets.getSystemWindowInsetTop();
        content.setPadding(
          content.getPaddingLeft(),
          topInset,
          content.getPaddingRight(),
          content.getPaddingBottom()
        );
        return insets;
      });
      getWindow().getDecorView().requestApplyInsets();
  `;
  mainActivity = mainActivity.replace(onCreateCall, onCreateCall + insetSetup);
  fs.writeFileSync(mainActivityPath, mainActivity);
  console.log("Applied native Android status-bar inset handling to LIVIN.");
}


const alarmJavaDir = path.join(androidJavaRoot, path.relative(androidJavaRoot, path.dirname(mainActivityPath)));
for (const name of ["LivinAlarmPlugin.java", "AlarmReceiver.java", "AlarmPlaybackService.java", "BootReceiver.java"]) {
  const source = path.join(root, "native", "android", name);
  fs.copyFileSync(source, path.join(alarmJavaDir, name));
}
if (!mainActivity.includes("LivinAlarmPlugin.class")) {
  mainActivity = mainActivity.replace(/(public class MainActivity extends BridgeActivity\\s*\\{)/, "$1\\n    @Override\\n    public void onCreate(Bundle savedInstanceState) {\\n        registerPlugin(LivinAlarmPlugin.class);\\n        super.onCreate(savedInstanceState);\\n    }");
  fs.writeFileSync(mainActivityPath, mainActivity);
}

const manifestPath = path.join(root, "android", "app", "src", "main", "AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");
const permissions = [
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.SCHEDULE_EXACT_ALARM",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"
];
for (const permission of permissions) {
  const tag = '<uses-permission android:name="' + permission + '" />';
  if (!manifest.includes(permission)) manifest = manifest.replace("<application", tag + "\n    <application");
}
if (!manifest.includes("AlarmReceiver")) {
  manifest = manifest.replace(/<application([^>]*)>/, (match, attrs) => { attrs = attrs.replace(/\s+android:icon="[^"]*"/, "").replace(/\s+android:roundIcon="[^"]*"/, ""); return '<application' + attrs + ' android:icon="@mipmap/ic_launcher" android:roundIcon="@mipmap/ic_launcher">'; });
  manifest = manifest.replace("</application>", `
        <receiver android:name=".AlarmReceiver" android:enabled="true" android:exported="false" />
        <receiver android:name=".BootReceiver" android:enabled="true" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
        </receiver>
        <service android:name=".AlarmPlaybackService" android:enabled="true" android:exported="false" android:foregroundServiceType="mediaPlayback" />
    </application>`);
}
fs.writeFileSync(manifestPath, manifest);

const res = path.join(root, "android", "app", "src", "main", "res");
fs.mkdirSync(path.join(res, "drawable"), {recursive:true});
fs.mkdirSync(path.join(res, "mipmap-anydpi-v26"), {recursive:true});
fs.mkdirSync(path.join(res, "mipmap-anydpi"), {recursive:true});
fs.writeFileSync(path.join(res, "values", "livin_colors.xml"), `<resources><color name="livin_splash_background">#090A10</color><color name="livin_icon_background">#090A10</color></resources>`);
const foreground = `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="512" android:viewportHeight="512"><path android:fillColor="#B9A5FF" android:pathData="M256,28a228,228 0,1 0,0 456a228,228 0,1 0,0 -456"/><path android:fillColor="#19152B" android:pathData="M201,130h20c7,0 12,5 12,12v178h100c7,0 12,5 12,12v32c0,7 -5,12 -12,12H201c-13,0 -24,-11 -24,-24V154c0,-13 11,-24 24,-24z"/></vector>`;
fs.writeFileSync(path.join(res, "drawable", "livin_launcher_foreground.xml"), foreground);
fs.writeFileSync(path.join(res, "mipmap-anydpi-v26", "ic_launcher.xml"), `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/livin_icon_background"/><foreground android:drawable="@drawable/livin_launcher_foreground"/></adaptive-icon>`);
fs.writeFileSync(path.join(res, "mipmap-anydpi", "ic_launcher.xml"), foreground);
for (const file of ["styles.xml", "styles.xml"]) {
  const stylePath = path.join(res, "values", file);
  if (!fs.existsSync(stylePath)) continue;
  let styles = fs.readFileSync(stylePath, "utf8");
  styles = styles.replace(/<item name="android:windowBackground">.*?<\\/item>/g, '<item name="android:windowBackground">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="android:statusBarColor">.*?<\\/item>/g, '<item name="android:statusBarColor">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="android:navigationBarColor">.*?<\\/item>/g, '<item name="android:navigationBarColor">@color/livin_splash_background</item>');
  fs.writeFileSync(stylePath, styles);
}

await build({entryPoints:["native/native-alarms.js"],outfile:path.join(webDir,"native-alarms.js"),bundle:true,platform:"browser",format:"iife",target:["es2020"]});
\nconsole.log("Prepared bundled LIVIN web assets, native alarms, icon and permissions for Capacitor.");

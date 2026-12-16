import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = process.cwd();
const webDir = path.join(root, "www");
fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });

for (const name of ["index.html", "manifest.json", "sw.js", "assets"]) {
  const source = path.join(root, name);
  if (fs.existsSync(source)) fs.cpSync(source, path.join(webDir, name), { recursive: true });
}

await build({ entryPoints: ["native/native-notifications.js"], outfile: path.join(webDir, "native-notifications.js"), bundle: true, platform: "browser", format: "iife", target: ["es2020"] });
await build({ entryPoints: ["native/native-alarms.js"], outfile: path.join(webDir, "native-alarms.js"), bundle: true, platform: "browser", format: "iife", target: ["es2020"] });

const htmlPath = path.join(webDir, "index.html");
let html = fs.readFileSync(htmlPath, "utf8");
for (const marker of ['<script src="./native-notifications.js"></script>', '<script src="./native-alarms.js"></script>']) {
  if (!html.includes(marker)) html = html.replace("</head>", marker + "\n</head>");
}
fs.writeFileSync(htmlPath, html);

const androidJavaRoot = path.join(root, "android", "app", "src", "main", "java");
function findMainActivity(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === "MainActivity.java") return full;
  }
  return null;
}
const mainActivityPath = findMainActivity(androidJavaRoot);
if (!mainActivityPath) throw new Error("Could not locate Capacitor MainActivity.java.");
let mainActivity = fs.readFileSync(mainActivityPath, "utf8");
const packageMatch = mainActivity.match(/^package\s+([A-Za-z0-9_.]+);/m);
if (!packageMatch) throw new Error("Could not determine the Android application package.");
const packageName = packageMatch[1];
const packageDir = path.join(androidJavaRoot, ...packageName.split("."));
fs.mkdirSync(packageDir, { recursive: true });
for (const name of ["LivinAlarmPlugin.java", "AlarmReceiver.java", "AlarmPlaybackService.java", "BootReceiver.java"]) {
  fs.copyFileSync(path.join(root, "native", "android", name), path.join(packageDir, name));
}
if (!mainActivity.includes("LivinAlarmPlugin.class")) {
  if (!mainActivity.includes("super.onCreate(savedInstanceState);")) throw new Error("Capacitor MainActivity onCreate method was not found.");
  mainActivity = mainActivity.replace("super.onCreate(savedInstanceState);", "registerPlugin(LivinAlarmPlugin.class);\n        super.onCreate(savedInstanceState);");
}
if (!mainActivity.includes("LIVIN_WINDOW_INSETS_FIX")) {
  mainActivity = mainActivity.replace(/^(package [^;]+;\s*)/m, "$1\nimport android.os.Bundle;\nimport android.view.View;\n");
  const insetSetup = "\n      // LIVIN_WINDOW_INSETS_FIX: keep the app header below Android's status bar.\n      final View content = findViewById(android.R.id.content);\n      getWindow().getDecorView().setOnApplyWindowInsetsListener((view, insets) -> {\n        int topInset = insets.getSystemWindowInsetTop();\n        content.setPadding(content.getPaddingLeft(), topInset, content.getPaddingRight(), content.getPaddingBottom());\n        return insets;\n      });\n      getWindow().getDecorView().requestApplyInsets();\n  ";
  mainActivity = mainActivity.replace("super.onCreate(savedInstanceState);", "super.onCreate(savedInstanceState);" + insetSetup);
}
fs.writeFileSync(mainActivityPath, mainActivity);

const manifestPath = path.join(root, "android", "app", "src", "main", "AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");
const permissions = ["android.permission.POST_NOTIFICATIONS", "android.permission.SCHEDULE_EXACT_ALARM", "android.permission.RECEIVE_BOOT_COMPLETED", "android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK", "android.permission.WAKE_LOCK"];
for (const permission of permissions) {
  if (!manifest.includes(permission)) manifest = manifest.replace("<application", '<uses-permission android:name="' + permission + '" />\n    <application');
}
if (!manifest.includes("AlarmReceiver")) {
  manifest = manifest.replace(/<application([^>]*)>/, (match, attrs) => {
    attrs = attrs.replace(/\s+android:icon="[^"]*"/, "").replace(/\s+android:roundIcon="[^"]*"/, "");
    return '<application' + attrs + ' android:icon="@mipmap/ic_launcher" android:roundIcon="@mipmap/ic_launcher">';
  });
  manifest = manifest.replace("</application>", [
    '        <receiver android:name=".AlarmReceiver" android:enabled="true" android:exported="false" />',
    '        <receiver android:name=".BootReceiver" android:enabled="true" android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.BOOT_COMPLETED" />',
    '                <action android:name="android.intent.action.TIME_SET" />',
    '                <action android:name="android.intent.action.TIMEZONE_CHANGED" />',
    '            </intent-filter>',
    '        </receiver>',
    '        <service android:name=".AlarmPlaybackService" android:enabled="true" android:exported="false" android:foregroundServiceType="mediaPlayback" />',
    '    </application>'
  ].join("\n"));
}
fs.writeFileSync(manifestPath, manifest);

const res = path.join(root, "android", "app", "src", "main", "res");
fs.mkdirSync(path.join(res, "drawable"), { recursive: true });
fs.mkdirSync(path.join(res, "mipmap-anydpi-v26"), { recursive: true });
fs.mkdirSync(path.join(res, "mipmap-anydpi"), { recursive: true });
fs.writeFileSync(path.join(res, "values", "livin_colors.xml"), '<resources><color name="livin_splash_background">#090A10</color><color name="livin_icon_background">#090A10</color></resources>');
const foreground = '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="512" android:viewportHeight="512"><path android:fillColor="#9A83EF" android:pathData="M150,42H362A108,108 0,0 1 470,150V362A108,108 0,0 1 362,470H150A108,108 0,0 1 42,362V150A108,108 0,0 1 150,42Z"/><path android:fillColor="#19152B" android:pathData="M201,130h20c7,0 12,5 12,12v178h100c7,0 12,5 12,12v32c0,7 -5,12 -12,12H201c-13,0 -24,-11 -24,-24V154c0,-13 11,-24 24,-24z"/></vector>';
const legacyIcon = '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="512" android:viewportHeight="512"><path android:fillColor="#090A10" android:pathData="M0,0h512v512H0z"/><path android:fillColor="#9A83EF" android:pathData="M150,42H362A108,108 0,0 1 470,150V362A108,108 0,0 1 362,470H150A108,108 0,0 1 42,362V150A108,108 0,0 1 150,42Z"/><path android:fillColor="#19152B" android:pathData="M201,130h20c7,0 12,5 12,12v178h100c7,0 12,5 12,12v32c0,7 -5,12 -12,12H201c-13,0 -24,-11 -24,-24V154c0,-13 11,-24 24,-24z"/></vector>';
fs.writeFileSync(path.join(res, "drawable", "livin_launcher_foreground.xml"), foreground);
fs.writeFileSync(path.join(res, "mipmap-anydpi-v26", "ic_launcher.xml"), '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/livin_icon_background"/><foreground android:drawable="@drawable/livin_launcher_foreground"/></adaptive-icon>');
fs.writeFileSync(path.join(res, "mipmap-anydpi", "ic_launcher.xml"), legacyIcon);
const valuesDirs = fs.readdirSync(res).filter(name => /^values/.test(name)).map(name => path.join(res, name));
for (const valuesDir of valuesDirs) for (const file of fs.readdirSync(valuesDir).filter(name => /^styles.*\.xml$/.test(name))) {
  const stylePath = path.join(valuesDir, file);
  let styles = fs.readFileSync(stylePath, "utf8");
  styles = styles.replace(/<item name="android:windowBackground">[\s\S]*?<\/item>/g, '<item name="android:windowBackground">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="android:background">[\s\S]*?<\/item>/g, '<item name="android:background">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="android:statusBarColor">[\s\S]*?<\/item>/g, '<item name="android:statusBarColor">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="android:navigationBarColor">[\s\S]*?<\/item>/g, '<item name="android:navigationBarColor">@color/livin_splash_background</item>');
  styles = styles.replace(/<item name="windowSplashScreenBackground">[\s\S]*?<\/item>/g, '<item name="windowSplashScreenBackground">@color/livin_splash_background</item>');
  fs.writeFileSync(stylePath, styles);
}
const rawDir = path.join(res, "raw");
fs.mkdirSync(rawDir, { recursive: true });
const patterns = [
  [523,659,784,659],[880,660,880,660],[440,554,659,880],[784,988,1175,988],[330,440,523,659],
  [660,880,660,1046],[523,587,659,784],[392,523,659,784],[698,880,1046,880],[440,659,880,1175]
];
const sampleRate = 22050, seconds = 4, samples = sampleRate * seconds;
for (let i=0;i<patterns.length;i++) {
  const data = Buffer.alloc(samples * 2);
  for (let n=0;n<samples;n++) {
    const t=n/sampleRate, beat=Math.floor(t*2)%patterns[i].length, freq=patterns[i][beat];
    const fade=Math.min(1,n/(sampleRate*0.04),(samples-n)/(sampleRate*0.08));
    const envelope=0.22*fade*(0.78+0.22*Math.sin(2*Math.PI*3*t));
    const value=Math.max(-1,Math.min(1,envelope*(Math.sin(2*Math.PI*freq*t)+0.24*Math.sin(2*Math.PI*freq*2*t))));
    data.writeInt16LE(Math.round(value*32767),n*2);
  }
  const header=Buffer.alloc(44);
  header.write("RIFF",0);header.writeUInt32LE(36+data.length,4);header.write("WAVE",8);header.write("fmt ",12);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(sampleRate,24);header.writeUInt32LE(sampleRate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write("data",36);header.writeUInt32LE(data.length,40);
  fs.writeFileSync(path.join(rawDir,"livin_alarm_"+String(i+1).padStart(2,"0")+".wav"),Buffer.concat([header,data]));
}

console.log("Prepared LIVIN web assets, native alarms, launcher branding and Android permissions.");

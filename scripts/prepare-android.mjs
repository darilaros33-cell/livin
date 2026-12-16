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
const marker = '<script src="./native-notifications.js"></script>';
if (!html.includes(marker)) {
  html = html.replace("</head>", `  ${marker}\n</head>`);
}
fs.writeFileSync(htmlPath, html);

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
  const classStart = mainActivity.indexOf("public class MainActivity extends BridgeActivity");
  const classOpen = classStart >= 0 ? mainActivity.indexOf("{", classStart) : -1;
  const classClose = mainActivity.lastIndexOf("}");
  if (classOpen < 0 || classClose <= classOpen) {
    throw new Error("Unexpected Capacitor MainActivity structure; refusing to apply the status-bar inset fix.");
  }
  const insetHandler = `
    // LIVIN_WINDOW_INSETS_FIX: keep the app header below Android's status bar.
    @Override
    public void onCreate(Bundle savedInstanceState) {
      super.onCreate(savedInstanceState);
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
    }
  `;
  mainActivity = mainActivity.slice(0, classClose) + insetHandler + mainActivity.slice(classClose);
  fs.writeFileSync(mainActivityPath, mainActivity);
  console.log("Applied native Android status-bar inset handling to LIVIN.");
}

console.log("Prepared bundled LIVIN web assets for Capacitor.");

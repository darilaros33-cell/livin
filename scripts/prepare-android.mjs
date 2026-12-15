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
console.log("Prepared bundled LIVIN web assets for Capacitor.");

#!/usr/bin/env node
// Run before every commit: node scripts/stamp-version.mjs
// Check consistency without changing files: node scripts/stamp-version.mjs --check
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = (p) => path.join(root, p);
const read = (p) => fs.readFileSync(file(p), "utf8");
const write = (p, data) => fs.writeFileSync(file(p), data);

function walk(dir) {
  return fs.readdirSync(file(dir), { withFileTypes: true }).flatMap((entry) => {
    const p = dir + "/" + entry.name;
    return entry.isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : [];
  });
}

const previous = fs.existsSync(file("version.json")) ? JSON.parse(read("version.json")) : null;
const check = process.argv.includes("--check");

function makeVersion() {
  let sha = "local";
  try {
    sha = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {}
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.(\d{3})Z$/, "$1");
  return stamp + "-" + sha;
}

const version = check ? previous?.version : makeVersion();
if (!version) throw new Error("No build version found. Run node scripts/stamp-version.mjs.");

let modules = walk("js");
if (!modules.includes("js/version.js")) modules.push("js/version.js");
modules = [...new Set(modules)].sort();

const build = { version, modules };

for (const m of walk("js")) {
  const source = read(m);
  const pattern = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'](\.{1,2}\/[^"']+)["']/g;
  for (const match of source.matchAll(pattern)) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(m), match[1]));
    if (!modules.includes(target)) throw new Error(m + " imports an unversioned or missing module: " + match[1]);
  }
}

const head = [
  "<!-- crotopia-build:start -->",
  '  <meta name="crotopia-version" content="' + version + '" />',
  '  <link rel="stylesheet" id="game-stylesheet" href="./css/style.css?v=' + version + '" />',
  '  <script type="application/json" id="crotopia-build">' + JSON.stringify(build) + "</script>",
  "  <!-- crotopia-build:end -->",
].join("\n");

function replaceBlock(html, name, content) {
  const start = "<!-- " + name + ":start -->";
  const end = "<!-- " + name + ":end -->";
  const a = html.indexOf(start), b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error("Missing " + name + " block in index.html");
  return html.slice(0, a) + content + html.slice(b + end.length);
}

let html = read("index.html");
html = replaceBlock(html, "crotopia-build", head);

const outputs = {
  "index.html": html,
  "version.json": JSON.stringify(build, null, 2) + "\n",
  "js/version.js": "export const BUILD_VERSION = " + JSON.stringify(version) + ";\n",
};

if (check) {
  const stale = Object.entries(outputs).filter(([p, data]) => !fs.existsSync(file(p)) || read(p) !== data).map(([p]) => p);
  if (stale.length) {
    console.error("Version files are inconsistent: " + stale.join(", ") + ". Run node scripts/stamp-version.mjs.");
    process.exit(1);
  }
  console.log("Version " + version + " is consistent (" + modules.length + " modules).");
} else {
  for (const [p, data] of Object.entries(outputs)) write(p, data);
  console.log("Stamped Crotopia version " + version + " (" + modules.length + " modules).");
}

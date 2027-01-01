import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

test("deployment version covers every browser module and stylesheet", () => {
  execFileSync(process.execPath, ["scripts/stamp-version.mjs", "--check"], { cwd: root, stdio: "pipe" });
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const build = JSON.parse(fs.readFileSync(new URL("../version.json", import.meta.url), "utf8"));
  assert.ok(html.includes("css/style.css?v=" + build.version));
  const embedded = JSON.parse(html.match(/<script type="application\/json" id="crotopia-build">([^<]+)/)[1]);
  assert.deepEqual(embedded, build);
  const start = html.indexOf('<script id="crotopia-bootstrap">');
  assert.ok(start >= 0);
  const end = html.indexOf("</" + "script>", start);
  assert.ok(end > start && end < html.indexOf("</head>"));
  const body = html.slice(html.indexOf(">", start) + 1, end);
  assert.doesNotThrow(() => new Function(body));
});

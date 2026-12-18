import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/install.js", import.meta.url));

/** Runs the installer with a made-up home folder, so no real app settings are touched. */
function sandbox(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "job-alert-install-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, "appdata") };
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env });
  return { run, file: path.join(home, ".cursor", "mcp.json") };
}

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

test("adds and removes only its own entry", (t) => {
  const { run, file } = sandbox(t);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { other: { command: "x" } }, theme: "dark" }));

  assert.match(run("cursor", "--dry-run").stdout, /Would add/);
  assert.equal(read(file).mcpServers["job-alert"], undefined);

  const added = run("cursor");
  assert.equal(added.status, 0, added.stderr);
  assert.match(added.stdout, /Server works: 15 tools/);
  assert.ok(fs.existsSync(read(file).mcpServers["job-alert"].args[0]));
  assert.match(run("cursor").stdout, /Already connected/);

  assert.equal(run("cursor", "--remove").status, 0);
  assert.deepEqual(read(file), { mcpServers: { other: { command: "x" } }, theme: "dark" });
});

test("leaves a file it can't read safely untouched", (t) => {
  const { run, file } = sandbox(t);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "// my notes\n{}");
  const r = run("cursor");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /wasn't touched/);
  assert.equal(fs.readFileSync(file, "utf8"), "// my notes\n{}");
});

test("an unknown app is refused", (t) => {
  assert.equal(sandbox(t).run("notepad").status, 1);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/job-alert.js", import.meta.url));

function sandbox(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "job-alert-cli-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const run = (...args) => spawnSync(process.execPath, [bin, ...args, "--no-open"], { encoding: "utf8", input: "", env: { ...process.env, JOB_ALERT_HOME: home } });
  return { home, run };
}

test("a job-board-only user isn't sent back to setup", (t) => {
  const { run } = sandbox(t);
  assert.equal(run("setup", "--platforms", "linkedin", "--every", "off").status, 0);
  const again = run();
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /results\.html/);
});

test("damaged settings are reported and never overwritten", (t) => {
  const { home, run } = sandbox(t);
  const file = path.join(home, "config.json");
  for (const damaged of ["{bad", "[]"]) {
    fs.writeFileSync(file, damaged);
    const added = run("add", "Stripe");
    assert.equal(added.status, 1);
    assert.match(added.stderr, /Nothing was changed/);
    assert.equal(fs.readFileSync(file, "utf8"), damaged);
  }
});

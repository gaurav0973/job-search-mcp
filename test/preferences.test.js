import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "job-alert-prefs-"));
process.env.JOB_ALERT_HOME = home;
after(() => fs.rmSync(home, { recursive: true, force: true }));
const { setProfile } = await import("../src/service.js");
const { loadConfig, saveConfig } = await import("../src/core/store.js");
const { parseRoles, titleOk, defaultProfile } = await import("../src/core/match.js");

function fake() {
  const calls = [];
  return { calls, installSchedule: (m) => calls.push(`install ${m}`), removeSchedule: () => calls.push("remove") };
}

test("choosing 'off' stops a running schedule, and a new frequency replaces it", () => {
  const s = fake();
  setProfile({ checkEvery: "off" }, s);
  assert.deepEqual(s.calls, [], "nothing to stop");
  saveConfig({ ...loadConfig(), background: true });
  setProfile({ checkEvery: "daily" }, s);
  setProfile({ checkEvery: "off" }, s);
  setProfile({ checkEvery: "hourly" }, s);
  assert.deepEqual(s.calls, ["install 1440", "remove"], "recording a frequency must not start checks");
});

test("the AI preset searches for AI work, not data science", () => {
  const ai = defaultProfile(parseRoles("7"));
  assert.equal(ai.role_label, "AI engineer");
  assert.ok(titleOk("Generative AI Engineer", ai));
  assert.ok(!titleOk("Data Analyst", ai));
  assert.equal(parseRoles("2").role_label, "data scientist");
});

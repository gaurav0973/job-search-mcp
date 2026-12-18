import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

test("MCP server lists tools and saves a profile", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "job-alert-"));
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../src/mcp/server.js", import.meta.url))],
    env: { ...process.env, JOB_ALERT_HOME: home },
  }));
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 15);
    const latex = fs.readFileSync(new URL("../examples/resume.example.tex", import.meta.url), "utf8");
    await client.callTool({ name: "save_resume", arguments: { latex } });
    const call = async (name, args) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
    const reviewed = await call("review_description", { company: "Acme", title: "SDE", description: "React, Docker and Kubernetes" });
    assert.deepEqual(reviewed.missing, ["Kubernetes"]);
    assert.ok(!fs.existsSync(path.join(home, "applications")), "review must not tailor");
    const made = await call("prepare_applications", { job_keys: [reviewed.key], open: false });
    assert.ok(!fs.readFileSync(made.prepared[0].resume, "utf8").includes("Kubernetes"));
    await client.callTool({ name: "set_profile", arguments: { experience: "1-3" } });
    const status = await client.callTool({ name: "get_status", arguments: {} });
    assert.equal(JSON.parse(status.content[0].text).profile.level, "1-3");
    assert.ok(JSON.parse(status.content[0].text).missing.includes("where to search"));
    await call("set_profile", { platforms: ["linkedin", "naukri"], days: 7, check_every: "off", details: { graduation: "June 2026" } });
    const after = await call("get_status", {});
    assert.deepEqual(after.missing, []);
    assert.equal(after.details.graduation, "June 2026");
    const boards = await call("search_jobs", {});
    assert.ok(Object.values(boards.jobBoardSearches).some((u) => u.startsWith("https://www.naukri.com/")));
    assert.match(boards.summary, /last 7 days/);
    assert.ok((await call("job_board_links", {})).links.length >= 3);
    const bad = await client.callTool({ name: "get_job", arguments: { key: "nope" } });
    assert.equal(bad.isError, true);
  } finally {
    await client.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
});

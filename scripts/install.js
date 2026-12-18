#!/usr/bin/env node
// Connects the job-alert MCP server to an AI app. Uses only Node, so it runs before `npm install`.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const NAME = "job-alert";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVER = path.join(ROOT, "src", "mcp", "server.js");
const home = os.homedir();
const appData = (app) => process.platform === "win32" ? path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), app)
  : process.platform === "darwin" ? path.join(home, "Library", "Application Support", app) : path.join(home, ".config", app);

// Apps set up with their own command.
const COMMANDS = { "claude-code": { bin: "claude", scope: ["--scope", "user"] }, codex: { bin: "codex", scope: [] } };
// Apps set up by editing a JSON file.
const FILES = {
  "claude-desktop": { file: path.join(appData("Claude"), "claude_desktop_config.json"), key: "mcpServers" },
  cursor: { file: path.join(home, ".cursor", "mcp.json"), key: "mcpServers" },
  windsurf: { file: path.join(home, ".codeium", "windsurf", "mcp_config.json"), key: "mcpServers" },
  gemini: { file: path.join(home, ".gemini", "settings.json"), key: "mcpServers" },
  vscode: { file: path.join(appData("Code"), "User", "mcp.json"), key: "servers", extra: { type: "stdio" } },
};
const APPS = [...Object.keys(COMMANDS), ...Object.keys(FILES), "other"];

const HELP = `node scripts/install.js <app> [--dry-run] [--remove]

Apps: ${APPS.join(", ")}
  other       prints the settings to paste into any MCP app
  --dry-run   shows what would change, without changing it
  --remove    disconnects the server`;

// The full path to node, because apps opened from the desktop often can't find it by name.
const entry = (extra = {}) => ({ ...extra, command: process.execPath, args: [SERVER] });
const snippet = (key = "mcpServers", extra) => JSON.stringify({ [key]: { [NAME]: entry(extra) } }, null, 2);

function installPackages() {
  if (fs.existsSync(path.join(ROOT, "node_modules", "@modelcontextprotocol", "server"))) return;
  console.log("Installing packages...");
  const r = spawnSync("npm install --omit=dev --no-audit --no-fund", { cwd: ROOT, shell: true, stdio: "inherit" });
  if (r.status !== 0) throw new Error("npm install failed. Fix the error above, then run this again.");
}

/** Starts the server as an app would and asks for its tools. */
function checkServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let errors = "";
    const finish = (error, count) => {
      clearTimeout(timer);
      child.kill();
      if (error) reject(new Error(`The server didn't start: ${error}`));
      else resolve(count);
    };
    const timer = setTimeout(() => finish(errors || "no answer in 30 seconds"), 30_000);
    const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    child.stderr.on("data", (d) => (errors += d));
    child.on("error", (e) => finish(e.message));
    child.on("exit", (code) => finish(errors || `exit code ${code}`));
    child.stdout.on("data", (d) => {
      out += d;
      const lines = out.split("\n");
      out = lines.pop();
      for (const line of lines) {
        const message = JSON.parse(line);
        if (message.id === 1) {
          send({ method: "notifications/initialized" });
          send({ id: 2, method: "tools/list" });
        } else if (message.id === 2) finish(null, message.result.tools.length);
      }
    });
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "installer", version: "1.0.0" } } });
  });
}

/** Changes only our entry. A file that can't be read safely is left alone. */
function editFile({ file, key, extra }, { remove, dryRun }) {
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  let config;
  try {
    config = text.trim() ? JSON.parse(text) : {};
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("not an object");
  } catch {
    throw new Error(`${file} isn't plain JSON (it may have comments), so it wasn't touched. ${remove ? `Delete "${NAME}" from it by hand.` : `Add this to it by hand:\n${snippet(key, extra)}`}`);
  }
  const servers = { ...config[key] };
  if (remove) {
    if (!servers[NAME]) return `Not connected in ${file}. Nothing to do.`;
    delete servers[NAME];
  } else {
    if (JSON.stringify(servers[NAME]) === JSON.stringify(entry(extra))) return `Already connected in ${file}.`;
    servers[NAME] = entry(extra);
  }
  const next = `${JSON.stringify({ ...config, [key]: servers }, null, 2)}\n`;
  if (dryRun) return `Would ${remove ? "remove" : "add"} "${NAME}" in ${file}.`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (text) fs.writeFileSync(`${file}.bak`, text);
  fs.writeFileSync(file, next);
  return `${remove ? "Removed from" : "Added to"} ${file}.${text ? ` The old file is saved as ${path.basename(file)}.bak.` : ""}`;
}

function runCommand({ bin, scope }, { remove, dryRun }) {
  const args = remove ? ["mcp", "remove", ...scope, NAME] : ["mcp", "add", ...scope, NAME, "--", process.execPath, SERVER];
  const quoted = (a) => (/[\s&()^]/.test(a) ? `"${a}"` : a);
  const shown = [bin, ...args].map(quoted).join(" ");
  if (dryRun) return `Would run: ${shown}`;
  // Windows installs some of these as .cmd files, which need a shell.
  const r = process.platform === "win32" ? spawnSync(shown, { shell: true, encoding: "utf8" }) : spawnSync(bin, args, { encoding: "utf8" });
  if (r.status === 0) return remove ? "Disconnected." : "Connected.";
  const why = `${r.stderr || ""}${r.stdout || ""}`.trim() || r.error?.message || "";
  if (/already exists/i.test(why)) return `Already connected. To point it here instead, run this with --remove first.`;
  throw new Error(`Couldn't run '${bin}'. ${why}\nRun it yourself:\n  ${shown}`);
}

async function main() {
  const args = process.argv.slice(2);
  const app = args.find((a) => !a.startsWith("--"));
  const options = { remove: args.includes("--remove"), dryRun: args.includes("--dry-run") };
  if (!APPS.includes(app)) {
    console.log(HELP);
    process.exitCode = app || !args.includes("--help") ? 1 : 0;
    return;
  }
  if (Number(process.versions.node.split(".")[0]) < 20) throw new Error(`Node.js 20 or newer is needed; this is ${process.versions.node}. Get it from https://nodejs.org/`);
  if (!options.remove && !options.dryRun) {
    installPackages();
    console.log(`Server works: ${await checkServer()} tools.`);
  }
  if (app === "other") console.log(`Add this to your app's MCP settings:\n${snippet()}`);
  else console.log(app in COMMANDS ? runCommand(COMMANDS[app], options) : editFile(FILES[app], options));
  if (!options.remove && !options.dryRun) console.log(`\nRestart the app, then ask it: "Set me up for a job search."\nKeep this folder where it is: ${ROOT}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

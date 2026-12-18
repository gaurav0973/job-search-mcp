// Operating-system features: opening files, notifications, background checks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT, DATA_DIR, ALERTS_HTML } from "./paths.js";
import { log } from "./store.js";
import { TIMEOUT_MS } from "./http.js";

export function openFile(file) {
  const url = pathToFileURL(path.resolve(file)).href;
  const [cmd, args] = process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
    : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  spawn(cmd, args, { detached: true, stdio: "ignore" }).on("error", (e) => log(`couldn't open ${file}: ${e.message}`)).unref();
}

function notifyDesktop(title, message) {
  // Text comes from job sites, so it is passed as arguments or environment values, never as script.
  let r;
  if (process.platform === "darwin") {
    r = spawnSync("osascript", ["-e", "on run argv", "-e", "display notification (item 2 of argv) with title (item 1 of argv)", "-e", "end run", title, message], { timeout: 10_000 });
  } else if (process.platform === "win32") {
    const ps = "Add-Type -AssemblyName System.Windows.Forms;$n=New-Object System.Windows.Forms.NotifyIcon;$n.Icon=[System.Drawing.SystemIcons]::Information;$n.BalloonTipTitle=$env:JA_TITLE;$n.BalloonTipText=$env:JA_TEXT;$n.Visible=$true;$n.ShowBalloonTip(10000);Start-Sleep -Seconds 8;$n.Dispose()";
    r = spawnSync("powershell", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps], { timeout: 30_000, windowsHide: true, env: { ...process.env, JA_TITLE: title, JA_TEXT: message } });
  } else {
    r = spawnSync("notify-send", [title, message], { timeout: 10_000 });
  }
  if (r.error) log(`desktop notification failed: ${r.error.message}`);
}

async function post(url, options) {
  const r = await fetch(url, { method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS), ...options });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
}
const ascii = (s) => s.replace(/[^\x20-\x7e]/g, "");

export async function sendAlerts(config, company, jobs, people) {
  const n = config.notify || {};
  if (n.desktop !== false) {
    const more = jobs.length > 1 ? ` (+${jobs.length - 1} more)` : "";
    notifyDesktop(`New job at ${company}`, `${jobs[0].title}${more}. Open alerts.html for links.`);
  }
  for (const job of jobs.slice(0, 5)) {
    const message = `${job.title}\n${job.location}`.trim();
    if (n.ntfy_topic) {
      await post(`https://ntfy.sh/${encodeURIComponent(n.ntfy_topic)}`, { body: message, headers: { Title: ascii(`New job at ${company}`), Click: encodeURI(job.url), Tags: "briefcase" } })
        .catch((e) => log(`ntfy failed: ${e.message}`));
    }
    if (n.telegram_bot_token && n.telegram_chat_id) {
      const text = `New job at ${company}\n${message}\nApply: ${job.url}\n\n${people.map(([l, u]) => `${l}: ${u}`).join("\n")}`;
      await post(`https://api.telegram.org/bot${n.telegram_bot_token}/sendMessage`, { body: new URLSearchParams({ chat_id: n.telegram_chat_id, text, disable_web_page_preview: "true" }) })
        .catch(() => log("telegram alert failed"));
    }
  }
}

const PLIST = path.join(os.homedir(), "Library", "LaunchAgents", "com.jobalert.check.plist");
const TASK = "JobAlert";
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const run = (cmd, args, input) => spawnSync(cmd, args, { encoding: "utf8", input, windowsHide: true });
const crontabWithout = () => {
  const r = run("crontab", ["-l"]);
  return r.status === 0 ? r.stdout.split("\n").filter((l) => l && !l.includes("# job-alert")) : [];
};

/** A Windows script that runs a check without a window, using the same data folder as now. */
export const hiddenLauncher = (script, home = DATA_DIR) => [
  '\uFEFFSet shell = CreateObject("WScript.Shell")',
  `shell.Environment("Process")("JOB_ALERT_HOME") = "${home}"`,
  `shell.Run """${process.execPath}"" ""${script}"" run", 0, False`,
  "",
].join("\r\n");

/** Schedules `job-alert run`. The program is copied so it keeps working if the folder moves. */
export function installSchedule(everyMinutes = 30) {
  const app = path.join(DATA_DIR, "app");
  if (path.resolve(app) !== ROOT) {
    for (const item of ["bin", "src", "data", "package.json"]) fs.cpSync(path.join(ROOT, item), path.join(app, item), { recursive: true });
  }
  const script = path.join(app, "bin", "job-alert.js");
  // Anything from an hour to a day is hourly; a day or more runs once at 09:00.
  const wanted = Math.max(30, Number(everyMinutes) || 30);
  const minutes = wanted >= 1440 ? 1440 : wanted >= 60 ? 60 : wanted;
  const often = minutes === 1440 ? "once a day" : minutes === 60 ? "every hour" : `every ${minutes} minutes`;
  const output = path.join(DATA_DIR, "background.txt");
  let r;
  if (process.platform === "darwin") {
    fs.mkdirSync(path.dirname(PLIST), { recursive: true });
    run("launchctl", ["unload", PLIST]);
    fs.writeFileSync(PLIST, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.jobalert.check</string>
  <key>ProgramArguments</key><array><string>${xml(process.execPath)}</string><string>${xml(script)}</string><string>run</string></array>
  <key>EnvironmentVariables</key><dict><key>JOB_ALERT_HOME</key><string>${xml(DATA_DIR)}</string></dict>
  <key>StartInterval</key><integer>${minutes * 60}</integer>
  <key>StandardOutPath</key><string>${xml(output)}</string>
  <key>StandardErrorPath</key><string>${xml(output)}</string>
</dict></plist>
`);
    r = run("launchctl", ["load", "-w", PLIST]);
  } else if (process.platform === "win32") {
    // A small script runs node without flashing a console window.
    const vbs = path.join(app, "run-hidden.vbs");
    fs.writeFileSync(vbs, hiddenLauncher(script), "utf16le");
    r = run("schtasks", ["/Create", "/F", ...(minutes === 1440 ? ["/SC", "DAILY", "/ST", "09:00"] : ["/SC", "MINUTE", "/MO", String(minutes)]), "/TN", TASK, "/TR", `wscript.exe "${vbs}"`]);
  } else {
    const when = minutes === 1440 ? "0 9 * * *" : minutes === 60 ? "0 * * * *" : `*/${minutes} * * * *`;
    const entry = `${when} JOB_ALERT_HOME="${DATA_DIR}" "${process.execPath}" "${script}" run >> "${output}" 2>&1 # job-alert`;
    r = run("crontab", ["-"], [...crontabWithout(), entry].join("\n") + "\n");
  }
  if (r.status !== 0) throw new Error(`Couldn't set up background checks (${(r.stderr || r.error?.message || "").trim()}).`);
  return `Checking ${often} while the computer is on. Alerts are also saved in ${ALERTS_HTML}`;
}

export function removeSchedule() {
  if (process.platform === "darwin") {
    run("launchctl", ["unload", PLIST]);
    fs.rmSync(PLIST, { force: true });
  } else if (process.platform === "win32") {
    run("schtasks", ["/Delete", "/F", "/TN", TASK]);
  } else {
    run("crontab", ["-"], crontabWithout().join("\n") + "\n");
  }
  return "Background checks stopped.";
}

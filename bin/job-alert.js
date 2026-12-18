#!/usr/bin/env node
import fs from "node:fs";
import readline from "node:readline/promises";
import { parseArgs } from "node:util";
import * as app from "../src/service.js";
import { sendAlerts } from "../src/core/system.js";
import { loadConfig } from "../src/core/store.js";
import { ROLE_PRESETS } from "../src/core/match.js";
import { ageLabel } from "../src/sources/job.js";

const HELP = `job-alert <command>

  (no command)                    today's jobs (runs setup the first time)
  setup [--role --exp --loc --college --platforms --days --every 30min|hourly|daily|off
         --companies --resume file.tex]   asks everything when given no options
  today [--days N]                jobs at the companies you watch
  search <company,...> [--exp --role --loc --days]
  review [--days N] [--limit N]   score jobs against your resume (tailors nothing)
  approve <key> [key...]          tailored LaTeX for the jobs you choose
  links [--platforms a,b] [--days N]   searches on LinkedIn, Naukri, Indeed, Internshala
  check <jd.txt> --company X --title Y [--url link]    score a pasted job
  add <company,...> [--url link]  | find <company> | remove <company,...> | companies
  install | uninstall             background checks every 30 minutes
  run | watch | test-notify

  Add --no-open to keep the browser closed.`;

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries([
    ...["role", "exp", "loc", "college", "companies", "background", "url", "company", "title", "days", "limit", "resume", "platforms", "every"].map((n) => [n, { type: "string" }]),
    ["no-open", { type: "boolean" }], ["help", { type: "boolean", short: "h" }],
  ]),
});
const [command, ...rest] = positionals;
const split = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const names = () => split(rest.join(rest.some((r) => r.includes(",")) ? " " : ","));
const number = (value, fallback) => Math.max(0, Number.parseInt(value, 10) || fallback);
const show = (file) => {
  console.log(`\nOpen in your browser: ${file}`);
  if (!flags["no-open"]) app.openFile(file);
};

function printSearch({ summary, blocks, unknown, page }) {
  for (const b of blocks) {
    console.log(`\n== ${b.name} ==  ${b.error ? `could not check: ${b.error}` : b.unsupported ? "can't read this careers site" : `${b.jobs.length} job(s)`}`);
    for (const j of b.jobs) console.log(` * [${j.key}] ${j.title}\n   ${j.location || "Location not shown"}  |  ${ageLabel(j)}\n   ${j.url}`);
  }
  if (unknown.length) console.log(`\nNot built in: ${unknown.join(", ")} (try: find <company>)`);
  console.log(`\n${summary}`);
  show(page);
}

const line = (j) => console.log(` * [${j.key}] ${j.company}: ${j.title}  |  ATS ${j.score ?? "n/a"}${j.score == null ? "" : "%"}`);

function addAll(list) {
  for (const name of list) console.log(`  ${name}: ${app.addCompany(name, flags.url).note}`);
}

async function setup() {
  const given = ["role", "exp", "loc", "college", "platforms", "days", "every", "companies", "resume"].some((k) => flags[k] !== undefined);
  const answers = { ...flags };
  if (!given) {
    if (!process.stdin.isTTY) throw new Error("Run setup in a terminal, or pass the answers as options (see --help).");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ask = async (q, fallback = "") => (await rl.question(`${q}${fallback ? ` [${fallback}]` : ""}: `)).trim() || fallback;
    const current = app.status().resume;
    answers.resume = await ask(current ? `Resume saved on ${current.updated}. Path to a newer .tex, or Enter to keep it` : "Path to your LaTeX resume (Enter to skip)");
    if (answers.resume) app.saveResume(fs.readFileSync(answers.resume.replace(/^"|"$/g, ""), "utf8"), { overwrite: true });
    answers.resume = "";
    const found = app.status().resume?.found || {};
    if (found.name) console.log(`From your resume: ${[found.name, found.degree, found.college, found.graduationYear, `${found.skills?.length || 0} skills`].filter(Boolean).join(" | ")}\nPress Enter to accept a suggestion in [brackets].`);
    ROLE_PRESETS.forEach((r, i) => console.log(`  ${i + 1}. ${r.menu}`));
    answers.role = await ask("Role (numbers or your own keywords)", "1");
    answers.exp = await ask("Experience: intern, fresher, 1-3, 3-6, 6+, any", found.experience || "fresher");
    answers.loc = await ask("Cities, comma separated (india = anywhere in India)", "india");
    answers.college = await ask("College (optional, for alumni searches)", found.college);
    answers.platforms = await ask("Where to search: careers, linkedin, naukri, indeed, internshala, all", "careers,linkedin");
    answers.days = await ask("Jobs posted within how many days", "7");
    if (answers.platforms.match(/careers|all/)) answers.companies = await ask("Companies to watch, comma separated");
    if (answers.companies) answers.every = await ask("Check them how often: 30min, hourly, daily, off", "daily");
    console.log("Optional, for application forms (Enter to skip):");
    answers.details = {};
    for (const [key, q, suggested] of [["graduation", "Graduation month and year", found.graduationYear], ["available_from", "Available from / notice period"], ["expected_salary", "Expected salary"], ["work_authorization", "Work authorization"], ["relocation", "Open to relocating"]]) {
      const value = await ask(`  ${q}`, suggested && String(suggested));
      if (value) answers.details[key] = value;
    }
    rl.close();
  }
  app.setProfile({ role: answers.role, experience: answers.exp, locations: answers.loc, college: answers.college, platforms: answers.platforms, days: answers.days, checkEvery: answers.every, details: answers.details });
  if (answers.resume) app.saveResume(fs.readFileSync(answers.resume.replace(/^"|"$/g, ""), "utf8"), { overwrite: true });
  if (answers.companies) addAll(split(answers.companies));
  if (answers.every && answers.every !== "off") console.log(app.setBackgroundChecks(true));
  const now = app.status();
  if (now.companies.length || now.preferences.platforms?.some((p) => p !== "careers")) printSearch(await app.searchJobs());
}

const commands = {
  setup,
  today: async () => printSearch(await app.searchJobs({ days: number(flags.days, 0) })),
  search: async () => {
    if (!rest.length) throw new Error("Which company?");
    printSearch(await app.searchJobs({ companies: names(), days: number(flags.days, 0), platforms: flags.platforms, role: flags.role, experience: flags.exp, locations: flags.loc }));
  },
  review: async () => {
    const r = await app.reviewJobs({ days: number(flags.days, 0), limit: number(flags.limit, 10), resumeFile: flags.resume });
    r.jobs.forEach(line);
    console.log(`${r.jobs.length} of ${r.total} job(s) scored. Approve with: approve <key> [key...]`);
    show(r.page);
  },
  approve: async () => {
    const r = await app.prepareApplications({ jobKeys: rest, resumeFile: flags.resume });
    r.prepared.forEach(line);
    show(r.page);
  },
  links: async () => show(app.jobBoardLinks({ days: number(flags.days, 0), platforms: flags.platforms }).page),
  check: async () => {
    if (!rest[0] || !flags.company || !flags.title) throw new Error("Use: check <jd.txt> --company X --title Y");
    const description = fs.readFileSync(rest[0], "utf8");
    const r = await app.reviewDescription({ company: flags.company, title: flags.title, url: flags.url, description, resumeFile: flags.resume });
    line(r);
    show(r.page);
  },
  add: async () => addAll(flags.url ? [rest.join(" ")] : names()),
  find: async () => {
    for (const name of names()) console.log(JSON.stringify(await app.findCompany(name), null, 2));
  },
  remove: async () => console.log(`Removed: ${app.removeCompanies(names()).join(", ") || "nothing"}`),
  companies: async () => {
    for (const c of app.status().companies) console.log(`  ${c.name.padEnd(30)} ${c.site}`);
  },
  install: async () => console.log(app.setBackgroundChecks(true)),
  uninstall: async () => console.log(app.setBackgroundChecks(false)),
  run: async () => {
    const fresh = await app.checkNewJobs();
    console.log(`${fresh.reduce((n, b) => n + b.jobs.length, 0)} new job(s).`);
  },
  watch: async () => {
    const minutes = Math.max(30, Number(loadConfig().check_every_minutes) || 30);
    console.log(`Checking every ${minutes} minutes. Press Ctrl+C to stop.`);
    for (;;) {
      await commands.run();
      await new Promise((r) => setTimeout(r, minutes * 60_000));
    }
  },
  "test-notify": async () => {
    await sendAlerts(loadConfig(), "Test Company", [{ title: "Software Engineer (test alert)", location: "Bengaluru", url: "https://example.com" }], []);
    console.log("Sent.");
  },
};

try {
  const state = app.status();
  // Someone who only uses job boards has no companies, and is still set up.
  const ready = state.profile && (state.companies.length || state.preferences.platforms?.some((p) => p !== "careers"));
  const chosen = command || (ready ? "today" : "setup");
  if (flags.help) console.log(HELP);
  else if (!Object.hasOwn(commands, chosen)) throw new Error(`Unknown command '${chosen}'.\n\n${HELP}`);
  else await commands[chosen]();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}

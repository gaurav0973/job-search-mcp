// Everything the CLI and the MCP server can do. Returns data; never prints.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { loadConfig, saveConfig, loadState, saveState, loadJson, saveJson, writeText, log } from "./core/store.js";
import { RESULTS_HTML, ALERTS_HTML, APPLICATIONS_HTML, APPLICATIONS_DIR, REVIEW_HTML, JOBS_PATH, RESUME_PATH } from "./core/paths.js";
import { loadDirectory, suggestions, fromEntry, guessBoards, companyUrls } from "./core/directory.js";
import { checkCompanies, checkCompany, fullDescription, ALERT_MAX_AGE_DAYS } from "./core/jobs.js";
import { defaultProfile, describeProfile, parseLevel, parseLocations, parseRoles, LEVELS } from "./core/match.js";
import { normName, slugify, escapeHtml as e } from "./core/text.js";
import { resultsPage, page, link, jobUrl, linkedinSection } from "./core/report.js";
import { boardLinks, parsePlatforms } from "./core/platforms.js";
import { sendAlerts, installSchedule, removeSchedule, openFile } from "./core/system.js";
import { detectSource } from "./sources/index.js";
import { ageLabel } from "./sources/job.js";
import { plainText, resumeSkills, tailorLatex } from "./resume/latex.js";
import { resumeFacts } from "./resume/extract.js";
import { atsScore, TARGET } from "./resume/score.js";

const jobKey = (company, job) => createHash("sha1").update(`${company}|${job.id}`).digest("hex").slice(0, 10);

/** Saves found jobs so a later call can look one up by its short key. */
function remember(blocks) {
  const jobs = loadJson(JOBS_PATH, {});
  for (const b of blocks) {
    for (const j of b.jobs) {
      j.key = jobKey(b.name, j);
      jobs[j.key] = { ...j, company: b.name, savedAt: Date.now() };
    }
  }
  const newest = Object.entries(jobs).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 500);
  saveJson(JOBS_PATH, Object.fromEntries(newest));
}

const CHECK_EVERY = { "30min": 30, hourly: 60, daily: 1440, off: 0 };
const DETAILS = ["graduation", "available_from", "current_salary", "expected_salary", "work_authorization", "relocation", "notes"];

const preferences = (cfg) => ({ platforms: cfg.platforms || null, days: cfg.days || null, checkEvery: cfg.check_every || null });

/** What still has to be asked before searching. */
function missingInfo(cfg, hasResume) {
  return [
    !hasResume && "resume",
    !cfg.profile.level && "role, experience, locations, college",
    !cfg.platforms && "where to search",
    !cfg.days && "how recent the jobs should be",
    !cfg.check_every && "how often to check",
    !Object.keys(cfg.details || {}).length && "application details",
    (!cfg.platforms || cfg.platforms.includes("careers")) && !cfg.companies.length && "companies to watch",
  ].filter(Boolean);
}

export function status() {
  const cfg = loadConfig();
  const hasResume = fs.existsSync(RESUME_PATH);
  return {
    missing: missingInfo(cfg, hasResume),
    preferences: preferences(cfg),
    details: cfg.details || {},
    profile: cfg.profile.level ? cfg.profile : null,
    companies: cfg.companies.map((c) => ({ name: c.name, site: companyUrls(c)[0] ? detectSource(companyUrls(c)[0]).label : "LinkedIn links only" })),
    resume: hasResume ? { path: RESUME_PATH, updated: fs.statSync(RESUME_PATH).mtime.toISOString().slice(0, 10), found: resumeFacts(fs.readFileSync(RESUME_PATH, "utf8")) } : null,
  };
}

export function setProfile({ role, experience, locations, college, platforms, days, checkEvery, details }) {
  const cfg = loadConfig();
  const profile = { ...cfg.profile };
  if (role !== undefined) Object.assign(profile, parseRoles(role));
  if (experience !== undefined) {
    const level = parseLevel(experience);
    if (!level) throw new Error(`Unknown experience '${experience}'. Use one of: ${Object.keys(LEVELS).join(", ")}`);
    profile.level = level;
  }
  if (locations !== undefined) profile.locations = parseLocations(locations);
  if (college !== undefined) profile.college = college.trim();
  cfg.profile = defaultProfile(profile);
  if (platforms !== undefined) cfg.platforms = parsePlatforms(platforms);
  if (days !== undefined) cfg.days = Math.min(30, Math.max(1, Number.parseInt(days, 10) || 1));
  if (checkEvery !== undefined) {
    if (!Object.hasOwn(CHECK_EVERY, checkEvery)) throw new Error(`How often must be one of: ${Object.keys(CHECK_EVERY).join(", ")}`);
    cfg.check_every = checkEvery;
    if (CHECK_EVERY[checkEvery]) cfg.check_every_minutes = CHECK_EVERY[checkEvery];
  }
  if (details !== undefined) {
    const unknown = Object.keys(details).filter((k) => !DETAILS.includes(k));
    if (unknown.length) throw new Error(`Unknown detail: ${unknown.join(", ")}. Use: ${DETAILS.join(", ")}`);
    cfg.details = Object.fromEntries(Object.entries({ ...cfg.details, ...details }).filter(([, v]) => v));
  }
  saveConfig(cfg);
  return { profile: cfg.profile, preferences: preferences(cfg), details: cfg.details || {} };
}

/** Looks a company up without changing anything. */
export async function findCompany(name) {
  const directory = loadDirectory();
  const entry = directory.get(normName(name));
  if (entry) return { name: entry.name, builtIn: true, readable: companyUrls(entry).length > 0, careers: entry.careers || "" };
  return { name, builtIn: false, didYouMean: suggestions(name, directory), possibleBoards: await guessBoards(name) };
}

export function addCompany(name, url) {
  const cfg = loadConfig();
  let company;
  let note;
  if (url) {
    try {
      detectSource(url);
      company = { name, url: url.trim() };
    } catch (err) {
      company = { name, url: null, careers: url.trim() };
      note = `${err.message} Saved with LinkedIn links only.`;
    }
  } else {
    const entry = loadDirectory().get(normName(name));
    if (!entry) return { added: false, name, note: "Not in the built-in list. Look it up first, or give a job link from its careers site." };
    company = fromEntry(entry);
  }
  cfg.companies = [...cfg.companies.filter((c) => normName(c.name) !== normName(company.name)), company];
  saveConfig(cfg);
  return { added: true, name: company.name, note: note || (companyUrls(company).length ? "Jobs can be read." : "LinkedIn links only.") };
}

export function removeCompanies(names) {
  const cfg = loadConfig();
  const gone = new Set(names.map(normName));
  const removed = cfg.companies.filter((c) => gone.has(normName(c.name))).map((c) => c.name);
  cfg.companies = cfg.companies.filter((c) => !gone.has(normName(c.name)));
  saveConfig(cfg);
  return removed;
}

function selectCompanies(cfg, names) {
  if (!names?.length) {
    if (!cfg.companies.length) throw new Error("No companies are being watched yet. Add some first.");
    return { companies: cfg.companies, unknown: [] };
  }
  const directory = loadDirectory();
  const companies = [];
  const unknown = [];
  for (const name of names) {
    const watched = cfg.companies.find((c) => normName(c.name) === normName(name));
    const entry = directory.get(normName(name));
    if (watched || entry) companies.push(watched || fromEntry(entry));
    else unknown.push(name);
  }
  return { companies, unknown };
}

export async function searchJobs({ companies: names, days, platforms, role, experience, locations } = {}) {
  const cfg = loadConfig();
  days = Math.max(1, days || cfg.days || 1);
  const chosen = platforms ? parsePlatforms(platforms) : cfg.platforms || ["careers", "linkedin"];
  const override = {};
  if (role) Object.assign(override, parseRoles(role));
  if (experience && parseLevel(experience)) override.level = parseLevel(experience);
  if (locations !== undefined) override.locations = parseLocations(locations);
  const profile = defaultProfile({ ...cfg.profile, ...override });
  // With only job boards chosen there is nothing to read, so no companies are needed.
  const { companies, unknown } = names?.length || (chosen.includes("careers") && (cfg.companies.length || chosen.length === 1)) ? selectCompanies(cfg, names) : { companies: [], unknown: [] };
  const state = loadState();
  const blocks = await checkCompanies(companies, profile, days, state);
  saveState(state);
  remember(blocks);
  const summary = describeProfile(profile, days);
  const links = boardLinks(profile, days, chosen, companies.map((c) => c.name));
  writeText(RESULTS_HTML, resultsPage("Jobs for you", summary, blocks, profile, links));
  return { summary, blocks, links, unknown, page: RESULTS_HTML };
}

function savedJob(key) {
  const jobs = loadJson(JOBS_PATH, {});
  if (!Object.hasOwn(jobs, key)) throw new Error(`No saved job '${key}'. Search for jobs again.`);
  return jobs[key];
}

export async function getJob(key) {
  const job = savedJob(key);
  const description = await fullDescription(job);
  return { key, company: job.company, title: job.title, location: job.location, url: job.url, age: ageLabel(job), ...description };
}

export function readResume(file = RESUME_PATH) {
  let tex;
  try {
    tex = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`No resume found at ${file}. Save your LaTeX resume there (see examples/resume.example.tex).`);
  }
  checkResume(tex);
  return tex;
}

function checkResume(tex) {
  if (!tex.includes("\\begin{document}") || !resumeSkills(tex).length) {
    throw new Error("The resume must be LaTeX with a skills section written as \\textbf{Group}{: a, b}. See examples/resume.example.tex.");
  }
}

export function saveResume(tex, { overwrite = false } = {}) {
  checkResume(tex);
  if (fs.existsSync(RESUME_PATH)) {
    if (!overwrite) throw new Error("A resume is already saved. Ask the user before replacing it, then set overwrite.");
    fs.copyFileSync(RESUME_PATH, `${RESUME_PATH}.bak`);
  }
  writeText(RESUME_PATH, tex);
  return { saved: RESUME_PATH, found: resumeFacts(tex) };
}

const scorer = (tex) => {
  const text = plainText(tex);
  const skills = resumeSkills(tex);
  return (description) => atsScore(tex, text, skills, description);
};

const scoreLine = (s) => s.score === null
  ? '<p class="err">Too few skills named in the description to score it.</p>'
  : `<p class="${s.passes ? "have" : "gap"}"><b>ATS estimate: ${s.score}%</b> (keywords ${s.keywords}%, layout ${s.format}%). ${s.passes ? `Meets your ${TARGET}% bar.` : `Below your ${TARGET}% bar.`}</p>`;

function cardTop(job) {
  const when = job.ageHours === undefined ? "" : ` &middot; ${e(ageLabel(job))}`;
  return `<section><h2>${e(job.title)} <small>${e(job.company)}</small></h2><div class="meta">${e(job.location || "Location not shown")}${when}</div>${jobUrl(job.url)}`;
}

function scoreDetails(result, text, partial) {
  return `${scoreLine(result)}<p class="have"><b>You have:</b> ${e(result.matched.join(", ") || "no listed skill found")}</p><p class="gap"><b>Not on your resume (never added):</b> ${e(result.missing.join(", ") || "none found")}</p>` +
    (partial ? '<p class="err">This may be only part of the description, so the score is less reliable.</p>' : "") +
    (result.formatProblems.length ? `<p class="err">Fix in your resume: ${e(result.formatProblems.join(", "))}</p>` : "") +
    `<details><summary>Job description</summary><div class="jd">${e(text)}</div></details>`;
}

// The page can't run commands, so ticking jobs builds the approval message to copy.
const APPROVE_SCRIPT = `<section><h2>Approve</h2><p class="meta">Tick the jobs you want to apply to, then paste this line to your assistant. In a terminal, run node bin/job-alert.js followed by it.</p><p class="url" id="cmd">No jobs ticked yet.</p></section><script>addEventListener('change',function(){var k=[].map.call(document.querySelectorAll('.pick:checked'),function(c){return c.value});document.getElementById('cmd').textContent=k.length?'approve '+k.join(' '):'No jobs ticked yet.'})</script>`;

/** First pass: scores each job. No resume is tailored here. */
async function reviewPage(doc, jobs) {
  const score = scorer(doc);
  const saved = loadJson(JOBS_PATH, {});
  const reviewed = [];
  for (const job of jobs) {
    const { text, partial } = await fullDescription(job);
    const result = text ? score(text) : null;
    if (text && saved[job.key]) Object.assign(saved[job.key], { description: text, partial });
    reviewed.push({ job, text, partial, result });
  }
  saveJson(JOBS_PATH, saved);
  reviewed.sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1));
  const cards = reviewed.map(({ job, text, partial, result }) => `${cardTop(job)}${link(job.url, "View job")}${
    result ? `<p><label><input type="checkbox" class="pick" value="${e(job.key)}"> I want to apply (key ${e(job.key)})</label></p>${scoreDetails(result, text, partial)}`
      : '<p class="err">Couldn\'t get the job description. Open the job page instead.</p>'}</section>`);
  writeText(REVIEW_HTML, page("Review jobs", 'Nothing is tailored yet. <span class="highlight">You choose first</span>.', cards.length ? APPROVE_SCRIPT + cards.join("") : "<p>No matching jobs in this period.</p>"));
  return reviewed.map(({ job, partial, result }) => ({ key: job.key, company: job.company, title: job.title, url: job.url, partial, ...result }));
}

export async function reviewJobs({ days, limit = 10, resumeFile, companies } = {}) {
  const doc = readResume(resumeFile);
  const { blocks, unknown } = await searchJobs({ days, companies, platforms: ["careers"] });
  const all = blocks.flatMap((b) => b.jobs.map((j) => ({ ...j, company: b.name })))
    .sort((a, b) => (a.ageHours ?? 1e9) - (b.ageHours ?? 1e9));
  const errors = blocks.filter((b) => b.error).map((b) => `${b.name}: ${b.error}`);
  return { total: all.length, errors, unknown, jobs: await reviewPage(doc, all.slice(0, limit)), page: REVIEW_HTML };
}

/** Scores a description the user pasted, e.g. from LinkedIn, and saves it so it can be approved. */
export async function reviewDescription({ company, title, description, url = "", resumeFile }) {
  if (!description?.trim()) throw new Error("The job description is empty.");
  const doc = readResume(resumeFile);
  const job = { company, title, url, location: "", description: description.trim(), id: `${title}|${description}` };
  remember([{ name: company, jobs: [job] }]);
  const [result] = await reviewPage(doc, [{ ...job, company }]);
  return { ...result, page: REVIEW_HTML };
}

/** Second pass, only for jobs the user approved: tailored LaTeX for each. */
export async function prepareApplications({ jobKeys, resumeFile } = {}) {
  if (!jobKeys?.length) throw new Error("Approve at least one job first: review the jobs, then pass their keys.");
  const doc = readResume(resumeFile);
  const score = scorer(doc);
  const prepared = [];
  const cards = [];
  for (const key of jobKeys) {
    const job = { ...savedJob(key), key };
    const { text, partial } = await fullDescription(job);
    const item = { key, company: job.company, title: job.title, url: job.url, partial };
    let card = `${cardTop(job)}${link(job.url, "Apply", "b apply")}`;
    if (text) {
      const result = score(text);
      const { tex, moved } = tailorLatex(doc, result.matched);
      const name = `${slugify(job.company)}-${slugify(job.title).slice(0, 60)}-${key}`;
      const file = path.join(APPLICATIONS_DIR, `${name}.tex`);
      writeText(file, tex);
      Object.assign(item, result, { moved, resume: file });
      // Sent to Overleaf only if the user presses the button.
      card += `${link(`applications/${name}.tex`, "Tailored .tex")}<form action="https://www.overleaf.com/docs" method="post" target="_blank" style="display:inline"><input type="hidden" name="snip_name" value="${e(name)}"><textarea name="snip" hidden>${e(tex)}</textarea><button class="b" type="submit">Open in Overleaf</button></form><p class="meta">Moved up: ${e(moved.join(", ") || "nothing, your order already fits")}</p>${scoreDetails(result, text, partial)}`;
    } else {
      card += '<p class="err">Couldn\'t get the job description, so no resume was made.</p>';
    }
    cards.push(`${card}</section>`);
    prepared.push(item);
  }
  writeText(APPLICATIONS_HTML, page("Ready to apply", 'Compile in Overleaf and <span class="highlight">check the facts</span> before you send it.', cards.join("")));
  return { prepared, page: APPLICATIONS_HTML };
}

/** Alerts about jobs that appeared since the last check. */
export async function checkNewJobs() {
  const cfg = loadConfig();
  const profile = defaultProfile(cfg.profile);
  const state = loadState();
  const fresh = [];
  for (const company of cfg.companies.filter((c) => companyUrls(c).length)) {
    const block = await checkCompany(company, profile, ALERT_MAX_AGE_DAYS, state, { onlyNew: true });
    if (block.error) log(`${company.name}: couldn't check (${block.error})`);
    else log(block.first ? `${company.name}: started watching` : `${company.name}: ${block.jobs.length} new matching job(s)`);
    if (block.jobs.length && !block.first) {
      remember([block]);
      const when = new Date().toLocaleString();
      for (const j of block.jobs) {
        const { text, extra, ...job } = j; // descriptions don't belong in the alert history
        state.alerts.push({ company: company.name, when, job, people: block.people });
      }
      fresh.push(block);
      const blocks = [...state.alerts].reverse().map((a) => ({ name: `${a.company} - ${a.when}`, jobs: [a.job], people: a.people }));
      writeText(ALERTS_HTML, resultsPage("New job alerts", "Newest first. Apply as early as you can.", blocks, profile));
      await sendAlerts(cfg, company.name, block.jobs, block.people);
    }
    saveState(state);
  }
  return fresh;
}

export function setBackgroundChecks(enabled) {
  const cfg = loadConfig();
  if (enabled && !cfg.companies.length) throw new Error("Add companies first.");
  return enabled ? installSchedule(cfg.check_every_minutes) : removeSchedule();
}

export { openFile };

export function jobBoardLinks({ days, platforms } = {}) {
  const cfg = loadConfig();
  days = Math.max(1, days || cfg.days || 1);
  const profile = defaultProfile(cfg.profile);
  const chosen = (platforms ? parsePlatforms(platforms) : cfg.platforms || ["linkedin"]).filter((p) => p !== "careers");
  if (!chosen.length) throw new Error("No job boards are chosen. Pick linkedin, naukri, indeed or internshala.");
  const links = boardLinks(profile, days, chosen, cfg.companies.map((c) => c.name));
  const file = path.join(path.dirname(RESULTS_HTML), "job-boards.html");
  writeText(file, page("Job board searches", e(describeProfile(profile, days)), linkedinSection(links)));
  return { links, page: file };
}

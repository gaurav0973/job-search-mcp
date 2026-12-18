import path from "node:path";
import { createHash } from "node:crypto";
import { loadConfig, loadState, saveState, loadJson, saveJson, writeText } from "../core/store.js";
import { RESULTS_HTML, JOBS_PATH } from "../core/paths.js";
import { checkCompanies, fullDescription } from "../core/jobs.js";
import { defaultProfile, describeProfile, parseLevel, parseLocations, parseRoles } from "../core/match.js";
import { escapeHtml as e } from "../core/text.js";
import { resultsPage, page, linkedinSection } from "../core/report.js";
import { boardLinks, parsePlatforms } from "../core/platforms.js";
import { ageLabel } from "../sources/job.js";
import { selectCompanies } from "./companies.js";

// Everything the CLI and the MCP server can do. Returns data; never prints.
const jobKey = (company, job) => createHash("sha1").update(`${company}|${job.id}`).digest("hex").slice(0, 10);

/** Saves found jobs so a later call can look one up by its short key. */
export function remember(blocks) {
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

export function savedJob(key) {
  const jobs = loadJson(JOBS_PATH, {});
  if (!Object.hasOwn(jobs, key)) throw new Error(`No saved job '${key}'. Search for jobs again.`);
  return jobs[key];
}

export async function getJob(key) {
  const job = savedJob(key);
  const description = await fullDescription(job);
  return { key, company: job.company, title: job.title, location: job.location, url: job.url, age: ageLabel(job), ...description };
}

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

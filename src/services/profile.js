import fs from "node:fs";
import path from "node:path";
import { loadConfig, saveConfig } from "../core/store.js";
import { RESUME_PATH, DATA_DIR } from "../core/paths.js";
import { companyUrls } from "../core/directory.js";
import { defaultProfile, parseLevel, parseLocations, parseRoles, LEVELS } from "../core/match.js";
import { parsePlatforms } from "../core/platforms.js";
import { installSchedule, removeSchedule } from "../core/system.js";
import { detectSource } from "../sources/index.js";
import { resumeFacts } from "../resume/extract.js";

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

export function setProfile({ role, experience, locations, college, platforms, days, checkEvery, details }, scheduler = { installSchedule, removeSchedule }) {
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
  if (checkEvery !== undefined) applySchedule(cfg, scheduler);
  saveConfig(cfg);
  return { profile: cfg.profile, preferences: preferences(cfg), details: cfg.details || {} };
}

/** A schedule that is already running follows the new choice, and "off" stops it. */
function applySchedule(cfg, { installSchedule, removeSchedule }) {
  if (cfg.check_every === "off") {
    // The app copy marks installs made before the setting was recorded.
    if (cfg.background || fs.existsSync(path.join(DATA_DIR, "app"))) removeSchedule();
    cfg.background = false;
  } else if (cfg.background) {
    installSchedule(cfg.check_every_minutes);
  }
}

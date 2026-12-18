import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const DATA_DIR = process.env.JOB_ALERT_HOME || path.join(os.homedir(), ".job-alert");
const at = (name) => path.join(DATA_DIR, name);
export const CONFIG_PATH = at("config.json");
export const STATE_PATH = at("state.json");
export const JOBS_PATH = at("jobs.json");
export const RESULTS_HTML = at("results.html");
export const ALERTS_HTML = at("alerts.html");
export const REVIEW_HTML = at("review.html");
export const APPLICATIONS_HTML = at("applications.html");
export const APPLICATIONS_DIR = at("applications");
export const RESUME_PATH = process.env.JOB_ALERT_RESUME || at("resume.tex");
export const LOG_PATH = at("log.txt");
export const DIRECTORY_PATH = path.join(ROOT, "data", "companies.json");

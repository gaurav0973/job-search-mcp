import fs from "node:fs";
import path from "node:path";
import { CONFIG_PATH, STATE_PATH, LOG_PATH } from "./paths.js";

const DEFAULT_CONFIG = {
  profile: {},
  companies: [],
  check_every_minutes: 30,
  notify: { desktop: true, ntfy_topic: "", telegram_bot_token: "", telegram_chat_id: "" },
};

export function loadJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return fallback;
  }
}

export function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file);
}

export const saveJson = (file, data) => writeText(file, JSON.stringify(data, null, 2));
/** Unlike the caches, settings can't be rebuilt: a damaged file stops everything rather than being replaced. */
export function loadConfig() {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8").replace(/^\uFEFF/, ""));
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new SyntaxError("it isn't a settings object");
  } catch (e) {
    if (e.code !== "ENOENT") throw new Error(`Couldn't read your settings in ${CONFIG_PATH} (${e.message}). Nothing was changed. Fix the file, or move it away to start again.`, { cause: e });
  }
  return { ...structuredClone(DEFAULT_CONFIG), ...saved };
}
export const saveConfig = (cfg) => saveJson(CONFIG_PATH, cfg);
export const loadState = () => ({ seen: {}, details: {}, alerts: [], workday_filters: {}, ...loadJson(STATE_PATH, {}) });

export function markSeen(state, key, jobs) {
  const now = Math.floor(Date.now() / 1000);
  const seen = (state.seen[key] ??= {});
  for (const j of jobs) seen[j.id] ??= now;
}

export function saveState(state) {
  const now = Date.now() / 1000;
  for (const [key, ids] of Object.entries(state.seen)) {
    const kept = Object.entries(ids).filter(([, t]) => t >= now - 120 * 86400)
      .sort((a, b) => b[1] - a[1]).slice(0, 6000);
    state.seen[key] = Object.fromEntries(kept);
  }
  state.details = Object.fromEntries(Object.entries(state.details).filter(([, v]) => (v.t || 0) >= now - 60 * 86400));
  state.alerts = state.alerts.slice(-300);
  saveJson(STATE_PATH, state);
}

/** Writes to the log file only: stdout belongs to the CLI and the MCP protocol. */
export function log(message) {
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > 300_000) {
      fs.writeFileSync(LOG_PATH, fs.readFileSync(LOG_PATH, "utf8").slice(-100_000));
    }
    fs.appendFileSync(LOG_PATH, `[${new Date().toLocaleString()}] ${message}\n`);
  } catch {
    // logging must never break a check
  }
}

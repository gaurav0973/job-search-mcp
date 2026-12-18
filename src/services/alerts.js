import { loadConfig, saveConfig, loadState, saveState, writeText, log } from "../core/store.js";
import { ALERTS_HTML } from "../core/paths.js";
import { companyUrls } from "../core/directory.js";
import { checkCompany, ALERT_MAX_AGE_DAYS } from "../core/jobs.js";
import { defaultProfile } from "../core/match.js";
import { resultsPage } from "../core/report.js";
import { sendAlerts, installSchedule, removeSchedule } from "../core/system.js";
import { remember } from "./jobs.js";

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
  const message = enabled ? installSchedule(cfg.check_every_minutes) : removeSchedule();
  saveConfig({ ...cfg, background: enabled });
  return message;
}

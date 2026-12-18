// Fetching, filtering and describing jobs.
import { SOURCES, FULL_BOARD, detectSource } from "../sources/index.js";
import { companyUrls } from "./directory.js";
import { FetchError } from "./http.js";
import { markSeen } from "./store.js";
import { titleOk, locationOk, yearsOk, minYears, needsYears, countryHint, isMultiLocation } from "./match.js";
import { peopleLinks } from "./linkedin.js";

const MAX_DETAIL_FETCHES = 12;
export const ALERT_MAX_AGE_DAYS = 1;

/** Reads descriptions of matching jobs to find 'N+ years' and Workday's real cities. */
async function enrich(src, jobs, profile, state) {
  let fetches = 0;
  for (const j of jobs) {
    const key = `${src.key}|${j.id}`;
    const cached = state.details[key];
    if (cached) {
      j.minYears = cached.y;
      if (cached.loc) j.location = cached.loc;
    } else if (j.text !== null) {
      j.minYears = minYears(j.text);
    } else if ((needsYears(profile) || isMultiLocation(j.location)) && SOURCES[src.ats].detail && fetches < (src.ats === "workday" ? 5 : MAX_DETAIL_FETCHES)) {
      try {
        const d = await SOURCES[src.ats].detail(src, j);
        fetches++;
        j.minYears = minYears(d.text);
        if (d.location) j.location = d.location;
        state.details[key] = { y: j.minYears, loc: d.location || "", t: Math.floor(Date.now() / 1000) };
      } catch (e) {
        if (!(e instanceof FetchError)) throw e;
      }
    }
  }
}

async function checkSource(src, profile, days, state, onlyNew) {
  const ctx = { days, country: countryHint(profile), places: profile.locations || [], cache: state };
  const raw = await SOURCES[src.ats].fetchJobs(src, ctx);
  const seen = state.seen[src.key];
  const first = seen === undefined;
  const recent = (j, maxDays) => {
    if (j.ageHours != null) return j.ageHours <= maxDays * 24;
    // No date shown by the site: use when this job was first seen.
    const t = seen?.[j.id];
    return !first && (t === undefined || Date.now() / 1000 - t <= maxDays * 86400);
  };
  let pool;
  if (onlyNew) {
    pool = first ? [] : raw.filter((j) => !(j.id in seen));
    if (!FULL_BOARD.has(src.ats)) pool = pool.filter((j) => recent(j, ALERT_MAX_AGE_DAYS));
  } else {
    pool = raw.filter((j) => recent(j, days));
  }
  const candidates = pool.filter((j) => titleOk(j.title, profile) && locationOk(j.location, profile.locations));
  await enrich(src, candidates, profile, state);
  markSeen(state, src.key, raw);
  const jobs = candidates.filter((j) => yearsOk(j, profile) && locationOk(j.location, profile.locations));
  return { jobs: jobs.map((j) => ({ ...j, source: src })), first };
}

/** Checks every job site of one company. A site that can't be reached is reported, not thrown. */
export async function checkCompany(company, profile, days, state, { onlyNew = false } = {}) {
  const block = { name: company.name, jobs: [], people: peopleLinks(company.name, profile), label: "", first: false };
  const urls = companyUrls(company);
  if (!urls.length) return { ...block, unsupported: true, careers: company.careers || "" };
  const found = new Map();
  const labels = [];
  const firsts = [];
  const errors = [];
  for (const url of urls) {
    try {
      const src = detectSource(url);
      const { jobs, first } = await checkSource(src, profile, days, state, onlyNew);
      labels.push(src.label);
      firsts.push(first);
      for (const j of jobs) if (!found.has(j.url || j.id)) found.set(j.url || j.id, j);
    } catch (e) {
      errors.push(e.message);
    }
  }
  if (!labels.length) return { ...block, error: errors[0], careers: company.careers || urls[0] };
  block.jobs = [...found.values()].sort((a, b) => (a.ageHours ?? 1e9) - (b.ageHours ?? 1e9));
  return { ...block, label: [...new Set(labels)].join(" + "), first: firsts.every(Boolean) };
}

/** Companies are checked in parallel; http.js still spaces out Workday requests. */
export const checkCompanies = (companies, profile, days, state, options) =>
  Promise.all(companies.map((c) => checkCompany(c, profile, days, state, options)));

export async function fullDescription(job) {
  if (job.description) return { text: job.description, partial: Boolean(job.partial) }; // saved or pasted
  const source = SOURCES[job.source.ats];
  let text = "";
  if (source.detail) {
    try {
      text = (await source.detail(job.source, job)).text;
    } catch (e) {
      if (!(e instanceof FetchError)) throw e;
    }
  } else {
    text = [job.text, job.extra].filter(Boolean).join("\n");
  }
  return { text, partial: Boolean(source.partial) || text.length < 800 };
}

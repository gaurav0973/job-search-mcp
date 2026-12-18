// Company name -> where its jobs are listed.
import { loadJson } from "./store.js";
import { DIRECTORY_PATH } from "./paths.js";
import { normName, slugVariants } from "./text.js";
import { http } from "./http.js";

export function loadDirectory() {
  const index = new Map();
  for (const e of loadJson(DIRECTORY_PATH, {}).companies || []) {
    for (const n of [e.name, ...(e.aliases || [])]) if (!index.has(normName(n))) index.set(normName(n), e);
  }
  return index;
}

function similarity(a, b) {
  let prev = new Array(b.length + 1).fill(0);
  for (const ca of a) {
    const row = [0];
    for (let j = 1; j <= b.length; j++) row[j] = ca === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]);
    prev = row;
  }
  return (2 * prev[b.length]) / (a.length + b.length || 1);
}

export function suggestions(name, directory = loadDirectory(), cutoff = 0.75) {
  const key = normName(name);
  const scored = [...directory].map(([k, e]) => [similarity(key, k), e.name]).filter(([s]) => s >= cutoff);
  return [...new Set(scored.sort((a, b) => b[0] - a[0]).map(([, n]) => n))].slice(0, 3);
}

export const fromEntry = (e) => ({ name: e.name, url: e.url || null, careers: e.careers || "", ...(e.urls ? { urls: [...e.urls] } : {}) });
export const companyUrls = (c) => c.urls || (c.url ? [c.url] : []);

async function probe(ats, slug) {
  const s = encodeURIComponent(slug);
  try {
    let jobs, url, count, sample;
    if (ats === "greenhouse") {
      jobs = (await http(`https://boards-api.greenhouse.io/v1/boards/${s}/jobs`)).jobs || [];
      [url, sample] = [`https://job-boards.greenhouse.io/${slug}`, jobs.map((j) => [j.title, j.location?.name])];
    } else if (ats === "lever") {
      const data = await http(`https://api.lever.co/v0/postings/${s}?mode=json`);
      jobs = Array.isArray(data) ? data : [];
      [url, sample] = [`https://jobs.lever.co/${slug}`, jobs.map((j) => [j.text, j.categories?.location])];
    } else if (ats === "ashby") {
      jobs = (await http(`https://api.ashbyhq.com/posting-api/job-board/${s}`)).jobs || [];
      [url, sample] = [`https://jobs.ashbyhq.com/${slug}`, jobs.map((j) => [j.title, j.location])];
    } else {
      const d = await http(`https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=3`);
      [url, sample, count] = [`https://jobs.smartrecruiters.com/${slug}`, (d.content || []).map((j) => [j.name, j.location?.city]), d.totalFound || 0];
    }
    count ??= jobs.length;
    return count ? { ats, url, count, sample: sample.slice(0, 3).map(([title, location]) => ({ title, location })) } : null;
  } catch {
    return null;
  }
}

export async function guessBoards(name) {
  const tries = slugVariants(name).flatMap((slug) => ["greenhouse", "lever", "ashby", "smartrecruiters"].map((ats) => probe(ats, slug)));
  const hits = (await Promise.all(tries)).filter(Boolean);
  return [...new Map(hits.map((h) => [h.url.toLowerCase(), h])).values()].sort((a, b) => b.count - a.count);
}

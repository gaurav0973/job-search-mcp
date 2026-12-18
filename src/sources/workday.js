import { http } from "../core/http.js";
import { htmlToText, words } from "../core/text.js";
import { strictPlaceMatch } from "../core/match.js";
import { makeJob } from "./job.js";

const MAX_PAGES = 5; // 20 jobs a page, newest first

function postedDays(s) {
  const v = (s || "").toLowerCase();
  if (v.includes("today")) return 0;
  if (v.includes("yesterday")) return 1;
  const m = v.match(/(\d+)\+?\s*day/);
  return m ? Number(m[1]) : null;
}

/** The location facet that matches the user's places, so only those jobs are downloaded. */
function locationFilter(data, places) {
  const groups = [];
  const walk = (f) => {
    const leaves = (f.values || []).filter((v) => v.id && !("values" in v));
    if (leaves.length && /loc|country|site|region|city/i.test(f.facetParameter || "")) {
      const hits = leaves.filter((v) => strictPlaceMatch(v.descriptor, places));
      if (hits.length) groups.push({ param: f.facetParameter, ids: hits.map((v) => v.id), total: hits.reduce((n, v) => n + (v.count || 0), 0) });
    }
    for (const v of f.values || []) if ("values" in v) walk(v);
  };
  (data.facets || []).forEach(walk);
  const best = groups.sort((a, b) => b.total - a.total || a.ids.length - b.ids.length)[0];
  return best ? { [best.param]: best.ids } : {};
}

export async function fetchJobs(src, ctx) {
  const all = ctx.places || [];
  const places = all.filter((p) => words(p).join(" ") !== "remote");
  const useFilter = places.length > 0 && places.length === all.length;
  const sig = places.map((p) => words(p).join(" ")).sort().join(",");
  const cache = ctx.cache.workday_filters;
  const cached = cache[src.key];
  let facets = useFilter && cached?.sig === sig && Date.now() / 1000 - cached.t < 7 * 86400 ? cached.facets : null;

  const get = (offset, applied) => http(`${src.api}/jobs`, { method: "POST", isWorkday: true, body: { appliedFacets: applied, limit: 20, offset, searchText: "" } });

  let first;
  try {
    first = await get(0, facets || {});
  } catch (e) {
    if (!facets || !e.message.includes("HTTP 4")) throw e;
    facets = null; // saved filter went stale
    first = await get(0, {});
  }
  if (useFilter && !facets) {
    facets = locationFilter(first, places);
    cache[src.key] = { sig, facets, t: Math.floor(Date.now() / 1000) };
    if (Object.keys(facets).length) first = await get(0, facets);
  }

  const out = [];
  const seen = new Set();
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = page === 0 ? first : await get(page * 20, facets || {});
    const posts = data.jobPostings || [];
    const ages = [];
    for (const p of posts) {
      const path = p.externalPath;
      if (!path || seen.has(path)) continue;
      seen.add(path);
      const days = postedDays(p.postedOn);
      ages.push(days ?? 99);
      out.push(makeJob(path, p.title, p.locationsText, src.web + path, { ageDays: days }));
    }
    // Stop once a newest-first list reaches older jobs. One pinned old job is allowed.
    const newestFirst = ages.filter((a, i) => i > 0 && a < ages[i - 1] - 1).length <= 1;
    if (posts.length < 20 || (ages.length && newestFirst && Math.max(...ages) > ctx.days)) break;
  }
  return out;
}

export async function detail(src, job) {
  const info = (await http(src.api + job.id, { isWorkday: true })).jobPostingInfo || {};
  const location = [info.location, ...(info.additionalLocations || [])].filter(Boolean).join(" | ");
  return { text: htmlToText(info.jobDescription), location };
}

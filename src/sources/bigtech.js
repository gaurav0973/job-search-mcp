// Company-specific career sites: Amazon, Oracle Recruiting and Google.
import { http, FetchError } from "../core/http.js";
import { htmlToText, slugify } from "../core/text.js";
import { makeJob, daysSince } from "./job.js";

export const amazon = {
  async fetchJobs(_src, ctx) {
    const out = [];
    const seen = new Set();
    for (let page = 0; page < 3; page++) {
      const q = new URLSearchParams({ base_query: "", sort: "recent", result_limit: "100", offset: String(page * 100) });
      if (ctx.country === "IND") q.set("country", "IND");
      const jobs = (await http(`https://www.amazon.jobs/en/search.json?${q}`)).jobs || [];
      const ages = [];
      for (const j of jobs) {
        const id = String(j.id_icims || j.id);
        if (seen.has(id)) continue;
        seen.add(id);
        const posted = Date.parse(`${(j.posted_date || "").replace(/\s+/g, " ")} UTC`);
        const days = Number.isNaN(posted) ? null : daysSince(posted);
        ages.push(days ?? 99);
        const job = makeJob(id, j.title, j.normalized_location || j.location, `https://www.amazon.jobs${j.job_path || ""}`, { ageDays: days, text: htmlToText(j.basic_qualifications) });
        job.extra = htmlToText(`${j.description || ""}<br>${j.preferred_qualifications || ""}`);
        out.push(job);
      }
      if (jobs.length < 100 || (ages.length && Math.min(...ages) > ctx.days)) break;
    }
    return out;
  },
};

export const oracle = {
  partial: true,
  async fetchJobs(src, ctx) {
    const out = [];
    const seen = new Set();
    const base = `https://${src.host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${encodeURIComponent(src.site)},sortBy=POSTING_DATES_DESC,limit=100,offset=`;
    for (let page = 0; page < 5; page++) {
      const reqs = (await http(base + page * 100)).items?.[0]?.requisitionList || [];
      const ages = [];
      for (const j of reqs) {
        const id = String(j.Id);
        if (seen.has(id)) continue;
        seen.add(id);
        const posted = Date.parse((j.PostedDate || "").slice(0, 10));
        const days = Number.isNaN(posted) ? null : daysSince(posted);
        ages.push(days ?? 99);
        const locs = [...new Set([j.PrimaryLocation, ...(j.secondaryLocations || []).map((s) => s.Name)].filter(Boolean))];
        out.push(makeJob(id, j.Title, locs.join(" | "), `https://${src.host}/hcmUI/CandidateExperience/en/sites/${src.site}/job/${id}`, { ageDays: days, text: htmlToText(`${j.ExternalQualificationsStr || ""} ${j.ShortDescriptionStr || ""}`) }));
      }
      if (reqs.length < 100 || (ages.length && Math.max(...ages) > ctx.days)) break;
    }
    return out;
  },
};

export const google = {
  partial: true,
  async fetchJobs(_src, ctx) {
    const out = [];
    const seen = new Set();
    for (let page = 1; page < 4; page++) {
      const q = new URLSearchParams({ sort_by: "date", page: String(page) });
      if (ctx.country === "IND") q.set("location", "India");
      const body = await http(`https://www.google.com/about/careers/applications/jobs/results?${q}`, { want: "text" });
      let rows;
      try {
        rows = JSON.parse(body.match(/AF_initDataCallback\(\{key: 'ds:1'[\s\S]*?data:([\s\S]*?), sideChannel: \{\}\}\);<\/script>/)[1])[0] || [];
      } catch {
        throw new FetchError("Google changed its careers page; Job Alert needs an update");
      }
      const ages = [];
      for (const r of rows) {
        const [id, title] = [r?.[0], r?.[1]];
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const ts = r[13]?.[0] ?? r[12]?.[0];
        const locs = (r[9] || []).map((l) => l?.[0]).filter(Boolean);
        const quals = [r[4]?.[1], r[19]?.[1]].filter((x) => typeof x === "string").join(" ");
        const job = makeJob(id, title, locs.join(" | "), `https://www.google.com/about/careers/applications/jobs/results/${id}-${slugify(title)}`, { posted: typeof ts === "number" ? new Date(ts * 1000) : null, text: htmlToText(quals) });
        out.push(job);
        ages.push(job.ageHours == null ? 99 : job.ageHours / 24);
      }
      if (rows.length < 20 || (ages.length && Math.max(...ages) > ctx.days)) break;
    }
    return out;
  },
};

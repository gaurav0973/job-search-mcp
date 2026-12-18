// Job boards that return every open job from one public API.
import { http } from "../core/http.js";
import { htmlToText, unescapeHtml } from "../core/text.js";
import { makeJob, toDate } from "./job.js";

const join = (parts) => parts.filter(Boolean).join(", ");
const enc = encodeURIComponent;

export const greenhouse = {
  async fetchJobs(src) {
    const data = await http(`https://${src.api}/v1/boards/${enc(src.slug)}/jobs`);
    return (data.jobs || []).map((j) => makeJob(j.id, j.title, j.location?.name, j.absolute_url, { posted: toDate(j.first_published || j.updated_at) }));
  },
  async detail(src, job) {
    const d = await http(`https://${src.api}/v1/boards/${enc(src.slug)}/jobs/${enc(job.id)}`);
    return { text: htmlToText(unescapeHtml(d.content)) };
  },
};

export const lever = {
  async fetchJobs(src) {
    const data = await http(`https://${src.api}/v0/postings/${enc(src.slug)}?mode=json`);
    return (Array.isArray(data) ? data : []).map((j) => {
      const c = j.categories || {};
      const text = [j.descriptionPlain, j.additionalPlain, ...(j.lists || []).map((l) => `${l.text}\n${htmlToText(l.content)}`)].filter(Boolean).join("\n");
      return makeJob(j.id, j.text, join(c.allLocations || [c.location]), j.hostedUrl, { posted: j.createdAt ? new Date(j.createdAt) : null, text });
    });
  },
};

export const ashby = {
  async fetchJobs(src) {
    const data = await http(`https://api.ashbyhq.com/posting-api/job-board/${enc(src.slug)}`);
    return (data.jobs || []).filter((j) => j.isListed !== false).map((j) => {
      const locs = [j.location, ...(j.secondaryLocations || []).map((s) => s.location), j.isRemote && "Remote"];
      return makeJob(j.id, j.title, join(locs), j.jobUrl, { posted: toDate(j.publishedAt), text: j.descriptionPlain || "" });
    });
  },
};

export const smartrecruiters = {
  async fetchJobs(src) {
    const out = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const content = (await http(`https://api.smartrecruiters.com/v1/companies/${enc(src.slug)}/postings?limit=100&offset=${offset}`)).content || [];
      for (const j of content) {
        const l = j.location || {};
        out.push(makeJob(j.id, j.name, join([l.city, l.region, l.country, l.remote && "Remote"]), `https://jobs.smartrecruiters.com/${src.slug}/${j.id}`, { posted: toDate(j.releasedDate) }));
      }
      if (content.length < 100) break;
    }
    return out;
  },
  async detail(src, job) {
    const d = await http(`https://api.smartrecruiters.com/v1/companies/${enc(src.slug)}/postings/${enc(job.id)}`);
    const s = d.jobAd?.sections || {};
    return { text: ["jobDescription", "qualifications", "additionalInformation"].map((k) => htmlToText(s[k]?.text)).join("\n") };
  },
};

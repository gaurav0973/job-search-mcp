import * as workday from "./workday.js";
import { greenhouse, lever, ashby, smartrecruiters } from "./boards.js";
import { amazon, oracle, google } from "./bigtech.js";

export const SOURCES = { workday, greenhouse, lever, ashby, smartrecruiters, amazon, oracle, google };
// Sites where every open job is read, so any job not seen before is new.
export const FULL_BOARD = new Set(["greenhouse", "lever", "ashby", "smartrecruiters"]);

const within = (host, domain) => host === domain || host.endsWith(`.${domain}`);

/** Turns a careers link into a source description. Throws for unsupported sites. */
export function detectSource(link) {
  let url = String(link || "").trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  let parts = u.pathname.split("/").filter(Boolean);

  if (within(host, "myworkdayjobs.com") || within(host, "myworkdaysite.com")) {
    const locale = parts[0] && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(parts[0]) ? parts[0] : "";
    if (locale) parts = parts.slice(1);
    let tenant, site, web;
    if (within(host, "myworkdaysite.com")) {
      if (parts.length < 3 || parts[0] !== "recruiting") throw new Error("Workday link should look like https://wd1.myworkdaysite.com/recruiting/<company>/<site>");
      [, tenant, site] = parts;
      web = `https://${host}/${locale ? `${locale}/` : ""}recruiting/${tenant}/${site}`;
    } else {
      if (!parts.length) throw new Error("Workday link is missing the site name, e.g. https://company.wd1.myworkdayjobs.com/en-US/External");
      [tenant, site] = [host.split(".")[0], parts[0]];
      web = `https://${host}/${locale ? `${locale}/` : ""}${site}`;
    }
    return { ats: "workday", key: `workday:${tenant}/${site}`, label: "Workday", api: `https://${host}/wday/cxs/${tenant}/${site}`, web };
  }
  if (within(host, "greenhouse.io")) {
    const slug = u.searchParams.get("for") || (parts[0] !== "embed" ? parts[0] : null);
    if (slug) return { ats: "greenhouse", key: `greenhouse:${slug.toLowerCase()}`, label: "Greenhouse", slug, api: host.includes(".eu.") ? "boards-api.eu.greenhouse.io" : "boards-api.greenhouse.io" };
  }
  if ((host === "jobs.lever.co" || host === "jobs.eu.lever.co") && parts[0]) return { ats: "lever", key: `lever:${parts[0].toLowerCase()}`, label: "Lever", slug: parts[0], api: host.includes(".eu.") ? "api.eu.lever.co" : "api.lever.co" };
  if (host === "jobs.ashbyhq.com" && parts[0]) return { ats: "ashby", key: `ashby:${parts[0].toLowerCase()}`, label: "Ashby", slug: parts[0] };
  if ((host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com") && parts[0]) return { ats: "smartrecruiters", key: `smartrecruiters:${parts[0].toLowerCase()}`, label: "SmartRecruiters", slug: parts[0] };
  const site = parts[parts.indexOf("sites") + 1];
  if (within(host, "oraclecloud.com") && parts.includes("sites") && site) return { ats: "oracle", key: `oracle:${host.split(".")[0]}/${site}`, label: "Oracle", host, site };
  if (within(host, "amazon.jobs")) return { ats: "amazon", key: "amazon", label: "amazon.jobs" };
  if (host === "careers.google.com" || (within(host, "google.com") && u.pathname.includes("careers"))) return { ats: "google", key: "google", label: "Google Careers" };
  throw new Error("This careers site isn't supported. Links that work contain myworkdayjobs.com, greenhouse.io, lever.co, ashbyhq.com, smartrecruiters.com, oraclecloud.com, amazon.jobs or google.com/about/careers.");
}

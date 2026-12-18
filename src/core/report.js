// The HTML pages opened in the browser. All job data is escaped: it comes from outside.
import { escapeHtml as e } from "./text.js";
import { yearsOk } from "./match.js";
import { ageLabel } from "../sources/job.js";
import { CSS, FONTS, HEAD_SCRIPT, HEADER } from "./theme.js";

export const link = (url, text, cls = "b") =>
  /^(https?:\/\/|applications\/)/i.test(url || "") ? `<a class="${cls}" href="${e(url)}" target="_blank" rel="noopener">${e(text)}</a>` : "";

/** The job's real address, written out so it can be read and copied. */
export const jobUrl = (url) => (/^https?:\/\//i.test(url || "") ? `<div class="url">Job link: <a href="${e(url)}" target="_blank" rel="noopener">${e(url)}</a></div>` : "");

/** subtitleHtml is trusted markup: escape anything from outside before passing it. */
export const page = (title, subtitleHtml, body) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)}</title>${HEAD_SCRIPT}${FONTS}<style>${CSS}</style></head><body>${HEADER}<main><h1>${e(title)}</h1><p class="sub">${subtitleHtml}</p>${body}</main></body></html>`;

function jobHtml(j, profile) {
  const years = j.minYears == null ? "" : `<span class="tag${yearsOk(j, profile) ? "" : " y"}">asks for ${Number(j.minYears)}+ yrs</span>`;
  return `<div class="job"><div class="t">${e(j.title)}<span class="tag">${e(ageLabel(j))}</span>${years}</div><div class="meta">${e(j.location || "Location not shown")}</div>${jobUrl(j.url)}${link(j.url, "Apply", "b apply")}</div>`;
}

export const linkedinSection = (links) =>
  `<section><h2>Job boards <small>you apply there yourself</small></h2>${links.map(([label, url]) => link(url, label)).join("")}</section>`;

export function resultsPage(title, subtitle, blocks, profile, linkedin = []) {
  const sections = [...blocks].sort((a, b) => Boolean(b.jobs.length) - Boolean(a.jobs.length)).map((b) => {
    let inner = b.jobs.map((j) => jobHtml(j, profile)).join("");
    if (!b.jobs.length) {
      const careers = link(b.careers, "Open their careers page");
      inner = b.error ? `<div class="err">Couldn't check: ${e(b.error)}. ${careers}</div>`
        : b.unsupported ? `<div class="none">This careers site can't be read. ${careers}</div>`
        : '<div class="none">No matching jobs in this period.</div>';
    }
    const people = b.people.map(([label, url]) => link(url, label)).join("");
    return `<section><h2>${e(b.name)} <small>${b.jobs.length ? `${b.jobs.length} job(s) &middot; ` : ""}${e(b.label || "")}</small></h2>${inner}<div class="people">Ask for a referral (opens LinkedIn):<br>${people}</div></section>`;
  });
  return page(title, e(subtitle), sections.join("") + (linkedin.length ? linkedinSection(linkedin) : ""));
}

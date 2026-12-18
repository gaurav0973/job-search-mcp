// Search links the user opens while signed in. LinkedIn is never scraped.
import { countryHint } from "./match.js";

export function peopleLinks(company, profile) {
  const q = (s) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(s)}`;
  const role = profile.role_label || "software engineer";
  const region = countryHint(profile) === "IND" ? "India" : profile.locations?.[0] || "";
  const nice = role.split(/\s+/).map((w) => (w.length <= 3 && !["and", "of"].includes(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(" ");
  const links = [];
  if (profile.college) links.push([`Alumni from ${profile.college}`, q(`${company} ${profile.college}`)]);
  links.push([`${nice}s at ${company}`, q(`${company} ${role} ${region}`.trim())]);
  links.push([`Recruiters at ${company}`, q(`${company} recruiter ${region}`.trim())]);
  return links;
}

// LinkedIn's experience filter: 1 internship, 2 entry level, 3 associate, 4 mid-senior.
const EXPERIENCE = { intern: "1", fresher: "2", "1-3": "2,3", "3-6": "3,4", "6+": "4" };

/** Job search links the user opens and applies from. Nothing is read or submitted for them. */
export function jobSearchLinks(profile, days = 1, companies = []) {
  const role = profile.role_label || "software engineer";
  const places = profile.locations?.length ? profile.locations.slice(0, 3) : [""];
  const url = (keywords, place, easyApply) => {
    const q = new URLSearchParams({ keywords, f_TPR: `r${days * 86400}`, sortBy: "DD" });
    if (place === "remote") q.set("f_WT", "2");
    else if (place) q.set("location", place);
    if (EXPERIENCE[profile.level]) q.set("f_E", EXPERIENCE[profile.level]);
    if (easyApply) q.set("f_AL", "true");
    return `https://www.linkedin.com/jobs/search/?${q}`;
  };
  const links = places.flatMap((p) => [
    [`Easy Apply: ${role}${p ? ` in ${p}` : ""}`, url(role, p, true)],
    [`All jobs: ${role}${p ? ` in ${p}` : ""}`, url(role, p, false)],
  ]);
  for (const company of companies) links.push([`Easy Apply at ${company}`, url(`${company} ${role}`, places[0], true)]);
  return links;
}

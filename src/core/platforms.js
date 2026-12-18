// Where to search. Company careers sites are read directly; job boards only get search links.
import { jobSearchLinks } from "./linkedin.js";
import { countryHint } from "./match.js";
import { slugify } from "./text.js";

export const PLATFORMS = ["careers", "linkedin", "naukri", "indeed", "internshala"];
const YEARS = { intern: 0, fresher: 0, "1-3": 1, "3-6": 3, "6+": 6 };

export function parsePlatforms(value) {
  const list = (Array.isArray(value) ? value : String(value).split(",")).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const bad = list.filter((p) => p !== "all" && !PLATFORMS.includes(p));
  if (bad.length || !list.length) throw new Error(`Choose platforms from: ${PLATFORMS.join(", ")}, all`);
  return list.includes("all") ? [...PLATFORMS] : [...new Set(list)];
}

/** Search links for the chosen job boards. Nothing is read from them. */
export function boardLinks(profile, days, platforms, companies = []) {
  const role = profile.role_label || "software engineer";
  const place = profile.locations?.[0] || "";
  const where = place ? ` in ${place}` : "";
  const links = platforms.includes("linkedin") ? jobSearchLinks(profile, days, companies) : [];
  if (platforms.includes("naukri")) {
    const q = new URLSearchParams({ k: role, jobAge: String([1, 3, 7, 15, 30].find((d) => d >= days) || 30) });
    if (place) q.set("l", place);
    if (profile.level in YEARS) q.set("experience", String(YEARS[profile.level]));
    links.push([`Naukri: ${role}${where}`, `https://www.naukri.com/${slugify(role)}-jobs${place ? `-in-${slugify(place)}` : ""}?${q}`]);
  }
  if (platforms.includes("indeed")) {
    const q = new URLSearchParams({ q: role, fromage: String(days) });
    if (place) q.set("l", place);
    links.push([`Indeed: ${role}${where}`, `https://${countryHint(profile) === "IND" ? "in" : "www"}.indeed.com/jobs?${q}`]);
  }
  if (platforms.includes("internshala")) {
    const kind = profile.level === "intern" ? "internships" : "jobs";
    links.push([`Internshala (any date): ${role}`, `https://internshala.com/${kind}/keywords-${encodeURIComponent(role)}/`]);
  }
  return links;
}

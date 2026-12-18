import { norm, words, hasPhrase, hasWords } from "./text.js";

export const ROLE_PRESETS = [
  { menu: "Software engineering", label: "software engineer", roles: ["software engineer", "software developer", "software development engineer", "software dev engineer", "sde", "swe", "developer", "programmer", "member of technical staff", "mts", "backend engineer", "back end engineer", "frontend engineer", "front end engineer", "full stack", "fullstack", "mobile engineer", "android engineer", "ios engineer", "web engineer", "application engineer", "applications engineer", "platform engineer"] },
  { menu: "Data science / Analytics", label: "data scientist", roles: ["data scientist", "data analyst", "data engineer", "applied scientist", "research scientist", "analytics engineer", "business intelligence", "bi engineer"] },
  { menu: "DevOps / Cloud / SRE / Security", label: "devops engineer", roles: ["devops", "site reliability", "sre", "cloud engineer", "infrastructure engineer", "platform engineer", "systems engineer", "network engineer", "security engineer", "devsecops", "cloud architect"] },
  { menu: "QA / Testing", label: "qa engineer", roles: ["qa", "quality assurance", "quality engineer", "test engineer", "sdet", "automation engineer", "tester", "test automation"] },
  { menu: "Product / Business / Analyst", label: "product manager", roles: ["product manager", "associate product manager", "apm", "business analyst", "product analyst", "program manager", "technical program manager"] },
  { menu: "Hardware / VLSI / Embedded", label: "hardware engineer", roles: ["vlsi", "asic", "design engineer", "verification engineer", "physical design", "rtl", "embedded", "firmware", "hardware engineer", "silicon", "analog", "dft", "fpga"] },
  { menu: "AI / ML engineering", label: "AI engineer", roles: ["ai engineer", "machine learning", "ml engineer", "deep learning", "nlp", "computer vision", "genai", "generative ai", "llm", "ai ml", "ml ops", "mlops", "agentic"] },
];

const SENIOR = ["senior", "sr", "staff", "principal", "lead", "manager", "director", "head", "architect", "vp", "vice president", "chief", "distinguished", "fellow"];
const ENTRY = ["intern", "internship", "new grad", "graduate", "fresher", "trainee", "apprentice", "entry level", "junior", "jr"];

export const LEVELS = {
  intern: { label: "Internship", need: ["intern", "internship", "trainee", "apprentice", "co op"], skip: [], maxYears: null },
  fresher: { label: "Fresher (0-1 year)", skip: [...SENIOR, "ii", "iii", "iv", "2", "3", "4", "sde2", "sde3", "swe2", "swe3", "intern", "internship", "experienced"], maxYears: 1 },
  "1-3": { label: "1-3 years", skip: [...SENIOR, "iii", "iv", "3", "4", "sde3", "swe3", "intern", "internship"], maxYears: 3 },
  "3-6": { label: "3-6 years", skip: ["principal", "staff", "director", "vp", "vice president", "chief", "head", "distinguished", "fellow", ...ENTRY], maxYears: 6 },
  "6+": { label: "6+ years", skip: [...ENTRY, "associate"], maxYears: null },
  any: { label: "Any experience", skip: [], maxYears: null },
};
const levelOf = (profile) => LEVELS[profile.level] || LEVELS.any;

const INDIA_PLACES = ["india", "ind", "bangalore", "bengaluru", "hyderabad", "pune", "mumbai", "chennai", "gurgaon", "gurugram", "noida", "delhi", "new delhi", "ncr", "kolkata", "ahmedabad", "kochi", "cochin", "trivandrum", "thiruvananthapuram", "jaipur", "chandigarh", "coimbatore", "indore", "mysore", "mysuru", "mangalore", "nagpur", "vadodara", "bhubaneswar", "lucknow", "visakhapatnam", "vizag", "goa", "karnataka", "telangana", "maharashtra", "tamil nadu", "haryana", "uttar pradesh", "kerala", "gujarat", "west bengal", "hyd", "blr"];
const NCR = ["delhi", "new delhi", "ncr", "gurgaon", "gurugram", "noida"];
const PLACE_ALIASES = {
  india: INDIA_PLACES,
  bangalore: ["bangalore", "bengaluru", "blr"], bengaluru: ["bangalore", "bengaluru", "blr"],
  gurgaon: ["gurgaon", "gurugram"], gurugram: ["gurgaon", "gurugram"],
  mumbai: ["mumbai", "bombay"], bombay: ["mumbai", "bombay"], chennai: ["chennai", "madras"],
  delhi: NCR, ncr: NCR, hyderabad: ["hyderabad", "hyd"],
  kochi: ["kochi", "cochin"], trivandrum: ["trivandrum", "thiruvananthapuram"],
  remote: ["remote", "work from home", "wfh", "anywhere"],
};

const expandPlace = (p) => {
  const key = words(p).join(" ");
  return PLACE_ALIASES[key] || [key];
};
export const isMultiLocation = (loc) => /^\s*\d+\s+locations?\s*$/i.test(loc || "");
export const strictPlaceMatch = (loc, wanted) => Boolean(loc) && wanted.some((w) => expandPlace(w).some((v) => norm(loc).includes(norm(v))));
export const locationOk = (loc, wanted = []) => !wanted.length || !loc || isMultiLocation(loc) || strictPlaceMatch(loc, wanted);

export function countryHint(profile) {
  const locs = (profile.locations || []).filter((l) => words(l).join(" ") !== "remote");
  const india = norm(INDIA_PLACES.join(" "));
  return locs.length && locs.every((l) => expandPlace(l).some((v) => india.includes(norm(v)))) ? "IND" : null;
}

export function titleOk(title, profile) {
  const roles = profile.roles || [];
  const matched = roles.filter((r) => hasWords(title, r));
  if (roles.length && !matched.length) return false;
  const level = levelOf(profile);
  if (level.need && !level.need.some((n) => hasPhrase(title, n))) return false;
  // A word that is part of the role isn't a reason to skip it: "manager" in "Product Manager".
  const roleWords = new Set(matched.flatMap(words));
  return !level.skip.some((x) => !words(x).every((w) => roleWords.has(w)) && hasPhrase(title, x));
}

export const needsYears = (profile) => levelOf(profile).maxYears !== null;
export function yearsOk(job, profile) {
  const max = levelOf(profile).maxYears;
  return max === null || job.minYears == null || job.minYears <= max;
}

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15 };

/** Smallest 'N years of experience' a description asks for, or null. */
export function minYears(text) {
  if (!text) return null;
  const t = text.replace(new RegExp(`\\b(${Object.keys(NUM_WORDS).join("|")})\\b`, "gi"), (m) => NUM_WORDS[m.toLowerCase()]);
  const found = [];
  for (const m of t.matchAll(/(?<![\d.$])(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|—|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b/gi)) {
    const around = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 80).toLowerCase();
    if (Number(m[1]) <= 20 && /experience|\bexp\b|working|industry|professional/.test(around)) found.push(Number(m[1]));
  }
  return found.length ? Math.min(...found) : null;
}

export function parseLevel(s) {
  const v = String(s ?? "").trim().toLowerCase();
  const aliases = { internship: "intern", fresh: "fresher", 0: "fresher", "0-1": "fresher", "new grad": "fresher", senior: "6+" };
  if (Object.hasOwn(LEVELS, v)) return v;
  if (Object.hasOwn(aliases, v)) return aliases[v];
  return /^[1-6]$/.test(v) ? Object.keys(LEVELS)[Number(v) - 1] : null;
}

export function parseLocations(s) {
  const locs = String(s ?? "").split(",").map((l) => l.trim()).filter(Boolean);
  return locs.some((l) => ["any", "anywhere", "all", "worldwide"].includes(l.toLowerCase())) ? [] : locs;
}

export function parseRoles(answer) {
  const picks = String(answer ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (picks.length && picks.every((x) => ROLE_PRESETS[Number(x) - 1])) {
    return { roles: [...new Set(picks.flatMap((x) => ROLE_PRESETS[x - 1].roles))], role_label: ROLE_PRESETS[picks[0] - 1].label };
  }
  return picks.length ? { roles: picks, role_label: picks[0] } : { roles: ROLE_PRESETS[0].roles, role_label: ROLE_PRESETS[0].label };
}

export function defaultProfile(p = {}) {
  return {
    ...p,
    roles: p.roles || ROLE_PRESETS[0].roles,
    role_label: p.role_label || ROLE_PRESETS[0].label,
    level: p.level || "fresher",
    locations: p.locations || ["india"],
    college: p.college || "",
  };
}

export function describeProfile(profile, days) {
  const period = days === 1 ? "the last 24 hours" : `the last ${days} days`;
  return `${profile.role_label || "jobs"} roles, ${levelOf(profile).label.toLowerCase()}, in ${(profile.locations || []).join(", ") || "anywhere"}, posted in ${period}.`;
}

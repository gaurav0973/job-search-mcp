// Pulls the facts a LaTeX resume states, so the user confirms them instead of retyping.
// Anything not found is left empty, never guessed.
import { plainText, resumeSkills } from "./latex.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?\\s+(\\d{4})";
const RANGE = new RegExp(`${MONTH}\\s*(?:-{1,3}|–|—|to)\\s*(?:${MONTH}|(Present|Current|Now))`, "i");
const SCHOOL = "(?:University|Institute|College|IIT|NIT|BITS)";

const section = (tex, name) =>
  tex.split(/(?=^[ \t]*\\section\{)/m).find((c) => new RegExp(`^[ \\t]*\\\\section\\{[^}]*${name}`, "i").test(c)) || "";

/** The lines above the first section, with visual separators turned into '|'. */
function header(tex) {
  const top = tex.slice(Math.max(0, tex.indexOf("\\begin{document}"))).split(/\\section\{/)[0];
  return plainText(top.replace(/\$?\\(cdot|vert|bullet|textbar)\b\$?/g, "|").replace(/\\(v|h)space\*?\{[^}]*\}/g, " "))
    .split("\n").map((l) => l.trim()).filter(Boolean);
}

/** Months in each dated role, counting both ends. */
function roles(tex, now) {
  return plainText(section(tex, "Experience")).split("\n").flatMap((line) => {
    const m = line.match(RANGE);
    if (!m) return [];
    const at = (month, year) => Number(year) * 12 + MONTHS.indexOf(month.toLowerCase());
    const end = m[5] ? now.getFullYear() * 12 + now.getMonth() : at(m[3], m[4]);
    return [{ intern: /\bintern(ship)?\b|trainee/i.test(line), months: Math.max(0, end - at(m[1], m[2]) + 1) }];
  });
}

export function resumeFacts(source, now = new Date()) {
  const tex = String(source).replace(/\r\n/g, "\n").replace(/(?<!\\)%.*$/gm, "");
  const lines = header(tex);
  const top = lines.join(" | ");
  const education = section(tex, "Education");
  const studied = plainText(education);
  const all = roles(tex, now);
  const fullTime = all.filter((r) => !r.intern).reduce((n, r) => n + r.months, 0);
  const found = {
    name: lines[0],
    headline: lines.slice(1).find((l) => !/@|\d{5}/.test(l)),
    email: top.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0],
    phone: top.match(/\+?\d[\d\s-]{8,}\d/)?.[0],
    links: [...new Set([...tex.split(/\\section\{/)[0].matchAll(/\\href\{(https?:[^{}]+)\}/g)].map((m) => m[1]))],
    college: (education.match(new RegExp(`\\{([^{}]*\\b${SCHOOL}\\b[^{}]*)\\}`))?.[1] ||
      studied.match(new RegExp(`(?:^|,)[ \\t]*([^,(\\n]*\\b${SCHOOL}\\b[^,(\\n]*)`, "m"))?.[1])?.trim(),
    degree: studied.match(/\b(B\.?\s?Tech|M\.?\s?Tech|B\.E\.|M\.E\.|BSc|B\.Sc|MSc|M\.Sc|BCA|MCA|MBA|Bachelor|Master)[^;,(\n]*/)?.[0].trim(),
    graduationYear: Math.max(0, ...(studied.match(/\b(19|20)\d{2}\b/g) || []).map(Number)) || undefined,
    internshipMonths: all.filter((r) => r.intern).reduce((n, r) => n + r.months, 0),
    fullTimeMonths: fullTime,
    // Only a suggestion: internships alone don't count as experience.
    experience: all.length || studied ? (fullTime < 12 ? "fresher" : fullTime < 36 ? "1-3" : fullTime < 72 ? "3-6" : "6+") : undefined,
    skills: resumeSkills(tex),
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
}

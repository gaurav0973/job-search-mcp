// Reads and tailors a LaTeX (Overleaf) resume. Tailoring only moves blocks around:
// project entries, \resumeItem bullets and skills. No text is added or removed.
import { mentions } from "./score.js";

const lf = (tex) => String(tex).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

/** The words a reader (or an applicant tracking system) sees. */
export function plainText(tex) {
  const source = lf(tex).replace(/(?<!\\)%.*$/gm, "");
  const start = source.indexOf("\\begin{document}");
  return (start < 0 ? source : source.slice(start))
    .replace(/\\href\{[^{}]*\}/g, " ")
    .replace(/\\(begin|end)\{[^}]*\}(\[[^\]]*\])?/g, " ")
    .replace(/\\\\/g, "\n")
    .replace(/\\([&%$#_])/g, "$1")
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, " ")
    .replace(/[{}$~]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Splits on commas that aren't inside brackets: 'AWS (EC2, S3), Docker'. */
const splitItems = (s) => s.split(/,(?![^()]*\))/).map((x) => x.trim()).filter(Boolean);
const SKILL_LINE = /^([ \t]*)(\\textbf\{[^{}]*\}\{:[ \t]*)(.*)\}([ \t]*(?:\\\\)?[ \t]*)$/gm;
const sectionsOf = (tex) => lf(tex).split(/(?=^[ \t]*\\section\{)/m);
const titleOf = (chunk) => chunk.match(/^[ \t]*\\section\{([^}]*)\}/)?.[1] || "";

export function resumeSkills(tex) {
  return sectionsOf(tex).filter((c) => /skill/i.test(titleOf(c)))
    .flatMap((c) => [...c.matchAll(SKILL_LINE)].flatMap((m) => splitItems(m[3])))
    .map((item) => plainText(item).replace(/\(.*?\)/g, "").trim());
}

/** Puts the pieces back in a new order, leaving the text between them where it was. */
function rearrange(source, spans, order) {
  let out = "";
  let at = 0;
  spans.forEach(([start, end], i) => {
    out += source.slice(at, start) + order[i];
    at = end;
  });
  return out + source.slice(at);
}

function bulletSpans(list) {
  const spans = [];
  for (const m of list.matchAll(/^[ \t]*(\\resumeItem\{)/gm)) {
    const start = m.index + m[0].length - m[1].length;
    let depth = 0;
    for (let i = start + m[1].length - 1; i < list.length; i++) {
      if (list[i] === "\\") i++;
      else if (list[i] === "{") depth++;
      else if (list[i] === "}" && --depth === 0) {
        spans.push([start, i + 1]);
        break;
      }
    }
  }
  return spans;
}

/** matched: the skills the job asks for. Returns the reordered LaTeX and what moved up. */
export function tailorLatex(tex, matched) {
  const score = (piece) => {
    const text = plainText(piece);
    return matched.filter((k) => mentions(text, k)).length;
  };
  const byScore = (list) => [...list].sort((a, b) => score(b) - score(a));
  const moved = [];
  const reorder = (source, spans, label) => {
    const pieces = spans.map(([s, e]) => source.slice(s, e));
    const sorted = byScore(pieces);
    if (sorted.some((p, i) => p !== pieces[i])) moved.push(label);
    return rearrange(source, spans, sorted);
  };

  const sections = sectionsOf(tex).map((chunk) => {
    const title = titleOf(chunk);
    if (!title) return chunk;
    if (/skill/i.test(title)) {
      let out = chunk.replace(SKILL_LINE, (_, indent, label, items, tail) => `${indent}${label}${byScore(splitItems(items)).join(", ")}}${tail}`);
      const spans = [...out.matchAll(SKILL_LINE)].map((m) => [m.index + m[1].length, m.index + m[0].length - m[4].length]);
      out = reorder(out, spans, "skill rows");
      if (out !== chunk) moved.push("skills");
      return out;
    }
    let out = chunk.replace(/\\resumeItemListStart[\s\S]*?\\resumeItemListEnd/g, (list) => reorder(list, bulletSpans(list), `${title.replace(/\\/g, "")} bullets`));
    if (/project/i.test(title)) {
      const starts = [...out.matchAll(/^[ \t]*(\\resumeProjectHeading)/gm)].map((m) => m.index + m[0].length - m[1].length);
      const close = out.lastIndexOf("\\resumeSubHeadingListEnd");
      const spans = starts.map((s, i) => [s, s + out.slice(s, starts[i + 1] ?? (close > s ? close : out.length)).trimEnd().length]);
      out = reorder(out, spans, "project order");
    }
    return out;
  });
  return { tex: sections.join(""), moved: [...new Set(moved)] };
}

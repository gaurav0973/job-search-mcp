export const norm = (s) => ` ${String(s ?? "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim()} `;
export const words = (s) => norm(s).split(" ").filter(Boolean);

/** Whole-word, in-order match: 'sde' doesn't match 'inside'. */
export const hasPhrase = (text, phrase) => norm(phrase).trim() !== "" && norm(text).includes(norm(phrase));

/** Every word of phrase is in text, any order; 'engineer' also matches 'engineering'. */
export function hasWords(text, phrase) {
  const have = new Set(words(text));
  const want = words(phrase);
  return want.length > 0 && want.every((w) => ["", "s", "es", "ing"].some((end) => have.has(w + end)));
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "'", lsquo: "'", bull: "•" };

export const unescapeHtml = (s) => String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
  const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return code <= 0x10ffff ? String.fromCodePoint(code) : m;
});

export const htmlToText = (s) => unescapeHtml(
  String(s ?? "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>|<\/h\d>/gi, "\n")
    .replace(/<[^>]+>/g, " "),
).replace(/[ \t\r\f\v]+/g, " ").trim();

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const slugify = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const SUFFIXES = /\b(inc|incorporated|ltd|limited|llc|llp|pvt|private|corp|corporation|co|company|plc|the|india)\b/g;
const bare = (s) => String(s ?? "").toLowerCase().replaceAll("&", "and");

export const normName = (s) => bare(s).replace(SUFFIXES, " ").replace(/[^a-z0-9]/g, "") || bare(s).replace(/[^a-z0-9]/g, "");

export function slugVariants(name) {
  const parts = bare(name).replace(SUFFIXES, " ").match(/[a-z0-9]+/g) || bare(name).match(/[a-z0-9]+/g) || [];
  return [...new Set([parts.join(""), parts.join("-")])].filter(Boolean);
}

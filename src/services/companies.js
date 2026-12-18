import { loadConfig, saveConfig } from "../core/store.js";
import { loadDirectory, suggestions, fromEntry, guessBoards, companyUrls } from "../core/directory.js";
import { normName } from "../core/text.js";
import { detectSource } from "../sources/index.js";

/** Looks a company up without changing anything. */
export async function findCompany(name) {
  const directory = loadDirectory();
  const entry = directory.get(normName(name));
  if (entry) return { name: entry.name, builtIn: true, readable: companyUrls(entry).length > 0, careers: entry.careers || "" };
  return { name, builtIn: false, didYouMean: suggestions(name, directory), possibleBoards: await guessBoards(name) };
}

export function addCompany(name, url) {
  const cfg = loadConfig();
  let company;
  let note;
  if (url) {
    try {
      detectSource(url);
      company = { name, url: url.trim() };
    } catch (err) {
      company = { name, url: null, careers: url.trim() };
      note = `${err.message} Saved with LinkedIn links only.`;
    }
  } else {
    const entry = loadDirectory().get(normName(name));
    if (!entry) return { added: false, name, note: "Not in the built-in list. Look it up first, or give a job link from its careers site." };
    company = fromEntry(entry);
  }
  cfg.companies = [...cfg.companies.filter((c) => normName(c.name) !== normName(company.name)), company];
  saveConfig(cfg);
  return { added: true, name: company.name, note: note || (companyUrls(company).length ? "Jobs can be read." : "LinkedIn links only.") };
}

export function removeCompanies(names) {
  const cfg = loadConfig();
  const gone = new Set(names.map(normName));
  const removed = cfg.companies.filter((c) => gone.has(normName(c.name))).map((c) => c.name);
  cfg.companies = cfg.companies.filter((c) => !gone.has(normName(c.name)));
  saveConfig(cfg);
  return removed;
}

export function selectCompanies(cfg, names) {
  if (!names?.length) {
    if (!cfg.companies.length) throw new Error("No companies are being watched yet. Add some first.");
    return { companies: cfg.companies, unknown: [] };
  }
  const directory = loadDirectory();
  const companies = [];
  const unknown = [];
  for (const name of names) {
    const watched = cfg.companies.find((c) => normName(c.name) === normName(name));
    const entry = directory.get(normName(name));
    if (watched || entry) companies.push(watched || fromEntry(entry));
    else unknown.push(name);
  }
  return { companies, unknown };
}

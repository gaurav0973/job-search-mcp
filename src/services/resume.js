import { savedJob } from "./jobs.js";
import fs from "node:fs";
import path from "node:path";
import { loadJson, saveJson, writeText } from "../core/store.js";
import { APPLICATIONS_HTML, APPLICATIONS_DIR, REVIEW_HTML, JOBS_PATH, RESUME_PATH } from "../core/paths.js";
import { fullDescription } from "../core/jobs.js";
import { slugify, escapeHtml as e } from "../core/text.js";
import { page, link, jobUrl } from "../core/report.js";
import { ageLabel } from "../sources/job.js";
import { plainText, resumeSkills, tailorLatex } from "../resume/latex.js";
import { resumeFacts } from "../resume/extract.js";
import { atsScore, TARGET } from "../resume/score.js";
import { remember, searchJobs } from "./jobs.js";

export function readResume(file = RESUME_PATH) {
  let tex;
  try {
    tex = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`No resume found at ${file}. Save your LaTeX resume there (see examples/resume.example.tex).`);
  }
  checkResume(tex);
  return tex;
}

function checkResume(tex) {
  if (!tex.includes("\\begin{document}") || !resumeSkills(tex).length) {
    throw new Error("The resume must be LaTeX with a skills section written as \\textbf{Group}{: a, b}. See examples/resume.example.tex.");
  }
}

export function saveResume(tex, { overwrite = false } = {}) {
  checkResume(tex);
  if (fs.existsSync(RESUME_PATH)) {
    if (!overwrite) throw new Error("A resume is already saved. Ask the user before replacing it, then set overwrite.");
    fs.copyFileSync(RESUME_PATH, `${RESUME_PATH}.bak`);
  }
  writeText(RESUME_PATH, tex);
  return { saved: RESUME_PATH, found: resumeFacts(tex) };
}

const scorer = (tex) => {
  const text = plainText(tex);
  const skills = resumeSkills(tex);
  return (description) => atsScore(tex, text, skills, description);
};

const scoreLine = (s) => s.score === null
  ? '<p class="err">Too few skills named in the description to score it.</p>'
  : `<p class="${s.passes ? "have" : "gap"}"><b>ATS estimate: ${s.score}%</b> (keywords ${s.keywords}%, layout ${s.format}%). ${s.passes ? `Meets your ${TARGET}% bar.` : `Below your ${TARGET}% bar.`}</p>`;

function cardTop(job) {
  const when = job.ageHours === undefined ? "" : ` &middot; ${e(ageLabel(job))}`;
  return `<section><h2>${e(job.title)} <small>${e(job.company)}</small></h2><div class="meta">${e(job.location || "Location not shown")}${when}</div>${jobUrl(job.url)}`;
}

function scoreDetails(result, text, partial) {
  return `${scoreLine(result)}<p class="have"><b>You have:</b> ${e(result.matched.join(", ") || "no listed skill found")}</p><p class="gap"><b>Not on your resume (never added):</b> ${e(result.missing.join(", ") || "none found")}</p>` +
    (partial ? '<p class="err">This may be only part of the description, so the score is less reliable.</p>' : "") +
    (result.formatProblems.length ? `<p class="err">Fix in your resume: ${e(result.formatProblems.join(", "))}</p>` : "") +
    `<details><summary>Job description</summary><div class="jd">${e(text)}</div></details>`;
}

// The page can't run commands, so ticking jobs builds the approval message to copy.
const APPROVE_SCRIPT = `<section><h2>Approve</h2><p class="meta">Tick the jobs you want to apply to, then paste this line to your assistant. In a terminal, run node bin/job-alert.js followed by it.</p><p class="url" id="cmd">No jobs ticked yet.</p></section><script>addEventListener('change',function(){var k=[].map.call(document.querySelectorAll('.pick:checked'),function(c){return c.value});document.getElementById('cmd').textContent=k.length?'approve '+k.join(' '):'No jobs ticked yet.'})</script>`;

/** First pass: scores each job. No resume is tailored here. */
async function reviewPage(doc, jobs) {
  const score = scorer(doc);
  const saved = loadJson(JOBS_PATH, {});
  const reviewed = [];
  for (const job of jobs) {
    const { text, partial } = await fullDescription(job);
    const result = text ? score(text) : null;
    if (text && saved[job.key]) Object.assign(saved[job.key], { description: text, partial });
    reviewed.push({ job, text, partial, result });
  }
  saveJson(JOBS_PATH, saved);
  reviewed.sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1));
  const cards = reviewed.map(({ job, text, partial, result }) => `${cardTop(job)}${link(job.url, "View job")}${
    result ? `<p><label><input type="checkbox" class="pick" value="${e(job.key)}"> I want to apply (key ${e(job.key)})</label></p>${scoreDetails(result, text, partial)}`
      : '<p class="err">Couldn\'t get the job description. Open the job page instead.</p>'}</section>`);
  writeText(REVIEW_HTML, page("Review jobs", 'Nothing is tailored yet. <span class="highlight">You choose first</span>.', cards.length ? APPROVE_SCRIPT + cards.join("") : "<p>No matching jobs in this period.</p>"));
  return reviewed.map(({ job, partial, result }) => ({ key: job.key, company: job.company, title: job.title, url: job.url, partial, ...result }));
}

export async function reviewJobs({ days, limit = 10, resumeFile, companies } = {}) {
  const doc = readResume(resumeFile);
  const { blocks, unknown } = await searchJobs({ days, companies, platforms: ["careers"] });
  const all = blocks.flatMap((b) => b.jobs.map((j) => ({ ...j, company: b.name })))
    .sort((a, b) => (a.ageHours ?? 1e9) - (b.ageHours ?? 1e9));
  const errors = blocks.filter((b) => b.error).map((b) => `${b.name}: ${b.error}`);
  return { total: all.length, errors, unknown, jobs: await reviewPage(doc, all.slice(0, limit)), page: REVIEW_HTML };
}

/** Scores a description the user pasted, e.g. from LinkedIn, and saves it so it can be approved. */
export async function reviewDescription({ company, title, description, url = "", resumeFile }) {
  if (!description?.trim()) throw new Error("The job description is empty.");
  const doc = readResume(resumeFile);
  const job = { company, title, url, location: "", description: description.trim(), id: `${title}|${description}` };
  remember([{ name: company, jobs: [job] }]);
  const [result] = await reviewPage(doc, [{ ...job, company }]);
  return { ...result, page: REVIEW_HTML };
}

/** Second pass, only for jobs the user approved: tailored LaTeX for each. */
export async function prepareApplications({ jobKeys, resumeFile } = {}) {
  if (!jobKeys?.length) throw new Error("Approve at least one job first: review the jobs, then pass their keys.");
  const doc = readResume(resumeFile);
  const score = scorer(doc);
  const prepared = [];
  const cards = [];
  for (const key of jobKeys) {
    const job = { ...savedJob(key), key };
    const { text, partial } = await fullDescription(job);
    const item = { key, company: job.company, title: job.title, url: job.url, partial };
    let card = `${cardTop(job)}${link(job.url, "Apply", "b apply")}`;
    if (text) {
      const result = score(text);
      const { tex, moved } = tailorLatex(doc, result.matched);
      const name = `${slugify(job.company)}-${slugify(job.title).slice(0, 60)}-${key}`;
      const file = path.join(APPLICATIONS_DIR, `${name}.tex`);
      writeText(file, tex);
      Object.assign(item, result, { moved, resume: file });
      // Sent to Overleaf only if the user presses the button.
      card += `${link(`applications/${name}.tex`, "Tailored .tex")}<form action="https://www.overleaf.com/docs" method="post" target="_blank" style="display:inline"><input type="hidden" name="snip_name" value="${e(name)}"><textarea name="snip" hidden>${e(tex)}</textarea><button class="b" type="submit">Open in Overleaf</button></form><p class="meta">Moved up: ${e(moved.join(", ") || "nothing, your order already fits")}</p>${scoreDetails(result, text, partial)}`;
    } else {
      card += '<p class="err">Couldn\'t get the job description, so no resume was made.</p>';
    }
    cards.push(`${card}</section>`);
    prepared.push(item);
  }
  writeText(APPLICATIONS_HTML, page("Ready to apply", 'Compile in Overleaf and <span class="highlight">check the facts</span> before you send it.', cards.join("")));
  return { prepared, page: APPLICATIONS_HTML };
}

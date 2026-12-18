import { z } from "zod";
import * as app from "../service.js";
import { ageLabel } from "../sources/job.js";

const text = (value) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const days = z.number().int().min(1).max(30).optional().describe("How many days back to look; defaults to the saved choice");
const platforms = z.array(z.enum(["careers", "linkedin", "naukri", "indeed", "internshala", "all"])).min(1).optional().describe("Where to search. careers = company sites (jobs are read); the rest give search links only");
const experience = z.enum(["intern", "fresher", "1-3", "3-6", "6+", "any"]).optional();
const summarize = (blocks) => blocks.map((b) => ({
  company: b.name,
  ...(b.error ? { error: b.error } : {}),
  ...(b.unsupported ? { note: "careers site can't be read", careers: b.careers } : {}),
  jobs: b.jobs.map((j) => ({ key: j.key, title: j.title, location: j.location, posted: ageLabel(j), minYears: j.minYears ?? null, url: j.url })),
  referralSearches: Object.fromEntries(b.people),
}));

export function registerTools(server) {
  const tool = (name, description, shape, handler, annotations = {}) =>
    server.registerTool(name, { description, inputSchema: z.object(shape), annotations }, async (args) => {
      try {
        return text(await handler(args));
      } catch (e) {
        return { ...text(e.message), isError: true };
      }
    });
  const read = { readOnlyHint: true };

  tool("get_status", "Saved profile, preferences, resume, and what is still missing. Call this first and ask the user for anything missing.", {}, () => app.status(), read);

  tool("set_profile", "Save what the user told you. Only the given fields change. Never fill in a value they did not give.", {
    role: z.string().optional().describe("Preset numbers (1 software, 2 data science, 3 DevOps, 4 QA, 5 product, 6 hardware, 7 AI/ML engineering) or keywords, comma separated"),
    experience,
    locations: z.string().optional().describe("Cities, comma separated; 'india' or 'anywhere'"),
    college: z.string().optional().describe("Used for alumni searches"),
    platforms,
    days,
    check_every: z.enum(["30min", "hourly", "daily", "off"]).optional().describe("How often to check company sites. Only records the choice; set_background_checks turns it on"),
    details: z.object(Object.fromEntries(["graduation", "available_from", "current_salary", "expected_salary", "work_authorization", "relocation", "notes"].map((k) => [k, z.string().optional()]))).strict().optional().describe("Answers application forms ask for; all optional"),
  }, ({ check_every, ...a }) => app.setProfile({ ...a, checkEvery: check_every }));

  tool("find_company", "Look up where a company lists jobs, without saving. Show possible boards to the user to confirm.", { name: z.string().min(1) }, (a) => app.findCompany(a.name), read);

  tool("add_company", "Watch a company. Give url for one that isn't built in.", { name: z.string().min(1), url: z.string().optional().describe("A job or careers link from the company's site") }, (a) => app.addCompany(a.name, a.url));

  tool("remove_companies", "Stop watching companies.", { names: z.array(z.string()).min(1) }, (a) => ({ removed: app.removeCompanies(a.names) }));

  tool("search_jobs", "Find recently posted jobs that fit the profile. Returns job keys used by get_job and prepare_applications.", {
    companies: z.array(z.string()).optional().describe("Defaults to the watched companies"),
    days,
    platforms,
    role: z.string().optional(),
    experience,
    locations: z.string().optional(),
  }, async (a) => {
    const r = await app.searchJobs(a);
    return { summary: r.summary, resultsPage: r.page, jobBoardSearches: Object.fromEntries(r.links), notBuiltIn: r.unknown, companies: summarize(r.blocks) };
  });

  tool("get_job", "The description of one job from a search.", { key: z.string() }, (a) => app.getJob(a.key), read);

  tool("get_resume", "The user's saved LaTeX resume.", {}, () => app.readResume(), read);

  tool("save_resume", "Save the user's LaTeX (Overleaf) resume exactly as they gave it. Returns the facts found in it (contact, college, experience, skills): confirm them with the user before saving any with set_profile. See examples/resume.example.tex for the commands it needs.", {
    latex: z.string().min(1),
    overwrite: z.boolean().default(false).describe("Replace an existing resume; the old one is kept as .bak"),
  }, (a) => app.saveResume(a.latex, a), { destructiveHint: true });

  tool("review_jobs", "First pass: score recent jobs against the resume (ATS estimate, matched and missing skills). Tailors nothing. Then ask the user which jobs to apply to.", {
    days,
    limit: z.number().int().min(1).max(25).default(10),
    open: z.boolean().default(true).describe("Open the review page in the user's browser"),
  }, async ({ open, ...a }) => {
    const r = await app.reviewJobs(a);
    if (open) app.openFile(r.page);
    return r;
  });

  tool("review_description", "Score a job description the user pasted, e.g. from LinkedIn. Returns a key; tailors nothing.", {
    company: z.string().min(1),
    title: z.string().min(1),
    description: z.string().min(1),
    url: z.string().optional().describe("Link to the job"),
  }, (a) => app.reviewDescription(a));

  tool("prepare_applications", "Second pass, only after the user approves specific jobs: tailored LaTeX resumes (reorder only) with apply links.", {
    job_keys: z.array(z.string()).min(1).describe("Keys of the jobs the user approved"),
    open: z.boolean().default(true).describe("Open the page in the user's browser"),
  }, async (a) => {
    const r = await app.prepareApplications({ jobKeys: a.job_keys });
    if (a.open) app.openFile(r.page);
    return r;
  });

  tool("job_board_links", "Search links for LinkedIn (including Easy Apply), Naukri, Indeed and Internshala, built from the profile. The user opens them and applies; nothing is read from these sites.", { days, platforms }, (a) => app.jobBoardLinks(a), read);

  tool("check_new_jobs", "Jobs that appeared since the last check; also sends the user's alerts.", {}, async () => summarize(await app.checkNewJobs()));

  tool("set_background_checks", "Turn background checks on (at the saved frequency) or off. Changes the computer's scheduled tasks: only when the user asks.", { enabled: z.boolean() }, (a) => app.setBackgroundChecks(a.enabled));
}

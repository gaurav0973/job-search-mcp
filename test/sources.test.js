// Every job site reader against made-up responses, so no test touches the network.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import https from "node:https";
import { EventEmitter } from "node:events";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "job-alert-sources-"));
process.env.JOB_ALERT_HOME = home;
after(() => fs.rmSync(home, { recursive: true, force: true }));

const { http, FetchError } = await import("../src/core/http.js");
const { detectSource, SOURCES } = await import("../src/sources/index.js");
const { checkCompany } = await import("../src/core/jobs.js");
const { defaultProfile, parseRoles } = await import("../src/core/match.js");
const { sendAlerts, hiddenLauncher } = await import("../src/core/system.js");

const now = new Date().toISOString();
const today = now.slice(0, 10);

/** Replaces fetch for one test; handler returns [status, body]. */
function stubFetch(t, handler) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const [status, body] = handler(String(url));
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  });
  return calls;
}

const run = async (link, ctx = {}) => {
  const src = detectSource(link);
  return { src, jobs: await SOURCES[src.ats].fetchJobs(src, { days: 7, places: [], cache: { workday_filters: {} }, ...ctx }) };
};

test("greenhouse: list and description", async (t) => {
  stubFetch(t, (url) => url.endsWith("/jobs")
    ? [200, { jobs: [{ id: 1, title: "Software Engineer", location: { name: "Pune" }, absolute_url: "https://x/1", first_published: now }] }]
    : [200, { content: "&lt;p&gt;Build things&lt;/p&gt;" }]);
  const { src, jobs } = await run("https://job-boards.greenhouse.io/acme");
  assert.deepEqual([jobs[0].title, jobs[0].location, jobs[0].url], ["Software Engineer", "Pune", "https://x/1"]);
  assert.equal((await SOURCES.greenhouse.detail(src, jobs[0])).text, "Build things");
});

test("lever and ashby: descriptions come with the list, unlisted jobs are dropped", async (t) => {
  stubFetch(t, (url) => url.includes("lever")
    ? [200, [{ id: "a", text: "SDE", categories: { location: "Delhi" }, hostedUrl: "https://x/a", createdAt: Date.now(), descriptionPlain: "Node" }]]
    : [200, { jobs: [{ id: "b", title: "SDE", location: "Pune", isRemote: true, jobUrl: "https://x/b", publishedAt: now, descriptionPlain: "React" }, { id: "c", title: "Hidden", isListed: false }] }]);
  const lever = (await run("https://jobs.lever.co/acme")).jobs;
  const ashby = (await run("https://jobs.ashbyhq.com/acme")).jobs;
  assert.equal(lever[0].text, "Node");
  assert.deepEqual(ashby.map((j) => [j.id, j.location]), [["b", "Pune, Remote"]]);
});

test("smartrecruiters: pages until a short page", async (t) => {
  const job = (i) => ({ id: i, name: "SDE", location: { city: "Pune" }, releasedDate: now });
  const calls = stubFetch(t, (url) => [200, { content: url.includes("offset=0") ? Array.from({ length: 100 }, (_, i) => job(i)) : [job(100)] }]);
  assert.equal((await run("https://jobs.smartrecruiters.com/Acme")).jobs.length, 101);
  assert.equal(calls.length, 2);
});

test("amazon: parses dates and keeps the longer text", async (t) => {
  stubFetch(t, () => [200, { jobs: [{ id_icims: "7", title: "SDE", location: "IN, Pune", job_path: "/en/jobs/7", posted_date: new Date().toDateString().slice(4), basic_qualifications: "1+ years", description: "Ship" }] }]);
  const [job] = (await run("https://www.amazon.jobs/en")).jobs;
  assert.equal(job.url, "https://www.amazon.jobs/en/jobs/7");
  assert.ok(job.ageHours <= 48);
  assert.equal(job.extra, "Ship");
});

test("oracle: joins every location", async (t) => {
  stubFetch(t, () => [200, { items: [{ requisitionList: [{ Id: 9, Title: "SDE", PostedDate: today, PrimaryLocation: "Pune", secondaryLocations: [{ Name: "Delhi" }] }] }] }]);
  const [job] = (await run("https://acme.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/jobs")).jobs;
  assert.equal(job.location, "Pune | Delhi");
});

test("google: reads the data in the page and says so when the page changes", async (t) => {
  const row = ["42", "Software Engineer"];
  row[9] = [["Pune, India"]];
  row[12] = [Math.floor(Date.now() / 1000)];
  let page = `<script>AF_initDataCallback({key: 'ds:1', hash: '1', data:${JSON.stringify([[row]])}, sideChannel: {}});</script>`;
  stubFetch(t, () => [200, page]);
  const link = "https://www.google.com/about/careers/applications/jobs/results";
  assert.equal((await run(link)).jobs[0].location, "Pune, India");
  page = "<html>redesigned</html>";
  await assert.rejects(run(link), /needs an update/);
});

test("workday: posts through node:https with its own name, and backs off on 429", async (t) => {
  const sent = [];
  let status = 200;
  t.mock.method(https, "request", (url, options, onResponse) => {
    const req = new EventEmitter();
    req.end = () => {
      sent.push({ url, options });
      const res = new EventEmitter();
      Object.assign(res, { statusCode: status, setEncoding() {} });
      onResponse(res);
      res.emit("data", JSON.stringify({ jobPostings: [{ externalPath: "/job/1", title: "SDE", locationsText: "Pune", postedOn: "Posted Today" }] }));
      res.emit("end");
    };
    return req;
  });
  const link = "https://acme.wd1.myworkdayjobs.com/External";
  const [job] = (await run(link)).jobs;
  assert.equal(job.url, "https://acme.wd1.myworkdayjobs.com/External/job/1");
  assert.equal(sent[0].options.headers["User-Agent"], "job-alert/1.0");
  status = 429;
  await assert.rejects(run(link), /slow down/);
  await assert.rejects(run(link), /slow down/);
  assert.equal(sent.length, 2, "no request is sent during the cool-down");
});

test("http: a refusal fails at once, and a web page instead of data is reported", async (t) => {
  const calls = stubFetch(t, (url) => url.includes("gone") ? [404, ""] : [200, "<html>"]);
  await assert.rejects(http("https://example.test/gone"), FetchError);
  assert.equal(calls.length, 1);
  await assert.rejects(http("https://example.test/page"), /instead of job data/);
});

test("checking a company filters jobs and reports an unreachable site", async (t) => {
  let up = true;
  stubFetch(t, () => up ? [200, { jobs: [
    { id: 1, title: "Software Engineer", location: { name: "Pune, India" }, absolute_url: "https://x/1", first_published: now },
    { id: 2, title: "Senior Software Engineer", location: { name: "Pune, India" }, absolute_url: "https://x/2", first_published: now },
    { id: 3, title: "Software Engineer", location: { name: "London" }, absolute_url: "https://x/3", first_published: now },
  ] }] : [404, ""]);
  const profile = defaultProfile({ ...parseRoles("1"), level: "any" });
  const company = { name: "Acme", url: "https://job-boards.greenhouse.io/acme" };
  const state = { seen: {}, details: {}, workday_filters: {} };
  const found = await checkCompany(company, { ...profile, level: "fresher" }, 7, state);
  assert.deepEqual(found.jobs.map((j) => j.id), ["1"]);
  up = false;
  assert.match((await checkCompany(company, profile, 7, state)).error, /HTTP 404/);
});

test("the plugin and the package carry the same version", () => {
  const read = (file) => JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8")).version;
  assert.equal(read(".claude-plugin/plugin.json"), read("package.json"));
});

test("phone alerts go to the configured services", async (t) => {
  const calls = stubFetch(t, () => [200, ""]);
  const jobs = [{ title: "SDE", location: "Pune", url: "https://x/1" }];
  await sendAlerts({ notify: { desktop: false, ntfy_topic: "my topic", telegram_bot_token: "T", telegram_chat_id: "5" } }, "Acme", jobs, []);
  assert.deepEqual(calls.map((c) => c.url), ["https://ntfy.sh/my%20topic", "https://api.telegram.org/botT/sendMessage"]);
});

test("the scheduled Windows script uses the same data folder", () => {
  assert.match(hiddenLauncher("C:\\app\\job-alert.js", "D:\\data"), /Environment\("Process"\)\("JOB_ALERT_HOME"\) = "D:\\data"/);
});


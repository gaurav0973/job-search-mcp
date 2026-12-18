import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { plainText, resumeSkills, tailorLatex } from "../src/resume/latex.js";
import { atsScore, mentions } from "../src/resume/score.js";
import { titleOk, locationOk, minYears, defaultProfile } from "../src/core/match.js";
import { detectSource } from "../src/sources/index.js";
import { loadDirectory, companyUrls } from "../src/core/directory.js";
import { jobSearchLinks } from "../src/core/linkedin.js";
import { escapeHtml } from "../src/core/text.js";

const resume = fs.readFileSync(new URL("../examples/resume.example.tex", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const score = (jd) => atsScore(resume, plainText(resume), resumeSkills(resume), jd);

test("facts are read from the resume and not invented", async () => {
  const { resumeFacts } = await import("../src/resume/extract.js");
  const fs = await import("node:fs");
  const f = resumeFacts(fs.readFileSync(new URL("../examples/resume.example.tex", import.meta.url), "utf8"));
  assert.equal(f.name, "Sample Person");
  assert.equal(f.email, "sample@example.com");
  assert.equal(f.college, "Example College");
  assert.equal(f.graduationYear, 2026);
  assert.equal(f.internshipMonths, 3);
  assert.equal(f.experience, "fresher");
  assert.equal(f.headline, undefined);
});

test("tailoring only reorders the LaTeX: not one character added or removed", () => {
  const { tex, moved } = tailorLatex(resume, score("Python, Docker and AWS").matched);
  assert.deepEqual([...tex].sort(), [...resume].sort());
  assert.ok(tex.indexOf("Deploy tool") < tex.indexOf("Chat app"));
  assert.ok(tex.includes("{: Python, JavaScript, SQL}"));
  assert.ok(moved.includes("project order"));
  assert.equal(tailorLatex(resume, []).tex, resume);
});

test("ATS estimate: passes only when the job's skills are on the resume", () => {
  assert.equal(score("React, Node.js, Docker and SQL").passes, true);
  const low = score("Kubernetes, Kafka, Rust and React");
  assert.deepEqual([low.passes, low.missing], [false, ["Rust", "Kafka", "Kubernetes"]]);
  assert.equal(score("A great team").score, null);
});

test("everyday words are not read as skills", () => {
  assert.equal(mentions("Go to our site", "Go"), false);
  assert.equal(mentions("Experience in Go and C++", "Go"), true);
  assert.equal(mentions("join the rest of the team", "REST"), false);
  assert.equal(mentions("Built with Node.js", "JavaScript"), false);
  assert.equal(mentions("Strong JS skills", "JavaScript"), true);
});

test("matching by level, place and years", () => {
  const p = defaultProfile({ level: "fresher" });
  assert.equal(titleOk("Software Engineer", p), true);
  assert.equal(titleOk("Senior Software Engineer", p), false);
  assert.equal(locationOk("Bengaluru, KA", ["india"]), true);
  assert.equal(locationOk("London", ["india"]), false);
  assert.equal(minYears("Requires three years of experience"), 3);
});

test("careers links: supported hosts only", () => {
  assert.equal(detectSource("https://job-boards.greenhouse.io/stripe").ats, "greenhouse");
  assert.throws(() => detectSource("https://evilgreenhouse.io/x"));
  assert.throws(() => detectSource("https://example.com/careers"));
});

test("every built-in company link is understood", () => {
  for (const c of new Set(loadDirectory().values())) for (const url of companyUrls(c)) assert.doesNotThrow(() => detectSource(url), c.name);
});

test("LinkedIn links filter for Easy Apply, recency and level", () => {
  const [[, easy], [, all]] = jobSearchLinks(defaultProfile({ level: "fresher" }), 7);
  const q = new URL(easy).searchParams;
  assert.deepEqual([q.get("f_AL"), q.get("f_TPR"), q.get("f_E"), q.get("location")], ["true", "r604800", "2", "india"]);
  assert.equal(new URL(all).searchParams.get("f_AL"), null);
});

test("outside text is escaped", () => {
  assert.ok(!escapeHtml('<script>"').includes("<"));
});

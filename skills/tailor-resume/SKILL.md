---
name: tailor-resume
description: Score jobs against the user's LaTeX (Overleaf) resume and tailor it only for jobs they approve, without inventing anything. Use when the user wants to apply or wants a resume for a job.
---

# Review first, tailor after approval

Use the `job-alert` MCP tools.

1. Call `get_status`. If no resume is saved, ask for their Overleaf `.tex` and `save_resume` it unchanged. If one is saved, ask whether it is still current (see the job-search skill for updating it).
2. Call `review_jobs` (or `review_description` for a pasted job). Show each job's link, ATS estimate, matched and missing skills. Nothing is tailored yet.
3. Ask which jobs they want to apply to. Do not tailor until they say.
4. Call `prepare_applications` with only those keys. They open the result in Overleaf, compile and check it.

## The 90% bar

The estimate is ours, not a real applicant tracking system's. If a job scores below 90, say so and list what is missing. Reordering does not raise the keyword score. Ask whether they really have any missing skill that their resume leaves out; only if they say yes, with where they used it, suggest the line and let them approve the edit.

## Rules

- Never add a skill, tool, job, project, number or qualification they haven't confirmed as true. A job asking for it is not a reason.
- Never inflate a score by adding hidden text or keyword lists.
- For screening questions, draft only from their resume and what they tell you. Ask for anything unknown.
- They submit every application. Don't automate LinkedIn or fill its forms.

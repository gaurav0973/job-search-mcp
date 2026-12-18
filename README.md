# Job Alert

An MCP server that finds recently posted jobs that fit you and tailors your LaTeX resume to each one, without inventing anything. It runs on your own computer.

## What to download

**Needed**

| What | Where | Why |
|---|---|---|
| Node.js 20 or newer (choose LTS) | [nodejs.org/en/download](https://nodejs.org/en/download) | Runs the server |
| This project | `git clone`, or the [ZIP download](https://github.com/gaurav0973/job-search-mcp/archive/refs/heads/main.zip) | The server itself |
| Git (not needed with the ZIP) | [git-scm.com/downloads](https://git-scm.com/downloads) | Downloads and updates the project |

**One AI app** (or skip it and use the terminal)

| App | Where | Name for the installer |
|---|---|---|
| Claude Code | [Setup guide](https://code.claude.com/docs/en/setup) | `claude-code` |
| Claude Desktop | [claude.com/download](https://claude.com/download) | `claude-desktop` |
| Cursor | [cursor.com/download](https://cursor.com/download) | `cursor` |
| VS Code | [code.visualstudio.com/download](https://code.visualstudio.com/download) | `vscode` |
| Codex CLI | [github.com/openai/codex](https://github.com/openai/codex) | `codex` |
| Devin Desktop (formerly Windsurf) | [devin.ai/download](https://devin.ai/download) | `windsurf` |
| Gemini CLI | [github.com/google-gemini/gemini-cli](https://github.com/google-gemini/gemini-cli) | `gemini` |
| Any other MCP app, such as Antigravity CLI | Its own website | `other` |

The AI apps have their own accounts and pricing. Google replaced Gemini CLI with Antigravity CLI for most accounts in 2026. The `windsurf` and `gemini` setups haven't been tried with the current versions.

**Optional**

| What | Where | Why |
|---|---|---|
| Overleaf (free account, nothing to install) | [overleaf.com](https://www.overleaf.com) | Turns your tailored resume into a PDF |
| ntfy phone app | [ntfy.sh](https://ntfy.sh) | Job alerts on your phone |

## Install: ask your AI agent

Paste this into Claude Code, Cursor, Codex, VS Code, Windsurf, Gemini CLI or any agent that can run commands:

```text
Install the job-alert MCP server from https://github.com/gaurav0973/job-search-mcp
Follow INSTALL.md in that repository.
```

Then restart the app and say: **"Set me up for a job search."**

## Install it yourself

Install Node.js first (see [What to download](#what-to-download)). Then:

```bash
git clone https://github.com/gaurav0973/job-search-mcp.git
cd job-search-mcp
node scripts/install.js claude-code
```

Replace `claude-code` with your app's name from the table above. With the ZIP, unzip it, open a terminal in the folder and run the last command. Keep the folder where it is, because the app runs the server from it.

Check that it worked: the installer prints `Server works: 15 tools.` After restarting the app, ask it "What is my job-alert status?"

| Command | What it does |
|---|---|
| `node scripts/install.js <app> --dry-run` | Shows the change without making it |
| `node scripts/install.js <app> --remove` | Disconnects the server |
| `git pull` then `npm install` | Updates to the latest version (with the ZIP, download it again) |

**If something goes wrong**

- `node` is not recognised: install Node.js, then open a new terminal.
- A settings file "wasn't touched": add the printed entry to it by hand.
- The tools don't appear: quit the app completely and open it again.
- You moved the folder: run the installer with `--remove`, then run it again.

In Claude Code you can load it as a plugin instead, which adds the two skills: `claude --plugin-dir /full/path/to/job-search-mcp` (run `npm install` first).

ChatGPT and the Claude website and phone apps need a hosted server, so they aren't supported.

## What you can ask

- "Here is my resume. Find fresher software jobs in India from the past week."
- "Watch Stripe and Amazon, and check every day."
- "Score this job description against my resume."
- "Tailor my resume for the two jobs I picked."

## The questions it asks

When you upload your resume it reads your name, contact links, college, degree, graduation year, experience and skills, and asks you to confirm them. It then asks only for what it doesn't know yet:

- role, experience, cities, college
- where to search: company career sites, LinkedIn, Naukri, Indeed, Internshala
- how recent the jobs should be, and how often to check
- optional form answers: graduation, start date, salary, work authorization, relocation

Company career sites are read and scored. Job boards give search links that you open yourself.

## Tools

| Tool | What it does |
|---|---|
| `get_status` | Profile, saved resume, and what is still missing |
| `set_profile` | Role, experience, cities, where and how often to search, form answers |
| `find_company`, `add_company`, `remove_companies` | Manage companies |
| `search_jobs`, `get_job` | Find jobs and read a description |
| `get_resume`, `save_resume` | Your resume |
| `review_jobs`, `review_description` | Score jobs; tailors nothing |
| `prepare_applications` | Tailored LaTeX for the jobs you approve |
| `job_board_links` | LinkedIn (including Easy Apply), Naukri, Indeed and Internshala searches |
| `check_new_jobs`, `set_background_checks` | Alerts |

## Your resume

Give your assistant your Overleaf `.tex` file, or save it as `~/.job-alert/resume.tex`. PDF and Word aren't supported. `examples/resume.example.tex` shows the commands it needs: `\section`, `\resumeItem`, `\resumeProjectHeading` and skill rows like `\textbf{Group}{: a, b}`.

Tailoring happens only for jobs you approve. It reorders projects, bullet points and skills, and **never adds, rewrites or removes** anything. Compile the result in Overleaf, check it and submit it yourself.

The **ATS estimate** is 70% matched skills and 30% a readable layout, with 90% or higher passing. It is this app's own estimate, not an employer's system, and it promises no callback.

## Use it from the terminal

Run `npm start`, or double-click `start-windows.bat` or `start-mac.command`. The first run asks a few questions.

| Command | What it does |
|---|---|
| `node bin/job-alert.js setup` | Answer the questions again, or give a newer resume |
| `node bin/job-alert.js today --days 7` | Jobs from the past week |
| `node bin/job-alert.js search Akamai --exp fresher` | One-off search |
| `node bin/job-alert.js review --days 7` | Score jobs against your resume |
| `node bin/job-alert.js approve <key> <key>` | Tailor the jobs you choose |
| `node bin/job-alert.js check jd.txt --company "Acme" --title "Engineer"` | Score a pasted job |
| `node bin/job-alert.js links --platforms naukri,indeed` | Job board searches |
| `node bin/job-alert.js add Rubrik,Zscaler` | Watch more companies |
| `node bin/job-alert.js install` / `uninstall` | Turn background checks on or off |

`node bin/job-alert.js --help` lists all of them.

## Privacy and limits

- Settings, resume and results are stored in `.job-alert` in your home folder.
- When an assistant uses these tools, job details and your resume pass through that assistant's provider. The terminal commands send your resume nowhere unless you press **Open in Overleaf**.
- Phone alerts (ntfy or Telegram) are optional: set them under `notify` in `.job-alert/config.json`. They send job titles and links to that service.
- Supported job sites: Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle Recruiting, Amazon and Google. Built-in companies are in `data/companies.json`.
- Some sites can't be read, such as Microsoft, Meta and Apple. JPMorgan's Oracle site currently refuses requests, and Workday limits how often it can be asked.
- Google and Oracle give only part of the description.
- LinkedIn and other job boards are never scraped or automated; you only get search links.
- Internshala links can't be filtered by date, and background checks cover company sites only.
- On Mac, allow notifications for **Script Editor** if alerts don't appear. Background checks on Mac and Linux are less tested than on Windows.

## Project layout

```
bin/            terminal command
scripts/        installer for AI apps
src/core/       matching, storage, network, alerts, pages
src/sources/    one reader per kind of job site
src/resume/     reading and tailoring the resume
src/services/   profile, companies, jobs, resume and alerts
src/mcp/        MCP server and tools
src/service.js  what the terminal and MCP server share
skills/         assistant skills
data/           built-in companies
test/           run with: npm test, and npm run lint
```

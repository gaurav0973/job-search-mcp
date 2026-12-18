# Job Alert

Watches the companies you pick, shows the jobs they posted recently that fit you, and tailors your resume to each one. Use it from the terminal, or plug it into an AI assistant as an MCP server.

It runs on your own computer. It needs [Node.js](https://nodejs.org/) 20 or newer.

## Install

```bash
npm install
```

## Use it as an MCP server

**Claude Code, as a plugin** (includes the tools and both skills):

```bash
claude --plugin-dir /full/path/to/this/folder
```

**Any other MCP client** (tools only):

```json
{ "mcpServers": { "job-alert": { "command": "node", "args": ["/full/path/to/this/folder/src/mcp/server.js"] } } }
```

Then ask, for example: "Watch Google, Amazon and Stripe for fresher software jobs in India", or "Here is my resume, prepare applications for this week's jobs".

### Tools

| Tool | What it does |
|---|---|
| `get_status` | Profile, watched companies, saved resume |
| `set_profile` | Role, experience, cities, college, where and how often to search, application details |
| `find_company`, `add_company`, `remove_companies` | Manage companies |
| `search_jobs`, `get_job` | Find jobs and read a description |
| `get_resume`, `save_resume` | Your resume |
| `review_jobs`, `review_description` | Score jobs; tailors nothing |
| `prepare_applications` | Tailored LaTeX for approved jobs |
| `job_board_links` | LinkedIn (including Easy Apply), Naukri, Indeed and Internshala searches |
| `check_new_jobs`, `set_background_checks` | Alerts |

### Skills

- `job-search`: setup and finding jobs
- `tailor-resume`: tailoring without inventing anything

## Use it from the terminal

Run `npm start`, or double-click `start-windows.bat` or `start-mac.command`. The first run asks a few questions.

| Command | What it does |
|---|---|
| `node bin/job-alert.js today --days 7` | Jobs from the past week |
| `node bin/job-alert.js search Akamai --exp fresher` | One-off search |
| `node bin/job-alert.js links --platforms naukri,indeed` | Job board searches |
| `node bin/job-alert.js setup` | Answer the questions again, or point to a newer resume |
| `node bin/job-alert.js review --days 7` | Score jobs against your resume |
| `node bin/job-alert.js add Rubrik,Zscaler` | Watch more companies |
| `node bin/job-alert.js find Zepto` | Look up a company that isn't built in |
| `node bin/job-alert.js install` / `uninstall` | Turn 30-minute checks on or off |

`node bin/job-alert.js --help` lists all of them.

## The questions it asks

When you upload your resume it reads your name, contact links, college, degree, graduation year, experience and skills, and asks you to confirm them. It then asks only for what it doesn't know yet:

- your resume, or whether the saved one has changed
- role, experience, cities, college
- where to search: company career sites, LinkedIn, Naukri, Indeed, Internshala
- how recent the jobs should be, and how often to check
- optional form answers: graduation, start date, salary, work authorization, relocation

Company career sites are read and scored. Job boards give search links that you open yourself. Internshala links can't be filtered by date, and background checks cover company sites only.

## Your resume

Save your Overleaf resume as `~/.job-alert/resume.tex`, or give it to your assistant to save. `examples/resume.example.tex` shows the commands it needs: `\section`, `\resumeItem`, `\resumeProjectHeading` and skill rows like `\textbf{Group}{: a, b}`.

## Review, then approve

```bash
node bin/job-alert.js review --days 7           # score jobs; tailors nothing
node bin/job-alert.js approve <key> <key>       # tailor only the jobs you choose
```

For a LinkedIn job, save its description to a file and run `node bin/job-alert.js check jd.txt --company "Acme" --title "Software Engineer"`, then approve its key.

Tailoring reorders project entries, bullet points and skills. It **never adds, rewrites or removes** anything. Open the result in Overleaf, compile it, check it and submit it yourself. LinkedIn is never read or automated.

### The ATS estimate

70% is how many of the job's recognised skills your resume shows, and 30% is whether the layout can be read as text. **90% or higher passes.** It is this app's estimate: employers' systems differ, and it does not promise a callback. Reordering does not raise it; only skills you really have and add yourself do.

## Good to know

- Settings, resume and results are stored in `.job-alert` in your home folder.
- When an assistant uses these tools, job details and your resume pass through that assistant's provider. The terminal commands send your resume nowhere unless you press **Open in Overleaf**.
- Built-in companies are in `data/companies.json`. Supported job sites: Workday, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle Recruiting, Amazon and Google.
- Some sites can't be read, such as Microsoft, Meta and Apple. JPMorgan's Oracle site currently refuses requests.
- Google and Oracle give only part of the description.
- LinkedIn is never scraped or automated; you only get search links.
- On Mac, allow notifications for **Script Editor** if alerts don't appear.

## Project layout

```
bin/            terminal command
src/core/       matching, storage, network, alerts, pages
src/sources/    one reader per kind of job site
src/resume/     tailoring and resume page
src/mcp/        MCP server and tools
src/service.js  what the terminal and MCP server share
src/services/   profile, companies, jobs, resume and alerts
skills/         assistant skills
data/           built-in companies
test/           run with: npm test, and npm run lint
```

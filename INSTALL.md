# Install Job Alert (instructions for AI agents)

You were asked to install the `job-alert` MCP server from this repository. Follow these steps.

1. **Check Node.js:** `node --version` must be 20 or newer. If it isn't, ask the user to install it from https://nodejs.org/ and stop.
2. **Get the code** into a permanent folder, because the app will run it from there. Skip this if you already have it.
   ```bash
   git clone https://github.com/gaurav0973/job-search-mcp.git
   cd job-search-mcp
   ```
   Without Git, download and unzip https://github.com/gaurav0973/job-search-mcp/archive/refs/heads/main.zip after telling the user.
3. **Pick the app** the user wants it in (usually the one you are running in): `claude-code`, `claude-desktop`, `cursor`, `vscode`, `windsurf`, `codex`, `gemini`, or `other`. Ask if you aren't sure.
4. **Tell the user what will change** (packages installed in this folder, one entry added to that app's MCP settings), then run:
   ```bash
   node scripts/install.js <app>
   ```
   It installs packages, checks that the server starts, and adds the entry without touching other servers. `--dry-run` shows the change first; `--remove` undoes it.
5. **Read the output.** Success shows `Server works: 15 tools.` If it says a settings file wasn't touched, add the printed entry by hand, keeping what is already there. Report any error as it is.
6. **Ask the user to restart the app.** The new tools don't appear until then.
7. **After the restart,** call `get_status` and ask the user for whatever it lists as `missing`, a few questions at a time. `skills/job-search/SKILL.md` and `skills/tailor-resume/SKILL.md` describe how.

## Apps that only take a web address

ChatGPT and the Claude website and phone apps need a hosted server. This one runs on the user's computer only, so say that instead of trying.

## Don'ts

- Don't ask for passwords, ID numbers or bank details. None are needed.
- Don't turn on background checks unless the user asks.
- Don't add anything to the user's resume that they didn't tell you, and don't submit applications.

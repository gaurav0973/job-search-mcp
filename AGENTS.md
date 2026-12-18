# Instructions for AI assistants

This is **Job Alert**, a Node.js (20+) job finder and resume tailor with a CLI and an MCP server. See README.md for the layout.

## Installing it for a user

Follow INSTALL.md.

## Helping a user run it

If the `job-alert` MCP tools are available, follow `skills/job-search/SKILL.md` and `skills/tailor-resume/SKILL.md`. Otherwise install it (INSTALL.md), or use `node bin/job-alert.js --help`.

## Changing the code

- Plain JavaScript with ES modules, no build step.
- Put behaviour in `src/services/` (exported through `src/service.js`) or `src/core/`; keep `bin/` and `src/mcp/` thin.
- Never write to stdout from `src/`: the MCP server uses stdout for the protocol.
- The background checker must run without `node_modules`, so only `src/mcp/` may import packages.
- Requests to job sites say what they are. Never send a browser's User-Agent.
- Job data comes from outside: escape it in HTML and never build shell scripts from it.
- Run `npm run lint` and `npm test` before finishing.

## Don'ts

- Don't scrape LinkedIn or collect people's details.
- Don't lower `WORKDAY_GAP_MS` or check more often than every 30 minutes.
- Don't add anything to a resume the user didn't give, and don't submit applications.
- Don't commit resumes or other personal data.

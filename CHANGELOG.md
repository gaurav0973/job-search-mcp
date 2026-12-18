# Changelog

## Unreleased

### Added
- `scripts/install.js` and `INSTALL.md`, so an AI agent can install the server from the repository link.
- Search choices: company sites, LinkedIn, Naukri, Indeed and Internshala, how recent, and how often.
- Facts read from an uploaded resume, to confirm instead of retyping.
- Lint, CI on Windows, macOS and Linux, and offline tests for every job site reader.

### Changed
- The launchers are now `start-windows.bat` and `start-mac.command`.
- AI / ML engineering is its own role choice (7), separate from data science.
- Requests say they come from Job Alert instead of posing as a browser.
- The shared layer is split into `src/services/`.

### Fixed
- Choosing "off" now stops background checks.
- Scheduled checks use the same data folder as the command that created them.
- A damaged settings file is reported instead of replaced.
- Job-board-only users are no longer sent back to setup.

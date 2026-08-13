# OpenManager v0.4.0

This release turns the focused surface into a small, recovery-oriented workbench for DeepSeek Harness and other local agent runtimes.

## Highlights

- a simple onboarding path: project name, intended outcome, and optional code folder
- DSH-first defaults when the CLI is installed, with runtime details collapsed
- an in-app DSH connection center for CLI, web/headless profiles, Cordis bundle, and DSH Web
- a visible capability contract for the five OpenManager DSH tools and their approval modes
- previewable cross-project memory transfer that writes only to the review inbox
- one-click undo for unreviewed transferred memory
- versioned project backup with size, schema, and path-safe session validation
- atomic restore as a separate project; existing projects are never overwritten
- recoverable local archives instead of immediate project deletion
- native desktop folder selection plus server-side absolute-directory validation
- responsive modals, consistent inline errors, disabled states, and updated Chinese/English guides

## Data And Compatibility

- Backup format: `openmanager.project`, schema version `1`
- Existing schema-3 projects remain compatible.
- External code folders are referenced, never copied into a backup or removed by archiving.
- Project backups contain conversation entries and may therefore contain sensitive text even though credentials are excluded.
- The Classic surface remains available at `/classic.html`.

## Verified Baseline

- Node.js 20+
- DeepSeek Harness `0.1.0-rc.6`
- `npm test`

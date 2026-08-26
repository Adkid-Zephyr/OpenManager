# Contributing To OpenManager

Thanks for contributing.

OpenManager is currently in a behavior-preserving refactor phase:

- the UI layout should stay familiar
- interaction habits should stay familiar
- product capabilities should stay intact
- internal code quality is allowed to improve aggressively

In short:

> Improve the codebase. Do not casually redesign the product.

## Current Priorities

The project is actively moving from a large HTML + JavaScript implementation toward a more maintainable TypeScript-based structure.

Right now, the priorities are:

1. Preserve user-facing behavior.
2. Improve maintainability and reviewability.
3. Strengthen tests and contributor docs.
4. Prepare the project for future i18n and broader open-source collaboration.

## Ground Rules

Please keep these stable unless a change is explicitly discussed and approved:

- Main UI layout
- Existing workflow and navigation
- Input behavior
- Session/task/project management flows
- Run controls such as stop / reconnect
- File upload and preview behavior

Allowed and encouraged:

- Refactoring large files into smaller modules
- Improving naming, structure, and readability
- Adding tests
- Fixing real bugs
- Hardening backend behavior
- Improving developer documentation

## Source Of Truth

Frontend source of truth:

- `frontend/src/`

Compatibility outputs:

- `app.html`
- `api.js`
- `manual.html`
- `frontend/index.html`
- `frontend/api.js`
- `frontend/manual.html`

Generated build output:

- `dist/`

If you change frontend source, run:

```bash
npm run build
```

That build also refreshes compatibility entry files via `scripts/sync-compat.mjs`.

## Development Workflow

Install dependencies:

```bash
npm install
```

Start the local app:

```bash
npm run build
npm start
```

`npm start` intentionally serves the existing build so the published runtime does not need Vite or the frontend source tree. Use `npm run dev` for backend-only iteration and rebuild after frontend changes.

Useful commands:

```bash
npm run frontend:baseline
npm run unit
npm run build
npm run typecheck
npm run package:smoke
npm test
npm run regression
npm run dev
npm run dev:frontend
```

Current automated coverage:

- `npm run frontend:baseline` locks the approved original interface sources
- `npm run unit` covers backend validation, idempotency, project bundles, Harness configuration, and the DSH service/tools boundary
- `npm run package:smoke` packs the real runtime tarball, enforces the lightweight file boundary, installs it in isolation, imports the Cordis provider, starts `openmanager web`, and checks process cleanup
- `npm test` runs the frontend contract, unit checks, build verification, health/API smoke tests, and the browser regression suite
- `npm run regression` currently covers the highest-risk behavior-preservation flows:
  project create / switch / rename / delete, session create / switch / rename / delete,
  task add / complete / delete, project settings save flow, skills enable / disable,
  cron create / run / enable / disable / delete, file preview / removal, `Shift+Enter`,
  double-Enter send, and stop / reconnect run controls

## DeepSeek Harness Plugin Changes

Read [`integrations/deepseek-harness/README.md`](./integrations/deepseek-harness/README.md) before changing the Cordis bundle. Keep these boundaries stable:

- DSH owns chat and execution; do not rebuild or mirror its event stream.
- OpenManager owns project continuity and only injects reviewed, bounded context.
- Local URLs remain loopback-only and persistent tool writes remain confirmable.
- The browser client uses native DSH Slots rather than DOM replacement or an iframe.

After a DSH preview upgrade, run `node cli.js dsh setup`, the complete `npm test` suite, and a real mapped-session browser check. Update the verified baseline only after all three pass.

## Behavior Preservation Checklist

Before opening a PR, verify the areas touched by your change.

Core manual checks:

- Project create / switch / rename / delete
- Session create / switch / rename / delete
- Task add / edit / complete / delete
- Conversation send flow
- `Shift+Enter` newline
- double-Enter send behavior
- file upload preview and removal
- stop run / reconnect run
- Skills panel basics
- Cron panel basics
- manual page loads

If your change touches chat, memory, or runtime behavior, also verify:

- gateway chat still works on a real project
- local Codex runtime still works if relevant
- no new low-signal memory pollution is introduced

See [`docs/regression-checklist.md`](./docs/regression-checklist.md) for the fuller checklist.

## PR Guidance

Good PRs here usually:

- change one concern at a time
- keep UI behavior unchanged unless intentionally discussed
- include a short verification note
- mention any known gaps honestly

Helpful PR summary format:

1. What changed
2. Why it changed
3. What was verified
4. Any remaining risk

## Architecture Notes

If you need orientation first, read:

- [`SEPARATION_NOTES.md`](./SEPARATION_NOTES.md)
- [`USER_GUIDE.md`](./USER_GUIDE.md)
- [`docs/project-map.md`](./docs/project-map.md)
- [`docs/frontend-architecture.md`](./docs/frontend-architecture.md)
- [`docs/backend-architecture.md`](./docs/backend-architecture.md)
- [`docs/deepseek-harness.md`](./docs/deepseek-harness.md)
- [`docs/regression-checklist.md`](./docs/regression-checklist.md)

## What Not To Do

Please avoid these unless explicitly requested:

- large visual redesigns
- framework rewrites that also change product behavior
- changing key interaction patterns “because it feels better”
- mixing refactor, redesign, and new features in one PR
- writing runtime or private user data into the repo

## Future Direction

Possible future work includes:

- broader automated E2E coverage beyond the first regression pack
- formal i18n with English + Chinese UI switching
- more modular frontend feature boundaries
- eventual React migration, if still justified after the current refactor stabilizes

That last item is not the current default. Behavior-preserving maintainability work comes first.

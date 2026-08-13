# Frontend Architecture

OpenManager now has two explicit surfaces.

## Focused Surface

`frontend/index.html`, `frontend/src/focus-app.ts`, and `frontend/src/focus.css` implement the default product.

It owns only:

- project list and basic project administration
- project pulse editing
- lightweight tasks and recent sessions
- controlled-memory inbox and shared-memory editor
- one-click harness resume
- project backup, restore, archives, and previewable memory transfer
- registered harness readiness plus the DSH connection/capability center

The module uses the shared API client and direct DOM rendering. This is intentional: the core state is small, local, and easy to inspect without adding a frontend framework.

## Classic Surface

`frontend/classic.html` and `frontend/src/classic.ts` load modules under `frontend/src/legacy/`.

Classic preserves:

- the complete conversation modal and composer
- uploads, file and log panels
- session rename/delete
- Agent/model/runtime settings
- Skills and Cron controls

Focused session links switch the current backend session, then deep-link into Classic with `project` and `session` query parameters.

## Shared Client

`frontend/src/lib/api-client.ts` is the only browser API wrapper. New focused endpoints should be added there instead of using raw `fetch` in UI modules.

## Build Outputs

Vite builds three HTML inputs:

- `frontend/index.html`
- `frontend/classic.html`
- `frontend/manual.html`

`scripts/sync-compat.mjs` keeps the root `app.html` and `manual.html` entry files available for older launch paths.

## Design Rule

New default-UI features must directly improve project re-entry, project isolation, memory trust, or next-action clarity. Runtime administration belongs in the selected harness; legacy OpenClaw controls stay in Classic until they can be retired safely.

# Backend Architecture

OpenManager treats the original `main`-branch interface as a compatibility contract. Backend work may be aggressive; a visual or interaction redesign is not an incidental refactor.

## Boundaries

```mermaid
flowchart LR
  UI["OpenManager project workbench"] --> API["Stable local HTTP API"]
  UI --> Handoff["Stable DSH Session handoff"]
  Handoff --> DSHWeb["Native DSH Web conversation"]
  Domain --> Capsule["Managed AGENTS.md context capsule"]
  Capsule --> DSHWeb
  API --> Domain["Projects, sessions, tasks, memory"]
  API --> Registry["Allowlisted Harness registry"]
  Registry --> OpenClaw["OpenClaw adapter"]
  Registry --> DSH["DeepSeek Harness adapter"]
  Registry --> Others["Hermes / Codex compatibility"]
  DSH --> Cordis["Cordis provider + tools"]
  Domain --> Store["Local project storage"]
```

- `frontend/` owns the approved interface and interaction model.
- `backend/routes/` preserves the browser-facing API and thin integration endpoints.
- `backend/lib/` owns validation, storage rules, memory transactions, the bounded `AGENTS.md` context capsule, project bundles, and the Harness registry.
- `integrations/deepseek-harness/` is a dual-face Cordis bundle: Host tools/services plus the browser session-handoff plugin.

## Cordis design background

The DSH integration follows the service/effect model described in [A Programming Paradigm for Spatiotemporal Composability](https://github.com/cordiverse/paper):

- `provider.js` provides a lifecycle-managed `ctx.openManager` service.
- `tools.js` consumes that service through declarative injection.
- `client-host.js` is the root Loader roster entry that makes the package's `dsh.client` face discoverable.
- `client.js` uses DSH's own Workspace and Session runtimes to create, resume, rename, and open the mapped native session.
- `project-context.js` updates only the marked OpenManager block in `AGENTS.md`; DSH owns the actual per-turn context injection.
- tool registrations and listeners are Cordis effects and disappear with plugin disposal.
- OpenManager files are outside the Cordis runtime boundary. Persistent writes therefore use explicit approval, validation, idempotency, and review instead of pretending they can be automatically rolled back.

## Frontend compatibility gate

`npm run frontend:baseline` verifies the approved interface sources by SHA-256. `npm test` runs that gate before unit, build, API smoke, and browser regression tests.

Intentional UI work must satisfy all three conditions:

1. Keep the existing page hierarchy and primary workflows recognizable.
2. Reuse the existing spacing, typography, controls, colors, and feedback patterns.
3. Update the baseline only after visual and browser regression review.

## Safe extension path

New Harness capabilities should normally be added in this order:

1. domain service or storage transaction;
2. allowlisted adapter capability;
3. stable API route with backward-compatible response fields;
4. tests;
5. only then, a small additive UI surface in the original design language.

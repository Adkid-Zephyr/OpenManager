# OpenManager

[中文说明](./README.zh-CN.md)

<p align="center">
  <img src="./docs/assets/openmanager-wordmark.svg" alt="OpenManager" width="100%">
</p>

<p align="center">
  <img alt="release" src="https://img.shields.io/github/v/release/Adkid-Zephyr/OpenManager?display_name=tag&style=flat-square">
  <img alt="license" src="https://img.shields.io/github/license/Adkid-Zephyr/OpenManager?style=flat-square">
  <img alt="node" src="https://img.shields.io/badge/node-20%2B-1F7A5A?style=flat-square">
  <img alt="local first" src="https://img.shields.io/badge/local--first-yes-1B2F78?style=flat-square">
  <img alt="openclaw" src="https://img.shields.io/badge/OpenClaw-2026.7.1--2-2347D3?style=flat-square">
</p>

<p align="center">
  The project continuity and controlled-memory workspace for OpenClaw.
</p>

OpenManager solves one expensive problem: returning to an OpenClaw project and not knowing what matters now.

It keeps four things together:

- the outcome you are trying to reach
- the one next action that moves it forward
- recent work sessions and project tasks
- durable memory that is written only after you approve it

OpenClaw remains the runtime. OpenManager is the thin continuity layer above it.

<p align="center">
  <img src="./docs/screenshots/overview.png" alt="OpenManager project pulse and memory inbox" width="100%">
</p>

## Why This Exists

Normal chat history is not a project system. After a few days, users typically face:

- context re-entry costs: rereading long threads before doing real work
- project bleed: decisions and constraints from one workstream leaking into another
- memory distrust: not knowing what was remembered or why
- activity without direction: many tasks, but no explicit next action

OpenManager turns those into one short loop:

1. Open a project and read its pulse.
2. Review what OpenClaw wants to remember.
3. Click **Start progressing** to continue with the right context.

## Product Boundary

OpenManager deliberately owns:

- project creation, switching, renaming, and deletion
- project pulse: outcome, next action, and blocker
- lightweight project tasks
- resumable work sessions
- local layered session memory
- an approval inbox before facts become durable project memory

OpenManager deliberately does **not** duplicate OpenClaw's Skills, Cron, model, agent, plugin, or runtime administration in its main UI. Existing power-user controls remain available through the compatibility page at `/classic.html` while users migrate.

## Start In One Minute

Requirements:

- Node.js 20+
- OpenClaw installed and working in the same shell

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm start
```

Open [http://127.0.0.1:3456/](http://127.0.0.1:3456/).

OpenManager checks the local OpenClaw CLI at startup and reports whether memory and native sessions are reachable. The current integration baseline is OpenClaw `2026.7.1-2`.

## How Memory Works

```mermaid
flowchart LR
  A["Project conversation"] --> B["Session facts"]
  B --> C["Memory inbox"]
  C -->|"Approve"| D["Durable shared memory"]
  C -->|"Reject"| E["Discarded candidate"]
  D --> F["Next OpenClaw run"]
  G["Project pulse"] --> F
```

OpenManager keeps raw conversation events, a small hot state, structured facts, and summaries as separate local files. Facts never become durable shared memory merely because a model extracted them. Approval is explicit, recorded, and idempotent.

## Project Data

Runtime data lives outside the repository in your OpenClaw workspace:

```text
projects/<project>/
├── .project.json             # project pulse and current session
├── memory/
│   ├── shared.md             # user-approved durable memory
│   ├── .review.json          # memory review decisions
│   ├── session-*.meta.json
│   ├── session-*.jsonl       # raw event stream
│   ├── session-*.hot.json
│   ├── session-*.facts.json
│   └── session-*.summary.md
└── tasks/
    └── tasks.json
```

Old `session-*.md` data is migrated lazily. The Classic UI remains available for older workflows.

## Environment Variables

- `PORT` — defaults to `3456`
- `HOST` — defaults to `127.0.0.1`
- `OPENMANAGER_WORKSPACE_DIR` — explicit runtime data directory
- `OPENCLAW_WORKSPACE_DIR` — legacy-compatible workspace override
- `OPENCLAW_HOME` — OpenClaw home directory
- `OPENMANAGER_ALLOWED_ORIGINS` — comma-separated additional browser origins

Without an override, OpenManager follows the configured OpenClaw workspace, then falls back to `~/.openclaw/workspace`.

## Privacy And Safety

- Runtime data stays local by default.
- The server binds to loopback by default.
- Browser API calls are origin-restricted.
- Project names cannot contain path or URL separators.
- Destructive project operations are confined to the managed projects directory.
- Memory candidates are verified server-side before approval.

Do not expose the app with `HOST=0.0.0.0` unless you understand and accept the network risk. OpenManager is a single-user local tool and does not include multi-user authentication.

## Development

```bash
npm run dev          # backend with source frontend
npm run typecheck
npm test             # unit + production build + smoke + focused browser regression
```

The browser regression covers the complete core loop: project creation, pulse, tasks, memory review, project editing, resume, and Classic compatibility.

## Documentation

- [Usage guide](./USER_GUIDE.md)
- [Core product boundary](./docs/core-features.md)
- [Project map](./docs/project-map.md)
- [Regression checklist](./docs/regression-checklist.md)
- [Contributing](./CONTRIBUTING.md)

## License

MIT

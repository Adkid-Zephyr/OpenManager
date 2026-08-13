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
  <img alt="agent harnesses" src="https://img.shields.io/badge/harness-DSH%20%7C%20Hermes%20%7C%20OpenClaw%20%7C%20Codex-2347D3?style=flat-square">
</p>

<p align="center">
  Project continuity and controlled memory that survive a change of agent harness.
</p>

OpenManager solves one expensive problem: returning to an AI-agent project and not knowing what matters now.

It keeps four things together:

- the outcome you are trying to reach
- the one next action that moves it forward
- recent work sessions and project tasks
- durable memory that is written only after you approve it

DeepSeek Harness (DSH), Hermes, OpenClaw, and Codex can all be runtimes. OpenManager is the stable continuity layer above them. OpenManager also ships as a native DSH Cordis bundle, so a DSH agent can read a project pulse and, with approval, commit tasks, focus, and memory candidates.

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
2. Review what the agent wants to remember.
3. Click **Continue** to resume with the right context.

## Product Boundary

OpenManager deliberately owns:

- project creation, switching, renaming, and recoverable archiving
- either an existing code folder or a safe OpenManager-managed workspace
- project pulse: outcome, next action, and blocker
- lightweight project tasks
- resumable work sessions
- local layered session memory
- an approval inbox before facts become durable project memory

OpenManager deliberately does **not** duplicate a harness's tools, credentials, plugins, or runtime administration. The main UI only chooses a registered adapter; OpenClaw power-user controls remain available through `/classic.html` during migration.

## Start In One Minute

Requirements:

- Node.js 20+
- at least one supported CLI: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [Hermes Agent](https://github.com/NousResearch/hermes-agent), [OpenClaw](https://docs.openclaw.ai/install), or Codex

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm start
```

Open [http://127.0.0.1:3456/](http://127.0.0.1:3456/).

OpenManager probes registered local adapters, recommends an installed runtime, and lets each project override it. Verified integration baselines include DeepSeek Harness `0.1.0-rc.6`, Hermes Agent `0.20.0`, and OpenClaw `2026.7.1-2`.

For a new project, the main path asks only for a name, an intended outcome, and optionally an existing code folder. When DSH is installed it is preferred for new projects; provider and model controls stay collapsed under advanced settings.

## DeepSeek Harness plugin

From a source checkout:

```bash
npm install -g @deepseek-ai/dsh@latest
npm install
node cli.js dsh install
node cli.js dsh doctor
```

Run OpenManager and DSH in two terminals:

```bash
npm start   # lightweight continuity workbench: http://127.0.0.1:3456
dsh web     # complete DSH agent UI: http://127.0.0.1:3080
```

The bundle installs into both `web` and `headless` profiles. In DSH Web, read operations are immediate; persistent OpenManager writes ask for approval. Headless runs have no interactive approval answerer, so writes fail closed. See the [DSH integration guide](./docs/deepseek-harness.md).

The in-app connection center checks the CLI, both profiles, the Cordis bundle, and DSH Web separately. It can install or repair the profile bundle when the CLI is present.

## Portability And Recovery

- **Memory transfer** previews another project's approved memory and focus, skips duplicates, and adds selected state to the review inbox. Unreviewed transfers can be undone.
- **Project backup** exports a versioned `.openmanager.json` containing focus, tasks, sessions, and memory, but never credentials or source code. Conversation text may still be sensitive.
- **Restore** previews and validates the bundle, then creates a separate project. Existing projects are never overwritten.
- **Archive** moves managed project state into a local recovery area. It can be undone immediately or restored later from the backup panel. External code folders are never deleted.

## How Memory Works

```mermaid
flowchart LR
  A["Project conversation"] --> B["Session facts"]
  B --> C["Memory inbox"]
  C -->|"Approve"| D["Durable shared memory"]
  C -->|"Reject"| E["Discarded candidate"]
  D --> F["Next agent run"]
  G["Project pulse"] --> F
```

OpenManager keeps raw conversation events, a small hot state, structured facts, and summaries as separate local files. Facts never become durable shared memory merely because a model extracted them. Approval is explicit, recorded, and idempotent.

## Project Data

Runtime data lives outside the repository in OpenManager's local workspace:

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
- `OPENMANAGER_HOME` — defaults to `~/.openmanager`
- `OPENCLAW_WORKSPACE_DIR` — legacy-compatible workspace override
- `OPENCLAW_HOME` — OpenClaw home directory
- `OPENMANAGER_ALLOWED_ORIGINS` — comma-separated additional browser origins
- `OPENMANAGER_DSH_BIN` — absolute DSH executable override
- `OPENMANAGER_URL` — loopback OpenManager URL used by the DSH plugin; defaults to `http://127.0.0.1:3456`

Without an override, new installs use `~/.openmanager/workspace`. If an existing managed project directory is found in the old OpenClaw workspace, OpenManager reuses it so upgrades do not hide data.

## Privacy And Safety

- Runtime data stays local by default.
- The server binds to loopback by default.
- Browser API calls are origin-restricted.
- Project names cannot contain path or URL separators.
- Destructive project operations are confined to the managed projects directory.
- Memory candidates are verified server-side before approval.
- Project settings accept only registered harness IDs and reject likely API keys in model/provider fields.
- Custom workspaces must be existing absolute directories.
- Imports validate size, schema, and path-safe session IDs before an atomic commit.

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
- [Harness adapters and DeepSeek setup](./docs/harness-adapters.md)
- [DeepSeek Harness plugin and architecture](./docs/deepseek-harness.md)
- [Core product boundary](./docs/core-features.md)
- [Project map](./docs/project-map.md)
- [Regression checklist](./docs/regression-checklist.md)
- [Contributing](./CONTRIBUTING.md)

## License

MIT

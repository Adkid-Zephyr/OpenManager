# DeepSeek Harness × OpenManager

[中文说明](./deepseek-harness.zh-CN.md)

OpenManager integrates DeepSeek Harness in three directions while preserving the original workbench UI:

- DSH projects hand conversations directly to the native DSH Web experience.
- A native `conversation.session.header.actions` slot adds a compact OpenManager project panel to mapped sessions.
- DSH can load a native Cordis bundle that reads project state and proposes controlled changes through OpenManager's loopback API.
- OpenManager keeps ownership of projects, tasks, curated memory, and migration instead of duplicating DSH Chat, Trajectory, and subagent UI.

## Product boundary

| OpenManager | DeepSeek Harness |
| --- | --- |
| Projects, tasks, focus, curated memory | Chat, streaming, tools, and approvals |
| Cross-session migration and portable backups | Models, Agent Presets, and Trajectory |
| Project state projected through a native UI Slot | Resume, fork, replay, and subagents |

An OpenManager session stores a stable DSH Session mapping. It does not copy DSH's event log.

## Install from source

```bash
npm install
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh setup
```

`setup` installs only missing profiles and immediately prints the connection diagnosis. The installer uses DSH's own plugin command for the `web` and `headless` profiles. To target one profile only:

```bash
node cli.js dsh install web
node cli.js dsh install headless
```

## Run

```bash
npm start
```

Open OpenManager and click the compact `DSH` status control in the header. It reports CLI, plugin, and Web readiness separately and can install the plugin, start or open DSH Web, or copy the diagnostic command. Opening a DSH-backed project session also starts DSH Web automatically when needed.

To observe DSH output in its own terminal, start it manually:

```bash
node cli.js dsh web
```

For a non-default OpenManager port:

```bash
OPENMANAGER_URL=http://127.0.0.1:3462 node cli.js dsh web
```

Only loopback URLs without embedded credentials are accepted.

## Open a DSH conversation from the workbench

1. Select `DeepSeek Harness` while creating a project, or change the executor in Project Settings.
2. Create a work session such as “API integration.”
3. Click `Continue in DSH ↗` on that session.
4. OpenManager reuses or creates the matching DSH Workspace and Session, then opens it in DSH Web.

Mapped sessions show a small `OM` control. Its native Slot panel shows the current outcome, next action, blocker, open tasks, and pending memory, refreshes every 30 seconds and on window focus, and links back to the project, tasks, and memory views. A user can explicitly complete a task or keep/ignore a memory candidate in place. Because DSH hides the header for a blank Session, the control starts in the input toolbar and moves—without duplication—to the Session Header after the first turn. It is not an iframe and does not duplicate DSH chat.

## How project continuity reaches DSH

OpenManager maintains a bounded, clearly marked project-continuity capsule inside the project's `AGENTS.md`. It contains only the current focus, up to 12 open tasks, and up to 12 user-approved memories. Opening a DSH session or changing focus, tasks, shared memory, or memory-review state resynchronizes this managed block while preserving every user-owned line outside it. Pending and rejected memory never enter the capsule.

DSH then reads the capsule through its own native `AGENTS.md` Context Injection. OpenManager does not assemble a second system prompt or copy the event log. The panel's `✓ Synced to DSH context` state means the managed block matches the current project state; the user's current request always takes priority over carried context.

The mapping is stored in the OpenManager session `.meta.json`, so reopening or restarting returns to the same DSH Session. The managed project directory is the default DSH workspace; a custom file scope is respected when configured.

Handoff data is carried in the URL fragment, processed locally by the browser plugin, and removed as soon as the native session opens. The browser keeps up to 100 local DSH Session → OpenManager project mappings so the panel survives a refresh; this contains no messages or credentials. If automatic startup fails, the header status control preserves the error and offers the `openmanager dsh doctor` command. Non-DSH projects keep using the legacy OpenManager conversation window for gradual migration.

## Cordis tools

| Tool | Effect |
| --- | --- |
| `openmanager_read_pulse` | Read project focus, tasks, sessions, pending memory, and context-sync state |
| `openmanager_create_task` | Create a task with an idempotency key |
| `openmanager_complete_task` | Complete a task idempotently |
| `openmanager_update_focus` | Update outcome, next action, and blocker |
| `openmanager_propose_memory` | Add a candidate for later review; never writes durable memory directly |

Read operations are immediate. Persistent writes ask for approval in DSH Web and fail closed when an interactive approval responder is unavailable.

Current verified preview baseline: DSH `0.1.0-rc.6`. The status control marks an exact match as verified and shows non-blocking guidance for older or newer previews. Re-run `node cli.js dsh setup` after preview upgrades.

## Feedback

Use the [DSH integration feedback form](https://github.com/Adkid-Zephyr/OpenManager/issues/new?template=deepseek-harness.yml) for session handoff, OM panel, context capsule, setup, or compatibility problems. Attach sanitized `openmanager dsh doctor` output only—never credentials, private paths, or conversation content.

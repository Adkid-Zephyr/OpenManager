---
name: openmanager
description: Run OpenManager as a local project-continuity and controlled-memory workspace for OpenClaw. Use it to resume long-running projects, expose one next action, and review durable memory candidates.
metadata:
  openclaw:
    requires:
      bins:
        - node
        - openclaw
---

# OpenManager

Use OpenManager when an OpenClaw user needs stable boundaries across long-running projects and wants explicit control over durable memory.

## Start

```bash
npm install
npm start
```

Open `http://127.0.0.1:3456/`.

## Recommended Workflow

1. Create or select the real project.
2. Keep the project pulse limited to an outcome, one next action, and an optional blocker.
3. Review extracted decisions, constraints, todos, and preferences in the memory inbox.
4. Approve only information that will still matter in future work.
5. Use **Start progressing** to invoke OpenClaw with the project pulse and approved memory.

## Boundaries

- OpenManager owns project continuity and controlled memory.
- OpenClaw owns Skills, Cron, plugins, models, agents, and runtime administration.
- `/classic.html` is available for legacy advanced controls.

## Runtime Data

Data is local and defaults to the configured OpenClaw workspace under `projects/`. Override it with `OPENMANAGER_WORKSPACE_DIR` when needed.

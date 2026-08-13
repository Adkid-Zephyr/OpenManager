---
name: openmanager
description: Run OpenManager as a local project-continuity and controlled-memory workspace across Hermes, OpenClaw, Codex, and future compatible agent harnesses.
metadata:
  openclaw:
    requires:
      bins:
        - node
---

# OpenManager

Use OpenManager when an AI-agent user needs stable boundaries across long-running projects and wants explicit control over durable memory.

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
5. Use **Start progressing** to invoke the selected harness with the project pulse and approved memory.

## Boundaries

- OpenManager owns project continuity, harness selection, and controlled memory.
- Hermes, OpenClaw, Codex, or another registered harness owns model credentials, tools, and runtime administration.
- Never store API keys in project settings. Configure them in the harness itself.
- `/classic.html` is available for legacy advanced controls.

## Runtime Data

Data is local and defaults to `~/.openmanager/workspace/projects/`. Existing OpenClaw-backed data is detected and reused without copying. Override it with `OPENMANAGER_WORKSPACE_DIR` when needed.

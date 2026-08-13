# Regression Checklist

## Automated Core Loop

`npm run regression` verifies:

- focused root page and registered harness sync state load
- project creation
- external workspace validation and DSH-first simple onboarding
- project outcome, next action, and blocker persist
- task add and complete
- session fact extraction creates a memory candidate
- user approval writes idempotent durable memory
- project description editing
- one-click resume saves the user intent and completes a mocked harness run
- `/classic.html` remains available
- cross-project memory preview, commit, and undo
- portable backup preview, restore, archive, and archive restore

## Unit And Safety

`npm run unit` verifies memory candidate identity, approval idempotency, harness validation, workspace-path validation, portable bundle schema/path safety, OpenClaw parsing utilities, project focus normalization, and unsafe project-name rejection.

## Manual Release Pass

Before release, verify once with a real supported local harness:

- sync shows the installed version, memory status, and session count
- an existing pre-v2 project opens with an empty compatible focus
- “开始推进” invokes the selected runtime and persists the result
- approved shared memory appears in the next run context
- a recent session opens the correct Classic conversation
- renaming a project with an existing destination refuses without deleting data
- archiving a project asks for confirmation, preserves external code, and can be restored
- layout remains usable at desktop and narrow widths

## Release Commands

```bash
npm run typecheck
npm test
```

# Regression Checklist

## Automated Core Loop

`npm run regression` verifies:

- focused root page and registered harness sync state load
- project creation
- project outcome, next action, and blocker persist
- task add and complete
- session fact extraction creates a memory candidate
- user approval writes idempotent durable memory
- project description editing
- one-click resume saves the user intent and completes a mocked harness run
- `/classic.html` remains available

## Unit And Safety

`npm run unit` verifies memory candidate identity, approval idempotency, harness validation, OpenClaw parsing utilities, project focus normalization, and unsafe project-name rejection.

## Manual Release Pass

Before release, verify once with a real supported local harness:

- sync shows the installed version, memory status, and session count
- an existing pre-v2 project opens with an empty compatible focus
- “开始推进” invokes the selected runtime and persists the result
- approved shared memory appears in the next run context
- a recent session opens the correct Classic conversation
- renaming a project with an existing destination refuses without deleting data
- deleting a project asks for confirmation and only removes its managed directory
- layout remains usable at desktop and narrow widths

## Release Commands

```bash
npm run typecheck
npm test
```

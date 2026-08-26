# OpenManager v0.1.0

First public release of OpenManager.

## Highlights

- Local-first project workspace manager for OpenClaw
- Native DeepSeek Harness session handoff—DSH owns chat and execution
- Native DSH project panel for focus, task completion, and memory review
- Bounded `AGENTS.md` continuity capsule with approved memory only
- In-workbench DSH setup, compatibility diagnosis, and on-demand Web startup
- Project memory plus session memory layering
- Task and file management inside each project
- OpenClaw agent binding and model configuration
- Skills and Cron control panels
- Optional local Codex execution path
- Built-in user manual
- GitHub-ready documentation in English and Chinese

## Best For

- DeepSeek Harness or OpenClaw users handling multiple ongoing projects
- People who want one workspace per project instead of one giant chat log
- Users who care about keeping memory, tasks, and uploads together
- Users who want a repo that another coding agent can clone and deploy locally with minimal setup

## Deploy

### Requirements

- Node.js 20+
- At least one local executor; DSH `0.1.0-rc.6` is the currently verified DSH baseline

### Quick start

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm start
```

Then open:

```text
http://127.0.0.1:3456/
```

Manual:

```text
http://127.0.0.1:3456/manual.html
```

For DeepSeek Harness:

```bash
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh setup
```

Then use the compact `DSH` status control in the OpenManager header. DSH Web starts automatically when a DSH-backed project session opens.

### One-click prompt for OpenClaw

```text
Clone https://github.com/Adkid-Zephyr/OpenManager.git, install dependencies, start the local server, verify http://127.0.0.1:3456/ and http://127.0.0.1:3456/manual.html both load, then tell me how to keep it running and how to reopen it later.
```

## Known Limitations

- Local tool only, no multi-user auth
- DSH is a developer preview; versions newer than the verified baseline are allowed but reported as unverified
- An externally started stale DSH Web process must be restarted manually after installing or upgrading the browser plugin
- Some convenience features assume a desktop environment
- Skills and Cron affect the user's OpenClaw runtime, not just this repo

## Safety Notes

- Default host is `127.0.0.1`
- Browser API access is restricted to the local OpenManager origin by default
- DSH/OpenManager bridge URLs are loopback-only and contain no embedded credentials
- Durable DSH tool writes request confirmation and pending memory never enters model context
- Runtime data lives in the OpenManager workspace, not in the repository

# Project Map

## Product Pages

- `/` — focused project continuity workspace
- `/classic.html` — compatibility UI for full conversation and legacy advanced controls
- `/manual.html` — concise local product guide

## Frontend

```text
frontend/
├── index.html                  # focused app shell
├── classic.html                # legacy app shell
├── manual.html
└── src/
    ├── main.ts                 # focused entry
    ├── focus-app.ts            # focused UI behavior
    ├── focus.css
    ├── classic.ts              # compatibility entry
    ├── lib/api-client.ts
    └── legacy/                 # full conversation and advanced UI
```

The focused app deliberately stays DOM-driven and small. Classic retains the modularized older experience without making it the default product surface.

## Backend

```text
backend/
├── context.js                  # neutral workspace + legacy OpenClaw migration
├── server.js                   # HTTP/static entry
├── lib/
│   ├── memory-store.js         # raw/hot/facts/summary storage
│   ├── harness-registry.js     # allowlisted runtime adapters and probes
│   ├── project-pulse.js        # focus and controlled-memory rules
│   ├── project-bundle.js       # validated portable backup format
│   ├── memory-transfer.js      # previewable and undoable memory migration
│   ├── workspace-path.js       # external code-folder validation
│   └── project-template.js
└── routes/
    ├── pulse.js                # focused aggregate API + review endpoint
    ├── integrations.js         # DSH profiles, Cordis bundle, Web diagnostics
    ├── projects.js
    ├── sessions.js
    ├── tasks.js
    ├── openclaw.js
    ├── files.js
    └── system.js
```

## Core Request Flow

```mermaid
flowchart LR
  A["focus-app.ts"] --> B["pulse.js"]
  B --> C[".project.json"]
  B --> D["memory-store.js"]
  D --> E["Memory inbox"]
  A --> F["openclaw.js"]
  C --> F
  E -->|"approved shared.md"| F
  F --> G["DSH / Hermes / OpenClaw / Codex"]
```

## Build And Verification

- `npm run build` — Vite build plus compatibility copies
- `npm run typecheck` — TypeScript check
- `npm run unit` — pure logic and safety assertions
- `npm run smoke` — static/API startup check
- `npm run regression` — focused browser product loop
- `npm test` — release-minimum suite

# OpenManager for DeepSeek Harness

This directory is the native Cordis integration shipped by OpenManager. It keeps the product boundary deliberately small:

- DSH owns conversation, model selection, tools, Trajectory, permissions, and sub-agents.
- OpenManager owns projects, focus, tasks, reviewed memory, and cross-session continuity.
- A bounded block in the project `AGENTS.md` carries continuity into DSH's native context injection.
- A native DSH UI Slot shows the mapped project's current state and explicit task/memory actions.

There is no iframe, second chat implementation, message mirroring, or credential proxy.

## Try it from the repository

```bash
npm install
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh setup
npm start
```

Open `http://127.0.0.1:3456`, choose **DeepSeek Harness** for a project, create a session, and click **Continue in DSH ↗**. OpenManager starts DSH Web on demand. The header's **DSH** control exposes setup and diagnostics without requiring terminal commands for normal use.

## Plugin structure

| File | Responsibility |
| --- | --- |
| `cordis.patch.yml` | Adds the OpenManager service, tools, and browser client to DSH profiles |
| `provider.js` | Declares the Cordis service and validates its local-only configuration |
| `service.js` | Calls the loopback OpenManager API with bounded timeouts |
| `tools.js` | Registers read/write tools; durable writes request confirmation |
| `client-host.js` | Declares the browser plugin package entry |
| `client.js` | Performs native session handoff and renders the mapped-project Slot panel |

## Safety invariants

- API and Web URLs must be loopback URLs without embedded credentials.
- Handoff payloads travel in a URL fragment and are removed after use.
- Persistent DSH tool writes fail closed when no approval responder exists.
- Pending or rejected memory is never added to the context capsule.
- User-owned `AGENTS.md` content outside OpenManager markers is preserved.

## Compatibility

The currently verified preview baseline is DSH `0.1.0-rc.6`. Newer previews are allowed but reported as unverified until the full test and browser acceptance suite has been rerun.

Full documentation: [English](../../docs/deepseek-harness.md) · [中文](../../docs/deepseek-harness.zh-CN.md)

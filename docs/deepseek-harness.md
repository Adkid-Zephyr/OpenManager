# DeepSeek Harness × OpenManager

OpenManager is both a DeepSeek Harness adapter and a native DSH Cordis plugin bundle.

- **OpenManager → DSH:** select `DeepSeek Harness` in a project. The lightweight workbench invokes `dsh --profile headless` with the current request and bounded project context.
- **DSH → OpenManager:** install the OpenManager bundle into DSH. DSH Web gains project pulse, task, focus, and memory-inbox tools.

This deliberately does not replace the DSH Web UI. DSH already owns the agent loop, model settings, credentials, tools, skills, sandbox, approvals, sessions, trajectory, and full agent interface. OpenManager adds the smaller product surface DSH does not try to be: cross-harness project focus, one next action, lightweight tasks, resumable work history, and user-curated durable memory.

## Install from source

Requirements: Node.js 20+, pnpm on `PATH`, and the official DSH preview CLI.

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh install
node cli.js dsh doctor
```

`dsh install` installs the local checkout into the `web` and `headless` profiles through DSH's official `plugin` command. To target one profile:

```bash
node cli.js dsh install web
node cli.js dsh install headless
```

For an npm installation, use `openmanager dsh install` instead of `node cli.js ...`.

## Run

Use two terminals:

```bash
# Terminal 1
npm start

# Terminal 2
dsh web
```

OpenManager is at `http://127.0.0.1:3456`; DSH Web is at `http://127.0.0.1:3080`.

If OpenManager uses a different loopback port, set the same URL before launching DSH:

```bash
OPENMANAGER_URL=http://127.0.0.1:4567 dsh web
```

The plugin rejects non-loopback URLs and credentials embedded in URLs. The OpenManager integration API also accepts origin-less plugin calls only from loopback while the server itself is loopback-bound.

## Tools

| Tool | Effect | Approval |
| --- | --- | --- |
| `openmanager_read_pulse` | Reads focus, tasks, sessions, and pending memory | No persistent write |
| `openmanager_create_task` | Creates one task with an idempotency key | Required |
| `openmanager_complete_task` | Idempotently marks one task complete | Required |
| `openmanager_update_focus` | Updates outcome, next action, and blocker | Required |
| `openmanager_propose_memory` | Adds a candidate to the review inbox | Required |

`openmanager_propose_memory` never writes directly to durable shared memory. The user must still approve the candidate in OpenManager. Mutating calls are idempotent, and DSH logs the approval decision and tool result in its session event stream.

DSH Web has an interactive approval answerer. The one-shot headless profile does not; therefore mutating OpenManager tools fail closed there, while read-only project inspection continues to work.

## Architecture and the Cordis paper

The integration follows the model in the [Cordis paper](https://github.com/cordiverse/paper):

1. `provider.js` is the **Service Provider**. It provides `ctx.openManager`, and Cordis owns the service lifetime.
2. `tools.js` is the **Service Consumer**. Its declared `inject` dependencies make availability reactive rather than relying on load order.
3. Tool registrations and event listeners are Cordis effects, so unloading the bundle removes the runtime capability completely.
4. OpenManager's files and HTTP commits are outside the Cordis runtime boundary. Unloading a plugin cannot undo a completed external write. Those operations therefore use explicit approval, idempotency, validation, and an append/review workflow instead of claiming automatic rollback.

In short: Cordis provides temporal and spatial composability inside DSH; OpenManager provides explicit transaction boundaries for persistent project state outside DSH.

## Plugin layout

```text
integrations/deepseek-harness/
├── cordis.patch.yml   # DSH bundle layer
├── provider.js        # ctx.openManager Service Provider
├── service.js         # loopback HTTP client
└── tools.js           # Service Consumer and approval policy
```

The package manifest declares the bundle with:

```json
{
  "dsh": {
    "bundle": {
      "patch": "./integrations/deepseek-harness/cordis.patch.yml"
    }
  }
}
```

## Troubleshooting

Run:

```bash
node cli.js dsh doctor
```

- **DSH CLI not found:** install `@deepseek-ai/dsh`, or set `OPENMANAGER_DSH_BIN` to the executable.
- **Plugin missing from a profile:** rerun `node cli.js dsh install web`.
- **OpenManager API offline:** start OpenManager first and keep its URL loopback-only.
- **A headless write was rejected:** expected; use DSH Web for an interactive approval or make the change in OpenManager.
- **Preview API drift:** this integration is verified against DSH `0.1.0-rc.6`; rerun the test suite and isolated boot check when upgrading.

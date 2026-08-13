# Harness adapters

OpenManager keeps projects, focus, sessions, tasks, and approved memory independent from the agent that executes a turn. A project selects an allowlisted adapter in `.project.json`:

```json
{
  "schemaVersion": 3,
  "harness": {
    "id": "hermes",
    "provider": "deepseek",
    "model": "deepseek-v4-pro",
    "reasoning": "none",
    "transport": "local"
  }
}
```

Never put an API key in this file. OpenManager passes only non-secret provider/model choices; authentication stays in the harness's own local credential store.

## Supported adapters

| Adapter | Execution contract | Notes |
| --- | --- | --- |
| `auto` | chooses installed Hermes, then OpenClaw, Codex, or DSH | Preserves the historical default order; select DSH explicitly for a DSH project |
| `deepseek-harness` | `dsh --profile headless "<task>"` | Model, credentials, tools, and permission mode stay in DSH |
| `hermes` | `hermes -z ... --in <project>` | One-shot execution; OpenManager owns session continuity |
| `openclaw` | `openclaw agent ... --json` | Legacy Gateway projects stay on Gateway; new local configs use `--local` |
| `codex` | `codex exec ... --json --ephemeral` | Local project execution compatibility |

The registry never accepts an arbitrary command from project data. Binary overrides are administrator environment variables: `OPENMANAGER_DSH_BIN`, `OPENMANAGER_HERMES_BIN`, `OPENMANAGER_OPENCLAW_BIN`, and `OPENMANAGER_CODEX_BIN`.

## DeepSeek Harness

Install the official preview CLI, then select `DeepSeek Harness` for a project. OpenManager calls DSH's shipped `headless` profile and sends only the current request plus bounded project continuity context.

```bash
npm install -g @deepseek-ai/dsh@latest
dsh --version
```

Configure model routes and credentials in DSH itself. OpenManager disables its provider/model inputs when DSH is selected because DSH is the sole source of truth for those settings.

OpenManager also provides a Cordis plugin bundle for the opposite direction—using OpenManager tools from DSH Web. Follow [the native DSH integration guide](./deepseek-harness.md).

## DeepSeek V4 Pro

DeepSeek's official API model ID is `deepseek-v4-pro`.

### Hermes

Install and configure Hermes using its official CLI, then select `hermes`, provider `deepseek`, and model `deepseek-v4-pro` in OpenManager:

```bash
curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash
hermes auth add deepseek --type api-key
hermes config set model.provider deepseek
hermes config set model.model deepseek-v4-pro
hermes config set model.base_url https://api.deepseek.com/v1
```

### OpenClaw

Install OpenClaw and its official DeepSeek provider, then select `openclaw` and model `deepseek/deepseek-v4-pro`:

```bash
npm install -g openclaw@latest
openclaw plugins install @openclaw/deepseek-provider
openclaw onboard
openclaw config set agents.defaults.model.primary '"deepseek/deepseek-v4-pro"' --strict-json
```

## Compatibility

Projects created before schema version 3 do not need a bulk migration:

- `runtime: "gateway"` maps to OpenClaw Gateway.
- `runtime: "local"` maps to Codex CLI.
- the first settings save writes an explicit schema-3 harness object.

New data defaults to `~/.openmanager/workspace`. If the legacy OpenClaw workspace already contains OpenManager projects, it is reused in place.

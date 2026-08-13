import { existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { runCommand } from './openclaw-cli.js';

export const HARNESS_IDS = Object.freeze(['auto', 'openclaw', 'hermes', 'codex']);

const DEFINITIONS = Object.freeze({
  openclaw: {
    id: 'openclaw',
    label: 'OpenClaw',
    description: 'OpenClaw agent 与 Gateway 兼容适配器',
    command: process.env.OPENMANAGER_OPENCLAW_BIN || 'openclaw',
    versionArgs: ['--version']
  },
  hermes: {
    id: 'hermes',
    label: 'Hermes Agent',
    description: 'Nous Research Hermes Agent 一次性执行适配器',
    command: process.env.OPENMANAGER_HERMES_BIN || resolveHermesCommand(),
    versionArgs: ['--version']
  },
  codex: {
    id: 'codex',
    label: 'Codex CLI',
    description: '本地 Codex 项目执行适配器',
    command: process.env.OPENMANAGER_CODEX_BIN || 'codex',
    versionArgs: ['--version']
  }
});
const STATUS_CACHE_MS = 15_000;
let statusCache = null;

function resolveHermesCommand() {
  const home = process.env.HOME || homedir();
  const candidates = [
    join(home, '.local', 'bin', 'hermes'),
    join(home, '.hermes', 'hermes-agent', 'venv', 'bin', 'hermes')
  ];
  return candidates.find((candidate) => existsSync(candidate)) || 'hermes';
}

function normalizeOptionalSetting(value, field, maxLength = 200) {
  if (value === null || value === undefined || value === '') return null;
  const normalized = String(value).trim();
  if (!normalized || normalized.length > maxLength || /[\u0000-\u001f\u007f]/.test(normalized)) {
    throw new Error(`${field} 包含无效字符或长度超限`);
  }
  if (/^(sk-|key-|token-)/i.test(normalized)) {
    throw new Error(`${field} 不能包含 API key；请把凭据留在执行器自己的本地配置中`);
  }
  return normalized;
}

export function normalizeHarnessConfig(projectConfig = {}) {
  const explicit = projectConfig?.harness && typeof projectConfig.harness === 'object';
  const requestedId = explicit
    ? String(projectConfig.harness.id || 'auto').trim().toLowerCase()
    : projectConfig?.runtime === 'local'
      ? 'codex'
      : 'openclaw';
  const id = HARNESS_IDS.includes(requestedId) ? requestedId : 'auto';

  return {
    id,
    provider: normalizeOptionalSetting(explicit ? projectConfig.harness.provider : null, 'provider', 80),
    model: normalizeOptionalSetting(explicit ? projectConfig.harness.model : projectConfig.model, 'model'),
    reasoning: ['none', 'low', 'medium', 'high'].includes(projectConfig?.harness?.reasoning)
      ? projectConfig.harness.reasoning
      : null,
    transport: explicit
      ? projectConfig?.harness?.transport === 'gateway' ? 'gateway' : 'local'
      : projectConfig?.runtime === 'local' ? 'local' : 'gateway'
  };
}

export function validateHarnessConfig(value = {}) {
  const id = String(value?.id || 'auto').trim().toLowerCase();
  if (!HARNESS_IDS.includes(id)) {
    throw new Error(`不支持的执行器：${id}`);
  }
  return normalizeHarnessConfig({ harness: { ...value, id } });
}

export function getHarnessDefinition(id) {
  return DEFINITIONS[id] || null;
}

export async function probeHarness(id) {
  const definition = getHarnessDefinition(id);
  if (!definition) return null;

  try {
    const result = await runCommand(definition.command, definition.versionArgs, {
      timeout: 8000,
      env: { ...process.env, HOME: process.env.HOME }
    });
    return {
      ...definition,
      installed: true,
      version: result.stdout.trim() || result.stderr.trim() || 'installed'
    };
  } catch (error) {
    return {
      ...definition,
      installed: false,
      version: null,
      error: error.code === 'ENOENT' ? '未安装或不在 PATH 中' : error.message
    };
  }
}

export async function listHarnesses(options = {}) {
  if (!options.refresh && statusCache && Date.now() - statusCache.cachedAt < STATUS_CACHE_MS) {
    return statusCache.value;
  }
  const adapters = await Promise.all(['openclaw', 'hermes', 'codex'].map(probeHarness));
  const recommended = adapters.find((adapter) => adapter.id === 'hermes' && adapter.installed)
    || adapters.find((adapter) => adapter.id === 'openclaw' && adapter.installed)
    || adapters.find((adapter) => adapter.id === 'codex' && adapter.installed)
    || null;

  const value = {
    connected: adapters.some((adapter) => adapter.installed),
    checkedAt: new Date().toISOString(),
    recommended: recommended?.id || null,
    adapters,
    planned: [
      {
        id: 'deepseek-harness',
        label: 'DeepSeek Harness',
        status: 'awaiting-official-release',
        description: '待官方发布稳定 CLI 契约后接入；当前不会执行第三方同名命令'
      }
    ]
  };
  statusCache = { cachedAt: Date.now(), value };
  return value;
}

export async function resolveHarness(projectConfig = {}) {
  const config = normalizeHarnessConfig(projectConfig);
  if (config.id !== 'auto') {
    return { ...config, definition: getHarnessDefinition(config.id) };
  }

  const status = await listHarnesses();
  const id = status.recommended;
  if (!id) {
    throw new Error('没有可用执行器；请安装 Hermes、OpenClaw 或 Codex CLI');
  }
  return { ...config, id, definition: getHarnessDefinition(id), resolvedFrom: 'auto' };
}

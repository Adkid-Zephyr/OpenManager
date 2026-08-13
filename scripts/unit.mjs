import assert from 'node:assert/strict';

import { filterAvailableModels, parseOpenClawLogLines, runCommand } from '../backend/lib/openclaw-cli.js';
import { PROJECTS_DIR, validateProjectName, resolveProjectChild } from '../backend/context.js';
import { isIntegrationRoute } from '../backend/lib/router.js';
import {
  appendApprovedMemory,
  buildMemoryCandidates,
  memoryCandidateId,
  normalizeFocus
} from '../backend/lib/project-pulse.js';
import { normalizeHarnessConfig, validateHarnessConfig } from '../backend/lib/harness-registry.js';
import { normalizeWorkspacePath } from '../backend/lib/workspace-path.js';
import { projectBundleSummary, validateProjectBundle } from '../backend/lib/project-bundle.js';
import { OpenManagerService } from '../integrations/deepseek-harness/service.js';
import { apply as applyOpenManagerTools } from '../integrations/deepseek-harness/tools.js';

const logs = parseOpenClawLogLines('{"time":"2026-01-01","0":"ready","_meta":{"logLevelName":"DEBUG"}}\nplain line\n');
assert.equal(logs.length, 2);
assert.equal(logs[0].message, 'plain line');
assert.equal(logs[1].level, 'DEBUG');

const models = filterAvailableModels({ models: [{ key: 'a' }, { key: 'b', missing: true }] });
assert.deepEqual(models.map((model) => model.key), ['a']);

const result = await runCommand(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], { input: 'safe stdin' });
assert.equal(result.stdout, 'safe stdin');

assert.deepEqual(normalizeFocus({ outcome: ' Ship ', nextAction: ' Test ', blocker: '' }), {
  outcome: 'Ship',
  nextAction: 'Test',
  blocker: '',
  updatedAt: null
});

const rawCandidate = { type: 'decision', text: 'Keep project memory user-controlled.', sourceSession: 's1' };
const candidateId = memoryCandidateId(rawCandidate);
const candidates = buildMemoryCandidates([
  {
    id: 's1',
    name: 'Discovery',
    facts: { items: [{ type: 'decision', text: rawCandidate.text, time: '2026-01-01T00:00:00Z' }] }
  }
]);
assert.equal(candidates[0].id, candidateId);
assert.equal(candidates[0].status, 'pending');

const approved = appendApprovedMemory('# Project\n', { ...rawCandidate, id: candidateId });
assert.match(approved, /已确认记忆/);
assert.equal(appendApprovedMemory(approved, { ...rawCandidate, id: candidateId }), approved);
assert.equal(validateProjectName('产品连续性'), '产品连续性');
assert.throws(() => validateProjectName('../outside'), /项目名称无效/);
assert.throws(() => validateProjectName('broken?query'), /项目名称无效/);
assert.equal(resolveProjectChild(`${PROJECTS_DIR}/safe-test`, 'uploads'), `${PROJECTS_DIR}/safe-test/uploads`);
assert.throws(() => resolveProjectChild(`${PROJECTS_DIR}/safe-test`, '../outside'), /超出/);

assert.deepEqual(normalizeHarnessConfig({ runtime: 'local', model: 'gpt-5' }), {
  id: 'codex',
  provider: null,
  model: 'gpt-5',
  reasoning: null,
  transport: 'local'
});
assert.equal(validateHarnessConfig({ id: 'hermes', provider: 'deepseek', model: 'deepseek-v4-pro' }).id, 'hermes');
assert.equal(validateHarnessConfig({ id: 'openclaw', model: 'deepseek/deepseek-v4-pro' }).transport, 'local');
assert.throws(() => validateHarnessConfig({ id: 'shell' }), /不支持的执行器/);
assert.throws(() => validateHarnessConfig({ id: 'hermes', model: 'sk-not-a-model' }), /不能包含 API key/);
assert.equal(await normalizeWorkspacePath(process.cwd()), process.cwd());
assert.equal(await normalizeWorkspacePath(''), null);
await assert.rejects(() => normalizeWorkspacePath('relative/project'), /完整路径/);
await assert.rejects(() => normalizeWorkspacePath('/openmanager/path/does/not/exist'), /不存在/);
const portableBundle = validateProjectBundle({
  format: 'openmanager.project',
  schemaVersion: 1,
  exportedAt: '2026-08-14T00:00:00.000Z',
  project: {
    name: 'Portable project',
    description: 'Moves without secrets or source code.',
    focus: { outcome: 'Ship', nextAction: 'Test', blocker: '' },
    harness: { id: 'deepseek-harness', transport: 'local' },
    currentSession: 'session-1'
  },
  tasks: { items: [{ id: 1, description: 'Validate restore', completed: false }] },
  sessions: [{ id: 'session-1', name: 'First pass', entries: [{ type: 'user', text: 'Start' }] }],
  memory: {
    shared: '# Shared',
    approvedItems: [{ type: 'decision', text: 'Keep it reversible.' }],
    pendingItems: [],
    reviewItems: {}
  }
});
assert.deepEqual(projectBundleSummary(portableBundle), {
  name: 'Portable project',
  description: 'Moves without secrets or source code.',
  sessions: 1,
  messages: 1,
  tasks: 1,
  approvedMemory: 1,
  pendingMemory: 0,
  reviewedMemory: 0,
  exportedAt: '2026-08-14T00:00:00.000Z'
});
assert.throws(() => validateProjectBundle({ format: 'unknown', schemaVersion: 1 }), /不支持/);
assert.throws(() => validateProjectBundle({
  ...portableBundle,
  sessions: [{ id: '../escape', entries: [] }]
}), /会话 ID 无效/);

assert.deepEqual(validateHarnessConfig({
  id: 'deepseek-harness',
  provider: 'ignored',
  model: 'ignored',
  reasoning: 'high'
}), {
  id: 'deepseek-harness',
  provider: null,
  model: null,
  reasoning: null,
  transport: 'local'
});
assert.equal(isIntegrationRoute('/api/projects/demo/pulse'), true);
assert.equal(isIntegrationRoute('/api/projects/demo/tasks/7/complete'), true);
assert.equal(isIntegrationRoute('/api/projects/demo/memory/shared'), false);

const originalFetch = globalThis.fetch;
let requestedUrl = '';
let requestedOptions = null;
globalThis.fetch = async (url, options) => {
  requestedUrl = String(url);
  requestedOptions = options;
  return new Response(JSON.stringify({ success: true, task: { id: 1 } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};
try {
  const service = new OpenManagerService({ baseUrl: 'http://127.0.0.1:3456', requestTimeoutMs: 15000 });
  const created = await service.createTask('中文 项目', 'Ship it', 'stable-1');
  assert.equal(created.task.id, 1);
  assert.equal(requestedUrl, 'http://127.0.0.1:3456/api/projects/%E4%B8%AD%E6%96%87%20%E9%A1%B9%E7%9B%AE/tasks');
  assert.deepEqual(JSON.parse(requestedOptions.body), { description: 'Ship it', idempotencyKey: 'stable-1' });
  assert.throws(
    () => new OpenManagerService({ baseUrl: 'https://example.com', requestTimeoutMs: 15000 }),
    /loopback/
  );
} finally {
  globalThis.fetch = originalFetch;
}

const registeredTools = [];
let preExecute;
const fakeOpenManager = {
  readPulse: async () => ({}),
  createTask: async () => ({}),
  completeTask: async () => ({}),
  updateFocus: async () => ({}),
  proposeMemory: async () => ({})
};
applyOpenManagerTools({
  tools: { register: (tool) => registeredTools.push(tool) },
  openManager: fakeOpenManager,
  on: (event, listener) => { if (event === 'tools/pre-execute') preExecute = listener; }
});
assert.deepEqual(registeredTools.map((tool) => tool.name), [
  'openmanager_read_pulse',
  'openmanager_create_task',
  'openmanager_complete_task',
  'openmanager_update_focus',
  'openmanager_propose_memory'
]);
assert.deepEqual(await preExecute({ name: 'openmanager_create_task' }, async () => ({ kind: 'allow' })), {
  kind: 'ask',
  reason: 'openmanager_create_task commits data outside the Cordis-revertible runtime boundary. Confirm this persistent OpenManager write.'
});
assert.deepEqual(await preExecute({ name: 'openmanager_read_pulse' }, async () => ({ kind: 'allow' })), { kind: 'allow' });

console.log('Unit checks passed.');

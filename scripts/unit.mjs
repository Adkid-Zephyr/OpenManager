import assert from 'node:assert/strict';

import { filterAvailableModels, parseOpenClawLogLines, runCommand } from '../backend/lib/openclaw-cli.js';
import { validateProjectName } from '../backend/context.js';
import {
  appendApprovedMemory,
  buildMemoryCandidates,
  memoryCandidateId,
  normalizeFocus
} from '../backend/lib/project-pulse.js';
import { normalizeHarnessConfig, validateHarnessConfig } from '../backend/lib/harness-registry.js';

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

console.log('Unit checks passed.');

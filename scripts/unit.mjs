import assert from 'node:assert/strict';

import { filterAvailableModels, parseOpenClawLogLines, runCommand } from '../backend/lib/openclaw-cli.js';

const logs = parseOpenClawLogLines('{"time":"2026-01-01","0":"ready","_meta":{"logLevelName":"DEBUG"}}\nplain line\n');
assert.equal(logs.length, 2);
assert.equal(logs[0].message, 'plain line');
assert.equal(logs[1].level, 'DEBUG');

const models = filterAvailableModels({ models: [{ key: 'a' }, { key: 'b', missing: true }] });
assert.deepEqual(models.map((model) => model.key), ['a']);

const result = await runCommand(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], { input: 'safe stdin' });
assert.equal(result.stdout, 'safe stdin');

console.log('Unit checks passed.');

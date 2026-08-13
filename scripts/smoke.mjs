import { spawn } from 'child_process';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { setTimeout as delay } from 'timers/promises';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4567);
const host = process.env.HOST || '127.0.0.1';
const workspaceDir = await mkdtemp(join(tmpdir(), 'openmanager-smoke-'));

const child = spawn(process.execPath, ['server.js'], {
  cwd: rootDir,
  env: {
    ...process.env,
    PORT: String(port),
    HOST: host,
    OPENMANAGER_WORKSPACE_DIR: workspaceDir
  },
  stdio: ['ignore', 'pipe', 'pipe']
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => {
  stdout += chunk.toString();
});
child.stderr.on('data', (chunk) => {
  stderr += chunk.toString();
});

async function waitForServer() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://${host}:${port}/api/health`);
      if (response.ok) {
        return response.json();
      }
    } catch {
      // retry
    }
    await delay(300);
  }
  throw new Error(`Server did not become ready.\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`);
}

try {
  const data = await waitForServer();
  if (data.status !== 'ok') {
    throw new Error(`Unexpected health payload: ${JSON.stringify(data)}`);
  }

  const appResponse = await fetch(`http://${host}:${port}/`);
  const manualResponse = await fetch(`http://${host}:${port}/manual.html`);
  if (!appResponse.ok || !manualResponse.ok) {
    throw new Error(`Static pages failed: app=${appResponse.status}, manual=${manualResponse.status}`);
  }

  const [appHtml, manualHtml] = await Promise.all([
    appResponse.text(),
    manualResponse.text()
  ]);

  if (!appHtml.includes('OpenManager') || !manualHtml.includes('OpenManager')) {
    throw new Error('Static pages did not return the expected OpenManager content.');
  }

  const baseUrl = `http://${host}:${port}`;
  const post = async (path, body = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const payload = await response.json();
    if (!response.ok || payload.error) throw new Error(payload.error || `HTTP ${response.status}`);
    return payload;
  };
  const project = encodeURIComponent('DSH smoke');
  await post('/api/projects', {
    name: 'DSH smoke',
    description: 'Verify the Cordis integration API.',
    harness: { id: 'deepseek-harness', transport: 'local' }
  });
  const task = await post(`/api/projects/${project}/tasks`, {
    description: 'Validate idempotent commits',
    idempotencyKey: 'smoke-task-1'
  });
  const repeatedTask = await post(`/api/projects/${project}/tasks`, {
    description: 'Validate idempotent commits',
    idempotencyKey: 'smoke-task-1'
  });
  if (task.task.id !== repeatedTask.task.id || repeatedTask.repeated !== true) {
    throw new Error('Task idempotency failed.');
  }
  const conflictingTask = await fetch(`${baseUrl}/api/projects/${project}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description: 'Different content', idempotencyKey: 'smoke-task-1' })
  });
  if (conflictingTask.ok) throw new Error('Task idempotency conflict was not rejected.');
  const completed = await post(`/api/projects/${project}/tasks/${task.task.id}/complete`);
  const repeatedCompletion = await post(`/api/projects/${project}/tasks/${task.task.id}/complete`);
  if (completed.repeated !== false || repeatedCompletion.repeated !== true) {
    throw new Error('Task completion idempotency failed.');
  }
  await post(`/api/projects/${project}/focus`, {
    outcome: 'Validated integration',
    nextAction: 'Document it',
    blocker: ''
  });
  const repeatedFocus = await post(`/api/projects/${project}/focus`, {
    outcome: 'Validated integration',
    nextAction: 'Document it',
    blocker: ''
  });
  if (repeatedFocus.repeated !== true) throw new Error('Focus idempotency failed.');
  const candidateBody = {
    type: 'decision',
    text: 'Keep persistent writes explicit and reviewable.',
    sourceSession: 'dsh-smoke',
    sourceName: 'DeepSeek Harness',
    idempotencyKey: 'smoke-memory-1'
  };
  const candidate = await post(`/api/projects/${project}/memory/candidates`, candidateBody);
  const repeatedCandidate = await post(`/api/projects/${project}/memory/candidates`, candidateBody);
  if (candidate.candidate.id !== repeatedCandidate.candidate.id || repeatedCandidate.repeated !== true) {
    throw new Error('Memory candidate idempotency failed.');
  }
  const conflictingCandidate = await fetch(`${baseUrl}/api/projects/${project}/memory/candidates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...candidateBody, text: 'Different content.' })
  });
  if (conflictingCandidate.ok) throw new Error('Memory idempotency conflict was not rejected.');

  console.log(`Smoke test passed on http://${host}:${port}`);
} finally {
  child.kill('SIGTERM');
  await rm(workspaceDir, { recursive: true, force: true });
}

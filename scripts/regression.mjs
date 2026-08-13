import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4571);
const host = process.env.HOST || '127.0.0.1';
const baseUrl = `http://${host}:${port}`;
const workspaceDir = await mkdtemp(join(tmpdir(), 'openmanager-regression-'));
const child = spawn(process.execPath, ['server.js'], {
  cwd: rootDir,
  env: { ...process.env, PORT: String(port), HOST: host, OPENMANAGER_WORKSPACE_DIR: workspaceDir },
  stdio: ['ignore', 'pipe', 'pipe']
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

async function waitForServer() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return response.json();
    } catch {
      // The server is still starting.
    }
    await delay(250);
  }
  throw new Error(`Server did not become ready.\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`);
}

async function apiJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const data = await response.json();
  if (!response.ok || data?.error) throw new Error(`API ${path} failed: ${data?.error || response.status}`);
  return data;
}

const postJson = (path, payload = {}) => apiJson(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});

assert.equal((await waitForServer()).status, 'ok');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const projectName = '产品连续性';
let runPolls = 0;

await page.route(/\/api\/harnesses\/sync$/, (route) => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    connected: true,
    recommended: 'deepseek-harness',
    adapters: [
      { id: 'deepseek-harness', label: 'DeepSeek Harness', installed: true, version: '0.1.0-rc.6' },
      { id: 'hermes', label: 'Hermes Agent', installed: true, version: 'v0.20.0' },
      { id: 'openclaw', label: 'OpenClaw', installed: true, version: '2026.7.1-2' }
    ],
    checkedAt: new Date().toISOString()
  })
}));
await page.route(/\/api\/harnesses\/chat\/start$/, (route) => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ runId: 'regression-run' })
}));
await page.route(/\/api\/harnesses\/chat\/runs\/regression-run(?:\?.*)?$/, (route) => {
  runPolls += 1;
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(runPolls > 1
      ? { done: true, status: 'completed', result: { response: '已根据唯一下一步开始推进。' } }
      : { done: false, status: 'working', events: [] })
  });
});

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /每次回来/ }).waitFor();
  await page.getByText('DeepSeek Harness 已就绪').waitFor();

  await page.getByRole('button', { name: '＋ 新建项目' }).click();
  await page.locator('#newProjectName').fill(projectName);
  await page.locator('#newProjectDesc').fill('让用户每次回来都能立刻继续。');
  await page.locator('#createProjectModal .btn.primary').click();
  await page.locator('#projectTitle').getByText(projectName).waitFor();
  assert.equal(await page.locator('#emptyState').isVisible(), false);
  assert.equal(await page.locator('#runPanel').isVisible(), false);
  assert.equal(await page.locator('#dshWelcome').isVisible(), true);

  await page.getByRole('button', { name: '项目设置' }).click();
  await page.locator('#projectManagerModal .advanced-settings summary').click();
  await page.locator('#manageProjectHarness').selectOption('deepseek-harness');
  assert.equal(await page.locator('#manageProjectProvider').isDisabled(), true);
  assert.equal(await page.locator('#manageProjectModel').isDisabled(), true);
  await page.locator('#projectManagerModal .btn.subtle').click();

  await page.locator('#outcomeInput').fill('交付一个可信赖的跨 Agent 项目连续性工作台');
  await page.locator('#nextActionInput').fill('完成可审核记忆闭环');
  await page.locator('#blockerInput').fill('旧测试仍绑定后台管理界面');
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/focus') && response.request().method() === 'POST'),
    page.getByRole('button', { name: '保存焦点' }).click()
  ]);
  const focusPulse = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/pulse`);
  assert.equal(focusPulse.project.focus.nextAction, '完成可审核记忆闭环');

  await page.locator('#quickTaskInput').fill('验证一键续接');
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith('/tasks') && response.request().method() === 'POST'),
    page.locator('.quick-add button').click()
  ]);
  await page.getByText('验证一键续接').waitFor();
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/toggle') && response.request().method() === 'POST'),
    page.locator('#taskList .check-button').click()
  ]);
  const tasks = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/tasks`);
  assert.equal(tasks.tasks[0].completed, true);

  const created = await postJson(`/api/projects/${encodeURIComponent(projectName)}/sessions`, { sessionName: '记忆审核' });
  await postJson(`/api/projects/${encodeURIComponent(projectName)}/sessions/${created.sessionId}/entries`, {
    entry: { type: 'assistant', text: '决定只保留用户确认后才写入长期记忆的内容。', time: new Date().toISOString() }
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('决定只保留用户确认后才写入长期记忆的内容。').first().waitFor();
  assert.equal(await page.locator('.memory-candidate').count(), 1);
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/memory/review') && response.request().method() === 'POST'),
    page.getByRole('button', { name: '确认记住' }).click()
  ]);
  await page.getByText('记忆已清爽').waitFor();
  const shared = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/memory/shared`);
  assert.ok(shared.content.includes('决定只保留用户确认后才写入长期记忆的内容。'));
  assert.ok(shared.content.includes('openmanager-memory:'));

  await postJson('/api/projects', {
    name: '迁移目标',
    description: '验证记忆迁移与项目恢复。',
    harness: { id: 'deepseek-harness', transport: 'local' }
  });
  const transferPreview = await postJson('/api/projects/%E8%BF%81%E7%A7%BB%E7%9B%AE%E6%A0%87/memory/transfer/preview', {
    sourceProject: projectName
  });
  assert.ok(transferPreview.transferable >= 1);
  const transfer = await postJson('/api/projects/%E8%BF%81%E7%A7%BB%E7%9B%AE%E6%A0%87/memory/transfer', {
    sourceProject: projectName
  });
  assert.ok(transfer.added >= 1);
  const migratedPulse = await apiJson('/api/projects/%E8%BF%81%E7%A7%BB%E7%9B%AE%E6%A0%87/pulse');
  assert.equal(migratedPulse.memory.pendingCount, transfer.added);
  const undone = await postJson(`/api/projects/%E8%BF%81%E7%A7%BB%E7%9B%AE%E6%A0%87/memory/transfer/${transfer.transferId}/undo`);
  assert.equal(undone.removed, transfer.added);

  const backup = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/export`);
  assert.equal(backup.export.format, 'openmanager.project');
  assert.ok(backup.summary.sessions >= 1);
  const backupPreview = await postJson('/api/projects/import/preview', {
    bundle: backup.export,
    name: '恢复副本'
  });
  assert.equal(backupPreview.nameAvailable, true);
  await postJson('/api/projects/import', { bundle: backup.export, name: '恢复副本' });
  const restoredPulse = await apiJson('/api/projects/%E6%81%A2%E5%A4%8D%E5%89%AF%E6%9C%AC/pulse');
  assert.equal(restoredPulse.project.name, '恢复副本');
  assert.equal(restoredPulse.project.focus.nextAction, '完成可审核记忆闭环');

  const archived = await apiJson('/api/projects/%E6%81%A2%E5%A4%8D%E5%89%AF%E6%9C%AC', { method: 'DELETE' });
  assert.equal(archived.archived, true);
  const archives = await apiJson('/api/projects/archive');
  assert.ok(archives.archives.some((item) => item.archiveId === archived.archiveId));
  await postJson(`/api/projects/archive/${archived.archiveId}/restore`, { name: '恢复副本' });
  assert.equal((await apiJson('/api/projects/%E6%81%A2%E5%A4%8D%E5%89%AF%E6%9C%AC/pulse')).project.name, '恢复副本');

  await postJson(`/api/projects/${encodeURIComponent(projectName)}/switch`);
  await page.reload({ waitUntil: 'networkidle' });

  await page.getByRole('button', { name: '项目设置' }).click();
  if (!await page.locator('#manageProjectHarness').isVisible()) {
    await page.locator('#projectManagerModal .advanced-settings summary').click();
  }
  await page.locator('#manageProjectDesc').fill('只做项目焦点、任务、会话与可控记忆。');
  await page.locator('#manageProjectHarness').selectOption('hermes');
  assert.equal(await page.locator('#manageProjectProvider').isDisabled(), false);
  await page.locator('#manageProjectProvider').fill('deepseek');
  await page.locator('#manageProjectModel').fill('deepseek-v4-pro');
  await page.locator('#projectManagerModal .btn.primary').click();
  await page.getByText('只做项目焦点、任务、会话与可控记忆。').waitFor();
  const harnessPulse = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/pulse`);
  assert.deepEqual(harnessPulse.project.harness, {
    id: 'hermes',
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    reasoning: null,
    transport: 'local'
  });

  await page.getByRole('button', { name: '继续推进 →' }).click();
  await page.getByText('已根据唯一下一步开始推进。').waitFor({ timeout: 10000 });
  const sessionMemory = await apiJson(`/api/projects/${encodeURIComponent(projectName)}/sessions/${created.sessionId}/memory`);
  assert.ok(sessionMemory.content.includes('当前最重要的下一步是：完成可审核记忆闭环'));

  await page.goto(`${baseUrl}/classic.html?project=${encodeURIComponent(projectName)}&session=${encodeURIComponent(created.sessionId)}`, {
    waitUntil: 'domcontentloaded'
  });
  await page.locator('#currentProjectTitle').getByText(projectName).waitFor({ timeout: 10000 });
  await page.locator(`#conversationTitle_${created.sessionId}`).getByText('记忆审核').waitFor({ timeout: 10000 });

  console.log('OpenManager focused regression passed.');
} finally {
  await browser.close();
  child.kill('SIGTERM');
  await rm(workspaceDir, { recursive: true, force: true });
}

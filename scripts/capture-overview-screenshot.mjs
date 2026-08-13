import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4576);
const host = '127.0.0.1';
const baseUrl = `http://${host}:${port}`;
const outputPath = join(rootDir, 'docs', 'screenshots', 'overview.png');
const mobileOutputPath = join(tmpdir(), 'openmanager-mobile-qa.png');
const workspaceDir = join(tmpdir(), 'openmanager-overview-shot');
const projectName = 'OpenManager 0.4';

await rm(workspaceDir, { recursive: true, force: true });
await mkdir(workspaceDir, { recursive: true });

const child = spawn(process.execPath, ['server.js'], {
  cwd: rootDir,
  env: { ...process.env, PORT: String(port), HOST: host, OPENMANAGER_WORKSPACE_DIR: workspaceDir },
  stdio: ['ignore', 'pipe', 'pipe']
});
let stderr = '';
child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

async function apiJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const data = await response.json();
  if (!response.ok || data?.error) throw new Error(data?.error || `Request failed: ${path}`);
  return data;
}

const post = (path, payload = {}) => apiJson(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      if ((await fetch(`${baseUrl}/api/health`)).ok) return;
    } catch {
      // Still starting.
    }
    await delay(200);
  }
  throw new Error(`Server did not start.\n${stderr}`);
}

async function seed() {
  await post('/api/projects', { name: projectName, description: '让 Agent 用户更换执行器后仍能从正确位置继续。', harness: { id: 'deepseek-harness', transport: 'local' } });
  await post(`/api/projects/${encodeURIComponent(projectName)}/focus`, {
    outcome: '交付可信赖的项目连续性与可控记忆闭环',
    nextAction: '邀请首批 DSH 用户完成真实项目试用',
    blocker: '还缺少不同规模项目的使用反馈'
  });
  await post(`/api/projects/${encodeURIComponent(projectName)}/tasks`, { description: '完成 0.4.0 发布说明' });
  await post(`/api/projects/${encodeURIComponent(projectName)}/tasks`, { description: '验证项目备份与归档恢复' });
  await post(`/api/projects/${encodeURIComponent(projectName)}/tasks`, { description: '收集首批 DSH 用户反馈' });
  const first = await post(`/api/projects/${encodeURIComponent(projectName)}/sessions`, { sessionName: '产品方向收敛' });
  await post(`/api/projects/${encodeURIComponent(projectName)}/sessions/${first.sessionId}/entries`, {
    entry: { type: 'assistant', text: '决定主界面只保留项目焦点、行动、会话续接和可控记忆。', time: new Date(Date.now() - 1800000).toISOString() }
  });
  const second = await post(`/api/projects/${encodeURIComponent(projectName)}/sessions`, { sessionName: '发布前验证' });
  await post(`/api/projects/${encodeURIComponent(projectName)}/sessions/${second.sessionId}/entries`, {
    entry: { type: 'user', text: '下一步验证完整核心闭环并更新 README 截图。', time: new Date().toISOString() }
  });
  await post('/api/projects', { name: 'Agent 社区调研', description: '跟踪真实用户的长期项目痛点。' });
  await post('/api/projects/Agent%20%E7%A4%BE%E5%8C%BA%E8%B0%83%E7%A0%94/tasks', { description: '整理访谈问题' });
  await post(`/api/projects/${encodeURIComponent(projectName)}/switch`);
}

await waitForServer();
await seed();
const browser = await chromium.launch({ headless: true });

try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1160 }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  await page.route(/\/api\/harnesses\/sync$/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ connected: true, recommended: 'deepseek-harness', adapters: [
      { id: 'deepseek-harness', label: 'DeepSeek Harness', installed: true, version: '0.1.0-rc.6' },
      { id: 'hermes', label: 'Hermes Agent', installed: true, version: 'v0.20.0' },
      { id: 'openclaw', label: 'OpenClaw', installed: true, version: '2026.7.1-2' }
    ] })
  }));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.screenshot({ path: outputPath, fullPage: true });

  await page.setViewportSize({ width: 430, height: 932 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.screenshot({ path: mobileOutputPath, fullPage: true });

  console.log(`Overview screenshot: ${outputPath}`);
  console.log(`Mobile QA screenshot: ${mobileOutputPath}`);
} finally {
  await browser.close();
  child.kill('SIGTERM');
  await rm(workspaceDir, { recursive: true, force: true });
}

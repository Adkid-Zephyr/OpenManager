import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { spawn } from 'child_process';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { setTimeout as delay } from 'timers/promises';
import { getProjectOrThrow, HOME_DIR, HOST, PORT } from '../context.js';
import { evaluateDshCompatibility } from '../lib/dsh-compatibility.js';
import {
  buildDshBinding,
  buildDshLaunchUrl,
  normalizeDshWebUrl,
  normalizeOpenManagerUrl
} from '../lib/dsh-session-bridge.js';
import { getHarnessDefinition, listHarnesses } from '../lib/harness-registry.js';
import { readSessionMeta, updateSessionMeta } from '../lib/memory-store.js';
import { syncProjectContextSafe } from '../lib/project-context.js';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DSH_HOME = process.env.DSH_HOME || join(HOME_DIR, '.dsh');
const DSH_PROFILES = ['web', 'headless'];
let installPromise = null;
let webStartPromise = null;
let managedWebProcess = null;
let managedWebStartedAt = null;
let managedWebLastExit = null;
let managedWebOutput = '';

async function readJson(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

async function readProfileStatus(profile) {
  const manifestPath = join(DSH_HOME, 'profiles', profile, 'package.json');
  const manifest = await readJson(manifestPath, null);
  const dependency = manifest?.dependencies?.openmanager || manifest?.devDependencies?.openmanager || null;
  const bundles = Array.isArray(manifest?.dsh?.profile?.bundles) ? manifest.dsh.profile.bundles : [];
  return {
    id: profile,
    label: profile === 'web' ? 'Web 界面' : 'Headless 执行',
    exists: Boolean(manifest),
    pluginInstalled: Boolean(dependency && bundles.includes('openmanager')),
    source: dependency?.startsWith('link:') ? 'local-link' : dependency ? 'package' : null
  };
}

function isLoopbackUrl(value) {
  try {
    const url = new URL(value);
    return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

function openManagerWebUrl() {
  if (process.env.OPENMANAGER_PUBLIC_URL) {
    return normalizeOpenManagerUrl(process.env.OPENMANAGER_PUBLIC_URL);
  }
  const hostname = HOST === '::1' || HOST === '[::1]' ? '[::1]' : HOST;
  return normalizeOpenManagerUrl(`http://${hostname}:${PORT}`);
}

async function probeDshWeb() {
  const configured = process.env.OPENMANAGER_DSH_WEB_URL || 'http://127.0.0.1:3080';
  if (!isLoopbackUrl(configured)) return { url: null, reachable: false, error: 'DSH Web URL 必须是本机地址' };
  try {
    const response = await fetch(configured, { signal: AbortSignal.timeout(1800) });
    const html = await response.text();
    const identified = html.includes('__DSH_BOOT__');
    const reachable = Boolean((response.ok || response.status < 500) && identified);
    return {
      url: configured,
      reachable,
      identified,
      pluginLoaded: reachable && /["']id["']\s*:\s*["']openmanager["']/.test(html),
      error: reachable ? null : `端口 ${new URL(configured).port || '80'} 没有返回 DSH Web`,
      managed: Boolean(managedWebProcess && managedWebProcess.exitCode === null),
      startedAt: managedWebStartedAt,
      lastExit: managedWebLastExit
    };
  } catch {
    return {
      url: configured,
      reachable: false,
      identified: false,
      pluginLoaded: false,
      managed: Boolean(managedWebProcess && managedWebProcess.exitCode === null),
      startedAt: managedWebStartedAt,
      lastExit: managedWebLastExit
    };
  }
}

function appendManagedWebOutput(chunk) {
  managedWebOutput = `${managedWebOutput}${chunk.toString()}`.slice(-8000);
}

async function waitForDshWeb(child, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const web = await probeDshWeb();
    if (web.reachable) return web;
    if (child.exitCode !== null) {
      throw new Error(managedWebOutput.trim() || `DSH Web 启动失败（退出码 ${child.exitCode}）`);
    }
    await delay(350);
  }
  throw new Error('DSH Web 启动超时；请运行 openmanager dsh doctor 查看诊断信息');
}

async function startDshWeb() {
  const existing = await probeDshWeb();
  if (existing.reachable) {
    if (!existing.pluginLoaded) {
      throw new Error('DSH Web 正在运行，但尚未加载 OpenManager 插件；请重启 DSH Web 后再试');
    }
    return { started: false, alreadyRunning: true, web: existing };
  }
  if (webStartPromise) return webStartPromise;

  webStartPromise = (async () => {
    const harnesses = await listHarnesses({ refresh: true });
    const dsh = harnesses.adapters.find((adapter) => adapter.id === 'deepseek-harness');
    if (!dsh?.installed) throw new Error('未找到 DSH CLI，请先安装 @deepseek-ai/dsh');

    const webProfile = await readProfileStatus('web');
    if (!webProfile.pluginInstalled) {
      throw new Error('OpenManager DSH Web 插件尚未安装；请先点击“安装插件”');
    }

    const definition = getHarnessDefinition('deepseek-harness');
    managedWebOutput = '';
    managedWebLastExit = null;
    managedWebStartedAt = new Date().toISOString();
    const child = spawn(definition.command, ['web'], {
      cwd: PACKAGE_ROOT,
      env: {
        ...process.env,
        HOME: HOME_DIR,
        OPENMANAGER_URL: openManagerWebUrl()
      },
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    managedWebProcess = child;
    child.stdout.on('data', appendManagedWebOutput);
    child.stderr.on('data', appendManagedWebOutput);
    child.on('error', (error) => appendManagedWebOutput(error.message));
    child.on('exit', (code, signal) => {
      managedWebLastExit = {
        code,
        signal,
        at: new Date().toISOString(),
        output: managedWebOutput.trim().slice(-2000) || null
      };
      if (managedWebProcess === child) managedWebProcess = null;
    });

    try {
      const web = await waitForDshWeb(child);
      return { started: true, alreadyRunning: false, web };
    } catch (error) {
      if (child.exitCode === null) child.kill('SIGTERM');
      throw error;
    }
  })();

  try {
    return await webStartPromise;
  } finally {
    webStartPromise = null;
  }
}

export function stopManagedDshWeb() {
  if (!managedWebProcess || managedWebProcess.exitCode !== null) return false;
  managedWebProcess.kill('SIGTERM');
  return true;
}

function runProfileInstall(profile) {
  const definition = getHarnessDefinition('deepseek-harness');
  return new Promise((resolvePromise, reject) => {
    const child = spawn(definition.command, ['plugin', '--profile', profile, 'add', PACKAGE_ROOT], {
      cwd: PACKAGE_ROOT,
      env: { ...process.env, HOME: HOME_DIR },
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), 120000);
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise({ profile, success: true, output: stdout.trim() });
      else reject(new Error(stderr.trim() || stdout.trim() || `dsh plugin 退出码 ${code}`));
    });
  });
}

async function buildIntegrationStatus(refresh = false) {
  const [harnesses, profiles, web] = await Promise.all([
    listHarnesses({ refresh }),
    Promise.all(DSH_PROFILES.map(readProfileStatus)),
    probeDshWeb()
  ]);
  const dsh = harnesses.adapters.find((adapter) => adapter.id === 'deepseek-harness');
  const allProfilesInstalled = profiles.every((profile) => profile.pluginInstalled);
  return {
    checkedAt: new Date().toISOString(),
    api: { reachable: true, loopbackOnly: ['127.0.0.1', 'localhost', '::1'].includes(HOST) },
    dsh: {
      cliInstalled: Boolean(dsh?.installed),
      version: dsh?.version || null,
      compatibility: evaluateDshCompatibility(dsh?.version),
      profiles,
      allProfilesInstalled,
      ready: Boolean(dsh?.installed && allProfilesInstalled),
      web,
      capabilities: [
        { id: 'guided-setup', label: '工作台内检测与安装', mode: '本机 UI' },
        { id: 'managed-web-start', label: '按需启动 DSH Web', mode: '本机进程' },
        { id: 'native-session-handoff', label: '打开 DSH 原生会话', mode: '原生 UI' },
        { id: 'native-project-panel', label: 'DSH 内项目状态面板', mode: '原生 Slot' },
        { id: 'native-context-capsule', label: '项目连续性注入 DSH 上下文', mode: 'AGENTS.md' },
        { id: 'inline-project-actions', label: '完成任务与审核记忆', mode: '显式操作' },
        { id: 'read-pulse', label: '读取项目焦点', mode: '只读' },
        { id: 'create-task', label: '添加下一步', mode: '需确认' },
        { id: 'complete-task', label: '完成任务', mode: '需确认' },
        { id: 'update-focus', label: '更新项目焦点', mode: '需确认' },
        { id: 'propose-memory', label: '提交记忆候选', mode: '需确认' }
      ]
    },
    adapters: harnesses.adapters.map(({ id, label, installed, version, description }) => ({
      id, label, installed, version: version ? String(version).split('\n')[0] : null, description
    }))
  };
}

export const integrationRoutes = {
  'GET /api/integrations/status': async () => buildIntegrationStatus(false),

  'POST /api/integrations/refresh': async () => buildIntegrationStatus(true),

  'POST /api/integrations/dsh/install': async () => {
    if (installPromise) throw new Error('安装正在进行，请稍候');
    const harnesses = await listHarnesses({ refresh: true });
    if (!harnesses.adapters.some((adapter) => adapter.id === 'deepseek-harness' && adapter.installed)) {
      throw new Error('未找到 DSH CLI，请先安装 @deepseek-ai/dsh');
    }
    installPromise = Promise.all(DSH_PROFILES.map(runProfileInstall));
    try {
      const results = await installPromise;
      return { success: true, results, status: await buildIntegrationStatus(true) };
    } finally {
      installPromise = null;
    }
  },

  'POST /api/integrations/dsh/start': async () => {
    const result = await startDshWeb();
    return { success: true, ...result, status: await buildIntegrationStatus(true) };
  },

  'POST /api/integrations/dsh/open': async (body) => {
    const projectName = String(body?.project || '').trim();
    const sessionId = String(body?.sessionId || '').trim();
    if (!projectName || !sessionId) throw new Error('缺少项目或会话');

    const { project } = await getProjectOrThrow(projectName);
    const config = await readJson(join(project.path, '.project.json'), {});
    if (config?.harness?.id !== 'deepseek-harness') {
      throw new Error('当前项目尚未选择 DeepSeek Harness 执行器');
    }

    const [meta, initialWeb] = await Promise.all([
      readSessionMeta(project.path, sessionId),
      probeDshWeb()
    ]);
    const web = initialWeb.reachable && initialWeb.pluginLoaded ? initialWeb : (await startDshWeb()).web;

    const binding = buildDshBinding({
      project,
      config,
      sessionId,
      sessionName: meta?.name || sessionId,
      existing: meta?.dsh
    });
    const [, context] = await Promise.all([
      updateSessionMeta(project.path, sessionId, { dsh: binding }),
      syncProjectContextSafe(project)
    ]);

    const webUrl = normalizeDshWebUrl(web.url);
    const launchUrl = buildDshLaunchUrl(webUrl, {
      version: 1,
      sessionId: binding.sessionId,
      workspacePath: binding.workspacePath,
      projectName: binding.projectName,
      sessionName: binding.sessionName,
      openManagerUrl: openManagerWebUrl()
    });

    return {
      success: true,
      launchUrl,
      binding,
      context,
      web: { url: webUrl, reachable: true }
    };
  }
};

import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { spawn } from 'child_process';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { HOME_DIR, HOST } from '../context.js';
import { getHarnessDefinition, listHarnesses } from '../lib/harness-registry.js';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DSH_HOME = process.env.DSH_HOME || join(HOME_DIR, '.dsh');
const DSH_PROFILES = ['web', 'headless'];
let installPromise = null;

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

async function probeDshWeb() {
  const configured = process.env.OPENMANAGER_DSH_WEB_URL || 'http://127.0.0.1:3080';
  if (!isLoopbackUrl(configured)) return { url: null, reachable: false, error: 'DSH Web URL 必须是本机地址' };
  try {
    const response = await fetch(configured, { signal: AbortSignal.timeout(1800) });
    return { url: configured, reachable: response.ok || response.status < 500 };
  } catch {
    return { url: configured, reachable: false };
  }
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
      profiles,
      allProfilesInstalled,
      ready: Boolean(dsh?.installed && allProfilesInstalled),
      web,
      capabilities: [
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
  }
};

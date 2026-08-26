import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageDir = await mkdtemp(join(tmpdir(), 'openmanager-package-smoke-'));
const consumerDir = join(packageDir, 'consumer');
const workspaceDir = join(packageDir, 'workspace');
const port = process.env.OPENMANAGER_PACKAGE_SMOKE_PORT
  ? Number(process.env.OPENMANAGER_PACKAGE_SMOKE_PORT)
  : await findAvailablePort();
let webProcess = null;

function findAvailablePort() {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const selected = typeof address === 'object' && address ? address.port : null;
      server.close(() => selected ? resolvePromise(selected) : reject(new Error('Could not allocate a test port')));
    });
  });
}

function run(command, args, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd || rootDir,
      env: { ...process.env, ...options.env },
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), options.timeout || 120000);
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise({ stdout, stderr });
      else reject(new Error(`${command} ${args.join(' ')} failed (${code})\n${stdout}\n${stderr}`));
    });
  });
}

async function waitForWeb(child) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Packaged Web exited with code ${child.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok && (await response.json())?.status === 'ok') return;
    } catch {
      // Retry while the packaged server starts.
    }
    await delay(250);
  }
  throw new Error('Packaged Web did not become ready');
}

try {
  await run('npm', ['pack', '--pack-destination', packageDir]);
  const archiveName = (await readdir(packageDir)).find((name) => name.endsWith('.tgz'));
  assert.ok(archiveName, 'npm pack did not create a tarball');
  const archivePath = join(packageDir, archiveName);
  const archiveStat = await stat(archivePath);
  assert.ok(archiveStat.size < 300 * 1024, `Runtime package grew beyond 300 KB (${archiveStat.size} bytes)`);

  const listing = (await run('tar', ['-tzf', archivePath])).stdout.split('\n');
  for (const required of [
    'package/dist/frontend/index.html',
    'package/backend/routes/integrations.js',
    'package/integrations/deepseek-harness/client.js'
  ]) {
    assert.ok(listing.includes(required), `Runtime package is missing ${required}`);
  }
  assert.ok(!listing.some((path) => path.startsWith('package/frontend/src/')), 'Runtime package contains frontend source');
  assert.ok(!listing.some((path) => path.startsWith('package/docs/screenshots/')), 'Runtime package contains documentation screenshots');
  assert.ok(!listing.some((path) => path.startsWith('package/scripts/')), 'Runtime package contains test scripts');

  await run('npm', ['install', '--prefix', consumerDir, archivePath, '--ignore-scripts']);
  const installedRoot = join(consumerDir, 'node_modules', 'openmanager');
  const provider = await import(pathToFileURL(join(installedRoot, 'integrations', 'deepseek-harness', 'provider.js')).href);
  assert.equal(typeof provider.apply, 'function', 'Packaged Cordis provider is not importable');

  webProcess = spawn(process.execPath, [join(installedRoot, 'cli.js'), 'web'], {
    cwd: consumerDir,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      OPENMANAGER_WORKSPACE_DIR: workspaceDir
    },
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await waitForWeb(webProcess);

  const [appHtml, manualHtml] = await Promise.all([
    fetch(`http://127.0.0.1:${port}/`).then((response) => response.text()),
    fetch(`http://127.0.0.1:${port}/manual.html`).then((response) => response.text())
  ]);
  assert.match(appHtml, /dshStatusButton/);
  assert.match(manualHtml, /使用 DSH 原生对话/);

  console.log(`Package smoke passed (${Math.round(archiveStat.size / 1024)} KB tarball).`);
} finally {
  if (webProcess && webProcess.exitCode === null) {
    const exited = new Promise((resolvePromise) => webProcess.once('exit', resolvePromise));
    webProcess.kill('SIGTERM');
    const stopped = await Promise.race([exited.then(() => true), delay(3000).then(() => false)]);
    if (!stopped && webProcess.exitCode === null) {
      webProcess.kill('SIGKILL');
      await exited;
    }
  }
  await assert.rejects(
    fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(500) }),
    'Packaged Web left an orphan server process'
  );
  await rm(packageDir, { recursive: true, force: true });
}

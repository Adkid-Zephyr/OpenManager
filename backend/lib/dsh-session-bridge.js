import { createHash } from 'crypto';

const DEFAULT_DSH_WEB_URL = 'http://127.0.0.1:3080';

function isLoopbackHostname(hostname) {
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(hostname);
}

export function normalizeDshWebUrl(value = process.env.OPENMANAGER_DSH_WEB_URL || DEFAULT_DSH_WEB_URL) {
  const url = new URL(String(value || ''));
  if (!['http:', 'https:'].includes(url.protocol) || !isLoopbackHostname(url.hostname)) {
    throw new Error('DSH Web URL 必须是本机 HTTP 地址');
  }
  if (url.username || url.password || (url.pathname && url.pathname !== '/') || url.search || url.hash) {
    throw new Error('DSH Web URL 不能包含凭据、路径、查询参数或片段');
  }
  return url.href.replace(/\/$/, '');
}

export function normalizeOpenManagerUrl(value) {
  const url = new URL(String(value || ''));
  if (!['http:', 'https:'].includes(url.protocol) || !isLoopbackHostname(url.hostname)) {
    throw new Error('OpenManager URL 必须是本机 HTTP 地址');
  }
  if (url.username || url.password || (url.pathname && url.pathname !== '/') || url.search || url.hash) {
    throw new Error('OpenManager URL 不能包含凭据、路径、查询参数或片段');
  }
  return url.href.replace(/\/$/, '');
}

export function deriveDshSessionId(projectPath, openManagerSessionId) {
  const key = `${String(projectPath || '')}\0${String(openManagerSessionId || '')}`;
  const digest = createHash('sha256').update(key).digest('hex').slice(0, 32);
  return `openmanager-${digest}`;
}

export function resolveDshWorkspacePath(project, config = {}) {
  const configured = String(config.workspacePath || '').trim();
  if (config.workspaceMode === 'custom' && configured) return configured;
  // A DSH project should run in the managed project directory by default.
  // This keeps its files, AGENTS.md, tasks, and memory capsule in one place.
  return project.path;
}

export function encodeDshHandoff(intent) {
  return Buffer.from(JSON.stringify(intent), 'utf8').toString('base64url');
}

export function buildDshLaunchUrl(webUrl, intent) {
  const url = new URL(normalizeDshWebUrl(webUrl));
  url.hash = new URLSearchParams({ openmanager: encodeDshHandoff(intent) }).toString();
  return url.href;
}

export function buildDshBinding({ project, config, sessionId, sessionName, existing }) {
  const workspacePath = resolveDshWorkspacePath(project, config);
  const dshSessionId = existing?.sessionId || deriveDshSessionId(project.path, sessionId);
  const now = new Date().toISOString();
  return {
    sessionId: dshSessionId,
    workspacePath,
    projectName: project.name,
    sessionName: String(sessionName || sessionId).trim().slice(0, 160) || sessionId,
    linkedAt: existing?.linkedAt || now,
    updatedAt: now
  };
}

import { existsSync } from 'fs';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { getProjectOrThrow } from '../context.js';
import { memoryCandidateId } from './project-pulse.js';

async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

function clean(value, limit = 240) {
  return String(value || '').replace(/\r/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
}

function uniqueByText(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = clean(item.text).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseApprovedSharedMemory(content, sourceName) {
  const section = String(content || '').split('## 已确认记忆')[1] || '';
  return section.split('\n').map((line) => {
    const match = line.match(/^\s*-\s+(?:\*\*([^*]+)\*\*[：:]\s*)?(.+?)(?:\s*<!--\s*openmanager-memory:[^>]+-->)?\s*$/);
    if (!match) return null;
    return {
      type: clean(match[1], 40).toLowerCase() || 'context',
      text: clean(match[2].replace(/<!--.*?-->/g, '')),
      sourceSession: 'shared-memory',
      sourceName,
      sourceTime: null
    };
  }).filter(Boolean);
}

export async function buildProjectMemoryPack(projectName) {
  const { project } = await getProjectOrThrow(projectName);
  const config = await readJson(join(project.path, '.project.json'), {});
  const review = await readJson(join(project.path, 'memory', '.review.json'), { items: {} });
  const sharedPath = join(project.path, 'memory', 'shared.md');
  const shared = existsSync(sharedPath) ? await readFile(sharedPath, 'utf-8') : '';
  const approved = Object.values(review.items || {})
    .filter((item) => item.status === 'approved' && item.text)
    .map((item) => ({
      type: item.type || 'context',
      text: clean(item.text),
      sourceSession: item.sourceSession || 'approved-memory',
      sourceName: projectName,
      sourceTime: item.reviewedAt || null
    }));
  const focus = [
    config.focus?.outcome && { type: 'context', text: clean(`阶段目标：${config.focus.outcome}`), sourceSession: 'project-focus', sourceName: projectName },
    config.focus?.nextAction && { type: 'todo', text: clean(`下一步：${config.focus.nextAction}`), sourceSession: 'project-focus', sourceName: projectName },
    config.focus?.blocker && { type: 'constraint', text: clean(`当前阻碍：${config.focus.blocker}`), sourceSession: 'project-focus', sourceName: projectName }
  ].filter(Boolean);

  return {
    format: 'openmanager.memory',
    schemaVersion: 1,
    sourceProject: projectName,
    exportedAt: new Date().toISOString(),
    items: uniqueByText([...approved, ...parseApprovedSharedMemory(shared, projectName), ...focus])
  };
}

export async function previewMemoryTransfer(targetName, sourceName) {
  if (!sourceName || sourceName === targetName) throw new Error('请选择另一个来源项目');
  const pack = await buildProjectMemoryPack(sourceName);
  const { project: target } = await getProjectOrThrow(targetName);
  const targetSharedPath = join(target.path, 'memory', 'shared.md');
  const targetShared = existsSync(targetSharedPath) ? await readFile(targetSharedPath, 'utf-8') : '';
  const targetCandidates = await readJson(join(target.path, 'memory', '.integration-candidates.json'), { items: [] });
  const knownTexts = new Set((targetCandidates.items || []).map((item) => clean(item.text).toLowerCase()));
  const items = pack.items.map((item) => ({
    ...item,
    exists: targetShared.includes(item.text) || knownTexts.has(clean(item.text).toLowerCase())
  }));
  return {
    sourceProject: sourceName,
    targetProject: targetName,
    items,
    transferable: items.filter((item) => !item.exists).length,
    duplicates: items.filter((item) => item.exists).length
  };
}

export async function commitMemoryTransfer(targetName, sourceName) {
  const preview = await previewMemoryTransfer(targetName, sourceName);
  const { project: target } = await getProjectOrThrow(targetName);
  const candidatesPath = join(target.path, 'memory', '.integration-candidates.json');
  const store = await readJson(candidatesPath, { items: [] });
  const transferId = randomUUID();
  const now = new Date().toISOString();
  const added = preview.items.filter((item) => !item.exists).map((item, index) => {
    const candidate = {
      type: item.type,
      text: item.text,
      sourceSession: `transfer:${transferId}:${item.sourceSession}`,
      sourceName: `${sourceName}（迁移）`,
      sourceTime: item.sourceTime || now,
      transferId,
      idempotencyKey: `transfer:${transferId}:${index}`
    };
    candidate.id = memoryCandidateId(candidate);
    return candidate;
  });
  store.items = [...(store.items || []), ...added].slice(-500);
  await writeFile(candidatesPath, JSON.stringify(store, null, 2));
  const importsDir = join(target.path, 'memory', '.imports');
  await mkdir(importsDir, { recursive: true });
  await writeFile(join(importsDir, `${transferId}.json`), JSON.stringify({
    transferId,
    sourceProject: sourceName,
    targetProject: targetName,
    createdAt: now,
    candidateIds: added.map((item) => item.id)
  }, null, 2));
  return { success: true, transferId, added: added.length, skipped: preview.duplicates };
}

export async function undoMemoryTransfer(targetName, transferId) {
  if (!/^[a-f0-9-]{36}$/.test(String(transferId || ''))) throw new Error('迁移记录无效');
  const { project: target } = await getProjectOrThrow(targetName);
  const logPath = join(target.path, 'memory', '.imports', `${transferId}.json`);
  const log = await readJson(logPath, null);
  if (!log) throw new Error('迁移记录不存在或已经撤销');
  if (log.undoneAt) throw new Error('这次迁移已经撤销');
  const review = await readJson(join(target.path, 'memory', '.review.json'), { items: {} });
  const approvedIds = new Set(log.candidateIds.filter((id) => review.items?.[id]?.status === 'approved'));
  const candidatesPath = join(target.path, 'memory', '.integration-candidates.json');
  const store = await readJson(candidatesPath, { items: [] });
  const before = store.items.length;
  store.items = store.items.filter((item) => item.transferId !== transferId || approvedIds.has(item.id));
  await writeFile(candidatesPath, JSON.stringify(store, null, 2));
  await writeFile(logPath, JSON.stringify({ ...log, undoneAt: new Date().toISOString() }, null, 2));
  return {
    success: true,
    removed: before - store.items.length,
    keptApproved: approvedIds.size
  };
}

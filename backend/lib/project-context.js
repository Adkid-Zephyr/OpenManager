import { createHash } from 'crypto';
import { existsSync } from 'fs';
import { readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { buildProjectAgentTemplate } from './project-template.js';

export const PROJECT_CONTEXT_START = '<!-- OPENMANAGER_CONTEXT_START -->';
export const PROJECT_CONTEXT_END = '<!-- OPENMANAGER_CONTEXT_END -->';

async function readJson(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(await readFile(filePath, 'utf-8'));
  } catch {
    return fallback;
  }
}

function cleanInline(value, limit = 500) {
  return String(value || '')
    .replace(/\r/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

export function extractApprovedMemoryLines(content, limit = 12) {
  const section = String(content || '').split('## 已确认记忆')[1] || '';
  return section
    .split('\n')
    .map((line) => {
      const match = line.match(/^\s*-\s+(?:\*\*([^*]+)\*\*[：:]\s*)?(.+?)\s*$/);
      if (!match) return null;
      const type = cleanInline(match[1], 40) || 'context';
      const text = cleanInline(match[2].replace(/<!--.*?-->/g, ''), 240);
      return text ? { type, text } : null;
    })
    .filter(Boolean)
    .slice(-limit);
}

export function buildProjectContextCapsule({
  name,
  description,
  focus = {},
  tasks = [],
  shared = '',
  approvedMemory = []
}) {
  const pending = (tasks || []).filter((task) => !task.completed).slice(0, 12);
  const approved = [...extractApprovedMemoryLines(shared, 24), ...(approvedMemory || [])]
    .map((item) => ({ type: cleanInline(item?.type, 40) || 'context', text: cleanInline(item?.text, 240) }))
    .filter((item) => item.text)
    .filter((item, index, all) => all.findIndex((other) => other.text.toLowerCase() === item.text.toLowerCase()) === index)
    .slice(-12);
  const value = (input, fallback = '未设置') => cleanInline(input) || fallback;
  const lines = [
    PROJECT_CONTEXT_START,
    '## OpenManager 项目上下文（自动同步）',
    '',
    '> 这是项目连续性胶囊。用户当前消息始终优先；仅在相关时使用这里的状态。',
    '',
    `- **项目：** ${value(name)}`,
    `- **说明：** ${value(description, '无')}`,
    `- **当前目标：** ${value(focus.outcome)}`,
    `- **下一步：** ${value(focus.nextAction)}`,
    `- **阻塞：** ${value(focus.blocker, '无')}`,
    '',
    '### 未完成任务',
    '',
    ...(pending.length > 0
      ? pending.map((task) => `- [ ] [#${task.id}] ${cleanInline(task.description, 300)}`)
      : ['- 无']),
    '',
    '### 已确认记忆',
    '',
    ...(approved.length > 0
      ? approved.map((item) => `- **${item.type}：** ${item.text}`)
      : ['- 无']),
    '',
    '> 任务与记忆的权威数据仍由 OpenManager 管理；不要直接编辑本区块。',
    PROJECT_CONTEXT_END
  ];
  return `${lines.join('\n').trim()}\n`;
}

export function upsertProjectContext(content, capsule) {
  const current = String(content || '').replace(/\r/g, '').trimEnd();
  const start = current.indexOf(PROJECT_CONTEXT_START);
  const end = current.indexOf(PROJECT_CONTEXT_END);
  const nextCapsule = String(capsule || '').trim();
  if (start >= 0) {
    const tail = end >= start ? end + PROJECT_CONTEXT_END.length : current.length;
    return `${current.slice(0, start).trimEnd()}\n\n${nextCapsule}${current.slice(tail) ? `\n\n${current.slice(tail).trimStart()}` : ''}\n`;
  }
  return `${current}${current ? '\n\n' : ''}${nextCapsule}\n`;
}

export function projectContextDigest(content) {
  return createHash('sha256').update(String(content || '')).digest('hex').slice(0, 16);
}

export async function buildExpectedProjectContext(project) {
  const config = await readJson(join(project.path, '.project.json'), {});
  const taskStore = await readJson(join(project.path, 'tasks', 'tasks.json'), { tasks: [] });
  const review = await readJson(join(project.path, 'memory', '.review.json'), { items: {} });
  const sharedPath = join(project.path, 'memory', 'shared.md');
  const shared = existsSync(sharedPath) ? await readFile(sharedPath, 'utf-8') : '';
  return buildProjectContextCapsule({
    name: config.name || project.name,
    description: config.description || project.description || '',
    focus: config.focus || {},
    tasks: taskStore.tasks || [],
    shared,
    approvedMemory: Object.values(review.items || {}).filter((item) => item.status === 'approved')
  });
}

export async function inspectProjectContext(project) {
  const agentsPath = join(project.path, 'AGENTS.md');
  const expected = await buildExpectedProjectContext(project);
  const content = existsSync(agentsPath) ? await readFile(agentsPath, 'utf-8') : '';
  const next = upsertProjectContext(content || buildProjectAgentTemplate(project.name), expected);
  return {
    synced: content === next,
    digest: projectContextDigest(expected),
    source: 'AGENTS.md',
    includes: ['focus', 'tasks', 'approved-memory']
  };
}

export async function syncProjectContext(project) {
  const agentsPath = join(project.path, 'AGENTS.md');
  const expected = await buildExpectedProjectContext(project);
  const content = existsSync(agentsPath)
    ? await readFile(agentsPath, 'utf-8')
    : buildProjectAgentTemplate(project.name);
  const next = upsertProjectContext(content, expected);
  if (next !== content) await writeFile(agentsPath, next);
  return {
    synced: true,
    updated: next !== content,
    digest: projectContextDigest(expected),
    source: 'AGENTS.md',
    includes: ['focus', 'tasks', 'approved-memory']
  };
}

export async function syncProjectContextSafe(project) {
  try {
    return await syncProjectContext(project);
  } catch (error) {
    return {
      synced: false,
      updated: false,
      source: 'AGENTS.md',
      includes: ['focus', 'tasks', 'approved-memory'],
      error: error?.message || '上下文同步失败'
    };
  }
}

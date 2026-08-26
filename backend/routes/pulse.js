import { existsSync } from 'fs';
import { readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { getProjectOrThrow } from '../context.js';
import {
  appendApprovedMemory,
  buildMemoryCandidates,
  memoryCandidateId,
  normalizeFocus
} from '../lib/project-pulse.js';
import {
  listSessions,
  readSessionFactsState,
  readSessionHotState
} from '../lib/memory-store.js';
import { normalizeHarnessConfig } from '../lib/harness-registry.js';
import { commitMemoryTransfer, previewMemoryTransfer, undoMemoryTransfer } from '../lib/memory-transfer.js';
import { inspectProjectContext, syncProjectContextSafe } from '../lib/project-context.js';

async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

async function readProjectState(project) {
  const configPath = join(project.path, '.project.json');
  const tasksPath = join(project.path, 'tasks', 'tasks.json');
  const sharedPath = join(project.path, 'memory', 'shared.md');
  const reviewPath = join(project.path, 'memory', '.review.json');
  const integrationCandidatesPath = join(project.path, 'memory', '.integration-candidates.json');
  const config = await readJson(configPath, {});
  const tasksData = await readJson(tasksPath, { tasks: [], nextId: 1 });
  const shared = existsSync(sharedPath) ? await readFile(sharedPath, 'utf-8') : '';
  const sessions = await listSessions(project.path);
  const sessionStates = await Promise.all(sessions.map(async (session) => ({
    ...session,
    hot: await readSessionHotState(project.path, session.id),
    facts: await readSessionFactsState(project.path, session.id)
  })));
  const review = await readJson(reviewPath, { items: {} });
  const integrationCandidates = await readJson(integrationCandidatesPath, { items: [] });
  const sessionCandidates = buildMemoryCandidates(sessionStates, review);
  const externalCandidates = (integrationCandidates.items || []).map((candidate) => ({
    ...candidate,
    status: review.items?.[candidate.id]?.status || 'pending',
    reviewedAt: review.items?.[candidate.id]?.reviewedAt || null
  }));
  const candidates = [...sessionCandidates, ...externalCandidates]
    .filter((candidate, index, all) => all.findIndex((item) => item.id === candidate.id) === index)
    .sort((left, right) => String(right.sourceTime || '').localeCompare(String(left.sourceTime || '')))
    .slice(0, 30);

  return {
    configPath,
    sharedPath,
    reviewPath,
    integrationCandidatesPath,
    config,
    tasks: tasksData.tasks || [],
    shared,
    sessions: sessionStates,
    review,
    candidates
  };
}

export const pulseRoutes = {
  'POST /api/projects/:name/memory/transfer/preview': async (body, params) =>
    previewMemoryTransfer(params.name, body.sourceProject),

  'POST /api/projects/:name/memory/transfer': async (body, params) =>
    commitMemoryTransfer(params.name, body.sourceProject),

  'POST /api/projects/:name/memory/transfer/:transferId/undo': async (_body, params) =>
    undoMemoryTransfer(params.name, params.transferId),

  'GET /api/projects/:name/pulse': async (_body, params) => {
    const { project } = await getProjectOrThrow(params.name);
    const state = await readProjectState(project);
    const pending = state.candidates.filter((candidate) => candidate.status === 'pending');
    return {
      project: {
        ...project,
        description: state.config.description || project.description || '',
        focus: normalizeFocus(state.config.focus),
        currentSession: state.config.currentSession || null,
        agentId: state.config.agentId || null,
        workspacePath: state.config.workspacePath || null,
        workspaceMode: state.config.workspaceMode || 'main',
        harness: normalizeHarnessConfig(state.config)
      },
      sessions: state.sessions,
      tasks: state.tasks,
      memory: {
        shared: state.shared,
        candidates: pending,
        pendingCount: pending.length,
        reviewedCount: state.candidates.length - pending.length
      },
      context: await inspectProjectContext(project)
    };
  },

  'POST /api/projects/:name/memory/candidates': async (body, params) => {
    const { project } = await getProjectOrThrow(params.name);
    const text = String(body.text || '').replace(/\r/g, '').trim();
    const type = String(body.type || 'context').trim().toLowerCase();
    const sourceSession = String(body.sourceSession || 'deepseek-harness').trim();
    const sourceName = String(body.sourceName || 'DeepSeek Harness').trim();
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    if (!text || text.length > 240) throw new Error('记忆候选必须为 1-240 个字符');
    if (!['decision', 'constraint', 'todo', 'preference', 'context'].includes(type)) {
      throw new Error('记忆类型无效');
    }
    if (!idempotencyKey || idempotencyKey.length > 120) {
      throw new Error('idempotencyKey 必须为 1-120 个字符');
    }
    if (!sourceSession || sourceSession.length > 160 || !sourceName || sourceName.length > 160) {
      throw new Error('记忆来源无效');
    }

    const state = await readProjectState(project);
    const store = await readJson(state.integrationCandidatesPath, { items: [] });
    const existing = (store.items || []).find((item) => item.idempotencyKey === idempotencyKey);
    if (existing) {
      if (existing.type !== type || existing.text !== text || existing.sourceSession !== sourceSession) {
        throw new Error('idempotencyKey 已用于另一条记忆候选');
      }
      return { success: true, candidate: existing, repeated: true };
    }

    const candidate = {
      type,
      text,
      sourceSession,
      sourceName,
      sourceTime: new Date().toISOString(),
      idempotencyKey
    };
    candidate.id = memoryCandidateId(candidate);
    store.items = [...(store.items || []), candidate].slice(-100);
    await writeFile(state.integrationCandidatesPath, JSON.stringify(store, null, 2));
    return { success: true, candidate, repeated: false };
  },

  'POST /api/projects/:name/focus': async (body, params) => {
    const { project } = await getProjectOrThrow(params.name);
    const configPath = join(project.path, '.project.json');
    const config = await readJson(configPath, {});
    const current = normalizeFocus(config.focus);
    const requested = normalizeFocus(body);
    if (current.outcome === requested.outcome
      && current.nextAction === requested.nextAction
      && current.blocker === requested.blocker) {
      return { success: true, focus: current, repeated: true, context: await syncProjectContextSafe(project) };
    }
    const focus = { ...requested, updatedAt: new Date().toISOString() };
    await writeFile(configPath, JSON.stringify({ ...config, focus, schemaVersion: Math.max(3, config.schemaVersion || 0) }, null, 2));
    return { success: true, focus, repeated: false, context: await syncProjectContextSafe(project) };
  },

  'POST /api/projects/:name/memory/review': async (body, params) => {
    const { project } = await getProjectOrThrow(params.name);
    const action = body.action === 'approve' ? 'approved' : body.action === 'reject' ? 'rejected' : null;
    if (!action) throw new Error('action 必须是 approve 或 reject');

    const state = await readProjectState(project);
    const candidate = state.candidates.find((item) => item.id === body.id);
    if (!candidate || memoryCandidateId(candidate) !== candidate.id) {
      throw new Error('记忆候选内容无效或已过期');
    }

    const reviewPath = state.reviewPath;
    const review = state.review;
    review.items = review.items || {};
    review.items[candidate.id] = {
      status: action,
      reviewedAt: new Date().toISOString(),
      text: candidate.text,
      type: candidate.type,
      sourceSession: candidate.sourceSession
    };
    await writeFile(reviewPath, JSON.stringify(review, null, 2));

    if (action === 'approved') {
      const sharedPath = join(project.path, 'memory', 'shared.md');
      const shared = existsSync(sharedPath) ? await readFile(sharedPath, 'utf-8') : '';
      await writeFile(sharedPath, appendApprovedMemory(shared, candidate));
    }

    return { success: true, status: action, context: await syncProjectContextSafe(project) };
  }
};

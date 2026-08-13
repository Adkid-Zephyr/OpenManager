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
  const candidates = buildMemoryCandidates(sessionStates, review);

  return {
    configPath,
    sharedPath,
    reviewPath,
    config,
    tasks: tasksData.tasks || [],
    shared,
    sessions: sessionStates,
    review,
    candidates
  };
}

export const pulseRoutes = {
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
        harness: normalizeHarnessConfig(state.config)
      },
      sessions: state.sessions,
      tasks: state.tasks,
      memory: {
        shared: state.shared,
        candidates: pending,
        pendingCount: pending.length,
        reviewedCount: state.candidates.length - pending.length
      }
    };
  },

  'POST /api/projects/:name/focus': async (body, params) => {
    const { project } = await getProjectOrThrow(params.name);
    const configPath = join(project.path, '.project.json');
    const config = await readJson(configPath, {});
    const focus = normalizeFocus({
      ...body,
      updatedAt: new Date().toISOString()
    });
    await writeFile(configPath, JSON.stringify({ ...config, focus, schemaVersion: Math.max(3, config.schemaVersion || 0) }, null, 2));
    return { success: true, focus };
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

    return { success: true, status: action };
  }
};

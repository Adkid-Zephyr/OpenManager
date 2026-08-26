import { mkdir, readFile, readdir, rename, rm, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { randomUUID } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  resolveOpenClawModel,
  PROJECTS_DIR,
  WORKSPACE_DIR,
  assertManagedProjectPath,
  getProjectOrThrow,
  readIndex,
  validateProjectName,
  writeIndex
} from '../context.js';
import {
  countSessions,
  createSessionStore,
  listSessions,
  readSessionEntries,
  writeSessionEntries
} from '../lib/memory-store.js';
import { normalizeHarnessConfig, validateHarnessConfig } from '../lib/harness-registry.js';
import { BUNDLE_FORMAT, projectBundleSummary, validateProjectBundle } from '../lib/project-bundle.js';
import { memoryCandidateId } from '../lib/project-pulse.js';
import { normalizeWorkspacePath } from '../lib/workspace-path.js';
import { syncProjectContextSafe } from '../lib/project-context.js';
import {
  DEFAULT_MODEL,
  buildDefaultProjectDescription,
  buildProjectAgentTemplate,
  buildProjectBootstrapTemplate,
  buildProjectIdentityTemplate,
  buildSharedMemoryTemplate,
  PROJECT_BOOTSTRAP_MARKER
} from '../lib/project-template.js';

const execFileAsync = promisify(execFile);
const ARCHIVE_DIR = join(WORKSPACE_DIR, 'archive');

async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

function portableCandidate(candidate, fallbackName) {
  return {
    type: candidate.type || 'context',
    text: candidate.text || '',
    sourceSession: candidate.sourceSession || 'portable-backup',
    sourceName: candidate.sourceName || fallbackName,
    sourceTime: candidate.sourceTime || null
  };
}

async function buildPortableBundle(project) {
  const config = await readJson(join(project.path, '.project.json'), {});
  const tasks = await readJson(join(project.path, 'tasks', 'tasks.json'), { tasks: [] });
  const sharedPath = join(project.path, 'memory', 'shared.md');
  const review = await readJson(join(project.path, 'memory', '.review.json'), { items: {} });
  const candidates = await readJson(join(project.path, 'memory', '.integration-candidates.json'), { items: [] });
  const sessions = await listSessions(project.path);
  const exportedSessions = await Promise.all(sessions.map(async (session) => ({
    ...session,
    entries: await readSessionEntries(project.path, session.id)
  })));
  const approvedItems = Object.values(review.items || {})
    .filter((item) => item.status === 'approved' && item.text)
    .map((item) => portableCandidate(item, project.name));
  const pendingItems = (candidates.items || [])
    .filter((item) => !review.items?.[item.id])
    .map((item) => portableCandidate(item, project.name));

  return {
    format: BUNDLE_FORMAT,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    project: {
      name: project.name,
      description: config.description || project.description || '',
      createdAt: config.createdAt || project.createdAt || null,
      focus: config.focus || {},
      harness: normalizeHarnessConfig(config),
      currentSession: config.currentSession || null
    },
    tasks: { items: tasks.tasks || [] },
    sessions: exportedSessions,
    memory: {
      shared: existsSync(sharedPath) ? await readFile(sharedPath, 'utf-8') : '',
      approvedItems,
      pendingItems,
      reviewItems: review.items || {}
    }
  };
}

async function importPortableProject(bundleInput, requestedName) {
  const bundle = validateProjectBundle(bundleInput);
  const name = validateProjectName(requestedName || bundle.project.name);
  const index = await readIndex();
  if (index.projects.some((project) => project.name === name)) throw new Error('项目名称已存在，请换一个名称');

  const projectPath = join(PROJECTS_DIR, name);
  if (existsSync(projectPath)) throw new Error('目标项目目录已存在');
  const temporaryPath = join(PROJECTS_DIR, `.import-${randomUUID()}`);
  let movedIntoProjects = false;
  const now = new Date().toISOString();
  try {
    await mkdir(join(temporaryPath, 'memory'), { recursive: true });
    await mkdir(join(temporaryPath, 'tasks'), { recursive: true });
    const harness = validateHarnessConfig(bundle.project.harness);
    const config = {
      schemaVersion: 3,
      name,
      description: bundle.project.description || buildDefaultProjectDescription(name),
      createdAt: bundle.project.createdAt || now,
      importedAt: now,
      currentSession: bundle.project.currentSession,
      model: harness.model || null,
      tags: [],
      agentId: null,
      workspacePath: null,
      workspaceMode: 'main',
      runtime: harness.id === 'codex' ? 'local' : 'gateway',
      harness,
      focus: { ...bundle.project.focus, updatedAt: now }
    };
    await writeFile(join(temporaryPath, '.project.json'), JSON.stringify(config, null, 2));
    await writeFile(join(temporaryPath, 'memory', 'shared.md'), bundle.memory.shared || buildSharedMemoryTemplate(name));
    const pendingItems = bundle.memory.pendingItems.map((item, indexValue) => {
      const candidate = {
        ...item,
        sourceSession: `import:${item.sourceSession}`,
        sourceName: `${item.sourceName}（导入）`,
        sourceTime: item.sourceTime || now,
        idempotencyKey: `bundle:${indexValue}:${randomUUID()}`
      };
      candidate.id = memoryCandidateId(candidate);
      return candidate;
    });
    await writeFile(join(temporaryPath, 'memory', '.integration-candidates.json'), JSON.stringify({ items: pendingItems }, null, 2));
    await writeFile(join(temporaryPath, 'memory', '.review.json'), JSON.stringify({ items: bundle.memory.reviewItems }, null, 2));
    const maxTaskId = bundle.tasks.items.reduce((max, task) => Math.max(max, task.id), 0);
    await writeFile(join(temporaryPath, 'tasks', 'tasks.json'), JSON.stringify({ tasks: bundle.tasks.items, nextId: maxTaskId + 1 }, null, 2));
    for (const session of bundle.sessions) {
      await createSessionStore(temporaryPath, session.id, session.name);
      await writeSessionEntries(temporaryPath, session.id, session.entries);
      const metaPath = join(temporaryPath, 'memory', `${session.id}.meta.json`);
      const meta = await readJson(metaPath, {});
      await writeFile(metaPath, JSON.stringify({
        ...meta,
        createdAt: session.createdAt || meta.createdAt,
        updatedAt: session.updatedAt || meta.updatedAt
      }, null, 2));
    }
    await syncProjectBootstrapFiles({ name, path: temporaryPath }, { agentId: null });
    await syncProjectContextSafe({ name, path: temporaryPath, description: config.description });
    await rename(temporaryPath, projectPath);
    movedIntoProjects = true;
    index.projects.push({
      name,
      description: config.description,
      path: projectPath,
      createdAt: config.createdAt,
      sessions: bundle.sessions.length
    });
    index.currentProject = name;
    await writeIndex(index);
    return { success: true, project: config, summary: projectBundleSummary(bundle) };
  } catch (error) {
    if (existsSync(temporaryPath)) await rm(temporaryPath, { recursive: true, force: true });
    if (movedIntoProjects && existsSync(projectPath)) {
      await rm(assertManagedProjectPath(projectPath), { recursive: true, force: true });
    }
    throw error;
  }
}

async function listOpenClawAgents() {
  const { stdout } = await execFileAsync('openclaw', ['agents', 'list', '--json'], {
    timeout: 10000,
    env: { ...process.env, HOME: process.env.HOME }
  });
  return JSON.parse(stdout);
}

function buildAgentSlug(name) {
  const asciiSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (asciiSlug) {
    return asciiSlug.slice(0, 24);
  }

  return `project-${Buffer.from(name).toString('hex').slice(0, 16)}`;
}

function shouldRefreshProjectAgentsFile(content) {
  const value = String(content || '');
  return !value || value.includes(PROJECT_BOOTSTRAP_MARKER) || value.startsWith('# AGENTS.md - Your Workspace');
}

function shouldRefreshProjectIdentityFile(content) {
  const value = String(content || '');
  return !value || value.includes(PROJECT_BOOTSTRAP_MARKER);
}

async function syncProjectBootstrapFiles(project, options = {}) {
  const projectName = project?.name;
  const projectPath = project?.path;
  if (!projectName || !projectPath) return;

  const agentId = options.agentId || null;
  const agentsPath = join(projectPath, 'AGENTS.md');
  const bootstrapPath = join(projectPath, 'BOOTSTRAP.md');
  const identityPath = join(projectPath, 'IDENTITY.md');

  const currentAgents = existsSync(agentsPath) ? await readFile(agentsPath, 'utf-8') : '';
  if (shouldRefreshProjectAgentsFile(currentAgents)) {
    await writeFile(agentsPath, buildProjectAgentTemplate(projectName, agentId));
  }

  const currentBootstrap = existsSync(bootstrapPath) ? await readFile(bootstrapPath, 'utf-8') : '';
  if (!currentBootstrap || currentBootstrap.includes(PROJECT_BOOTSTRAP_MARKER)) {
    await writeFile(bootstrapPath, buildProjectBootstrapTemplate(projectName));
  }

  const currentIdentity = existsSync(identityPath) ? await readFile(identityPath, 'utf-8') : '';
  if (shouldRefreshProjectIdentityFile(currentIdentity)) {
    await writeFile(identityPath, buildProjectIdentityTemplate(projectName, agentId));
  }
}

async function createAndBindProjectAgent(project, config, options = {}) {
  const existingAgents = await listOpenClawAgents();
  const existingIds = new Set(existingAgents.map((agent) => agent.id));
  const requestedName = (options.agentName || '').trim();
  const baseId = buildAgentSlug(requestedName || project.name);
  let nextId = baseId;
  let counter = 2;

  while (existingIds.has(nextId)) {
    nextId = `${baseId}-${counter}`;
    counter += 1;
  }

  const workspacePath = options.workspacePath || config.workspacePath || project.path;
  const model = resolveOpenClawModel(options.model || config.model || DEFAULT_MODEL) || null;
  const args = [
    'agents',
    'add',
    nextId,
    '--workspace',
    workspacePath
  ];

  if (model) {
    args.push('--model', model);
  }

  args.push('--non-interactive', '--json');

  await execFileAsync('openclaw', args, {
    timeout: 20000,
    env: { ...process.env, HOME: process.env.HOME }
  });

  const nextConfig = {
    ...config,
    agentId: nextId,
    workspacePath,
    model,
    runtime: config.runtime || 'gateway',
    harness: {
      id: 'openclaw',
      provider: null,
      model,
      reasoning: null,
      transport: 'gateway'
    },
    workspaceMode: workspacePath === project.path ? 'project' : 'custom'
  };

  await writeFile(join(project.path, '.project.json'), JSON.stringify(nextConfig, null, 2));
  await syncProjectBootstrapFiles(project, { agentId: nextId });
  const context = await syncProjectContextSafe(project);
  return { agentId: nextId, workspacePath, model, config: nextConfig, context };
}

export const projectRoutes = {
  'GET /api/projects': async () => {
    const index = await readIndex();
    const projectsWithDetails = await Promise.all(
      index.projects.map(async (project) => {
        const tasksPath = join(project.path, 'tasks', 'tasks.json');
        const memoryDir = join(project.path, 'memory');

        let sessions = 0;
        let tasks = { pending: 0, completed: 0 };
        
        if (existsSync(memoryDir)) {
          sessions = await countSessions(project.path);
        }

        if (existsSync(tasksPath)) {
          const tasksData = JSON.parse(await readFile(tasksPath, 'utf-8'));
          tasks.pending = tasksData.tasks.filter((task) => !task.completed).length;
          tasks.completed = tasksData.tasks.filter((task) => task.completed).length;
        }

        return { ...project, sessions, tasks };
      })
    );

    return { projects: projectsWithDetails, currentProject: index.currentProject };
  },

  'POST /api/projects': async (body) => {
    const { description, autoCreateAgent, agentName, workspacePath, model } = body;
    const name = validateProjectName(body.name);
    const normalizedWorkspacePath = await normalizeWorkspacePath(workspacePath);
    const index = await readIndex();

    if (index.projects.find((project) => project.name === name)) {
      throw new Error('项目已存在');
    }

    const projectDir = join(PROJECTS_DIR, name);
    const memoryDir = join(projectDir, 'memory');
    const tasksDir = join(projectDir, 'tasks');

    await mkdir(projectDir, { recursive: true });
    await mkdir(memoryDir, { recursive: true });
    await mkdir(tasksDir, { recursive: true });

    const config = {
      schemaVersion: 3,
      name,
      description: description || buildDefaultProjectDescription(name),
      createdAt: new Date().toISOString(),
      currentSession: null,
      model: null,
      tags: [],
      agentId: null,
      workspacePath: normalizedWorkspacePath,
      runtime: 'gateway',
      harness: validateHarnessConfig(body.harness || {
        id: 'auto',
        provider: null,
        model: model || null,
        transport: 'local'
      }),
      workspaceMode: normalizedWorkspacePath ? 'custom' : 'main',
      focus: {
        outcome: description || '',
        nextAction: '',
        blocker: '',
        updatedAt: new Date().toISOString()
      }
    };

    await writeFile(join(projectDir, '.project.json'), JSON.stringify(config, null, 2));

    const sharedMemory = buildSharedMemoryTemplate(name);
    await writeFile(join(memoryDir, 'shared.md'), sharedMemory);
    await writeFile(
      join(tasksDir, 'tasks.json'),
      JSON.stringify({ tasks: [], nextId: 1 }, null, 2)
    );
    await syncProjectBootstrapFiles({ name, path: projectDir }, { agentId: null });
    const context = await syncProjectContextSafe({ name, path: projectDir, description: config.description });

    index.projects.push({
      name,
      description,
      path: projectDir,
      createdAt: config.createdAt,
      sessions: 0
    });
    index.currentProject = name;
    await writeIndex(index);

    if (autoCreateAgent) {
      const bound = await createAndBindProjectAgent(
        { name, path: projectDir },
        config,
        { agentName, workspacePath: normalizedWorkspacePath || projectDir, model: model || DEFAULT_MODEL }
      );
      return { success: true, project: bound.config, autoBoundAgent: bound.agentId, context: bound.context };
    }

    return { success: true, project: config, context };
  },

  'POST /api/projects/import/preview': async (body) => {
    const bundle = validateProjectBundle(body.bundle);
    const index = await readIndex();
    const requestedName = validateProjectName(body.name || bundle.project.name);
    return {
      success: true,
      summary: projectBundleSummary(bundle),
      requestedName,
      nameAvailable: !index.projects.some((project) => project.name === requestedName)
    };
  },

  'POST /api/projects/import': async (body) => importPortableProject(body.bundle, body.name),

  'GET /api/projects/archive': async () => {
    if (!existsSync(ARCHIVE_DIR)) return { archives: [] };
    const entries = await readdir(ARCHIVE_DIR, { withFileTypes: true });
    const archives = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
      const manifest = await readJson(join(ARCHIVE_DIR, entry.name, '.archive.json'), null);
      if (manifest) archives.push({ ...manifest, archiveId: entry.name });
    }
    archives.sort((left, right) => String(right.archivedAt).localeCompare(String(left.archivedAt)));
    return { archives };
  },

  'POST /api/projects/archive/:archiveId/restore': async (body, params) => {
    const archiveId = String(params.archiveId || '');
    if (!/^[a-f0-9-]{36}$/.test(archiveId)) throw new Error('归档 ID 无效');
    const archivedPath = join(ARCHIVE_DIR, archiveId);
    const manifest = await readJson(join(archivedPath, '.archive.json'), null);
    if (!manifest) throw new Error('归档不存在');
    const name = validateProjectName(body.name || manifest.name);
    const index = await readIndex();
    if (index.projects.some((project) => project.name === name)) throw new Error('同名项目已存在，请换一个名称');
    const targetPath = join(PROJECTS_DIR, name);
    if (existsSync(targetPath)) throw new Error('目标项目目录已存在');
    await rename(archivedPath, targetPath);
    try {
      const configPath = join(targetPath, '.project.json');
      const config = await readJson(configPath, {});
      config.name = name;
      config.restoredAt = new Date().toISOString();
      await writeFile(configPath, JSON.stringify(config, null, 2));
      index.projects.push({
        name,
        description: config.description || manifest.description || '',
        path: targetPath,
        createdAt: config.createdAt || manifest.createdAt || config.restoredAt,
        sessions: 0
      });
      index.currentProject = name;
      await writeIndex(index);
      await rm(join(targetPath, '.archive.json'), { force: true });
      return {
        success: true,
        project: config,
        context: await syncProjectContextSafe({ name, path: targetPath, description: config.description })
      };
    } catch (error) {
      if (existsSync(targetPath) && !existsSync(archivedPath)) await rename(targetPath, archivedPath);
      throw error;
    }
  },

  'POST /api/projects/:name/switch': async (_body, params) => {
    const { name } = params;
    const index = await readIndex();
    const project = index.projects.find((item) => item.name === name);
    if (!project) throw new Error('项目不存在');

    index.currentProject = name;
    await writeIndex(index);
    return { success: true, currentProject: name };
  },

  'GET /api/projects/:name': async (_body, params) => {
    const { name } = params;
    const { project } = await getProjectOrThrow(name);
    const configPath = join(project.path, '.project.json');
    const config = existsSync(configPath)
      ? JSON.parse(await readFile(configPath, 'utf-8'))
      : null;
    const tasksPath = join(project.path, 'tasks', 'tasks.json');
    let tasks = { pending: 0, completed: 0 };

    if (existsSync(tasksPath)) {
      const tasksData = JSON.parse(await readFile(tasksPath, 'utf-8'));
      tasks.pending = tasksData.tasks.filter((task) => !task.completed).length;
      tasks.completed = tasksData.tasks.filter((task) => task.completed).length;
    }

    return {
      ...project,
      sessions: await countSessions(project.path),
      tasks,
      config
    };
  },

  'POST /api/projects/:name/description': async (body, params) => {
    const { name } = params;
    const { description } = body;
    const index = await readIndex();
    const projectIdx = index.projects.findIndex((project) => project.name === name);

    if (projectIdx === -1) {
      throw new Error('项目不存在');
    }

    index.projects[projectIdx].description = description || '';
    await writeIndex(index);

    const project = index.projects[projectIdx];
    const configPath = join(project.path, '.project.json');
    if (existsSync(configPath)) {
      const config = JSON.parse(await readFile(configPath, 'utf-8'));
      config.description = description || '';
      await writeFile(configPath, JSON.stringify(config, null, 2));
    }

    return { success: true, description, context: await syncProjectContextSafe(project) };
  },

  'POST /api/projects/:name/settings': async (body, params) => {
    const { name } = params;
    const index = await readIndex();
    const projectIdx = index.projects.findIndex((project) => project.name === name);

    if (projectIdx === -1) {
      throw new Error('项目不存在');
    }

    const project = index.projects[projectIdx];
    const configPath = join(project.path, '.project.json');
    if (!existsSync(configPath)) {
      throw new Error('项目配置不存在');
    }

    const config = JSON.parse(await readFile(configPath, 'utf-8'));
    const pick = (key, fallback) => Object.prototype.hasOwnProperty.call(body, key) ? body[key] : fallback;
    const requestedHarness = Object.prototype.hasOwnProperty.call(body, 'harness')
      ? validateHarnessConfig(body.harness)
      : normalizeHarnessConfig(config);
    const requestedWorkspacePath = Object.prototype.hasOwnProperty.call(body, 'workspacePath')
      ? await normalizeWorkspacePath(body.workspacePath)
      : config.workspacePath ?? null;
    const selectedModel = requestedHarness.id === 'openclaw'
      ? resolveOpenClawModel(requestedHarness.model || pick('model', config.model ?? DEFAULT_MODEL) || DEFAULT_MODEL) || null
      : requestedHarness.model || null;
    const harness = { ...requestedHarness, model: selectedModel };
    const requestedWorkspaceMode = pick('workspaceMode', config.workspaceMode ?? 'main');
    const nextConfig = {
      ...config,
      description: pick('description', config.description ?? '') ?? '',
      agentId: pick('agentId', config.agentId ?? null),
      workspacePath: requestedWorkspacePath,
      model: selectedModel,
      harness,
      runtime: Object.prototype.hasOwnProperty.call(body, 'runtime')
        ? pick('runtime', config.runtime ?? 'gateway') === 'local' ? 'local' : 'gateway'
        : harness.id === 'codex' ? 'local' : 'gateway',
      workspaceMode: ['main', 'project', 'custom'].includes(requestedWorkspaceMode)
        ? requestedWorkspaceMode
        : 'main',
      schemaVersion: 3
    };

    await writeFile(configPath, JSON.stringify(nextConfig, null, 2));

    index.projects[projectIdx].description = nextConfig.description || '';
    await writeIndex(index);

    return { success: true, config: nextConfig, context: await syncProjectContextSafe(project) };
  },

  'POST /api/projects/:name/agent/create-and-bind': async (body, params) => {
    const { name } = params;
    const index = await readIndex();
    const projectIdx = index.projects.findIndex((project) => project.name === name);

    if (projectIdx === -1) {
      throw new Error('项目不存在');
    }

    const project = index.projects[projectIdx];
    const configPath = join(project.path, '.project.json');
    if (!existsSync(configPath)) {
      throw new Error('项目配置不存在');
    }

    const config = JSON.parse(await readFile(configPath, 'utf-8'));
    const result = await createAndBindProjectAgent(project, config, body);
    return { success: true, ...result };
  },

  'DELETE /api/projects/:name': async (_body, params) => {
    const { name } = params;
    const index = await readIndex();
    const projectIdx = index.projects.findIndex((project) => project.name === name);

    if (projectIdx === -1) {
      throw new Error('项目不存在');
    }

    const project = index.projects[projectIdx];
    const sourcePath = assertManagedProjectPath(project.path);
    const archiveId = randomUUID();
    const archivedPath = join(ARCHIVE_DIR, archiveId);
    await mkdir(ARCHIVE_DIR, { recursive: true });
    await rename(sourcePath, archivedPath);
    try {
      await writeFile(join(archivedPath, '.archive.json'), JSON.stringify({
        name: project.name,
        description: project.description || '',
        createdAt: project.createdAt || null,
        archivedAt: new Date().toISOString()
      }, null, 2));

      index.projects.splice(projectIdx, 1);
      if (index.currentProject === name) {
        index.currentProject = index.projects.length > 0 ? index.projects[0].name : null;
      }
      await writeIndex(index);
    } catch (error) {
      await rm(join(archivedPath, '.archive.json'), { force: true }).catch(() => {});
      if (existsSync(archivedPath) && !existsSync(sourcePath)) await rename(archivedPath, sourcePath);
      throw error;
    }

    return { success: true, archived: true, archiveId };
  },

  'POST /api/projects/:name/rename': async (body, params) => {
    const { name } = params;
    const newName = validateProjectName(body.newName);
    const index = await readIndex();
    const projectIdx = index.projects.findIndex((project) => project.name === name);

    if (projectIdx === -1) throw new Error('项目不存在');
    if (index.projects.find((project) => project.name === newName)) {
      throw new Error('新名称已存在');
    }

    const project = index.projects[projectIdx];
    const oldPath = assertManagedProjectPath(project.path);
    const newPath = join(PROJECTS_DIR, newName);

    if (existsSync(newPath)) {
      throw new Error('目标项目目录已存在，请先处理该目录');
    }
    await rename(oldPath, newPath);

    index.projects[projectIdx].name = newName;
    index.projects[projectIdx].path = newPath;
    if (index.currentProject === name) {
      index.currentProject = newName;
    }
    await writeIndex(index);

    const configPath = join(newPath, '.project.json');
    if (existsSync(configPath)) {
      const config = JSON.parse(await readFile(configPath, 'utf-8'));
      config.name = newName;
      await writeFile(configPath, JSON.stringify(config, null, 2));
    }

    return {
      success: true,
      newName,
      context: await syncProjectContextSafe({ ...project, name: newName, path: newPath })
    };
  },

  'GET /api/projects/:name/export': async (_body, params) => {
    const { name } = params;
    const { project } = await getProjectOrThrow(name);
    const exportData = await buildPortableBundle(project);
    return { export: exportData, summary: projectBundleSummary(exportData) };
  },

  'POST /api/projects/:name/open-in-finder': async (body, params) => {
    const { name } = params;
    const { subPath = '' } = body;
    const { project } = await getProjectOrThrow(name);

    const projectRoot = assertManagedProjectPath(project.path);
    const targetPath = subPath ? resolve(projectRoot, subPath) : projectRoot;
    if (targetPath !== projectRoot && !targetPath.startsWith(`${projectRoot}/`)) {
      throw new Error('目标路径超出项目目录');
    }
    if (!existsSync(targetPath)) {
      throw new Error('文件夹不存在');
    }

    try {
      await execFileAsync('open', ['-R', targetPath]);
    } catch {
      await execFileAsync('open', [targetPath]);
    }

    return {
      success: true,
      path: targetPath,
      message: `已在 Finder 中打开：${name}${subPath ? `/${subPath}` : ''}`
    };
  }
};

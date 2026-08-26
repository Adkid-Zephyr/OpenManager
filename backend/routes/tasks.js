import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { getProjectOrThrow } from '../context.js';
import { syncProjectContextSafe } from '../lib/project-context.js';

export const taskRoutes = {
  'GET /api/projects/:name/tasks': async (_body, params) => {
    const { name } = params;
    const { project } = await getProjectOrThrow(name);
    const tasksPath = join(project.path, 'tasks', 'tasks.json');

    if (!existsSync(tasksPath)) {
      return { tasks: [], nextId: 1 };
    }

    return JSON.parse(await readFile(tasksPath, 'utf-8'));
  },

  'POST /api/projects/:name/tasks': async (body, params) => {
    const { name } = params;
    const description = String(body.description || '').trim();
    const idempotencyKey = body.idempotencyKey === undefined || body.idempotencyKey === null
      ? null
      : String(body.idempotencyKey).trim();
    if (!description || description.length > 500) {
      throw new Error('任务描述必须为 1-500 个字符');
    }
    if (idempotencyKey && idempotencyKey.length > 120) {
      throw new Error('idempotencyKey 不能超过 120 个字符');
    }
    const { project } = await getProjectOrThrow(name);
    const tasksPath = join(project.path, 'tasks', 'tasks.json');

    const tasksData = existsSync(tasksPath)
      ? JSON.parse(await readFile(tasksPath, 'utf-8'))
      : { tasks: [], nextId: 1 };

    if (idempotencyKey) {
      const existing = tasksData.tasks.find((task) => task.idempotencyKey === idempotencyKey);
      if (existing) {
        if (existing.description !== description) {
          throw new Error('idempotencyKey 已用于另一条任务内容');
        }
        return { success: true, task: existing, repeated: true, context: await syncProjectContextSafe(project) };
      }
    }

    const maxId = tasksData.tasks.reduce((max, task) => Math.max(max, task.id), 0);
    const newId = Math.max(maxId + 1, tasksData.nextId);

    const task = {
      id: newId,
      description,
      createdAt: new Date().toISOString(),
      completed: false,
      ...(idempotencyKey ? { idempotencyKey } : {})
    };

    tasksData.tasks.push(task);
    tasksData.nextId = newId + 1;
    await writeFile(tasksPath, JSON.stringify(tasksData, null, 2));

    return { success: true, task, context: await syncProjectContextSafe(project) };
  },

  'POST /api/projects/:name/tasks/:id/complete': async (_body, params) => {
    const { name, id } = params;
    if (!/^\d+$/.test(String(id))) throw new Error('任务 ID 无效');
    const { project } = await getProjectOrThrow(name);
    const tasksPath = join(project.path, 'tasks', 'tasks.json');
    const tasksData = JSON.parse(await readFile(tasksPath, 'utf-8'));
    const task = tasksData.tasks.find((item) => item.id === Number.parseInt(id, 10));

    if (!task) {
      throw new Error('任务不存在');
    }
    if (task.completed) {
      return { success: true, task, repeated: true, context: await syncProjectContextSafe(project) };
    }

    task.completed = true;
    task.completedAt = new Date().toISOString();
    await writeFile(tasksPath, JSON.stringify(tasksData, null, 2));
    return { success: true, task, repeated: false, context: await syncProjectContextSafe(project) };
  },

  'POST /api/projects/:name/tasks/:id/toggle': async (_body, params) => {
    const { name, id } = params;
    const { project } = await getProjectOrThrow(name);
    const tasksPath = join(project.path, 'tasks', 'tasks.json');
    const tasksData = JSON.parse(await readFile(tasksPath, 'utf-8'));
    const task = tasksData.tasks.find((item) => item.id === Number.parseInt(id, 10));

    if (!task) {
      throw new Error('任务不存在');
    }

    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;

    await writeFile(tasksPath, JSON.stringify(tasksData, null, 2));
    return { success: true, task, context: await syncProjectContextSafe(project) };
  },

  'DELETE /api/projects/:name/tasks/:id': async (_body, params) => {
    const { name, id } = params;
    const { project } = await getProjectOrThrow(name);
    const tasksPath = join(project.path, 'tasks', 'tasks.json');
    const tasksData = JSON.parse(await readFile(tasksPath, 'utf-8'));
    const taskIdx = tasksData.tasks.findIndex((item) => item.id === Number.parseInt(id, 10));

    if (taskIdx === -1) {
      throw new Error('任务不存在');
    }

    tasksData.tasks.splice(taskIdx, 1);
    await writeFile(tasksPath, JSON.stringify(tasksData, null, 2));

    return { success: true, context: await syncProjectContextSafe(project) };
  }
};

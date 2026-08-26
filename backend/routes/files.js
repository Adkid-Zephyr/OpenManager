import { mkdir, readFile, readdir, rm, stat, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { basename, join, resolve, sep } from 'path';
import { getProjectOrThrow, mimeTypes, readIndex, resolveProjectChild } from '../context.js';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function resolveUploadFile(projectPath, filename) {
  const uploadsDir = resolveProjectChild(projectPath, 'uploads');
  const safeFilename = String(filename || '');
  if (!safeFilename || basename(safeFilename) !== safeFilename || safeFilename === '.' || safeFilename === '..') {
    throw new Error('文件名无效');
  }
  const target = resolve(uploadsDir, safeFilename);
  if (!target.startsWith(`${uploadsDir}${sep}`)) throw new Error('文件路径无效');
  return target;
}

export const fileRoutes = {
  'POST /api/upload': async (body) => {
    const { filename, content, mimeType, project } = body;
    const index = await readIndex();
    const projectObj = index.projects.find((item) => item.name === project);

    if (!projectObj) {
      throw new Error('项目不存在');
    }

    const uploadsDir = join(projectObj.path, 'uploads');
    if (!existsSync(uploadsDir)) {
      await mkdir(uploadsDir, { recursive: true });
    }

    const timestamp = Date.now();
    const safeName = String(filename || '').replace(/[\/\\:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180);
    if (!safeName) throw new Error('文件名不能为空');
    const safeFilename = `${timestamp}-${safeName}`;
    const filePath = resolveUploadFile(projectObj.path, safeFilename);
    const encoded = String(content || '').split(',')[1] || String(content || '');
    if (encoded.length > Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 8) throw new Error('单个上传文件不能超过 25 MB');
    const buffer = Buffer.from(encoded, 'base64');
    if (buffer.length > MAX_UPLOAD_BYTES) throw new Error('单个上传文件不能超过 25 MB');

    await writeFile(filePath, buffer);

    return {
      success: true,
      filename: safeFilename,
      path: filePath,
      url: `/api/files/${project}/${safeFilename}`,
      mimeType
    };
  },

  'GET /api/projects/:name/files': async (_body, params, query) => {
    const { name } = params;
    const { project } = await getProjectOrThrow(name);
    const currentPath = query?.path || 'uploads';
    const targetPath = resolveProjectChild(project.path, currentPath);

    if (!existsSync(targetPath)) {
      const uploadsDir = join(project.path, 'uploads');
      if (!existsSync(uploadsDir)) {
        await mkdir(uploadsDir, { recursive: true });
      }
      return { files: [], folders: [], currentPath: 'uploads', projectPath: project.path };
    }

    const items = await readdir(targetPath);
    const files = [];
    const folders = [];

    for (const item of items) {
      if (item.startsWith('.')) continue;

      const itemPath = join(targetPath, item);
      const stats = await stat(itemPath);
      const info = {
        name: item,
        path: currentPath ? `${currentPath}/${item}` : item,
        size: stats.size,
        updatedAt: stats.mtime,
        isDirectory: stats.isDirectory()
      };

      if (stats.isDirectory()) {
        folders.push(info);
      } else {
        files.push(info);
      }
    }

    return { files, folders, currentPath, projectPath: project.path };
  },

  'DELETE /api/projects/:name/files/:filename': async (_body, params) => {
    const { name, filename } = params;
    const { project } = await getProjectOrThrow(name);
    const filePath = resolveUploadFile(project.path, filename);

    if (!existsSync(filePath)) {
      throw new Error('文件不存在');
    }

    await rm(filePath, { force: true });
    return { success: true, filename };
  },

  'GET /api/files/:project/:filename': async (_body, params) => {
    const { project, filename } = params;
    const index = await readIndex();
    const projectObj = index.projects.find((item) => item.name === project);

    if (!projectObj) {
      throw new Error('项目不存在');
    }

    const filePath = resolveUploadFile(projectObj.path, filename);
    if (!existsSync(filePath)) {
      throw new Error('文件不存在');
    }

    const content = await readFile(filePath);
    const ext = filename.split('.').pop()?.toLowerCase();

    return {
      content: content.toString('base64'),
      mimeType: mimeTypes[ext] || 'application/octet-stream',
      filename
    };
  }
};

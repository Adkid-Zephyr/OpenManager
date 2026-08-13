import { realpath, stat } from 'fs/promises';
import { isAbsolute, join, resolve } from 'path';
import { HOME_DIR } from '../context.js';

export async function normalizeWorkspacePath(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  if (/\0|[\r\n]/.test(raw)) {
    throw new Error('代码文件夹路径无效');
  }

  const expanded = raw === '~'
    ? HOME_DIR
    : raw.startsWith('~/')
      ? join(HOME_DIR, raw.slice(2))
      : raw;

  if (!isAbsolute(expanded)) {
    throw new Error('请选择代码文件夹，或填写完整路径');
  }

  const absolutePath = resolve(expanded);
  let details;
  try {
    details = await stat(absolutePath);
  } catch {
    throw new Error('代码文件夹不存在，请重新选择');
  }

  if (!details.isDirectory()) {
    throw new Error('所选路径不是文件夹');
  }

  return realpath(absolutePath);
}

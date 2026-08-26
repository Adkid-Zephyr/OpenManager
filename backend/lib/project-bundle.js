const BUNDLE_FORMAT = 'openmanager.project';
const MAX_BUNDLE_BYTES = 8 * 1024 * 1024;
const MAX_SESSIONS = 500;
const MAX_ENTRIES = 20000;

function clean(value, limit) {
  return String(value || '').replace(/\0/g, '').trim().slice(0, limit);
}

function safeTimestamp(value, fallback = null) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : fallback;
}

function normalizeSessionId(value, index) {
  const id = clean(value, 120) || `imported-session-${index + 1}`;
  if (!/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,119}$/u.test(id)) {
    throw new Error(`第 ${index + 1} 个会话 ID 无效`);
  }
  return id;
}

function normalizeMemoryItem(item, index, prefix) {
  const text = clean(item?.text, 240);
  if (!text) throw new Error(`${prefix}第 ${index + 1} 条内容为空`);
  const allowedTypes = new Set(['decision', 'constraint', 'todo', 'preference', 'context']);
  const type = clean(item?.type, 40).toLowerCase();
  return {
    type: allowedTypes.has(type) ? type : 'context',
    text,
    sourceSession: clean(item?.sourceSession, 160) || 'portable-backup',
    sourceName: clean(item?.sourceName, 160) || 'OpenManager 备份',
    sourceTime: safeTimestamp(item?.sourceTime, null)
  };
}

export function validateProjectBundle(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('备份文件不是有效的 OpenManager 项目');
  }

  const byteLength = Buffer.byteLength(JSON.stringify(input));
  if (byteLength > MAX_BUNDLE_BYTES) {
    throw new Error('备份文件超过 8 MB，请拆分或移除超长会话');
  }
  if (input.format !== BUNDLE_FORMAT || Number(input.schemaVersion) !== 1) {
    throw new Error('不支持的备份格式或版本');
  }

  const project = input.project || {};
  const name = clean(project.name, 100);
  if (!name) throw new Error('备份缺少项目名称');
  const sessions = Array.isArray(input.sessions) ? input.sessions : [];
  if (sessions.length > MAX_SESSIONS) throw new Error('备份中的会话数量超过 500');

  let totalEntries = 0;
  const seenSessionIds = new Set();
  const normalizedSessions = sessions.map((session, index) => {
    const id = normalizeSessionId(session?.id, index);
    if (seenSessionIds.has(id)) throw new Error(`会话 ID 重复：${id}`);
    seenSessionIds.add(id);
    const entries = Array.isArray(session?.entries) ? session.entries : [];
    totalEntries += entries.length;
    if (totalEntries > MAX_ENTRIES) throw new Error('备份中的消息总数超过 20,000');
    const normalizedEntries = entries.map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`会话 ${id} 包含无效消息`);
      }
      return JSON.parse(JSON.stringify(entry));
    });
    return {
      id,
      name: clean(session?.name, 160) || id,
      createdAt: safeTimestamp(session?.createdAt, null),
      updatedAt: safeTimestamp(session?.updatedAt, null),
      entries: normalizedEntries
    };
  });

  const tasks = Array.isArray(input.tasks?.items) ? input.tasks.items : [];
  const usedTaskIds = new Set();
  let fallbackTaskId = 1;
  const normalizedTasks = tasks.slice(0, 2000).map((task) => {
    const requestedId = Number(task?.id);
    let id = Number.isSafeInteger(requestedId) && requestedId > 0 && !usedTaskIds.has(requestedId)
      ? requestedId
      : null;
    while (!id && usedTaskIds.has(fallbackTaskId)) fallbackTaskId += 1;
    if (!id) id = fallbackTaskId;
    usedTaskIds.add(id);
    fallbackTaskId = Math.max(fallbackTaskId, id + 1);
    return {
      id,
      description: clean(task?.description, 500),
      completed: Boolean(task?.completed),
      createdAt: safeTimestamp(task?.createdAt, null),
      completedAt: safeTimestamp(task?.completedAt, null)
    };
  }).filter((task) => task.description);

  const approvedItems = Array.isArray(input.memory?.approvedItems)
    ? input.memory.approvedItems.map((item, index) => normalizeMemoryItem(item, index, '已确认记忆'))
    : [];
  const pendingItems = Array.isArray(input.memory?.pendingItems)
    ? input.memory.pendingItems.map((item, index) => normalizeMemoryItem(item, index, '待确认记忆'))
    : [];
  const reviewItems = {};
  for (const [id, item] of Object.entries(input.memory?.reviewItems || {}).slice(0, 5000)) {
    if (!/^[a-f0-9]{16}$/.test(id) || !['approved', 'rejected'].includes(item?.status)) continue;
    reviewItems[id] = {
      status: item.status,
      reviewedAt: safeTimestamp(item.reviewedAt, null),
      text: clean(item.text, 240),
      type: clean(item.type, 40) || 'context',
      sourceSession: clean(item.sourceSession, 160)
    };
  }

  return {
    format: BUNDLE_FORMAT,
    schemaVersion: 1,
    exportedAt: safeTimestamp(input.exportedAt, null),
    project: {
      name,
      description: clean(project.description, 2000),
      createdAt: safeTimestamp(project.createdAt, null),
      focus: {
        outcome: clean(project.focus?.outcome, 500),
        nextAction: clean(project.focus?.nextAction, 500),
        blocker: clean(project.focus?.blocker, 500)
      },
      harness: project.harness && typeof project.harness === 'object'
        ? JSON.parse(JSON.stringify(project.harness))
        : { id: 'auto', transport: 'local' },
      currentSession: seenSessionIds.has(project.currentSession) ? project.currentSession : null
    },
    tasks: { items: normalizedTasks },
    sessions: normalizedSessions,
    memory: {
      shared: String(input.memory?.shared || '').slice(0, 500000),
      approvedItems,
      pendingItems,
      reviewItems
    }
  };
}

export function projectBundleSummary(bundle) {
  const normalized = validateProjectBundle(bundle);
  return {
    name: normalized.project.name,
    description: normalized.project.description,
    sessions: normalized.sessions.length,
    messages: normalized.sessions.reduce((sum, session) => sum + session.entries.length, 0),
    tasks: normalized.tasks.items.length,
    approvedMemory: normalized.memory.approvedItems.length,
    pendingMemory: normalized.memory.pendingItems.length,
    reviewedMemory: Object.keys(normalized.memory.reviewItems).length,
    exportedAt: normalized.exportedAt
  };
}

export { BUNDLE_FORMAT };

// @ts-nocheck

import { createClient } from './lib/api-client';
import { escapeHtml, showToast } from './legacy/ui-helpers';

const api = createClient();
const state = {
  projects: [],
  currentProject: null,
  pulse: null,
  sync: null,
  runId: null,
  pollTimer: null,
  memoryTransferPreview: null,
  backupBundle: null,
  backupPreview: null,
  latestRecovery: null,
  integrations: null
};

const $ = (id) => document.getElementById(id);
const formatDate = (value) => value ? new Date(value).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '还没有记录';
const encodeInline = (value) => encodeURIComponent(String(value)).replace(/'/g, '%27');

function projectSummary(project) {
  const pending = project.tasks?.pending || 0;
  return `${pending} 个下一步 · ${project.sessions || 0} 段工作`;
}

function renderProjects() {
  $('projectCount').textContent = `${state.projects.length}`;
  $('projectList').innerHTML = state.projects.length ? state.projects.map((project) => `
    <button class="project-row ${project.name === state.currentProject ? 'active' : ''}" onclick="selectProject(decodeURIComponent('${encodeInline(project.name)}'))">
      <span class="project-row-mark"></span>
      <span><strong>${escapeHtml(project.name)}</strong><small>${escapeHtml(projectSummary(project))}</small></span>
    </button>
  `).join('') : `
    <div class="empty-card"><strong>还没有项目</strong><span>创建一个长期目标，OpenManager 会替你保留焦点和记忆。</span></div>
  `;
}

function renderSync() {
  const sync = state.sync;
  const dot = $('syncDot');
  dot.className = `sync-dot ${sync?.connected ? 'online' : ''}`;
  const installed = (sync?.adapters || []).filter((adapter) => adapter.installed);
  const configuredId = state.pulse?.project?.harness?.id;
  const selectedId = !configuredId || configuredId === 'auto'
    ? installed.some((adapter) => adapter.id === 'deepseek-harness') ? 'deepseek-harness' : sync?.recommended
    : configuredId;
  const selected = installed.find((adapter) => adapter.id === selectedId) || installed[0];
  $('syncLabel').textContent = selected ? `${selected.label} 已就绪` : '没有可用执行器';
  $('syncMeta').textContent = installed.length
    ? `${installed.length} 个执行器可用 · 每个项目可以独立选择`
    : '安装 DeepSeek Harness、Hermes、OpenClaw 或 Codex CLI 后刷新';
}

function selectedHarnessId() {
  const configured = state.pulse?.project?.harness?.id;
  return !configured || configured === 'auto' ? state.sync?.recommended : configured;
}

function renderTasks(tasks) {
  const pending = tasks.filter((task) => !task.completed);
  $('taskCount').textContent = pending.length;
  $('taskList').innerHTML = pending.length ? pending.slice(0, 6).map((task) => `
    <div class="next-item">
      <button class="check-button" onclick="toggleTask(${task.id})" aria-label="完成任务"></button>
      <span>${escapeHtml(task.description)}</span>
      <button class="quiet-icon" onclick="deleteTask(${task.id})" aria-label="删除任务">×</button>
    </div>
  `).join('') : `<div class="empty-inline">没有待办。写下唯一需要推进的下一步。</div>`;
}

function renderSessions(sessions, currentSession) {
  $('sessionList').innerHTML = sessions.length ? sessions.slice(0, 8).map((session) => `
    <button class="session-row ${session.id === currentSession ? 'active' : ''}" onclick="openConversation(decodeURIComponent('${encodeInline(session.id)}'))">
      <span><strong>${escapeHtml(session.name)}</strong><small>${formatDate(session.updatedAt || session.createdAt)}</small></span>
      <span>继续 →</span>
    </button>
  `).join('') : `<div class="empty-inline">还没有工作记录。点击“开始推进”创建第一段会话。</div>`;
}

function renderMemory(memory) {
  $('memoryBadge').textContent = memory.pendingCount ? `${memory.pendingCount} 条待确认` : '已整理';
  $('memoryCandidates').innerHTML = memory.candidates.length ? memory.candidates.slice(0, 8).map((candidate) => `
    <article class="memory-candidate">
      <div class="memory-source"><span>${escapeHtml(candidate.type)}</span>来自 ${escapeHtml(candidate.sourceName)}</div>
      <p>${escapeHtml(candidate.text)}</p>
      <div class="memory-actions">
        <button class="btn subtle" onclick="reviewMemory('${candidate.id}', 'reject')">忽略</button>
        <button class="btn primary small" onclick="reviewMemory('${candidate.id}', 'approve')">确认记住</button>
      </div>
    </article>
  `).join('') : `<div class="memory-calm"><strong>记忆已清爽</strong><span>执行器暂时没有新的长期记忆候选。只有你确认的内容才会进入项目记忆。</span></div>`;
}

function renderPulse() {
  const pulse = state.pulse;
  $('emptyState').hidden = Boolean(pulse);
  $('workspace').hidden = !pulse;
  if (!pulse) return;

  $('projectTitle').textContent = pulse.project.name;
  $('projectDescription').textContent = pulse.project.description || '一个可以跨执行器持续推进的项目';
  $('outcomeInput').value = pulse.project.focus?.outcome || '';
  $('nextActionInput').value = pulse.project.focus?.nextAction || '';
  $('blockerInput').value = pulse.project.focus?.blocker || '';
  $('focusUpdated').textContent = `最近更新：${formatDate(pulse.project.focus?.updatedAt)}`;
  renderTasks(pulse.tasks || []);
  renderSessions(pulse.sessions || [], pulse.project.currentSession);
  renderMemory(pulse.memory || { candidates: [], pendingCount: 0 });
  $('dshWelcome').hidden = selectedHarnessId() !== 'deepseek-harness';
  if (state.sync) renderSync();
}

async function loadProjects(selectCurrent = true) {
  const data = await api.projects.list();
  state.projects = data.projects || [];
  if (selectCurrent && !state.currentProject) {
    state.currentProject = data.currentProject || state.projects[0]?.name || null;
  }
  renderProjects();
  if (state.currentProject) await loadPulse();
  else renderPulse();
}

async function loadPulse() {
  const data = await api.projects.pulse(state.currentProject);
  if (data.error) throw new Error(data.error);
  state.pulse = data;
  renderPulse();
}

async function selectProject(name) {
  state.currentProject = name;
  await api.projects.switch(name);
  renderProjects();
  await loadPulse();
}

async function syncHarnesses() {
  $('syncLabel').textContent = '正在检查执行器…';
  state.sync = await api.harnesses.sync();
  renderSync();
  if (state.pulse) $('dshWelcome').hidden = selectedHarnessId() !== 'deepseek-harness';
}

function syncHarnessFields(prefix) {
  const isDsh = $(`${prefix}Harness`).value === 'deepseek-harness';
  const provider = $(`${prefix}Provider`);
  const model = $(`${prefix}Model`);
  provider.disabled = isDsh;
  model.disabled = isDsh;
  $(`${prefix}HarnessHelp`).textContent = isDsh
    ? 'DeepSeek Harness 的模型、凭据和权限在 DSH 设置中管理；OpenManager 只传递项目焦点。'
    : 'API key 留在执行器自己的本地配置中，OpenManager 不读取也不保存它。';
}

async function persistFocus(showConfirmation = false) {
  const payload = {
    outcome: $('outcomeInput').value.trim(),
    nextAction: $('nextActionInput').value.trim(),
    blocker: $('blockerInput').value.trim()
  };
  const result = await api.projects.saveFocus(state.currentProject, payload);
  if (result.error) throw new Error(result.error);
  state.pulse.project.focus = result.focus;
  renderPulse();
  if (showConfirmation) showToast('焦点已保存');
}

async function saveFocus() {
  await persistFocus(true);
}

async function addTask() {
  const description = $('quickTaskInput').value.trim();
  if (!description) return;
  const result = await api.tasks.create(state.currentProject, description);
  if (result.error) throw new Error(result.error);
  $('quickTaskInput').value = '';
  await loadPulse();
}

async function toggleTask(id) {
  await api.tasks.toggle(state.currentProject, id);
  await loadPulse();
}

async function deleteTask(id) {
  await api.tasks.remove(state.currentProject, id);
  await loadPulse();
}

async function reviewMemory(id, action) {
  const candidate = state.pulse.memory.candidates.find((item) => item.id === id);
  if (!candidate) return;
  const result = await api.projects.reviewMemory(state.currentProject, { ...candidate, action });
  if (result.error) throw new Error(result.error);
  await loadPulse();
  showToast(action === 'approve' ? '已写入项目长期记忆' : '已忽略这条候选', action === 'approve' ? '#2d7a5d' : '#64748b');
}

function showMigrationTab(tab) {
  const memory = tab !== 'backup';
  $('memoryTransferPane').hidden = !memory;
  $('backupTransferPane').hidden = memory;
  $('memoryTransferTab').classList.toggle('active', memory);
  $('backupTransferTab').classList.toggle('active', !memory);
  $('exportCurrentProject').hidden = !state.currentProject;
  if (!memory) loadArchives();
}

function showMigrationCenter(tab = 'memory') {
  $('migrationCenterModal').classList.add('active');
  showMigrationTab(tab);
  if (tab === 'memory') {
    const choices = state.projects.filter((project) => project.name !== state.currentProject);
    $('memorySourceProject').innerHTML = choices.length
      ? `<option value="">选择来源项目…</option>${choices.map((project) => `<option value="${escapeHtml(project.name)}">${escapeHtml(project.name)}</option>`).join('')}`
      : '<option value="">没有其他项目</option>';
    $('memoryTransferPreview').innerHTML = '<span>选择一个项目查看可迁移内容。</span>';
    $('memoryTransferButton').disabled = true;
    state.memoryTransferPreview = null;
  }
}

function hideMigrationCenter() { $('migrationCenterModal').classList.remove('active'); }

async function loadArchives() {
  const result = await api.projects.archives();
  if (result.error) {
    $('archiveList').innerHTML = `<span>${escapeHtml(result.error)}</span>`;
    return;
  }
  $('archiveList').innerHTML = (result.archives || []).map((archive) => `
    <div class="archive-row"><span><strong>${escapeHtml(archive.name)}</strong> · ${formatDate(archive.archivedAt)}</span><button onclick="restoreArchive('${archive.archiveId}', '${encodeInline(archive.name)}')">恢复</button></div>
  `).join('');
}

async function restoreArchive(archiveId, encodedName) {
  const name = decodeURIComponent(encodedName);
  const restored = await api.projects.restoreArchive(archiveId, name);
  if (restored.error) {
    $('backupStatus').textContent = restored.error;
    return;
  }
  state.currentProject = name;
  hideMigrationCenter();
  await loadProjects(false);
  showToast('归档项目已恢复');
}

function renderConnectionStatus(result) {
  state.integrations = result;
  const dsh = result.dsh;
  const card = $('dshConnectionCard');
  card.className = `connection-hero ${dsh.ready ? 'ready' : dsh.cliInstalled ? 'partial' : ''}`;
  $('dshConnectionTitle').textContent = dsh.ready ? 'DeepSeek Harness 已完整连接' : dsh.cliInstalled ? 'DeepSeek Harness 还差一步' : '尚未找到 DeepSeek Harness';
  $('dshConnectionMeta').textContent = dsh.ready
    ? `${dsh.version || 'DSH CLI'} · ${dsh.web.reachable ? 'Web 正在运行' : '插件已就绪，Web 未启动'}`
    : dsh.cliInstalled ? 'CLI 已安装，补齐 web 与 headless 插件即可' : '先安装 DSH CLI，再连接 OpenManager 插件';
  const profiles = [
    { label: 'DSH CLI', ok: dsh.cliInstalled, detail: dsh.cliInstalled ? '已安装' : '未安装' },
    ...dsh.profiles.map((profile) => ({ label: profile.label, ok: profile.pluginInstalled, detail: profile.pluginInstalled ? '插件已连接' : profile.exists ? '等待安装插件' : 'profile 尚未创建' }))
  ];
  $('dshProfileGrid').innerHTML = profiles.map((profile) => `<div class="profile-item ${profile.ok ? 'ok' : ''}"><span>${profile.ok ? '● ' : '○ '}${escapeHtml(profile.label)}</span><small>${escapeHtml(profile.detail)}</small></div>`).join('');
  $('dshCapabilityGrid').innerHTML = dsh.capabilities.map((capability) => `<div class="capability-item"><span>${escapeHtml(capability.label)}</span><span class="capability-mode">${escapeHtml(capability.mode)}</span></div>`).join('');
  $('adapterStatusList').innerHTML = result.adapters.filter((adapter) => adapter.id !== 'deepseek-harness').map((adapter) => `<div class="adapter-row"><span>${adapter.installed ? '●' : '○'} ${escapeHtml(adapter.label)}</span><span>${adapter.installed ? '可用' : '未安装'}</span></div>`).join('');
  $('installDshButton').hidden = dsh.ready;
  $('installDshButton').disabled = !dsh.cliInstalled;
  $('dshWebLink').hidden = !dsh.web.reachable;
  if (dsh.web.url) $('dshWebLink').href = dsh.web.url;
}

function showConnectionCenter() {
  $('connectionCenterModal').classList.add('active');
  $('connectionStatus').textContent = '';
  loadConnectionStatus(false);
}

function hideConnectionCenter() { $('connectionCenterModal').classList.remove('active'); }

async function loadConnectionStatus(refresh = false) {
  $('connectionStatus').textContent = refresh ? '正在重新检查…' : '';
  const result = refresh ? await api.integrations.refresh() : await api.integrations.status();
  if (result.error) {
    $('connectionStatus').textContent = result.error;
    return;
  }
  $('connectionStatus').textContent = '';
  renderConnectionStatus(result);
}

async function installDshPlugin() {
  const button = $('installDshButton');
  button.disabled = true;
  button.textContent = '正在安装…';
  $('connectionStatus').textContent = '正在写入 DSH web 与 headless profile，这可能需要一分钟。';
  const result = await api.integrations.installDsh();
  button.textContent = '安装 / 修复插件';
  if (result.error) {
    $('connectionStatus').textContent = result.error;
    button.disabled = false;
    return;
  }
  $('connectionStatus').textContent = 'DSH 插件连接完成。';
  renderConnectionStatus(result.status);
  await syncHarnesses();
}

async function previewMemoryTransfer() {
  const source = $('memorySourceProject').value;
  $('memoryTransferStatus').textContent = '';
  state.memoryTransferPreview = null;
  $('memoryTransferButton').disabled = true;
  if (!source) {
    $('memoryTransferPreview').innerHTML = '<span>选择一个项目查看可迁移内容。</span>';
    return;
  }
  $('memoryTransferPreview').innerHTML = '<span>正在比较两边的记忆…</span>';
  const result = await api.projects.previewMemoryTransfer(state.currentProject, source);
  if (result.error) {
    $('memoryTransferStatus').textContent = result.error;
    return;
  }
  state.memoryTransferPreview = result;
  $('memoryTransferPreview').innerHTML = result.items.length ? `
    <strong>${result.transferable} 条可加入${result.duplicates ? ` · ${result.duplicates} 条已存在` : ''}</strong>
    ${result.items.map((item) => `<div class="transfer-item ${item.exists ? 'duplicate' : ''}"><span class="transfer-type">${escapeHtml(item.type)}</span><span>${escapeHtml(item.text)}${item.exists ? ' · 已存在' : ''}</span></div>`).join('')}
  ` : '<span>来源项目暂时没有可迁移的已确认记忆或项目焦点。</span>';
  $('memoryTransferButton').disabled = result.transferable === 0;
}

async function commitMemoryTransfer() {
  const source = $('memorySourceProject').value;
  if (!source || !state.memoryTransferPreview) return;
  const button = $('memoryTransferButton');
  button.disabled = true;
  button.textContent = '正在迁移…';
  const result = await api.projects.transferMemory(state.currentProject, source);
  button.textContent = '加入记忆收件箱';
  if (result.error) {
    $('memoryTransferStatus').textContent = result.error;
    button.disabled = false;
    return;
  }
  hideMigrationCenter();
  await loadPulse();
  state.latestRecovery = { type: 'memory', project: state.currentProject, transferId: result.transferId };
  $('recoveryMessage').textContent = `已加入 ${result.added} 条记忆候选`;
  $('recoveryAction').textContent = '撤销迁移';
  $('recoveryBar').hidden = false;
}

function safeBackupFilename(value) {
  return String(value || 'openmanager-project').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'openmanager-project';
}

async function downloadProjectBackup() {
  if (!state.currentProject) return;
  const result = await api.projects.export(state.currentProject);
  if (result.error) {
    $('backupStatus').textContent = result.error;
    return;
  }
  const blob = new Blob([JSON.stringify(result.export, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBackupFilename(state.currentProject)}.openmanager.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('项目备份已下载');
}

async function previewProjectBackup(event) {
  $('backupStatus').textContent = '';
  $('restoreBackupButton').disabled = true;
  $('backupNameField').hidden = true;
  state.backupBundle = null;
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    $('backupStatus').textContent = '备份文件超过 8 MB。';
    return;
  }
  try {
    const bundle = JSON.parse(await file.text());
    const result = await api.projects.importPreview({ bundle });
    if (result.error) throw new Error(result.error);
    state.backupBundle = bundle;
    state.backupPreview = result;
    $('backupProjectName').value = result.requestedName;
    $('backupNameField').hidden = false;
    $('backupPreview').innerHTML = `<strong>${escapeHtml(result.summary.name)}</strong><span>${result.summary.sessions} 段会话 · ${result.summary.messages} 条消息 · ${result.summary.tasks} 个任务 · ${result.summary.approvedMemory} 条已确认记忆</span>`;
    refreshBackupName();
  } catch (error) {
    $('backupPreview').innerHTML = '<span>无法预览这个文件。</span>';
    $('backupStatus').textContent = error.message;
  }
}

function refreshBackupName() {
  const name = $('backupProjectName').value.trim();
  const existing = state.projects.some((project) => project.name === name);
  $('backupStatus').textContent = existing ? '已有同名项目，请换一个名称。' : '';
  $('restoreBackupButton').disabled = !state.backupBundle || !name || existing;
}

async function restoreProjectBackup() {
  if (!state.backupBundle) return;
  const name = $('backupProjectName').value.trim();
  const button = $('restoreBackupButton');
  button.disabled = true;
  button.textContent = '正在恢复…';
  const result = await api.projects.importBundle({ bundle: state.backupBundle, name });
  button.textContent = '恢复为新项目';
  if (result.error) {
    $('backupStatus').textContent = result.error;
    button.disabled = false;
    return;
  }
  state.currentProject = name;
  hideMigrationCenter();
  await loadProjects(false);
  showToast('项目已从备份恢复');
}

async function ensureCurrentSession() {
  const pulse = state.pulse;
  if (pulse.project.currentSession) return pulse.project.currentSession;
  if (pulse.sessions.length) {
    await api.sessions.switch(state.currentProject, pulse.sessions[0].id);
    return pulse.sessions[0].id;
  }
  const created = await api.sessions.create(state.currentProject, '开始推进');
  return created.sessionId;
}

async function startProject() {
  await persistFocus();
  const sessionId = await ensureCurrentSession();
  const next = $('nextActionInput').value.trim();
  const focus = state.pulse.project.focus || {};
  const message = next
    ? `继续推进项目。阶段结果：${focus.outcome || '未填写'}。当前最重要的下一步是：${next}。${focus.blocker ? `当前阻碍：${focus.blocker}。` : ''}`
    : '读取当前项目焦点和记忆，告诉我现在最应该推进的一件事，然后直接开始。';
  $('runPanel').hidden = false;
  $('runStatus').textContent = '执行器正在接手当前焦点…';
  $('runResult').textContent = '';
  await api.sessions.appendEntry(state.currentProject, sessionId, {
    type: 'user',
    text: message,
    time: new Date().toISOString()
  });
  const started = await api.harnesses.chatStart({ project: state.currentProject, session: sessionId, message });
  if (!started.runId) throw new Error(started.error || '未拿到运行 ID');
  state.runId = started.runId;
  pollRun();
}

async function pollRun() {
  if (!state.runId) return;
  const snapshot = await api.harnesses.chatStatus(state.runId, 0);
  $('runStatus').textContent = snapshot.done ? '本轮推进完成' : `执行器：${snapshot.status || 'working'}`;
  if (snapshot.done) {
    const result = snapshot.result || {};
    $('runResult').textContent = result.response || result.error || '已完成';
    state.runId = null;
    await loadPulse();
    return;
  }
  state.pollTimer = window.setTimeout(pollRun, 900);
}

function showCreateProjectModal() {
  $('newProjectStatus').textContent = '';
  $('newProjectHarness').value = state.sync?.adapters?.some((adapter) => adapter.id === 'deepseek-harness' && adapter.installed)
    ? 'deepseek-harness'
    : 'auto';
  $('createProjectModal').classList.add('active');
  syncHarnessFields('newProject');
  window.setTimeout(() => $('newProjectName').focus(), 0);
}
function hideCreateProjectModal() { $('createProjectModal').classList.remove('active'); }
async function pickWorkspace(prefix) {
  const status = $(`${prefix}Status`);
  status.textContent = '正在打开文件夹选择器…';
  try {
    const result = await api.system.pickDirectory();
    if (result.error) throw new Error(result.error);
    if (result.path) $(`${prefix}WorkspacePath`).value = result.path;
    status.textContent = '';
  } catch (error) {
    status.textContent = error.message;
  }
}
function showMemoryEditor() {
  $('sharedMemoryInput').value = state.pulse?.memory?.shared || '';
  $('memoryEditorModal').classList.add('active');
}
function hideMemoryEditor() { $('memoryEditorModal').classList.remove('active'); }
async function saveSharedMemory() {
  const content = $('sharedMemoryInput').value;
  const result = await api.memory.saveShared(state.currentProject, content);
  if (result.error) throw new Error(result.error);
  hideMemoryEditor();
  await loadPulse();
  showToast('项目记忆已保存');
}
async function createProject() {
  const name = $('newProjectName').value.trim();
  const description = $('newProjectDesc').value.trim();
  const status = $('newProjectStatus');
  if (!name) {
    status.textContent = '先给项目起个名字。';
    $('newProjectName').focus();
    return;
  }
  const button = $('createProjectButton');
  button.disabled = true;
  button.textContent = '正在创建…';
  status.textContent = '';
  try {
    const result = await api.projects.create({
      name,
      description,
      workspacePath: $('newProjectWorkspacePath').value.trim() || null,
      harness: {
        id: $('newProjectHarness').value || 'auto',
        provider: $('newProjectProvider').value.trim() || null,
        model: $('newProjectModel').value.trim() || null,
        transport: 'local'
      }
    });
    if (result.error) throw new Error(result.error);
    hideCreateProjectModal();
    state.currentProject = name;
    await loadProjects(false);
    showToast('项目已准备好');
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = '创建并进入';
  }
}

function createSession() {
  $('newSessionStatus').textContent = '';
  $('newSessionName').value = state.pulse?.project?.focus?.nextAction || '';
  $('createSessionModal').classList.add('active');
  window.setTimeout(() => $('newSessionName').focus(), 0);
}
function hideCreateSessionModal() { $('createSessionModal').classList.remove('active'); }
async function confirmCreateSession() {
  const name = $('newSessionName').value.trim();
  if (!name) {
    $('newSessionStatus').textContent = '写一个容易找回的会话名称。';
    return;
  }
  const result = await api.sessions.create(state.currentProject, name);
  if (result.error) {
    $('newSessionStatus').textContent = result.error;
    return;
  }
  hideCreateSessionModal();
  await loadPulse();
  openConversation(result.sessionId);
}

async function openConversation(sessionId) {
  await api.sessions.switch(state.currentProject, sessionId);
  window.location.href = `/classic.html?project=${encodeURIComponent(state.currentProject)}&session=${encodeURIComponent(sessionId)}`;
}

function showProjectManager() {
  $('manageProjectName').value = state.pulse?.project?.name || '';
  $('manageProjectDesc').value = state.pulse?.project?.description || '';
  $('manageProjectWorkspacePath').value = state.pulse?.project?.workspacePath || '';
  $('manageProjectStatus').textContent = '';
  const harness = state.pulse?.project?.harness || { id: 'auto' };
  $('manageProjectHarness').value = harness.id || 'auto';
  $('manageProjectProvider').value = harness.provider || '';
  $('manageProjectModel').value = harness.model || '';
  syncHarnessFields('manageProject');
  $('projectManagerModal').classList.add('active');
}
function hideProjectManager() { $('projectManagerModal').classList.remove('active'); }
async function saveProjectBasics() {
  const oldName = state.currentProject;
  const newName = $('manageProjectName').value.trim();
  const description = $('manageProjectDesc').value.trim();
  const status = $('manageProjectStatus');
  if (!newName) {
    status.textContent = '项目名称不能为空。';
    return;
  }
  status.textContent = '';
  try {
    if (newName !== oldName) {
      const renamed = await api.projects.rename(oldName, newName);
      if (renamed.error) throw new Error(renamed.error);
      state.currentProject = newName;
    }
    const updated = await api.projects.updateSettings(state.currentProject, {
      description,
      workspacePath: $('manageProjectWorkspacePath').value.trim() || null,
      harness: {
        id: $('manageProjectHarness').value || 'auto',
        provider: $('manageProjectProvider').value.trim() || null,
        model: $('manageProjectModel').value.trim() || null,
        transport: 'local'
      }
    });
    if (updated.error) throw new Error(updated.error);
    hideProjectManager();
    await loadProjects(false);
    showToast('项目已更新');
  } catch (error) {
    status.textContent = error.message;
  }
}
async function deleteCurrentProject() {
  const name = state.currentProject;
  if (!window.confirm(`把“${name}”移到本机归档？代码文件夹不会被删除，你也可以立即撤销。`)) return;
  const removed = await api.projects.remove(name);
  if (removed.error) throw new Error(removed.error);
  hideProjectManager();
  state.currentProject = null;
  state.pulse = null;
  state.latestRecovery = { type: 'archive', archiveId: removed.archiveId, name };
  await loadProjects();
  $('recoveryMessage').textContent = `“${name}”已归档`;
  $('recoveryAction').textContent = '撤销归档';
  $('recoveryBar').hidden = false;
}

function hideRecoveryBar() { $('recoveryBar').hidden = true; }
async function performRecovery() {
  const recovery = state.latestRecovery;
  if (!recovery) return;
  if (recovery.type === 'memory') {
    const undone = await api.projects.undoMemoryTransfer(recovery.project, recovery.transferId);
    if (undone.error) {
      showToast(undone.error, '#b24b56');
      return;
    }
    state.latestRecovery = null;
    hideRecoveryBar();
    if (state.currentProject === recovery.project) await loadPulse();
    showToast(`已撤销 ${undone.removed} 条未确认记忆`, '#64748b');
    return;
  }
  const restored = await api.projects.restoreArchive(recovery.archiveId, recovery.name);
  if (restored.error) {
    showToast(restored.error, '#b24b56');
    return;
  }
  state.currentProject = recovery.name;
  state.latestRecovery = null;
  hideRecoveryBar();
  await loadProjects(false);
  showToast('项目已恢复');
}

async function init() {
  await Promise.all([loadProjects(), syncHarnesses()]);
  $('quickTaskInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') addTask();
  });
}

Object.assign(window, {
  selectProject, syncHarnesses, saveFocus, addTask, toggleTask, deleteTask,
  reviewMemory, startProject, showCreateProjectModal, hideCreateProjectModal,
  createProject, createSession, openConversation, showMemoryEditor, hideMemoryEditor,
  hideCreateSessionModal, confirmCreateSession, pickWorkspace,
  saveSharedMemory, showProjectManager, hideProjectManager, saveProjectBasics, deleteCurrentProject,
  syncHarnessFields, showMigrationCenter, hideMigrationCenter, showMigrationTab,
  previewMemoryTransfer, commitMemoryTransfer, downloadProjectBackup, previewProjectBackup,
  refreshBackupName, restoreProjectBackup, hideRecoveryBar, performRecovery,
  loadArchives, restoreArchive, showConnectionCenter, hideConnectionCenter,
  loadConnectionStatus, installDshPlugin
});

init().catch((error) => {
  console.error(error);
  showToast(`加载失败：${error.message}`, '#b24b56');
});

window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  const message = event.reason?.message || '操作失败，请稍后重试';
  showToast(message, '#b24b56');
});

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
  pollTimer: null
};

const $ = (id) => document.getElementById(id);
const formatDate = (value) => value ? new Date(value).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '还没有记录';

function projectSummary(project) {
  const pending = project.tasks?.pending || 0;
  return `${pending} 个下一步 · ${project.sessions || 0} 段工作`;
}

function renderProjects() {
  $('projectCount').textContent = `${state.projects.length}`;
  $('projectList').innerHTML = state.projects.length ? state.projects.map((project) => `
    <button class="project-row ${project.name === state.currentProject ? 'active' : ''}" onclick="selectProject(decodeURIComponent('${encodeURIComponent(project.name)}'))">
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
  const selectedId = !configuredId || configuredId === 'auto' ? sync?.recommended : configuredId;
  const selected = installed.find((adapter) => adapter.id === selectedId) || installed[0];
  $('syncLabel').textContent = selected ? `${selected.label} 已就绪` : '没有可用执行器';
  $('syncMeta').textContent = installed.length
    ? installed.map((adapter) => `${adapter.label} ${String(adapter.version || '').split('\n')[0]}`).join(' · ')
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
    <button class="session-row ${session.id === currentSession ? 'active' : ''}" onclick="openConversation(decodeURIComponent('${encodeURIComponent(session.id)}'))">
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
  $('createProjectModal').classList.add('active');
  syncHarnessFields('newProject');
}
function hideCreateProjectModal() { $('createProjectModal').classList.remove('active'); }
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
  if (!name) return;
  const result = await api.projects.create({
    name,
    description,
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
}

async function createSession() {
  const name = window.prompt('这段工作叫什么？', '新的工作线程');
  if (!name) return;
  const result = await api.sessions.create(state.currentProject, name);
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
  if (!newName) return;
  if (newName !== oldName) {
    const renamed = await api.projects.rename(oldName, newName);
    if (renamed.error) throw new Error(renamed.error);
    state.currentProject = newName;
  }
  const updated = await api.projects.updateSettings(state.currentProject, {
    description,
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
}
async function deleteCurrentProject() {
  const name = state.currentProject;
  if (!window.confirm(`删除“${name}”以及本地保存的会话和记忆？此操作无法撤销。`)) return;
  const removed = await api.projects.remove(name);
  if (removed.error) throw new Error(removed.error);
  hideProjectManager();
  state.currentProject = null;
  state.pulse = null;
  await loadProjects();
  showToast('项目已删除', '#64748b');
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
  saveSharedMemory, showProjectManager, hideProjectManager, saveProjectBasics, deleteCurrentProject,
  syncHarnessFields
});

init().catch((error) => {
  console.error(error);
  showToast(`加载失败：${error.message}`, '#b24b56');
});

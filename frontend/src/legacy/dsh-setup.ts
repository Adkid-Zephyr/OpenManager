// @ts-nocheck

const COMMANDS = Object.freeze({
  install: 'npm install -g @deepseek-ai/dsh@latest',
  setup: 'openmanager dsh setup',
  doctor: 'openmanager dsh doctor',
  web: 'openmanager dsh web'
});

export function createDshSetupController({ api, escapeHtml, showToast }) {
  let status = null;
  let busyAction = '';
  let lastError = '';
  let initialized = false;
  let lastRefreshAt = 0;

  function statusTone(value) {
    return value ? 'ready' : 'attention';
  }

  function setTriggerState() {
    const trigger = document.getElementById('dshStatusButton');
    const dot = document.getElementById('dshStatusDot');
    const label = document.getElementById('dshStatusLabel');
    if (!trigger || !dot || !label) return;

    const dsh = status?.dsh;
    if (!dsh) {
      dot.className = 'dsh-status-dot is-loading';
      label.textContent = 'DSH';
      trigger.title = '正在检查 DeepSeek Harness';
      return;
    }
    const connected = Boolean(dsh?.ready && dsh?.web?.reachable && dsh?.web?.pluginLoaded);
    const configured = Boolean(dsh?.ready);
    dot.className = `dsh-status-dot ${connected ? 'is-ready' : configured ? 'is-idle' : 'is-attention'}`;
    const needsRestart = Boolean(dsh?.web?.reachable && !dsh?.web?.pluginLoaded);
    label.textContent = connected ? 'DSH 已连接' : needsRestart ? 'DSH 需重启' : configured ? 'DSH 已就绪' : 'DSH 设置';
    trigger.title = connected
      ? `DeepSeek Harness ${dsh.version || ''} 已连接`
      : needsRestart
        ? 'DSH Web 需要重启以加载 OpenManager 插件'
      : configured
        ? 'DeepSeek Harness 已安装；会话打开时会自动启动 Web'
        : '配置 DeepSeek Harness';
  }

  function ensureModal() {
    let overlay = document.getElementById('dshSetupModal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'dshSetupModal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'dshSetupTitle');
    overlay.innerHTML = `
      <div class="modal dsh-setup-modal">
        <div class="dsh-setup-heading">
          <div>
            <div class="dsh-setup-kicker">原生对话执行器</div>
            <h2 id="dshSetupTitle">DeepSeek Harness</h2>
            <p>DSH 负责对话与执行，OpenManager 负责项目、任务和跨会话记忆。</p>
          </div>
          <button class="dsh-setup-close" type="button" onclick="hideDshSetupModal()" aria-label="关闭">×</button>
        </div>
        <div id="dshSetupContent" class="dsh-setup-content"></div>
      </div>
    `;
    overlay.addEventListener('pointerdown', (event) => {
      if (event.target === overlay) hideDshSetupModal();
    });
    document.body.appendChild(overlay);
    return overlay;
  }

  function statusRow({ ready, label, detail, action = '' }) {
    const tone = statusTone(ready);
    return `
      <div class="dsh-setup-row">
        <span class="dsh-setup-row-dot is-${tone}" aria-hidden="true"></span>
        <div class="dsh-setup-row-copy">
          <strong>${escapeHtml(label)}</strong>
          <span>${escapeHtml(detail)}</span>
        </div>
        ${action}
      </div>
    `;
  }

  function actionButton({ label, action, primary = false, disabled = false }) {
    return `<button class="btn ${primary ? 'btn-primary' : 'btn-secondary'}" type="button" onclick="${action}" ${disabled ? 'disabled' : ''}>${escapeHtml(label)}</button>`;
  }

  function render() {
    setTriggerState();
    const content = document.getElementById('dshSetupContent');
    if (!content) return;

    if (!status) {
      content.innerHTML = `
        ${lastError ? `<div class="dsh-setup-error">${escapeHtml(lastError)}</div>` : ''}
        <div class="dsh-setup-loading"><span class="dsh-setup-spinner"></span>正在检查本机 DSH 环境…</div>
      `;
      return;
    }

    const dsh = status.dsh || {};
    const profiles = Array.isArray(dsh.profiles) ? dsh.profiles : [];
    const installedProfiles = profiles.filter((profile) => profile.pluginInstalled).length;
    const web = dsh.web || {};
    const compatibility = dsh.compatibility || {};
    const compatibilityWarning = dsh.cliInstalled && compatibility.state && compatibility.state !== 'verified'
      ? `<div class="dsh-setup-note ${compatibility.state === 'older' ? 'is-warning' : ''}">${escapeHtml(compatibility.message || '')}</div>`
      : '';
    const installAction = !dsh.cliInstalled
      ? `<button class="dsh-setup-inline" type="button" onclick="copyDshCommand('install')">复制安装命令</button>`
      : '';
    const profileAction = dsh.cliInstalled && !dsh.allProfilesInstalled
      ? `<button class="dsh-setup-inline" type="button" onclick="installDshPlugin()" ${busyAction ? 'disabled' : ''}>安装插件</button>`
      : '';
    const webAction = dsh.ready && !web.reachable
      ? `<button class="dsh-setup-inline" type="button" onclick="startDshWeb()" ${busyAction ? 'disabled' : ''}>启动</button>`
      : web.reachable && !web.pluginLoaded
        ? `<button class="dsh-setup-inline" type="button" onclick="copyDshCommand('web')">重启命令</button>`
      : '';

    let primaryAction = actionButton({
      label: '复制 DSH 安装命令',
      action: "copyDshCommand('install')",
      primary: true
    });
    if (dsh.cliInstalled && !dsh.allProfilesInstalled) {
      primaryAction = actionButton({
        label: busyAction === 'install' ? '正在安装…' : '安装 OpenManager 插件',
        action: 'installDshPlugin()',
        primary: true,
        disabled: Boolean(busyAction)
      });
    } else if (dsh.ready && !web.reachable) {
      primaryAction = actionButton({
        label: busyAction === 'start' ? '正在启动…' : '启动 DSH Web',
        action: 'startDshWeb()',
        primary: true,
        disabled: Boolean(busyAction)
      });
    } else if (dsh.ready && web.reachable && !web.pluginLoaded) {
      primaryAction = actionButton({ label: '复制 DSH 重启命令', action: "copyDshCommand('web')", primary: true });
    } else if (dsh.ready && web.reachable && web.pluginLoaded) {
      primaryAction = actionButton({ label: '打开 DSH', action: 'openDshWeb()', primary: true });
    }

    content.innerHTML = `
      ${lastError ? `<div class="dsh-setup-error">${escapeHtml(lastError)}</div>` : ''}
      <div class="dsh-setup-status-list">
        ${statusRow({
          ready: dsh.cliInstalled,
          label: 'DSH CLI',
          detail: dsh.cliInstalled ? `${dsh.version || '已安装'}${compatibility.verified ? ' · 已验证' : ''}` : '尚未安装',
          action: installAction
        })}
        ${statusRow({
          ready: dsh.allProfilesInstalled,
          label: 'OpenManager 插件',
          detail: `${installedProfiles}/${profiles.length || 2} 个 profile 已安装`,
          action: profileAction
        })}
        ${statusRow({
          ready: web.reachable && web.pluginLoaded,
          label: 'DSH Web',
          detail: web.reachable
            ? web.pluginLoaded
              ? `${web.url || '本机'}${web.managed ? ' · 由 OpenManager 启动' : ''}`
              : '正在运行，但尚未加载 OpenManager 插件；请重启 DSH Web'
            : web.error || '未运行；打开项目会话时也会自动启动',
          action: webAction
        })}
      </div>
      ${compatibilityWarning}
      <div class="dsh-setup-path">
        <strong>最短路径</strong>
        <span>选择 DSH 项目 → 新建会话 → 在 DSH 中继续</span>
      </div>
      <div class="dsh-setup-actions">
        <button class="btn btn-secondary" type="button" onclick="refreshDshStatus()" ${busyAction ? 'disabled' : ''}>刷新状态</button>
        <button class="btn btn-secondary" type="button" onclick="copyDshCommand('doctor')">复制诊断命令</button>
        ${primaryAction}
      </div>
    `;
  }

  async function refreshDshStatus(options = {}) {
    if (!options.silent) {
      busyAction = busyAction || 'refresh';
      lastError = '';
      render();
    }
    try {
      const result = options.cached ? await api.integrations.status() : await api.integrations.refresh();
      if (result?.error) throw new Error(result.error);
      status = result;
      lastRefreshAt = Date.now();
      return status;
    } catch (error) {
      lastError = error?.message || '暂时无法读取 DSH 状态';
      if (!options.silent) showToast(lastError, '#b42318');
      return null;
    } finally {
      if (busyAction === 'refresh') busyAction = '';
      render();
    }
  }

  async function installDshPlugin() {
    if (busyAction) return;
    busyAction = 'install';
    lastError = '';
    render();
    try {
      const result = await api.integrations.installDsh();
      if (result?.error) throw new Error(result.error);
      status = result.status || status;
      showToast('OpenManager 已安装到 DSH Web 与 Headless');
    } catch (error) {
      lastError = error?.message || 'DSH 插件安装失败';
    } finally {
      busyAction = '';
      render();
    }
  }

  async function startDshWeb() {
    if (busyAction) return;
    busyAction = 'start';
    lastError = '';
    render();
    try {
      const result = await api.integrations.startDsh();
      if (result?.error) throw new Error(result.error);
      status = result.status || status;
      showToast(result.alreadyRunning ? 'DSH Web 已在运行' : 'DSH Web 已启动');
    } catch (error) {
      lastError = error?.message || 'DSH Web 启动失败';
    } finally {
      busyAction = '';
      render();
    }
  }

  function openDshWeb() {
    const url = status?.dsh?.web?.url;
    if (!url) return;
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) opened.opener = null;
  }

  async function copyDshCommand(key) {
    const command = COMMANDS[key];
    if (!command) return;
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      const input = document.createElement('textarea');
      input.value = command;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
    }
    showToast(`已复制：${command}`);
  }

  function showDshSetupModal(options = {}) {
    const overlay = ensureModal();
    if (options.error) lastError = String(options.error);
    overlay.classList.add('active');
    render();
    if (!status || Date.now() - lastRefreshAt > 5000) {
      void refreshDshStatus({ silent: Boolean(options.error) });
    }
  }

  function hideDshSetupModal() {
    document.getElementById('dshSetupModal')?.classList.remove('active');
  }

  function initDshSetup() {
    if (initialized) return;
    initialized = true;
    setTriggerState();
    void refreshDshStatus({ silent: true, cached: true });
    window.addEventListener('focus', () => {
      if (Date.now() - lastRefreshAt > 30000) void refreshDshStatus({ silent: true, cached: true });
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') hideDshSetupModal();
    });
  }

  return {
    initDshSetup,
    showDshSetupModal,
    hideDshSetupModal,
    refreshDshStatus,
    installDshPlugin,
    startDshWeb,
    openDshWeb,
    copyDshCommand
  };
}

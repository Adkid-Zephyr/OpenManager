window.__ModuleLoader__.load({
  id: 'openmanager',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    const React = require('react');
    const { createElement: h, useCallback, useEffect, useMemo, useRef, useState } = React;

    const inject = ['sessions', 'workspaces', 'slots'];
    const STORAGE_KEY = 'openmanager:dsh-session-bindings:v1';
    const BINDING_EVENT = 'openmanager:session-binding';
    const STYLE_ID = 'openmanager/dsh-project-panel.css';

    const styles = `
      .omdsh-root{position:relative}
      .omdsh-trigger{display:inline-flex;align-items:center;gap:6px;max-width:190px;min-height:28px;padding:3px 7px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,#6b7280);font:500 12px/18px var(--dsw-font-family,system-ui,sans-serif);cursor:pointer}
      .omdsh-trigger:hover,.omdsh-trigger:focus-visible,.omdsh-trigger[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#171717)}
      .omdsh-mark{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:5px;background:var(--dsw-alias-state-business-tertiary,#e8edff);color:var(--dsw-alias-state-business-primary,#2347d3);font:700 10px/1 var(--dsw-font-family,system-ui,sans-serif)}
      .omdsh-trigger-label{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      .omdsh-count{flex:none;min-width:16px;padding:0 4px;border-radius:999px;background:var(--dsw-alias-fill-l2,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,#525252);font-size:10px;text-align:center}
      .omdsh-panel{position:absolute;top:calc(100% + 7px);left:0;z-index:120;box-sizing:border-box;width:390px;max-width:min(390px,calc(100vw - 32px));max-height:min(620px,calc(100vh - 110px));overflow:auto;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff));color:var(--dsw-alias-label-primary,#171717);box-shadow:var(--dsw-shadow-lv3,0 18px 46px rgba(0,0,0,.18));font-family:var(--dsw-font-family,system-ui,sans-serif)}
      .omdsh-panel-above{top:auto;bottom:calc(100% + 7px)}
      .omdsh-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:16px 16px 13px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.12))}
      .omdsh-kicker{margin:0 0 3px;color:var(--dsw-alias-state-business-primary,#2347d3);font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
      .omdsh-title{margin:0;font-size:15px;line-height:21px;font-weight:650;overflow-wrap:anywhere}
      .omdsh-desc{margin:4px 0 0;color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:16px}
      .omdsh-refresh{flex:none;padding:4px 7px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:18px;cursor:pointer}
      .omdsh-refresh:hover,.omdsh-refresh:focus-visible{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#171717)}
      .omdsh-refresh:disabled{opacity:.55;cursor:default}
      .omdsh-body{display:flex;flex-direction:column;gap:13px;padding:14px 16px}
      .omdsh-focus{display:grid;grid-template-columns:78px minmax(0,1fr);gap:7px 10px;margin:0}
      .omdsh-focus dt{color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:17px}
      .omdsh-focus dd{margin:0;color:var(--dsw-alias-label-primary,#171717);font-size:12px;line-height:17px;overflow-wrap:anywhere}
      .omdsh-muted{color:var(--dsw-alias-label-dimmed,var(--dsw-alias-label-tertiary,#a3a3a3))!important}
      .omdsh-section{padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.12))}
      .omdsh-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:7px}
      .omdsh-section-title{margin:0;color:var(--dsw-alias-label-secondary,#525252);font-size:11px;font-weight:650}
      .omdsh-section-count{color:var(--dsw-alias-label-tertiary,#737373);font-size:10px}
      .omdsh-list{display:flex;flex-direction:column;gap:5px;margin:0;padding:0;list-style:none}
      .omdsh-item{display:flex;align-items:flex-start;gap:7px;min-width:0;color:var(--dsw-alias-label-secondary,#404040);font-size:11px;line-height:16px}
      .omdsh-dot{flex:none;width:5px;height:5px;margin-top:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#2347d3)}
      .omdsh-item-text{min-width:0;flex:1;overflow-wrap:anywhere}
      .omdsh-type{flex:none;padding:0 5px;border-radius:5px;background:var(--dsw-alias-fill-l2,rgba(127,127,127,.1));color:var(--dsw-alias-label-tertiary,#737373);font-size:9px;line-height:16px}
      .omdsh-item-actions{display:flex;flex:none;align-items:center;gap:3px}
      .omdsh-item-action{min-height:20px;padding:1px 5px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary,#737373);font-size:10px;line-height:16px;cursor:pointer}
      .omdsh-item-action:hover,.omdsh-item-action:focus-visible{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#171717)}
      .omdsh-item-action-primary{color:var(--dsw-alias-state-business-primary,#2347d3)}
      .omdsh-item-action:disabled{opacity:.48;cursor:default}
      .omdsh-empty{margin:0;color:var(--dsw-alias-label-tertiary,#737373);font-size:11px;line-height:17px}
      .omdsh-error{margin:0;padding:10px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c24141) 9%,transparent);color:var(--dsw-alias-state-error-primary,#b42318);font-size:11px;line-height:17px}
      .omdsh-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 16px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.12))}
      .omdsh-foot-meta{display:flex;min-width:0;flex-direction:column;gap:1px}
      .omdsh-updated{color:var(--dsw-alias-label-tertiary,#737373);font-size:10px;line-height:16px}
      .omdsh-context{color:var(--dsw-alias-state-success-primary,#288a57);font-size:10px;line-height:14px}
      .omdsh-context-pending{color:var(--dsw-alias-state-warn-primary,#a76500)}
      .omdsh-actions{display:flex;align-items:center;gap:5px}
      .omdsh-link{display:inline-flex;align-items:center;min-height:26px;padding:0 8px;border-radius:7px;color:var(--dsw-alias-label-secondary,#404040);font-size:11px;line-height:26px;text-decoration:none}
      .omdsh-link:hover,.omdsh-link:focus-visible{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#171717)}
      .omdsh-link-primary{background:var(--dsw-alias-button-primary-fill,#2347d3);color:var(--dsw-alias-label-primary-foreground,#fff)}
      .omdsh-link-primary:hover,.omdsh-link-primary:focus-visible{background:var(--dsw-alias-button-primary-hover,#1939b7);color:var(--dsw-alias-label-primary-foreground,#fff)}
      @media(max-width:640px){.omdsh-panel{position:fixed;top:56px;right:12px;left:12px;width:auto;max-width:none;max-height:calc(100vh - 68px)}}
    `;

    function ensureStyles() {
      if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`)) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = 'openmanager';
      tag.dataset.pluginCss = STYLE_ID;
      tag.textContent = styles;
      document.head.appendChild(tag);
    }

    function normalizeLoopbackUrl(value) {
      try {
        const url = new URL(String(value || ''));
        if (!['http:', 'https:'].includes(url.protocol)) return null;
        if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname)) return null;
        if (url.username || url.password) return null;
        return url.origin;
      } catch {
        return null;
      }
    }

    function decodeIntent(value) {
      try {
        const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
        const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
        const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
        const intent = JSON.parse(new TextDecoder().decode(bytes));
        if (
          intent?.version !== 1 ||
          typeof intent.sessionId !== 'string' || !intent.sessionId.startsWith('openmanager-') ||
          typeof intent.workspacePath !== 'string' || !intent.workspacePath ||
          typeof intent.projectName !== 'string' || !intent.projectName ||
          typeof intent.sessionName !== 'string'
        ) return null;
        return intent;
      } catch {
        return null;
      }
    }

    function readIntent() {
      const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
      return decodeIntent(new URLSearchParams(hash).get('openmanager'));
    }

    function clearIntent() {
      const url = new URL(window.location.href);
      url.hash = '';
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    }

    function readBindingStore() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch {
        return {};
      }
    }

    function validateBinding(value, sessionId) {
      const openManagerUrl = normalizeLoopbackUrl(value?.openManagerUrl);
      if (
        !value || value.version !== 1 || value.sessionId !== sessionId ||
        !sessionId.startsWith('openmanager-') || !openManagerUrl ||
        typeof value.projectName !== 'string' || !value.projectName
      ) return null;
      return { ...value, openManagerUrl };
    }

    function readBinding(sessionId) {
      return validateBinding(readBindingStore()[sessionId], sessionId);
    }

    function persistBinding(intent) {
      const openManagerUrl = normalizeLoopbackUrl(intent.openManagerUrl);
      if (!openManagerUrl) return null;
      const binding = {
        version: 1,
        sessionId: intent.sessionId,
        projectName: intent.projectName,
        sessionName: intent.sessionName,
        workspacePath: intent.workspacePath,
        openManagerUrl,
        linkedAt: new Date().toISOString()
      };
      try {
        const store = readBindingStore();
        store[intent.sessionId] = binding;
        const entries = Object.entries(store)
          .sort((left, right) => String(right[1]?.linkedAt || '').localeCompare(String(left[1]?.linkedAt || '')))
          .slice(0, 100);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch (error) {
        console.warn('OpenManager could not persist the DSH session binding:', error);
      }
      window.dispatchEvent(new CustomEvent(BINDING_EVENT, { detail: binding }));
      return binding;
    }

    function createNotice() {
      const previous = document.querySelector('[data-openmanager-handoff]');
      if (previous) previous.remove();
      const notice = document.createElement('div');
      notice.dataset.openmanagerHandoff = 'true';
      Object.assign(notice.style, {
        position: 'fixed', top: '18px', left: '50%', transform: 'translateX(-50%)',
        zIndex: '2147483647', padding: '10px 14px', borderRadius: '10px',
        border: '1px solid rgba(127, 127, 127, .22)', background: 'rgba(24, 24, 27, .94)',
        color: '#f4f4f5', boxShadow: '0 12px 32px rgba(0, 0, 0, .24)',
        font: '500 13px/1.4 system-ui, sans-serif'
      });
      notice.textContent = '正在从 OpenManager 打开 DSH 会话…';
      document.body.appendChild(notice);
      return {
        success(text) { notice.textContent = text; window.setTimeout(() => notice.remove(), 2200); },
        error(text) {
          notice.textContent = text;
          notice.style.background = 'rgba(127, 29, 29, .96)';
          window.setTimeout(() => notice.remove(), 9000);
        },
        remove() { notice.remove(); }
      };
    }

    async function openIntent(ctx, intent, notice) {
      persistBinding(intent);
      const listed = ctx.sessions.list.getSnapshot().byId[intent.sessionId];
      let sessionId = intent.sessionId;

      if (!listed) {
        const workspace = await ctx.workspaces.create({ path: intent.workspacePath });
        sessionId = await ctx.sessions.create({
          workspaceId: workspace.workspaceId,
          sessionId: intent.sessionId
        });
      }

      const current = ctx.sessions.list.getSnapshot().byId[sessionId];
      if (current?.displayTitle !== intent.sessionName) {
        const session = ctx.sessions.binding(sessionId)?.session;
        if (session) {
          const renamed = await session.rename(intent.sessionName);
          if (!renamed.ok) throw new Error(renamed.error.message);
        }
      }

      ctx.sessions.open(sessionId);
      clearIntent();
      notice.success(`已进入「${intent.sessionName}」`);
    }

    function useSessionBinding(sessionId) {
      const [binding, setBinding] = useState(() => readBinding(sessionId));
      useEffect(() => {
        const onBinding = (event) => {
          if (event.detail?.sessionId === sessionId) setBinding(validateBinding(event.detail, sessionId));
        };
        const onStorage = (event) => {
          if (event.key === STORAGE_KEY) setBinding(readBinding(sessionId));
        };
        window.addEventListener(BINDING_EVENT, onBinding);
        window.addEventListener('storage', onStorage);
        setBinding(readBinding(sessionId));
        return () => {
          window.removeEventListener(BINDING_EVENT, onBinding);
          window.removeEventListener('storage', onStorage);
        };
      }, [sessionId]);
      return binding;
    }

    function projectUrl(binding, tab) {
      const url = new URL(binding.openManagerUrl);
      url.searchParams.set('project', binding.projectName);
      if (tab) url.searchParams.set('tab', tab);
      return url.href;
    }

    function focusRow(label, value) {
      return [
        h('dt', { key: `${label}-label` }, label),
        h('dd', { key: `${label}-value`, className: value ? undefined : 'omdsh-muted' }, value || '尚未设置')
      ];
    }

    function ProjectPanelAction({ sessionId, panelPlacement }) {
      const binding = useSessionBinding(sessionId);
      const [open, setOpen] = useState(false);
      const [pulse, setPulse] = useState(null);
      const [status, setStatus] = useState('idle');
      const [error, setError] = useState('');
      const [actionError, setActionError] = useState('');
      const [actionKey, setActionKey] = useState('');
      const [updatedAt, setUpdatedAt] = useState(null);
      const rootRef = useRef(null);
      const triggerRef = useRef(null);
      const requestRef = useRef(null);

      const loadPulse = useCallback(async () => {
        if (!binding) return;
        requestRef.current?.abort();
        const controller = new AbortController();
        requestRef.current = controller;
        setStatus((current) => current === 'ready' ? 'refreshing' : 'loading');
        setError('');
        try {
          const endpoint = `${binding.openManagerUrl}/api/projects/${encodeURIComponent(binding.projectName)}/pulse`;
          const response = await fetch(endpoint, {
            headers: { Accept: 'application/json' },
            signal: controller.signal
          });
          const result = await response.json();
          if (!response.ok || result?.error) throw new Error(result?.error || `HTTP ${response.status}`);
          setPulse(result);
          setUpdatedAt(new Date());
          setStatus('ready');
        } catch (requestError) {
          if (requestError?.name === 'AbortError') return;
          setStatus('error');
          setError(requestError?.message || '无法连接 OpenManager');
        }
      }, [binding?.openManagerUrl, binding?.projectName]);

      const mutateProject = useCallback(async (key, endpoint, body = {}) => {
        if (!binding || actionKey) return;
        setActionKey(key);
        setActionError('');
        try {
          const response = await fetch(`${binding.openManagerUrl}${endpoint}`, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          const result = await response.json();
          if (!response.ok || result?.error) throw new Error(result?.error || `HTTP ${response.status}`);
          await loadPulse();
        } catch (mutationError) {
          setActionError(mutationError?.message || '项目操作失败');
        } finally {
          setActionKey('');
        }
      }, [binding?.openManagerUrl, binding?.projectName, actionKey, loadPulse]);

      useEffect(() => {
        setPulse(null);
        if (!binding) return;
        void loadPulse();
        const interval = window.setInterval(() => { void loadPulse(); }, 30000);
        const onFocus = () => { void loadPulse(); };
        window.addEventListener('focus', onFocus);
        return () => {
          window.clearInterval(interval);
          window.removeEventListener('focus', onFocus);
          requestRef.current?.abort();
        };
      }, [binding?.sessionId, binding?.openManagerUrl, binding?.projectName, loadPulse]);

      useEffect(() => {
        if (!open) return;
        const closeOutside = (event) => {
          if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
        };
        const closeEscape = (event) => {
          if (event.key !== 'Escape') return;
          setOpen(false);
          triggerRef.current?.focus();
        };
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('keydown', closeEscape);
        return () => {
          document.removeEventListener('pointerdown', closeOutside);
          document.removeEventListener('keydown', closeEscape);
        };
      }, [open]);

      if (!binding) return null;

      const tasks = Array.isArray(pulse?.tasks) ? pulse.tasks.filter((task) => !task.completed) : [];
      const memory = pulse?.memory || { candidates: [], pendingCount: 0 };
      const candidates = Array.isArray(memory.candidates) ? memory.candidates : [];
      const attentionCount = tasks.length + Number(memory.pendingCount || 0);
      const project = pulse?.project || {};
      const focus = project.focus || {};
      const title = project.name || binding.projectName;
      const updatedLabel = updatedAt
        ? `更新于 ${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : status === 'loading' ? '正在读取项目状态…' : '尚未同步';

      const projectApi = `/api/projects/${encodeURIComponent(binding.projectName)}`;
      const taskItems = tasks.slice(0, 5).map((task) => h('li', { className: 'omdsh-item', key: task.id }, [
        h('span', { className: 'omdsh-dot', key: 'dot' }),
        h('span', { className: 'omdsh-item-text', key: 'text' }, task.description),
        h('button', {
          className: 'omdsh-item-action omdsh-item-action-primary',
          type: 'button',
          key: 'complete',
          disabled: Boolean(actionKey),
          onClick: () => { void mutateProject(`task:${task.id}`, `${projectApi}/tasks/${encodeURIComponent(task.id)}/complete`); }
        }, actionKey === `task:${task.id}` ? '处理中…' : '完成')
      ]));
      const memoryItems = candidates.slice(0, 3).map((candidate) => h('li', { className: 'omdsh-item', key: candidate.id }, [
        h('span', { className: 'omdsh-type', key: 'type' }, candidate.type || 'context'),
        h('span', { className: 'omdsh-item-text', key: 'text' }, candidate.text),
        h('span', { className: 'omdsh-item-actions', key: 'actions' }, [
          h('button', {
            className: 'omdsh-item-action omdsh-item-action-primary',
            type: 'button',
            key: 'approve',
            disabled: Boolean(actionKey),
            onClick: () => { void mutateProject(`memory:${candidate.id}:approve`, `${projectApi}/memory/review`, { id: candidate.id, action: 'approve' }); }
          }, actionKey === `memory:${candidate.id}:approve` ? '处理中…' : '保留'),
          h('button', {
            className: 'omdsh-item-action',
            type: 'button',
            key: 'reject',
            disabled: Boolean(actionKey),
            onClick: () => { void mutateProject(`memory:${candidate.id}:reject`, `${projectApi}/memory/review`, { id: candidate.id, action: 'reject' }); }
          }, actionKey === `memory:${candidate.id}:reject` ? '处理中…' : '忽略')
        ])
      ]));

      return h('div', { className: 'omdsh-root', ref: rootRef }, [
        h('button', {
          key: 'trigger', ref: triggerRef, type: 'button', className: 'omdsh-trigger',
          'aria-expanded': open, 'aria-haspopup': 'dialog', title: `OpenManager · ${binding.projectName}`,
          onClick: () => setOpen((current) => !current)
        }, [
          h('span', { className: 'omdsh-mark', 'aria-hidden': 'true', key: 'mark' }, 'OM'),
          h('span', { className: 'omdsh-trigger-label', key: 'label' }, title),
          attentionCount > 0 ? h('span', { className: 'omdsh-count', key: 'count' }, attentionCount > 99 ? '99+' : attentionCount) : null
        ]),
        open ? h('section', {
          key: 'panel',
          className: panelPlacement === 'above' ? 'omdsh-panel omdsh-panel-above' : 'omdsh-panel',
          role: 'dialog',
          'aria-label': `${title} 项目状态`
        }, [
          h('header', { className: 'omdsh-head', key: 'head' }, [
            h('div', { key: 'identity' }, [
              h('p', { className: 'omdsh-kicker', key: 'kicker' }, 'OpenManager Project'),
              h('h2', { className: 'omdsh-title', key: 'title' }, title),
              project.description ? h('p', { className: 'omdsh-desc', key: 'desc' }, project.description) : null
            ]),
            h('button', {
              key: 'refresh', type: 'button', className: 'omdsh-refresh',
              disabled: status === 'loading' || status === 'refreshing', onClick: () => { void loadPulse(); }
            }, status === 'loading' || status === 'refreshing' ? '同步中…' : '刷新')
          ]),
          h('div', { className: 'omdsh-body', key: 'body' }, [
            error ? h('p', { className: 'omdsh-error', key: 'error' }, `项目状态读取失败：${error}`) : null,
            actionError ? h('p', { className: 'omdsh-error', key: 'action-error' }, `项目操作失败：${actionError}`) : null,
            h('dl', { className: 'omdsh-focus', key: 'focus' }, [
              ...focusRow('当前目标', focus.outcome),
              ...focusRow('下一步', focus.nextAction),
              ...focusRow('阻塞', focus.blocker)
            ]),
            h('section', { className: 'omdsh-section', key: 'tasks' }, [
              h('div', { className: 'omdsh-section-head', key: 'heading' }, [
                h('h3', { className: 'omdsh-section-title', key: 'title' }, '待办'),
                h('span', { className: 'omdsh-section-count', key: 'count' }, `${tasks.length} 项`)
              ]),
              taskItems.length > 0
                ? h('ul', { className: 'omdsh-list', key: 'list' }, taskItems)
                : h('p', { className: 'omdsh-empty', key: 'empty' }, status === 'loading' ? '正在读取…' : '没有未完成任务')
            ]),
            h('section', { className: 'omdsh-section', key: 'memory' }, [
              h('div', { className: 'omdsh-section-head', key: 'heading' }, [
                h('h3', { className: 'omdsh-section-title', key: 'title' }, '待审记忆'),
                h('span', { className: 'omdsh-section-count', key: 'count' }, `${Number(memory.pendingCount || 0)} 条`)
              ]),
              memoryItems.length > 0
                ? h('ul', { className: 'omdsh-list', key: 'list' }, memoryItems)
                : h('p', { className: 'omdsh-empty', key: 'empty' }, status === 'loading' ? '正在读取…' : '没有待审记忆')
            ])
          ]),
          h('footer', { className: 'omdsh-foot', key: 'foot' }, [
            h('span', { className: 'omdsh-foot-meta', key: 'meta' }, [
              h('span', {
                className: pulse?.context?.synced ? 'omdsh-context' : 'omdsh-context omdsh-context-pending',
                key: 'context',
                title: '目标、待办与已确认记忆通过 AGENTS.md 进入 DSH 原生上下文'
              }, pulse?.context?.synced ? '✓ 已注入 DSH 上下文' : '上下文待同步'),
              h('span', { className: 'omdsh-updated', key: 'updated' }, updatedLabel)
            ]),
            h('nav', { className: 'omdsh-actions', 'aria-label': 'OpenManager 项目入口', key: 'actions' }, [
              h('a', { className: 'omdsh-link', href: projectUrl(binding, 'tasks'), key: 'tasks' }, '任务'),
              h('a', { className: 'omdsh-link', href: projectUrl(binding, 'memory'), key: 'memory' }, '记忆'),
              h('a', { className: 'omdsh-link omdsh-link-primary', href: projectUrl(binding), key: 'workspace' }, '打开工作台 ↗')
            ])
          ])
        ]) : null
      ]);
    }

    function ProjectBlankSessionAction(props) {
      return props.session?.blank ? h(ProjectPanelAction, { ...props, panelPlacement: 'above' }) : null;
    }

    function apply(ctx) {
      ensureStyles();
      ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'openmanager-project',
        order: -5,
        label: 'OpenManager'
      }, ProjectPanelAction));
      ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'openmanager-project',
        order: 80,
        label: 'OpenManager'
      }, ProjectBlankSessionAction));

      const intent = readIntent();
      if (!intent) return;

      const notice = createNotice();
      ctx.effect(() => {
        let disposed = false;
        let started = false;
        let unsubscribe = () => {};
        const timeout = window.setTimeout(() => {
          if (started || disposed) return;
          started = true;
          notice.error('DSH 连接超时，请刷新页面后重试');
        }, 20000);

        const startWhenReady = () => {
          if (started || disposed || !ctx.workspaces.list.getSnapshot().baselinesReady) return;
          started = true;
          window.clearTimeout(timeout);
          void openIntent(ctx, intent, notice).catch((error) => {
            console.error('OpenManager DSH handoff failed:', error);
            notice.error(`无法打开 OpenManager 会话：${error?.message || '未知错误'}`);
          });
        };

        unsubscribe = ctx.workspaces.list.subscribe(startWhenReady);
        startWhenReady();
        return () => {
          disposed = true;
          window.clearTimeout(timeout);
          unsubscribe();
        };
      }, 'openmanager: session handoff');
    }

    Object.assign(exports, { apply, inject });
    return module.exports;
  }
});

function normalizeBaseUrl(value) {
  const parsed = new URL(String(value || ''));
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('openmanager-service: baseUrl must use http or https');
  }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) || parsed.username || parsed.password) {
    throw new Error('openmanager-service: baseUrl must be a credential-free loopback URL');
  }
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) {
    throw new Error('openmanager-service: baseUrl must not include a path, query, or fragment');
  }
  return parsed.href.replace(/\/$/, '');
}

function combineSignals(callerSignal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout;
}

export class OpenManagerService {
  constructor(config = {}) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.requestTimeoutMs = config.requestTimeoutMs;
    if (!Number.isSafeInteger(this.requestTimeoutMs) || this.requestTimeoutMs < 1000) {
      throw new Error('openmanager-service: requestTimeoutMs must be an integer of at least 1000');
    }
  }

  async request(path, { method = 'GET', body, signal } = {}) {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: combineSignals(signal, this.requestTimeoutMs)
    });
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}: invalid JSON response` }));
    if (!response.ok || payload?.error) {
      throw new Error(payload?.error || `OpenManager request failed with HTTP ${response.status}`);
    }
    return payload;
  }

  health(signal) {
    return this.request('/api/health', { signal });
  }

  readPulse(project, signal) {
    return this.request(`/api/projects/${encodeURIComponent(project)}/pulse`, { signal });
  }

  createTask(project, description, idempotencyKey, signal) {
    return this.request(`/api/projects/${encodeURIComponent(project)}/tasks`, {
      method: 'POST',
      body: { description, idempotencyKey },
      signal
    });
  }

  completeTask(project, taskId, signal) {
    return this.request(`/api/projects/${encodeURIComponent(project)}/tasks/${taskId}/complete`, {
      method: 'POST',
      signal
    });
  }

  updateFocus(project, focus, signal) {
    return this.request(`/api/projects/${encodeURIComponent(project)}/focus`, {
      method: 'POST',
      body: focus,
      signal
    });
  }

  proposeMemory(project, candidate, signal) {
    return this.request(`/api/projects/${encodeURIComponent(project)}/memory/candidates`, {
      method: 'POST',
      body: candidate,
      signal
    });
  }
}

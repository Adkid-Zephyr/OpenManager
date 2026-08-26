#!/usr/bin/env node

import http from 'http';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { HOST, PORT, PROJECTS_DIR, assertLoopbackRequest } from './context.js';
import { fileRoutes } from './routes/files.js';
import { openclawRoutes } from './routes/openclaw.js';
import { projectRoutes } from './routes/projects.js';
import { pulseRoutes } from './routes/pulse.js';
import { sessionRoutes } from './routes/sessions.js';
import { systemRoutes } from './routes/system.js';
import { integrationRoutes, stopManagedDshWeb } from './routes/integrations.js';
import { taskRoutes } from './routes/tasks.js';
import { isIntegrationRoute, matchRoute, parseBody, parseQuery, sendJson } from './lib/router.js';

const APP_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST_ROOT = resolve(APP_ROOT, 'dist');
const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const ALLOWED_API_ORIGINS = new Set([
  `http://${HOST}:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
  ...(() => {
    try {
      const configured = new URL(process.env.OPENMANAGER_DSH_WEB_URL || 'http://127.0.0.1:3080');
      return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(configured.hostname)
        ? [configured.origin]
        : [];
    } catch {
      return [];
    }
  })(),
  ...String(process.env.OPENMANAGER_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
]);

function resolveStaticFileFromRoot(rootDir, relativePath) {
  const filePath = join(rootDir, relativePath);
  if (!filePath.startsWith(rootDir) || !existsSync(filePath)) {
    return null;
  }

  return filePath;
}

function resolveStaticFile(reqUrl) {
  const pathname = decodeURIComponent(reqUrl).split('?')[0];
  if (pathname.startsWith('/api/')) {
    return null;
  }

  let relativePaths = [];
  if (pathname === '/') {
    relativePaths = [
      'dist/frontend/index.html',
      'frontend/index.html',
      'dist/app.html',
      'app.html'
    ];
  } else if (pathname === '/manual.html') {
    relativePaths = [
      'dist/frontend/manual.html',
      'frontend/manual.html',
      'dist/manual.html',
      'manual.html'
    ];
  } else if (pathname === '/classic.html') {
    relativePaths = [
      'dist/frontend/classic.html',
      'frontend/classic.html',
      'app.html'
    ];
  } else {
    const relativePath = pathname.replace(/^\/+/, '');
    if (!relativePath || relativePath.includes('..')) {
      return null;
    }
    relativePaths = [relativePath];
  }

  for (const relativePath of relativePaths) {
    for (const rootDir of [APP_ROOT, DIST_ROOT]) {
      const filePath = resolveStaticFileFromRoot(rootDir, relativePath);
      if (filePath) {
        return filePath;
      }
    }
  }

  return null;
}

function applyApiCors(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (!origin) {
    return true;
  }

  if (ALLOWED_API_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    return true;
  }

  return false;
}

const routes = {
  ...projectRoutes,
  ...pulseRoutes,
  ...sessionRoutes,
  ...taskRoutes,
  ...fileRoutes,
  ...openclawRoutes,
  ...integrationRoutes,
  ...systemRoutes
};

const server = http.createServer(async (req, res) => {
  const isApiRequest = req.url?.startsWith('/api/');
  if (isApiRequest) {
    const localUiOnlyRoute = req.url?.startsWith('/api/system/pick-directory')
      || req.url?.startsWith('/api/integrations/dsh/install')
      || req.url?.startsWith('/api/integrations/dsh/start');
    const serverIsLoopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(String(HOST).toLowerCase());
    if (localUiOnlyRoute && !serverIsLoopback) {
      sendJson(res, 403, { error: 'This local desktop action is disabled when OpenManager is exposed on the network' });
      return;
    }
    const corsAllowed = applyApiCors(req, res);
    if (!corsAllowed) {
      sendJson(res, 403, { error: 'Origin not allowed' });
      return;
    }
    const needsLoopbackVerification = isIntegrationRoute(req.url) || localUiOnlyRoute;
    if (!req.headers.origin && needsLoopbackVerification) {
      try {
        assertLoopbackRequest(req);
      } catch (error) {
        sendJson(res, 403, { error: error.message });
        return;
      }
    }
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, {
      name: 'OpenManager API',
      status: 'ok',
      host: HOST,
      port: PORT,
      projectsDir: PROJECTS_DIR
    });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const staticFile = resolveStaticFile(req.url);
    if (staticFile) {
      const ext = extname(staticFile).toLowerCase();
      const content = await readFile(staticFile);
      res.writeHead(200, {
        'Content-Type': STATIC_MIME_TYPES[ext] || 'application/octet-stream'
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
      return;
    }
  }

  const matched = matchRoute(routes, req);
  if (!matched) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  try {
    const body = await parseBody(req);
    const query = parseQuery(req.url);
    const result = await matched.handler(body, matched.params, query);

    if (
      req.method === 'GET' &&
      req.url.startsWith('/api/files/') &&
      result &&
      typeof result.content === 'string' &&
      result.mimeType
    ) {
      const safeFilename = String(result.filename).replace(/["\\\r\n]/g, '_');
      res.writeHead(200, {
        'Content-Type': result.mimeType,
        'Content-Disposition': `inline; filename="${safeFilename}"`
      });
      res.end(Buffer.from(result.content, 'base64'));
      return;
    }

    sendJson(res, 200, result);
  } catch (error) {
    console.error('Error:', error.message);
    sendJson(res, 400, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n🚀 OpenManager running at http://${HOST}:${PORT}`);
  console.log(`📁 Projects directory: ${PROJECTS_DIR}`);
  console.log(`🌐 App: http://${HOST}:${PORT}/`);
  console.log(`📘 Manual: http://${HOST}:${PORT}/manual.html`);
  console.log('\n按 Ctrl+C 停止服务器\n');
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopManagedDshWeb();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

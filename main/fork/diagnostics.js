'use strict';
// [FORK] Camada estruturada de logs de eventos e erros (JSONL rotativo).
// Grava em <userData>/logs/orbitals-events.jsonl e espelha em <appRoot>/logs/orbitals-events.jsonl
// quando a pasta do projeto/app for gravável (facilitando análise direta no PC de jogos).

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB por arquivo (mantém .1 anterior)
const RING_SIZE = 250;

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    const key = String(k).slice(0, 64);
    if (/token|secret|apikey|password|auth/i.test(key)) {
      out[key] = '[REDACTED]';
    } else if (v instanceof Error) {
      out[key] = { message: v.message, stack: String(v.stack || '').slice(0, 600) };
    } else if (typeof v === 'string') {
      out[key] = v.slice(0, 400);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[key] = v;
    } else if (Array.isArray(v)) {
      out[key] = v.slice(0, 12);
    } else {
      try { out[key] = JSON.parse(JSON.stringify(v)); } catch { out[key] = String(v).slice(0, 200); }
    }
  }
  return out;
}

function createDiagnosticsLogger({ dataDir, projectRoot = '', appVersion = '' } = {}) {
  const userLogsDir = path.join(dataDir || os.tmpdir(), 'logs');
  const userLogFile = path.join(userLogsDir, 'orbitals-events.jsonl');

  let projectLogsDir = '';
  let projectLogFile = '';
  if (projectRoot) {
    try {
      const candidate = path.join(projectRoot, 'logs');
      // Só espelha no projeto se não estiver dentro de app.asar / Program Files somente leitura
      if (!candidate.toLowerCase().includes('.asar')) {
        fs.mkdirSync(candidate, { recursive: true });
        projectLogsDir = candidate;
        projectLogFile = path.join(candidate, 'orbitals-events.jsonl');
      }
    } catch {
      projectLogsDir = '';
      projectLogFile = '';
    }
  }

  const ring = [];
  let writeChain = Promise.resolve();

  async function rotateIfNeeded(file) {
    try {
      const st = await fsp.stat(file);
      if (st.size >= MAX_FILE_BYTES) {
        const bak = file + '.1';
        try { await fsp.unlink(bak); } catch {}
        await fsp.rename(file, bak);
      }
    } catch {}
  }

  function enqueueAppend(line) {
    writeChain = writeChain.then(async () => {
      try {
        await fsp.mkdir(userLogsDir, { recursive: true });
        await rotateIfNeeded(userLogFile);
        await fsp.appendFile(userLogFile, line, 'utf8');
      } catch {}
      if (projectLogFile && path.resolve(projectLogFile) !== path.resolve(userLogFile)) {
        try {
          await fsp.mkdir(projectLogsDir, { recursive: true });
          await rotateIfNeeded(projectLogFile);
          await fsp.appendFile(projectLogFile, line, 'utf8');
        } catch {}
      }
    }).catch(() => {});
  }

  function record(level, event, meta = {}, opts = {}) {
    const lvl = ['info', 'warn', 'error'].includes(level) ? level : 'info';
    const entry = {
      ts: new Date().toISOString(),
      level: lvl,
      event: String(event || 'event').slice(0, 80),
      ver: appVersion || '',
      ...sanitizeMeta(meta)
    };
    ring.push(entry);
    if (ring.length > RING_SIZE) ring.shift();
    const line = JSON.stringify(entry) + '\n';
    if (opts.defer || opts.sync) {
      if (deferred.length < MAX_DEFERRED) deferred.push(line);
      if (opts.sync) flushSync();
    } else enqueueAppend(line);
    return entry;
  }

  // While the app quits, an asynchronous append is lost when the process ends (it never reaches the disk).
  // So the quit trace is held in memory (recordDeferred) and written in one synchronous append by flushSync():
  // at 'exit', by the quit watchdog, or by recordSync. Only for the shutdown: everywhere else use record().
  const MAX_DEFERRED = 200;
  const deferred = [];
  function flushSync() {
    if (!deferred.length) return;
    const text = deferred.splice(0).join('');
    for (const [dir, file] of [[userLogsDir, userLogFile], [projectLogsDir, projectLogFile]]) {
      if (!file || (file === projectLogFile && path.resolve(projectLogFile) === path.resolve(userLogFile))) continue;
      // the exit path must never throw; stderr is all that is left to tell
      try { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(file, text, 'utf8'); } catch (e) { console.error('[fork:diagnostics] sync append failed:', e.message); }
    }
  }
  const recordSync = (level, event, meta) => record(level, event, meta, { sync: true });
  const recordDeferred = (level, event, meta) => record(level, event, meta, { defer: true });

  const info = (event, meta) => record('info', event, meta);
  const warn = (event, meta) => record('warn', event, meta);
  const error = (event, errOrMeta, extra) => {
    if (errOrMeta instanceof Error) {
      return record('error', event, { ...(extra || {}), error: errOrMeta.message, stack: String(errOrMeta.stack || '').slice(0, 600) });
    }
    return record('error', event, errOrMeta || {});
  };

  function getRecent(limit = 80, onlyErrors = false) {
    const list = onlyErrors ? ring.filter(e => e.level === 'error' || e.level === 'warn') : ring;
    return list.slice(-Math.max(1, Math.min(RING_SIZE, Number(limit) || 80)));
  }

  function getPaths() {
    return {
      userLogsDir,
      userLogFile,
      projectLogsDir,
      projectLogFile
    };
  }

  async function flush() {
    await writeChain;
  }

  return {
    record,
    recordSync,
    recordDeferred,
    flushSync,
    info,
    warn,
    error,
    getRecent,
    getPaths,
    flush
  };
}

module.exports = { createDiagnosticsLogger, sanitizeMeta };

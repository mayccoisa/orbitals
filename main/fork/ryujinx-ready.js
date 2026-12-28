'use strict';
// [FORK] Acompanha a abertura do Ryujinx pelo log mais novo para segurar a
// tela/animação do Switch até os shaders carregarem e o jogo de fato começar,
// enviando avisos de preparo ("Preparando o jogo…", "Carregando shaders…") para a tela.

const fs = require('fs');
const path = require('path');

function isRyujinxExe(exePath) {
  const base = path.basename(String(exePath || '')).toLowerCase();
  return /ryujinx|ryubing/.test(base);
}

function findNewestLog(logsDir, sinceMs) {
  try {
    const files = fs.readdirSync(logsDir)
      .filter(f => /\.log$/i.test(f))
      .map(f => {
        const full = path.join(logsDir, f);
        try { return { full, mtimeMs: fs.statSync(full).mtimeMs }; } catch { return null; }
      })
      .filter(x => x && x.mtimeMs >= sinceMs - 2500)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return files[0] ? files[0].full : '';
  } catch {
    return '';
  }
}

function classifyLogChunk(chunk) {
  const text = String(chunk || '');
  const events = [];
  const loadMatch = /Loading\s+(\d+)\s+shaders\s+from\s+the\s+cache/i.exec(text);
  if (loadMatch) events.push({ kind: 'shaders-loading', count: Number(loadMatch[1]) || 0 });
  if (/Shader\s+cache\s+loaded\./i.test(text)) events.push({ kind: 'shaders-loaded' });
  if (/Starting\s+audio\s+renderer/i.test(text)) events.push({ kind: 'game-ready' });
  return events;
}

function watchRyujinxBoot({
  exePath,
  logsDir = '',
  startedAt = Date.now(),
  onStatus = () => {},
  onReady = () => {},
  maxWaitMs = 90000,
  pollMs = 350,
  shaderGraceMs = 2500,
  log = () => {}
} = {}) {
  const dir = logsDir || (exePath ? path.join(path.dirname(String(exePath)), 'Logs') : '');
  let stopped = false;
  let readyFired = false;
  let logFile = '';
  let offset = 0;
  let lastStage = '';
  let graceTimer = null;
  let pollTimer = null;
  let maxTimer = null;

  function emitStatus(stage, text) {
    if (stopped || lastStage === stage) return;
    lastStage = stage;
    try { onStatus(text); } catch {}
  }

  function finish(reason) {
    if (stopped || readyFired) return;
    readyFired = true;
    stop();
    log('[fork:ryujinx-ready] jogo pronto:', reason);
    try { onReady(reason); } catch {}
  }

  function tick() {
    if (stopped || readyFired) return;
    if (!logFile && dir) logFile = findNewestLog(dir, startedAt);
    if (!logFile) return;
    let st;
    try { st = fs.statSync(logFile); } catch { return; }
    if (st.size <= offset) return;
    const toRead = Math.min(st.size - offset, 256 * 1024);
    let buf;
    let fd;
    try {
      fd = fs.openSync(logFile, 'r');
      buf = Buffer.alloc(toRead);
      const read = fs.readSync(fd, buf, 0, toRead, offset);
      offset += read;
      buf = buf.subarray(0, read);
    } catch {
      return;
    } finally {
      if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
    }
    const events = classifyLogChunk(buf.toString('utf8'));
    for (const ev of events) {
      if (ev.kind === 'shaders-loading') {
        const msg = ev.count > 0
          ? `Preparando o jogo · carregando ${ev.count} shaders…`
          : 'Preparando o jogo · carregando shaders…';
        emitStatus('shaders', msg);
      } else if (ev.kind === 'shaders-loaded') {
        emitStatus('starting', 'Shaders prontos · iniciando o jogo…');
        if (!graceTimer) {
          graceTimer = setTimeout(() => finish('shaders-loaded'), shaderGraceMs);
          if (graceTimer.unref) graceTimer.unref();
        }
      } else if (ev.kind === 'game-ready') {
        finish('audio-renderer');
        return;
      }
    }
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(pollTimer); pollTimer = null;
    clearTimeout(graceTimer); graceTimer = null;
    clearTimeout(maxTimer); maxTimer = null;
  }

  emitStatus('boot', 'Preparando o jogo no Ryujinx…');
  pollTimer = setInterval(tick, pollMs);
  if (pollTimer.unref) pollTimer.unref();
  maxTimer = setTimeout(() => finish('timeout'), maxWaitMs);
  if (maxTimer.unref) maxTimer.unref();
  tick();

  return { stop };
}

module.exports = { isRyujinxExe, findNewestLog, classifyLogChunk, watchRyujinxBoot };

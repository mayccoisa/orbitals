'use strict';
// [FORK] Async file helpers: never block the Electron main process (see .claude/skills/electron-performance).

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { pipeline } = require('stream/promises');

const yieldNow = () => new Promise(r => setImmediate(r));

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}
async function statOrNull(p) {
  try { return await fsp.stat(p); } catch { return null; }
}
async function isDir(p) { const s = await statOrNull(p); return !!(s && s.isDirectory()); }
async function isFile(p) { const s = await statOrNull(p); return !!(s && s.isFile()); }

async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}

let tmpSeq = 0;
async function writeJsonAtomic(file, data, pretty = false) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  try {
    await fsp.writeFile(tmp, JSON.stringify(data, null, pretty ? 2 : 0), 'utf8');
    await fsp.rename(tmp, file);
  } catch (e) {
    fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}
// sync twin for tiny config files written at start-up/from tests only
function writeJsonAtomicSync(file, data, pretty = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, pretty ? 2 : 0), 'utf8');
  fs.renameSync(tmp, file);
}

// Depth-first directory walk that hands the thread back every `yieldEvery` entries.
// onEntry(full, dirent, depth) may return 'skip' for a directory to not descend into it.
async function walk(root, { maxDepth = 4, onEntry, signal, yieldEvery = 400 } = {}) {
  const stack = [{ dir: root, depth: 0 }];
  let n = 0;
  while (stack.length) {
    if (signal && signal.aborted) throw new Error('Operação cancelada.');
    const { dir, depth } = stack.pop();
    let ents;
    try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      const r = onEntry ? await onEntry(full, e, depth) : undefined;
      if (e.isDirectory() && r !== 'skip' && depth < maxDepth) stack.push({ dir: full, depth: depth + 1 });
      if (++n % yieldEvery === 0) await yieldNow();
    }
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  });
  await Promise.all(workers);
  return out;
}

// Copy by stream (large videos never block), then confirm the size.
async function copyVerified(src, dest) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${process.pid}.${++tmpSeq}.part`;
  try {
    await pipeline(fs.createReadStream(src), fs.createWriteStream(tmp, { flags: 'wx' }));
    const [a, b] = await Promise.all([fsp.stat(src), fsp.stat(tmp)]);
    if (a.size !== b.size) throw new Error(`cópia incompleta (${b.size}/${a.size} bytes)`);
    await fsp.rename(tmp, dest);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}

// Move: rename when possible; across drives copy + verify, and only then delete the source.
async function moveFile(src, dest) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fsp.rename(src, dest);
  } catch (err) {
    if (!err || err.code !== 'EXDEV') throw err;
    await copyVerified(src, dest);
    await fsp.unlink(src);
  }
}

// One run at a time per key: callers asking while it runs share the same promise.
function singleFlight() {
  const running = new Map();
  return (key, fn) => {
    if (running.has(key)) return running.get(key);
    const p = Promise.resolve().then(fn).finally(() => running.delete(key));
    running.set(key, p);
    return p;
  };
}

// Lê a resposta de um fetch até max bytes; passou disso, null
async function readCapped(res, max) {
  if (!res.body || typeof res.body.getReader !== 'function') { const b = Buffer.from(await res.arrayBuffer()); return b.length > max ? null : b; }
  const reader = res.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { reader.cancel().catch(() => { /* conexão já encerrada */ }); return null; }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts, n);
}

module.exports = { readCapped, yieldNow, exists, statOrNull, isDir, isFile, readJson, writeJsonAtomic, writeJsonAtomicSync, walk, mapLimit, copyVerified, moveFile, singleFlight };

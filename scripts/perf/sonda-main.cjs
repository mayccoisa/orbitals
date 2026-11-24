// Sonda do processo main, carregada com `electron -r scripts/perf/sonda-main.cjs .` pelo medir.mjs.
// Não altera o app: só observa. Mede o carregamento do main.js, cada chamada *Sync a processo filho
// (duração e quem chamou) e a maior travada do laço de eventos depois que o main.js terminou de carregar.
// Grava um JSON em SONDA_OUT depois de SONDA_SEG segundos.
const Module = require('module');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const repo = process.cwd();
const mainFile = path.join(repo, 'main.js');
const res = { mainJsMs: null, sync: [], travadaMaxMs: 0, travadas: [] };
const agora = () => Math.round(process.uptime() * 1000);

const quemChamou = () => {
  const l = new Error().stack.split('\n').slice(2).find(s => s.includes(repo) && !s.includes('node_modules') && !s.includes('sonda-main'));
  return l ? l.trim().replace(repo, '').replace(/^at /, '') : '?';
};

for (const k of ['execFileSync', 'execSync', 'spawnSync']) {
  const orig = cp[k];
  cp[k] = function (...a) {
    const t = process.hrtime.bigint();
    try { return orig.apply(this, a); } finally {
      const ms = Number(process.hrtime.bigint() - t) / 1e6;
      res.sync.push({ t: agora(), ms: +ms.toFixed(1), fn: k, cmd: String(a[0]).split(/[\\/]/).pop().slice(0, 40), quem: quemChamou() });
    }
  };
}

// o laço só é vigiado depois do main.js: a carga dele já tem métrica própria
function vigiarLaco() {
  let ultimo = Date.now();
  setInterval(() => {
    const n = Date.now(), lag = n - ultimo - 20; ultimo = n;
    if (lag > res.travadaMaxMs) res.travadaMaxMs = lag;
    if (lag > 100) res.travadas.push({ t: agora(), ms: lag });
  }, 20).unref();
}

const origLoad = Module._load;
Module._load = function (req, parent) {
  let alvo = null;
  try { alvo = Module._resolveFilename(req, parent); } catch { /* deixa o load original reclamar */ }
  if (alvo !== mainFile || res.mainJsMs !== null) return origLoad.apply(this, arguments);
  const t = process.hrtime.bigint();
  try { return origLoad.apply(this, arguments); } finally {
    res.mainJsMs = +(Number(process.hrtime.bigint() - t) / 1e6).toFixed(1);
    vigiarLaco();
  }
};

setTimeout(() => {
  try { fs.writeFileSync(process.env.SONDA_OUT, JSON.stringify(res)); } catch { /* sem destino, sem registro */ }
}, (+process.env.SONDA_SEG || 12) * 1000).unref();

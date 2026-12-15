// Sonda de diagnóstico: custo de cada require (inclusivo e próprio), marcos do boot,
// travadas do laço e perfil de CPU do main nos primeiros PERFIL_SEG segundos.
// Uso: electron -r sonda-perfil.cjs .  com PERFIL_OUT=<pasta>
const Module = require('module');
const fs = require('fs');
const path = require('path');
const inspector = require('inspector');

const out = process.env.PERFIL_OUT;
const seg = +process.env.PERFIL_SEG || 15;
const repo = process.cwd();
const t = () => +(process.uptime() * 1000).toFixed(1);
const res = { marcos: {}, requires: [], travadas: [] };

const s = new inspector.Session(); s.connect();
s.post('Profiler.enable'); s.post('Profiler.setSamplingInterval', { interval: 250 }); s.post('Profiler.start'); res.marcos.perfilIni = t();

// árvore de requires: tempo inclusivo; o próprio = inclusivo menos os filhos
const pilha = [];
const origLoad = Module._load;
Module._load = function (req, parent) {
  let alvo = req;
  try { alvo = Module._resolveFilename(req, parent); } catch { /* deixa o original reclamar */ }
  const doRepo = typeof alvo === 'string' && alvo.startsWith(repo) && !alvo.includes('node_modules');
  const ehMain = alvo === path.join(repo, 'main.js');
  const jaCarregado = ehMain ? res.marcos.mainJsFim !== undefined : !!Module._cache[alvo];
  if (!doRepo || jaCarregado) return origLoad.apply(this, arguments);
  const no = { arq: path.relative(repo, alvo), ini: t(), filhos: 0, prof: pilha.length };
  pilha.push(no);
  try { return origLoad.apply(this, arguments); } finally {
    pilha.pop();
    no.inclusivo = +(t() - no.ini).toFixed(1);
    no.proprio = +(no.inclusivo - no.filhos).toFixed(1);
    if (pilha.length) pilha[pilha.length - 1].filhos += no.inclusivo;
    res.requires.push(no);
    if (no.arq === 'main.js') { res.marcos.mainJsFim = t(); vigiar(); }
  }
};

function vigiar() {
  let ult = Date.now();
  setInterval(() => { const n = Date.now(), lag = n - ult - 10; ult = n; if (lag > 50) res.travadas.push({ t: t(), ms: lag }); }, 10).unref();
  const { app } = require('electron');
  app.once('ready', () => { res.marcos.ready = t(); });
  app.on('browser-window-created', (e, w) => {
    (res.marcos.janelas ||= []).push(t());
    w.webContents.once('did-finish-load', () => { (res.marcos.didFinishLoad ||= []).push(t()); });
    w.once('ready-to-show', () => { (res.marcos.readyToShow ||= []).push(t()); });
  });
}

setTimeout(() => {
  s.post('Profiler.stop', (err, r) => {
    try {
      fs.mkdirSync(out, { recursive: true });
      if (!err) fs.writeFileSync(path.join(out, 'main.cpuprofile'), JSON.stringify(r.profile));
      fs.writeFileSync(path.join(out, 'sonda.json'), JSON.stringify(res, null, 1));
    } catch { /* sem destino */ }
  });
}, seg * 1000).unref();

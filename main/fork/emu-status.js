'use strict';
// [FORK] Estado de um emulador (Configurar para mim, núcleo do RetroArch e BIOS), lido numa thread. O upstream lê as
// pastas do emulador na hora, um console atrás do outro, 20 s depois de abrir: com os emuladores num HD ocupado a janela
// parava de 6 a 11 s por console (25/12/2026). Uma thread por vez, para não disputar o mesmo disco, e o pedido mais novo
// passa na frente: é o do jogo que a pessoa acabou de abrir.
const path = require('path');
const { Worker } = require('worker_threads');

function createEmuStatus({ log = () => {}, file = path.join(__dirname, 'emu-status-worker.js'), limitMs = 60000 } = {}) {
  const running = new Map();
  const waiting = [];
  let busy = false;

  function run(job) {
    return new Promise((ok, no) => {
      const w = new Worker(file, { workerData: job });
      const end = (f, v) => { clearTimeout(t); f(v); w.terminate().catch(e => log('[fork:emu-status] encerrar', e.message)); };
      const t = setTimeout(() => end(no, new Error('o disco do emulador não respondeu a tempo')), limitMs);
      w.on('message', m => { if (m.log) log(...m.log); else if (m.error) end(no, new Error(m.error)); else end(ok, m.out); });
      w.once('error', e => end(no, e));
      w.once('exit', code => end(no, new Error(`a consulta parou (${code})`)));
    });
  }

  /** { status, core, bios, sharedBios }. Pedidos iguais ao mesmo tempo dividem a mesma consulta. */
  return function emuStatus(job) {
    const key = JSON.stringify(job);
    if (!running.has(key)) {
      running.set(key, new Promise((ok, no) => waiting.push({ key, job, ok, no })));
      next();
    } else { // pedido de novo: vai para a frente
      const i = waiting.findIndex(w => w.key === key);
      if (i >= 0) waiting.push(...waiting.splice(i, 1));
    }
    return running.get(key);
  };

  function next() {
    if (busy || !waiting.length) return;
    busy = true;
    const { key, job, ok, no } = waiting.pop();
    // sai da lista antes de responder: quem perguntar de novo em seguida recebe uma leitura nova
    const done = (f, v) => { running.delete(key); busy = false; f(v); next(); };
    run(job).then(v => done(ok, v), e => { log('[fork:emu-status]', job.systemId, e.message); done(no, e); });
  }
}

module.exports = { createEmuStatus };

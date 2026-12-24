'use strict';
// [FORK] Jogos das lojas (Epic, GOG, Ubisoft, EA, Xbox), do Quiver e os adicionados à mão. O upstream os procura com
// leitura síncrona em todos os discos: um HD externo adormecido leva de 3 a 9 s para responder e a janela, o controle e
// o som paravam junto (24/12/2026). Aqui a mesma procura roda numa thread; o processo principal só espera a resposta.
const path = require('path');
const { Worker } = require('worker_threads');

const LIMIT_MS = 60000; // a consulta do Xbox pode usar 30 s de PowerShell
const NONE = Object.freeze({ epic: [], stores: [], quiver: [], custom: [] });

function createPcScan({ dataDir, log = () => {}, file = path.join(__dirname, 'pc-scan-worker.js'), limitMs = LIMIT_MS }) {
  let last = null; // { key, out }: a última lista boa, para a estante não esvaziar quando um disco não responde
  const running = new Map();

  function run(jobs) {
    return new Promise((ok, no) => {
      const w = new Worker(file, { workerData: { dataDir, jobs } });
      const end = (f, v) => { clearTimeout(t); f(v); w.terminate().catch(e => log('[fork:pc-scan] encerrar', e.message)); };
      const t = setTimeout(() => end(no, new Error('um disco não respondeu a tempo')), limitMs);
      w.on('message', m => { if (m.log) log(...m.log); else end(ok, m.out); });
      w.once('error', e => end(no, e));
      w.once('exit', code => end(no, new Error(`a procura parou (${code})`)));
    });
  }

  /** Nunca falha: { epic, stores, quiver, custom }. Pedidos iguais ao mesmo tempo dividem a mesma procura. */
  function scan(pc = {}) {
    const jobs = [['stores', 'storeGames', pc], ['custom', 'customGames', pc.custom]];
    if (pc.epic !== false) jobs.push(['epic', 'epicGames']);
    if (pc.quiver !== false) jobs.push(['quiver', 'quiverGames', pc.quiverPath]);
    const key = JSON.stringify(jobs);
    if (!running.has(key)) {
      running.set(key, run(jobs).then(out => {
        const clean = { ...NONE }; for (const k of Object.keys(NONE)) if (Array.isArray(out[k])) clean[k] = out[k];
        last = { key, out: clean };
        return clean;
      }, e => { log('[fork:pc-scan]', e.message); return last && last.key === key ? last.out : NONE; }).finally(() => running.delete(key)));
    }
    // cada um recebe os seus: quem monta a estante troca o título do jogo na própria lista
    return running.get(key).then(o => structuredClone(o));
  }

  /** Para Configurações: quantos jogos cada loja tem (null = não deu para ler) e onde está o Quiver. */
  async function status(pc = {}) {
    const jobs = [['epic', 'epicGames'], ['gog', 'gogGames'], ['ubisoft', 'ubisoftGames'], ['ea', 'eaGames'], ['xbox', 'xboxGames'], ['quiver', 'quiverRoots', pc.quiverPath]];
    const out = await run(jobs).catch(e => { log('[fork:pc-scan]', e.message); return {}; });
    const n = k => (Array.isArray(out[k]) ? out[k].length : null);
    return { quiver: (out.quiver && out.quiver[0]) || '', epic: n('epic'), gog: n('gog'), ubisoft: n('ubisoft'), ea: n('ea'), xbox: n('xbox') };
  }

  const findQuiver = () => run([['found', 'quiverFind']]).then(o => o.found || '', e => { log('[fork:pc-scan]', e.message); return ''; });

  return { scan, status, findQuiver };
}

module.exports = { createPcScan };

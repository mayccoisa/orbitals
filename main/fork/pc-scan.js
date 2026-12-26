'use strict';
// [FORK] Jogos das lojas (Epic, GOG, Ubisoft, EA, Xbox), do Quiver e os adicionados à mão. O upstream os procura com
// leitura síncrona em todos os discos: um HD externo adormecido leva de 3 a 9 s para responder e a janela, o controle e
// o som paravam junto (24/12/2026). Aqui a mesma procura roda numa thread; o processo principal só espera a resposta.
// Só o registro do Windows já leva quase 3 s em alguns PCs: depois da primeira procura, a Biblioteca usa na hora a última
// lista das lojas, a conferência segue por trás e `changed` avisa quando algo mudou.
const path = require('path');
const { Worker } = require('worker_threads');

const LIMIT_MS = 60000; // a consulta do Xbox pode usar 30 s de PowerShell

function createPcScan({ dataDir, log = () => {}, file = path.join(__dirname, 'pc-scan-worker.js'), limitMs = LIMIT_MS, changed = () => {} }) {
  const last = {}; // grupo → { key, out }: a última lista boa, para a estante não esvaziar quando um disco não responde
  const running = new Map();

  function run(jobs, say = log) {
    return new Promise((ok, no) => {
      const w = new Worker(file, { workerData: { dataDir, jobs } });
      const end = (f, v) => { clearTimeout(t); f(v); w.terminate().catch(e => log('[fork:pc-scan] encerrar', e.message)); };
      const t = setTimeout(() => end(no, Object.assign(new Error('um disco não respondeu a tempo'), { slow: true })), limitMs);
      w.on('message', m => { if (m.log) say(...m.log); else end(ok, m.out); });
      w.once('error', e => end(no, e));
      w.once('exit', code => end(no, new Error(`a procura parou (${code})`)));
    });
  }

  /** Uma procura por grupo e configuração: pedidos iguais ao mesmo tempo dividem a mesma. Nunca falha. */
  function search(group, jobs) {
    const key = JSON.stringify(jobs), id = group + key;
    if (!running.has(id)) {
      const before = last[group] && last[group].key === key ? last[group].out : null;
      running.set(id, run(jobs).then(out => {
        const clean = {}; for (const [k] of jobs) clean[k] = Array.isArray(out[k]) ? out[k] : (before && before[k]) || [];
        last[group] = { key, out: clean };
        return clean;
      }, e => { log('[fork:pc-scan]', e.message); return before || {}; }).finally(() => running.delete(id)));
    }
    return { key, done: running.get(id) };
  }

  /** { epic, stores, quiver, custom }. As lojas vêm da última lista, se houver uma com a mesma configuração. */
  async function scan(pc = {}) {
    const mine = [['custom', 'customGames', pc.custom]];
    if (pc.epic !== false) mine.push(['epic', 'epicGames']);
    if (pc.quiver !== false) mine.push(['quiver', 'quiverGames', pc.quiverPath]);
    const { gog, ubisoft, ea, xbox } = pc, known = last.stores, stores = search('stores', [['stores', 'storeGames', { gog, ubisoft, ea, xbox }]]);
    const useKnown = known && known.key === stores.key;
    if (useKnown) stores.done.then(o => { if (JSON.stringify(o) !== JSON.stringify(known.out)) changed(); }).catch(e => log('[fork:pc-scan] avisar', e.message));
    const [a, b] = await Promise.all([search('mine', mine).done, useKnown ? known.out : stores.done]);
    // cada um recebe os seus: quem monta a estante troca o título do jogo na própria lista
    return structuredClone({ epic: [], stores: [], quiver: [], custom: [], ...a, ...b });
  }

  let steamSaid = '';
  /** Os jogos da Steam (steam.scanSteam): as pastas já foram conferidas por quem chama. Sem resposta, vale a última lista
   *  boa; null só quando a thread quebrou sem nunca ter dado uma (quem chama lê do jeito antigo). Disco preso nunca volta
   *  para a thread principal. */
  async function steam(givenPath, { log: say = log, hideTools, mainPath, libs } = {}) {
    // o upstream só escreve a contagem quando ela muda, e essa memória não sobrevive de uma thread para a outra
    const once = (...a) => { const s = a.join(' '); if (s !== steamSaid) { steamSaid = s; say(...a); } };
    const jobs = [['steam', 'steamGames', givenPath, { hideTools, mainPath, libs }]], key = 'steam' + JSON.stringify(jobs);
    const before = last.steam && last.steam.key === key ? last.steam.out : null;
    if (!running.has(key)) {
      running.set(key, run(jobs, once).then(out => {
        if (!Array.isArray(out.steam)) return before;
        last.steam = { key, out: out.steam }; return out.steam;
      }, e => { log('[fork:pc-scan] Steam', e.message); return before || (e.slow ? [] : null); }).finally(() => running.delete(key)));
    }
    return structuredClone(await running.get(key));
  }

  /** Para Configurações: quantos jogos cada loja tem (null = não deu para ler) e onde está o Quiver. */
  async function status(pc = {}) {
    const jobs = [['epic', 'epicGames'], ['gog', 'gogGames'], ['ubisoft', 'ubisoftGames'], ['ea', 'eaGames'], ['xbox', 'xboxGames'], ['quiver', 'quiverRoots', pc.quiverPath]];
    const out = await run(jobs).catch(e => { log('[fork:pc-scan]', e.message); return {}; });
    const n = k => (Array.isArray(out[k]) ? out[k].length : null);
    return { quiver: (out.quiver && out.quiver[0]) || '', epic: n('epic'), gog: n('gog'), ubisoft: n('ubisoft'), ea: n('ea'), xbox: n('xbox') };
  }

  const findQuiver = () => run([['found', 'quiverFind']]).then(o => o.found || '', e => { log('[fork:pc-scan]', e.message); return ''; });

  return { scan, steam, status, findQuiver };
}

module.exports = { createPcScan };

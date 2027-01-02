'use strict';
// [FORK] Logs da biblioteca (docs/JOGOS-LOCAIS-SAUDE-PLAN.md, fatias 5 a 7; D8, D9, P1, P3).
//
// Cada conferência (manual ou semanal) vira um registro com uma linha por fonte varrida: Jogos Locais, cada emulador e
// a Steam. Emuladores e Steam não têm lista própria no app (o upstream relê as pastas e os manifestos a cada montagem
// da biblioteca), então a conferência compara a biblioteca de agora com uma foto leve da anterior: o que saiu "sumiu",
// o que chegou é "novo", o mesmo arquivo (nome e tamanho) em outro caminho "mudou de lugar".
// Fonte que não respondeu (Steam desligada, HD das ROMs fora) não vira "tudo sumiu": fica "não deu para ler" e a foto
// anterior dela é mantida.
//
// Arquivos (pasta de dados, escrita atômica e assíncrona): library-checks.json (até 120 registros) e
// library-snapshot.json (a foto). Nada é lido no boot: o primeiro uso carrega.

const path = require('path');
const fsx = require('./util/fsx');

const MAX_ENTRIES = 120;
const MAX_NAMES = 30; // nomes guardados por grupo em cada fonte (o resto vira só número)
const MAX_MANUAL = 40; // conferências manuais no log (as semanais não são expulsas por cliques)
const MANUAL_GAP_MS = 30000; // "Conferir agora" repetido em menos de 30 s não vira outro registro
// queda grande de uma vez (HD de ROMs fora, biblioteca da Steam desligada, pasta trocada) é suspeita, não "sumiram"
const suspicious = (gone, before) => gone > Math.max(10, before * 0.4);
const titleKey = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const ORDEM = ['local', 'emulador', 'loja', 'steam'];
const LOJAS = { epic: 'Epic Games', gog: 'GOG Galaxy', ubisoft: 'Ubisoft Connect', ea: 'EA app', xbox: 'Xbox', battlenet: 'Battle.net', recomp: 'Recompilações', quiex: 'Quiex Launcher' };

// Só o que pode ser conferido: prateleiras de emulador (kind 'console'), a Steam (jogos com source steam ou sem source) e
// as lojas de PC. Jogos Locais têm conferência própria; o que foi adicionado à mão não se varre.
function snapshotShelves(shelves) {
  const out = {};
  for (const sh of Array.isArray(shelves) ? shelves : []) {
    if (!sh || !sh.id || !Array.isArray(sh.games)) continue;
    // fonte sem jogo nenhum (Steam desligada, sistema sem ROMs) não entra no log
    for (const g of sh.games) {
      if (!g || !g.id) continue;
      let key, nome, tipo;
      if (sh.kind === 'console' && g.kind === 'rom') { key = 'emu:' + sh.id; nome = String(sh.name || sh.id); tipo = 'emulador'; }
      else if (sh.kind === 'steam' && (!g.source || g.source === 'steam')) { key = 'steam'; nome = 'Steam'; tipo = 'steam'; }
      else if (sh.kind === 'steam' && Object.hasOwn(LOJAS, g.source)) { key = 'loja:' + g.source; nome = LOJAS[g.source]; tipo = 'loja'; }
      else continue;
      const to = out[key] || (out[key] = { nome, tipo, jogos: {} });
      to.jogos[g.id] = {
        t: String(g.title || g.id).slice(0, 120),
        f: g.file ? path.win32.basename(String(g.file)).toLowerCase() : '',
        s: Number(g.sizeBytes) || 0
      };
    }
  }
  return out;
}

// prev/cur: snapshotShelves. Devolve { fontes: [...linhas], next: foto a gravar }.
function diffSnapshots(prev, cur) {
  prev = prev || {};
  cur = cur || {};
  const fontes = [];
  const next = {};
  for (const key of new Set([...Object.keys(prev), ...Object.keys(cur)])) {
    const a = prev[key];
    const b = cur[key];
    const aIds = a ? Object.keys(a.jogos) : [];
    const bIds = b ? Object.keys(b.jogos) : [];
    // não respondeu: sumiu a fonte inteira, ou tinha jogos e agora tem zero
    if (!b || (aIds.length > 0 && bIds.length === 0)) {
      fontes.push({ id: key, nome: (a && a.nome) || key, tipo: (a && a.tipo) || '', naoLida: true, conferidos: 0, novos: 0, movidos: 0, sumidos: 0, nomes: {} });
      if (a) next[key] = a;
      continue;
    }
    if (!a) {
      next[key] = b; // primeira conferência desta fonte: só conta, sem "novos"
      fontes.push({ id: key, nome: b.nome, tipo: b.tipo, primeira: true, conferidos: bIds.length, novos: 0, movidos: 0, sumidos: 0, nomes: {} });
      continue;
    }
    const gone = aIds.filter(id => !b.jogos[id]);
    const added = bIds.filter(id => !a.jogos[id]);
    // mesmo arquivo (nome e tamanho conhecidos) em outro caminho = mudou de lugar
    const byFile = new Map();
    for (const id of added) {
      const g = b.jogos[id];
      if (g.f && g.s) byFile.set(g.f + '|' + g.s, id);
    }
    // id que muda entre montagens (jogo de vários discos escolhe outro arquivo): mesmo título = mudou de lugar
    const byTitle = new Map();
    for (const id of added) { const k = titleKey(b.jogos[id].t); if (k && !byTitle.has(k)) byTitle.set(k, id); }
    const moved = [];
    const goneLeft = [];
    const taken = new Set();
    for (const id of gone) {
      const g = a.jogos[id];
      let to = g.f && g.s ? byFile.get(g.f + '|' + g.s) : undefined;
      if (to && taken.has(to)) to = undefined;
      if (!to) { const k = titleKey(g.t); const c = k && byTitle.get(k); if (c && !taken.has(c)) to = c; }
      if (to) { moved.push({ de: id, para: to, t: g.t }); taken.add(to); } else goneLeft.push(id);
    }
    if (suspicious(goneLeft.length, aIds.length)) {
      // não confia: guarda na foto os que "sumiram" (quando o HD voltar, nada aparece como novo) e não avisa
      const keep = { ...b, jogos: { ...b.jogos } };
      for (const id of goneLeft) keep.jogos[id] = a.jogos[id];
      next[key] = keep;
      fontes.push({ id: key, nome: b.nome, tipo: b.tipo, suspeita: true, conferidos: bIds.length, novos: 0, movidos: 0, sumidos: goneLeft.length, nomes: {} });
      continue;
    }
    next[key] = b;
    const movedTo = new Set(moved.map(m => m.para));
    const addedLeft = added.filter(id => !movedTo.has(id));
    fontes.push({
      id: key, nome: b.nome, tipo: b.tipo,
      conferidos: bIds.length,
      novos: addedLeft.length,
      movidos: moved.length,
      sumidos: goneLeft.length,
      nomes: {
        novos: addedLeft.slice(0, MAX_NAMES).map(id => b.jogos[id].t),
        movidos: moved.slice(0, MAX_NAMES).map(m => m.t),
        sumidos: goneLeft.slice(0, MAX_NAMES).map(id => a.jogos[id].t)
      },
      movedPairs: moved.slice(0, MAX_NAMES).map(m => ({ de: m.de, para: m.para }))
    });
  }
  fontes.sort((x, y) => ORDEM.indexOf(x.tipo) - ORDEM.indexOf(y.tipo) || String(x.nome).localeCompare(String(y.nome)));
  return { fontes, next };
}

// Conta da Steam (D5): o que apareceu na conta desde a última varredura e não está instalado. A primeira só conta.
// known: ids já vistos nesta conta; a lista só cresce, então uma resposta curta da Steam não gera falso "novo".
function diffAccount(known, conta, installedIds) {
  const list = (conta.notInstalled || []).filter(g => g && g.appid);
  const seen = new Set(known || []);
  const fresh = known ? list.filter(g => !seen.has(String(g.appid))) : [];
  for (const g of list) seen.add(String(g.appid));
  for (const id of installedIds) seen.add(id);
  return { naoInstalados: list.length, novosConta: fresh.length, nomes: fresh.slice(0, MAX_NAMES).map(g => String(g.title || g.appid).slice(0, 120)), known: [...seen].slice(-20000) };
}

// os números do topo do resultado, somados das fontes
function resumoDe(fontes) {
  const r = { novos: 0, naoEncontrados: 0, novosConta: 0, paraEscolher: 0, movidos: 0 };
  for (const f of fontes) {
    if (f.naoLida || f.suspeita) continue;
    if (f.tipo === 'local') r.paraEscolher += f.novos || 0; else r.novos += f.novos || 0;
    r.naoEncontrados += f.sumidos || 0;
    r.movidos += f.movidos || 0;
    r.novosConta += f.novosConta || 0;
  }
  return r;
}

function createLibraryChecks({ dataDir, log = () => {} } = {}) {
  const logsPath = path.join(dataDir, 'library-checks.json');
  const snapPath = path.join(dataDir, 'library-snapshot.json');
  let entries = null;
  let snapshot = null;
  let contas = {}; // SteamID -> ids já vistos na conta
  let chain = Promise.resolve();
  let loading = null;

  async function readJson(file, fallback) {
    try {
      const st = await fsx.statOrNull(file);
      if (!st) return fallback;
      const raw = JSON.parse(await require('fs').promises.readFile(file, 'utf8'));
      return raw && typeof raw === 'object' ? raw : fallback;
    } catch (e) {
      log('[fork:library-checks] unreadable', path.basename(file), e.message);
      return fallback;
    }
  }

  function load() {
    if (!loading) loading = loadNow().catch(e => { loading = null; throw e; }); // uma leitura só, mesmo com chamadas juntas
    return loading;
  }

  async function loadNow() {
    if (!entries) {
      const raw = await readJson(logsPath, { entries: [] });
      entries = Array.isArray(raw.entries) ? raw.entries.slice(0, MAX_ENTRIES) : [];
    }
    if (!snapshot) {
      const raw = await readJson(snapPath, {});
      snapshot = raw && raw.fontes && typeof raw.fontes === 'object' ? raw.fontes : {};
      contas = raw && raw.contas && typeof raw.contas === 'object' && !Array.isArray(raw.contas) ? raw.contas : {};
    }
  }

  function save() {
    const e = { entries: entries.slice(0, MAX_ENTRIES) };
    const s = { fontes: snapshot, contas };
    chain = chain.then(() => fsx.writeJsonAtomic(logsPath, e, false))
      .then(() => fsx.writeJsonAtomic(snapPath, s, false))
      .catch(err => log('[fork:library-checks] save failed:', err.message));
    return chain;
  }

  // local: resultado do autoCheck/conferência dos Jogos Locais ({ totalChecked, fixed, moved, gone, novos }); shelves: a
  // biblioteca montada agora (vazia = ainda não montou: emuladores e Steam ficam de fora deste registro)
  async function record({ tipo = 'manual', at = Date.now(), local = null, shelves = null, conta = null, ms = 0, varredura = false, ativas = null } = {}) {
    await load();
    // console ou Steam desligados nas Configurações saem da foto: não são "não deu para ler" nem contam no total
    if (ativas && snapshot) for (const k of Object.keys(snapshot)) if (/^(emu:|steam$)/.test(k) && !ativas.includes(k)) delete snapshot[k];
    const fontes = [];
    if (local) {
      fontes.push({
        id: 'local', nome: 'Jogos Locais', tipo: 'local',
        conferidos: Number(local.totalChecked) || 0,
        novos: Number(local.novos) || 0,
        movidos: Number(local.moved) || 0,
        corrigidos: (local.fixed || []).length,
        sumidos: Number(local.gone) || 0,
        nomes: { corrigidos: (local.fixed || []).slice(0, MAX_NAMES).map(x => String(x.nome || '')), novos: (local.achados || []).slice(0, MAX_NAMES).map(x => String(x || '').slice(0, 120)) }
      });
    }
    if (Array.isArray(shelves) && shelves.length) {
      const d = diffSnapshots(snapshot, snapshotShelves(shelves));
      snapshot = d.next;
      fontes.push(...d.fontes);
    }
    const steam = fontes.find(f => f.id === 'steam');
    if (steam && conta) {
      if (conta.erro || !/^\d{1,20}$/.test(String(conta.steamId || ''))) steam.contaErro = true;
      else {
        const ids = Object.keys((snapshot.steam && snapshot.steam.jogos) || {}).map(id => id.replace(/^steam-/, ''));
        const a = diffAccount(contas[conta.steamId], conta, ids);
        contas[conta.steamId] = a.known;
        Object.assign(steam, { naoInstalados: a.naoInstalados, novosConta: a.novosConta });
        steam.nomes = { ...steam.nomes, novosConta: a.nomes };
      }
    }
    const entry = { at, tipo: ['semanal', 'auto'].includes(tipo) ? tipo : 'manual', fontes, resumo: resumoDe(fontes) };
    if (ms > 0) entry.ms = ms;
    if (Array.isArray(shelves) && shelves.length) {
      // fonte que não respondeu continua contando pela foto anterior: HD desligado não vira saldo negativo
      entry.total = Object.values(snapshot).reduce((n, f) => n + Object.keys(f.jogos || {}).length, 0) + (local ? Number(local.totalChecked) || 0 : 0);
      const before = entries.find(e => Number.isFinite(e.total) && e.fontes.some(f => f.tipo === 'local') === !!local);
      if (before) entry.saldo = entry.total - before.total;
    }
    if (entry.tipo === 'manual' && !varredura) { // a varredura nunca substitui a anterior: o saldo dela se perderia
      const lastManual = entries.find(e => e.tipo === 'manual');
      if (lastManual && Math.abs(at - lastManual.at) < MANUAL_GAP_MS) { entries[entries.indexOf(lastManual)] = entry; await save(); return entry; }
    }
    entries.unshift(entry);
    let manual = 0;
    entries = entries.filter(e => e.tipo !== 'manual' || ++manual <= MAX_MANUAL).slice(0, MAX_ENTRIES);
    await save();
    return entry;
  }

  // o mesmo resultado por fonte, sem gravar nada: a varredura mostra os números de cada console assim que ele termina.
  // Só fala das fontes presentes em shelves (a ausência só se julga no fim, com a biblioteca inteira).
  function peek(shelves) {
    const cur = snapshotShelves(shelves);
    const prev = {};
    for (const k of Object.keys(cur)) if (snapshot && snapshot[k]) prev[k] = snapshot[k];
    return diffSnapshots(prev, cur).fontes;
  }

  async function list() {
    await load();
    return entries.slice();
  }

  async function clear() {
    await load();
    entries = [];
    await save();
    return { ok: true };
  }

  return { record, list, clear, load, peek, flush: () => chain };
}

module.exports = { createLibraryChecks, diffAccount, snapshotShelves, diffSnapshots, MAX_ENTRIES };

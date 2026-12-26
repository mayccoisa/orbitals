'use strict';
// [FORK] Fan Games (docs/FAN-GAMES-PLAN.md): reconhece os que já estão em Jogos Locais, para a pessoa confirmar, e atualiza
// por trás os que têm atualizador guiado (Updater.exe com updater.json do lado, como o do BEYOND JUMP ULTIMATE STARS).
// Quem baixa, confere a assinatura e troca os arquivos é o programa do próprio jogo.

const os = require('os');
const path = require('path');
const fsp = require('fs/promises');
const { Worker } = require('worker_threads');
const fsx = require('./util/fsx');
const { t } = require('./i18n');
const { looseName } = require('./local-relocate');

const FILE = 'fork-fan-games.json';
const CHECK_EVERY = 12 * 3600e3;
const CHECK_SOON = 10 * 60e3; // abrir a aba Downloads não confere de novo antes disso
const OUT_DIR = path.join(os.tmpdir(), 'orbitals-fan'); // o que o atualizador escreve enquanto roda
/** Só o que ficou de outro dia: o que é de hoje pode ser de um atualizador ainda rodando. */
async function limparSobras(dir = OUT_DIR, agora = Date.now()) {
  const nomes = await fsp.readdir(dir).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  for (const n of nomes) { const f = path.join(dir, n); if (agora - (await fsp.stat(f)).mtimeMs > 86400000) await fsp.rm(f, { force: true }); }
}
const GUIDED_EXE = /^updater\.exe$/i;
const UPDATER_NAME = /^[\w .-]*(updater|atualizador|patcher)\.(exe|bat|cmd)$/i;
// Fan games conhecidos, pelo nome sem espaço nem acento. Só sugere: quem confirma é a pessoa.
const KNOWN = ['beyondjumpultimatestars', 'bjus', 'beyondjumpforce', 'ygoomega', 'onepiexel', 'digimonmegarumblearena'];

const isKnown = g => [g.title, path.basename(g.dir || '')].some(n => { const k = looseName(n || ''); return !!k && KNOWN.some(x => k === x || (x.length > 6 && k.startsWith(x))); });

function parseStatus(text) {
  const o = {};
  for (const line of String(text || '').split(/\r?\n/)) { const m = /^(\w+)=(.*)$/.exec(line.trim()); if (m) o[m[1]] = m[2].trim().slice(0, 60); }
  return o.installed ? { installed: o.installed, latest: o.latest || '', available: o.available === '1' } : null;
}

// Uma linha do modo --machine vira o que muda no andamento; o texto comum do atualizador é ignorado
function parseLine(line) {
  const [tag, ...a] = String(line || '').trim().split(' '), n = i => Math.max(0, Number(a[i]) || 0);
  const pct = (x, y) => (y > 0 ? Math.min(100, Math.floor(x / y * 100)) : 0);
  if (tag === '@phase') return { phase: { check: 'checking', download: 'downloading', apply: 'applying' }[a[0]] || 'starting', pct: 0, bytesDone: 0, bytesTotal: 0, bytesPerSec: 0 };
  if (tag === '@check') return { phase: 'checking', pct: pct(n(2), n(3)) };
  if (tag === '@dl') return { phase: 'downloading', pct: pct(n(0), n(1)), bytesDone: n(0), bytesTotal: n(1), bytesPerSec: n(2) };
  if (tag === '@done') return { version: a.join(' ').slice(0, 60) };
  if (tag === '@error') return { error: a.join(' ').slice(0, 300) };
  return null;
}

// O atualizador fala inglês: os motivos que a pessoa resolve sozinha ganham frase nossa
function reason(text) {
  if (/game is running|close it first/i.test(text)) return t('O jogo está aberto. Feche e tente de novo.');
  if (/space/i.test(text)) return t('Pouco espaço livre no disco do jogo.');
  if (/signature|tampered|does not match/i.test(text)) return t('A atualização não passou na conferência de segurança do jogo; nada foi trocado.');
  if (/download|server|http|connect|timed? ?out|resolve/i.test(text)) return t('Não deu para baixar. Confira a internet e tente de novo; continua de onde parou.');
  return text ? t('O atualizador do jogo parou: {motivo}', { motivo: text }) : t('O atualizador do jogo parou sem dizer o motivo.');
}

/** Roda o programa em outra linha de execução. { done: Promise<código>, kill } */
function runAside(exe, args, onLine) {
  const out = path.join(OUT_DIR, `${process.pid}-${Date.now()}.txt`);
  const w = new Worker(path.join(__dirname, 'fan-games-worker.js'), { workerData: { exe, args, cwd: path.dirname(exe), out } });
  let pid = 0;
  const done = new Promise((ok, no) => {
    w.on('message', m => { if (m.line) onLine(m.line); else if (m.pid) pid = m.pid; else if (m.error) no(new Error(m.error)); else if (m.code != null) { pid = 0; ok(m.code); } });
    w.on('error', no);
    w.on('exit', () => no(new Error('o atualizador saiu sem resposta')));
  });
  // direto pelo pid: ao fechar o Orbitals, a outra linha de execução some antes de ler o recado
  const kill = () => { if (!pid) return w.postMessage('kill'); try { process.kill(pid); } catch (e) { if (e.code !== 'ESRCH') console.warn('[fork:fan-games] não parou o atualizador:', e.message); } };
  return { done, kill };
}

function createFanGames({ dataDir, localLib, run = runAside, isGameRunning = () => false, onProgress = () => {}, onDone = () => {}, onUpdates = () => {}, onChanged = () => {}, log = () => {}, now = Date.now, holdMs = 5000, checkTimeoutMs = 60000 }) {
  const file = path.join(dataDir, FILE);
  let store = { dismissed: [], looked: [], checkedAt: 0, versions: {} };
  let status = { running: false, held: false, phase: 'idle', current: null, pct: 0, bytesDone: 0, bytesTotal: 0, bytesPerSec: 0, waiting: [], finished: [], canceled: '' };
  let active = null, child = null, canceled = false, holdTimer = null, checking = null, checkRun = null;
  const waiting = [];

  const loaded = fsx.readJson(file, null).then(j => {
    if (!j || typeof j !== 'object') return;
    const ids = a => (Array.isArray(a) ? a.map(String) : []);
    store = { dismissed: ids(j.dismissed), looked: ids(j.looked), checkedAt: Number(j.checkedAt) || 0, versions: j.versions && typeof j.versions === 'object' ? j.versions : {} };
  }).catch(e => log('[fork:fan-games] registro ilegível:', e.message));
  let chain = loaded;
  const save = () => (chain = chain.then(() => fsx.writeJsonAtomic(file, store)).catch(e => log('[fork:fan-games] registro não gravou:', e.message)));

  const games = () => localLib.getShelfEntries().filter(g => !g.uninstalled);
  const gameOf = id => games().find(g => g.id === String(id || '')) || null;
  const emit = patch => { status = { ...status, ...patch, waiting: waiting.map(x => ({ id: x.id, title: x.title })) }; onProgress({ ...status }); };

  /** O atualizador aceita ordens sem janela? Conferido no disco antes de cada uso, nunca pelo que está guardado. */
  async function isGuided(exe) {
    if (!exe || !GUIDED_EXE.test(path.basename(exe)) || !(await fsx.isFile(exe))) return false;
    const j = await fsx.readJson(path.join(path.dirname(exe), 'updater.json'), null).catch(() => null);
    return !!(j && typeof j.game === 'string' && /^https?:\/\//i.test(j.url || '') && /^[0-9a-f]{64}$/i.test(j.publicKey || ''));
  }
  async function findUpdater(dir) {
    if (!dir) return '';
    const guided = path.join(dir, 'Updater.exe');
    if (await isGuided(guided)) return guided;
    const names = await fsp.readdir(dir).catch(e => { log('[fork:fan-games] pasta do jogo não abriu:', e.message); return []; });
    const hit = names.find(n => UPDATER_NAME.test(n));
    return hit ? path.join(dir, hit) : '';
  }

  /** Liga o atualizador que veio na pasta do jogo. Uma vez por jogo: quem tirou o arquivo à mão não o vê voltar. */
  async function link(id) {
    await loaded;
    const g = gameOf(id);
    if (!g || g.updaterPath || store.looked.includes(g.id) || !(await fsx.isDir(g.dir || ''))) return;
    const exe = await findUpdater(g.dir);
    if (exe) await localLib.setGameUpdater(g.id, exe);
    store.looked = [...store.looked, g.id].slice(-1000);
    await save();
  }

  /** Quem parece fan game e ainda está em Jogos Locais. deep: também olha a pasta de cada jogo (acorda os HDs). */
  async function suggestions({ deep = false, all = false } = {}) {
    await loaded;
    const out = [];
    for (const g of games()) {
      if (g.platform === 'fangames' || (!all && store.dismissed.includes(g.id))) continue;
      if (isKnown(g) || (deep && await isGuided(path.join(g.dir || '', 'Updater.exe')))) out.push({ id: g.id, title: g.title });
    }
    return out;
  }
  async function accept(ids) {
    const moved = [];
    for (const id of new Set(ids.map(String))) {
      if (!gameOf(id)) continue;
      await link(id);
      const r = await localLib.setGamePlatform(id, 'fangames');
      if (r.ok) moved.push(id);
    }
    if (moved.length) { store.checkedAt = 0; await save(); }
    return { ok: true, moved: moved.length };
  }
  async function dismiss(ids) {
    await loaded;
    store.dismissed = [...new Set([...store.dismissed, ...ids.map(String)])].slice(-500);
    await save();
    return { ok: true };
  }

  async function readVersions(g) {
    const text = await fsp.readFile(path.join(path.dirname(g.updaterPath), 'updater', 'status.txt'), 'utf8').catch(e => { if (e.code !== 'ENOENT') log('[fork:fan-games] status:', e.message); return ''; });
    const v = parseStatus(text);
    if (v) store.versions[g.id] = { ...v, exe: g.updaterPath }; // trocou o arquivo de atualização: a versão guardada não vale mais
    return v;
  }

  /** Pergunta a cada atualizador guiado se saiu versão nova. Um por vez, nunca com jogo aberto nem com outra atualização. */
  function check({ force = false } = {}) {
    if (checking) return checking;
    checking = (async () => {
      await loaded;
      if (now() - store.checkedAt < (force ? CHECK_SOON : CHECK_EVERY) || active || isGameRunning()) return false;
      const before = new Set(pending().map(p => p.id + p.latest));
      let ran = 0;
      for (const g of games().filter(x => x.platform === 'fangames' && !x.updaterPath)) await link(g.id); // os que vieram da pasta de Fan Games
      for (const g of games().filter(x => x.updaterPath)) {
        if (active || isGameRunning()) return false; // sem marcar a hora: confere de novo depois
        if (!(await isGuided(g.updaterPath))) { if (store.versions[g.id]) delete store.versions[g.id]; continue; }
        const p = checkRun = run(g.updaterPath, ['--check', '--no-pause'], () => {});
        const late = setTimeout(p.kill, checkTimeoutMs);
        try {
          const code = await p.done;
          if (code === 0 || code === 2) await readVersions(g); else log('[fork:fan-games] conferir', g.title, 'saiu com', code);
          ran++;
        } catch (e) { log('[fork:fan-games] conferir', g.title, ':', e.message); } finally { clearTimeout(late); checkRun = null; }
      }
      store.checkedAt = now();
      await save();
      const fresh = pending().filter(p => !before.has(p.id + p.latest));
      if (ran) onChanged();
      if (fresh.length) onUpdates(fresh);
      return true;
    })().finally(() => { checking = null; });
    return checking;
  }

  const versionOf = (id, exe) => { const v = store.versions[id]; return v && exe && v.exe === exe ? v : null; };
  function pending() {
    return games().filter(g => (versionOf(g.id, g.updaterPath) || {}).available)
      .map(g => ({ id: g.id, title: g.title, version: store.versions[g.id].installed, latest: store.versions[g.id].latest }));
  }
  /** O que a página do jogo mostra: { version, latest, update } ou null quando o atualizador não é guiado. */
  const info = (id, exe) => { const v = versionOf(id, exe); return v ? { version: v.installed, latest: v.latest, update: !!v.available } : null; };

  async function work(item) {
    const g = gameOf(item.id);
    if (!g || !(await isGuided(g.updaterPath))) throw new Error(t('Este jogo não tem um atualizador que o Orbitals saiba usar.'));
    let error = '', version = '';
    child = run(g.updaterPath, ['--yes', '--machine', '--no-pause'], line => {
      const x = parseLine(line);
      if (!x) return;
      if (x.error) error = x.error; else if (x.version) version = x.version; else emit(x);
    });
    if (canceled) child.kill(); // cancelado enquanto esperava a conferência
    const code = await child.done;
    const v = await readVersions(g);
    if (canceled && !version) throw Object.assign(new Error(t('Atualização cancelada.')), { canceled: true });
    if (code !== 0) throw new Error(reason(error));
    if (version) await localLib.markUpdaterRun(g.id, now());
    await save();
    return { id: g.id, title: g.title, ok: true, version: version || (v && v.installed) || '', alreadyLatest: !version };
  }

  async function pump() {
    if (active) return;
    clearTimeout(holdTimer); holdTimer = null;
    while (waiting.length) {
      if (isGameRunning()) {
        emit({ running: true, held: true, phase: 'waiting', current: null, pct: 0 });
        holdTimer = setTimeout(pump, holdMs);
        return;
      }
      const item = active = waiting.shift();
      canceled = false;
      emit({ running: true, held: false, phase: 'starting', current: { id: item.id, title: item.title }, pct: 0, bytesDone: 0, bytesTotal: 0, bytesPerSec: 0 });
      let res;
      try {
        // o atualizador do mesmo jogo não roda duas vezes ao mesmo tempo; conferência que falhou não segura a fila
        if (checking) await checking.catch(e => log('[fork:fan-games] conferência:', e.message));
        res = await work(item);
        item.done(res);
      } catch (e) {
        if (e.canceled) status.canceled = item.id; else { log('[fork:fan-games] atualizar', item.title, ':', e.message); res = { id: item.id, title: item.title, ok: false, error: e.message }; }
        item.fail(e);
      }
      active = null; child = null;
      const old = status.finished.filter(x => x.id !== item.id);
      emit({ finished: res && !res.alreadyLatest ? [res, ...old].slice(0, 20) : old });
      if (res && !res.alreadyLatest) onDone(res);
    }
    if (status.running) emit({ running: false, held: false, phase: 'idle', current: null, pct: 0 });
    onChanged();
  }

  function update(id) {
    const key = String(id || ''), same = active && active.id === key && !canceled ? active : waiting.find(x => x.id === key);
    if (same) return same.promise;
    const g = gameOf(key);
    if (!g) return Promise.reject(new Error(t('Jogo não encontrado.')));
    if (status.canceled === key) status.canceled = '';
    const item = { id: key, title: g.title };
    item.promise = new Promise((ok, no) => { item.done = ok; item.fail = no; });
    item.promise.catch(() => {}); // quem pediu pode já ter saído da tela
    waiting.push(item);
    if (active) emit({}); else pump().catch(e => log('[fork:fan-games] fila:', e.message));
    return item.promise;
  }

  // cem por cento baixado já é a vez da troca, mesmo que o aviso dela ainda não tenha chegado
  /** Sem id: para tudo (fechar o app). A troca dos arquivos não para no meio: o atualizador termina sozinho. */
  const canCancel = () => status.phase !== 'applying' && !(status.phase === 'downloading' && status.pct >= 100);
  function cancel(id = '') {
    const key = String(id || ''), stop = new Error(t('Atualização cancelada.'));
    stop.canceled = true;
    for (const x of waiting.filter(w => !key || w.id === key)) { waiting.splice(waiting.indexOf(x), 1); status.canceled = x.id; x.fail(stop); }
    if (!key && checkRun) checkRun.kill();
    if (active && (!key || active.id === key) && canCancel()) { canceled = true; if (child) child.kill(); }
    if (!active && !waiting.length && holdTimer) pump().catch(e => log('[fork:fan-games] fila:', e.message));
    else emit({});
    return { ok: true };
  }

  return {
    suggestions, link, accept, dismiss, check, pending, info, update, cancel, isGuided, findUpdater,
    isWorkingOn: id => !!active && active.id === String(id || ''),
    getStatus: () => ({ ...status }),
    flush: () => chain
  };
}

module.exports = { limparSobras, createFanGames, parseLine, parseStatus, isKnown, reason };

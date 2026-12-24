'use strict';
// [FORK] Recompilações sem o RecompLauncher (docs/RECOMP-SEM-LAUNCHER-PLAN.md, D2, D4 e D6): o que o Orbitals sabe por
// conta própria, em <userData>/recomp-own.json.
//   installs: jogo que o Orbitals atualizou com o RecompLauncher aberto; passa para o library.json quando ele fechar
//   rebuild:  a escolha "recompilar depois de atualizar", jogo por jogo
//   inputs:   o arquivo original que a pessoa apontou no Orbitals ('' quando o compilador recusou e a tela pede outro)
//   building: jogo de fora do pacote com compilação que não chegou ao fim: a pasta, a versão que tinha e a cópia dos saves
const path = require('path');
const fsp = require('fs/promises');
const { execFile } = require('child_process');
const { promisify } = require('util');
const fsx = require('./util/fsx');

const execFileAsync = promisify(execFile);
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

async function defaultIsLauncherRunning() {
  if (process.platform !== 'win32') return false;
  const { stdout } = await execFileAsync('tasklist', ['/FI', 'IMAGENAME eq recomplauncher.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 });
  return /recomplauncher\.exe/i.test(String(stdout || ''));
}

async function readLib(libraryFile) {
  const raw = (await fsp.readFile(libraryFile, 'utf8')).replace(/^\uFEFF/, '');
  return { raw, lib: JSON.parse(raw) };
}
const entryOf = (lib, key) => (lib && lib.installed && Object.prototype.hasOwnProperty.call(lib.installed, key) ? lib.installed[key] : null);

// o que o library.json diz do jogo agora: { tag, files }, ou null quando ele saiu da biblioteca
async function libraryEntry(libraryFile, key) {
  const e = entryOf((await readLib(libraryFile)).lib, key);
  return e ? { tag: String(e.tag || '').trim().slice(0, 60), files: Array.isArray(e.files) ? e.files.map(String) : [] } : null;
}

// Grava no library.json do RecompLauncher de forma atômica, com backup antes. Só com ele fechado.
// `patches`: [[chave, campos]]; devolve as chaves gravadas.
async function patchLibrary(libraryFile, patches, now = Date.now) {
  const { raw, lib } = await readLib(libraryFile);
  const done = [];
  for (const [key, p] of patches) {
    const entry = entryOf(lib, key);
    if (!entry) continue;
    if (p.tag && entry.tag && entry.tag !== p.tag) entry.prev_tag = entry.tag;
    for (const [from, to] of [['tag', 'tag'], ['version', 'version'], ['asset', 'asset'], ['sha256', 'sha256'], ['files', 'files'], ['setUp', 'set_up']]) if (p[from]) entry[to] = p[from];
    entry.updated_at = Math.floor(now() / 1000);
    done.push(key);
  }
  if (!done.length) return done;
  await fsp.writeFile(`${libraryFile}.orbitals.bak`, raw, 'utf8');
  await fsx.writeJsonAtomic(libraryFile, lib);
  return done;
}

function createRecompOwn({ dataDir = '', log = () => {}, isLauncherRunning = defaultIsLauncherRunning, now = Date.now } = {}) {
  const file = dataDir ? path.join(dataDir, 'recomp-own.json') : '';
  let st = null, loading = null, chain = Promise.resolve();
  const gone = new Set(); // caminhos de `inputs` que sumiram do disco na última leitura
  // um de cada vez: dois lendo e regravando o mesmo arquivo juntos apagam o que o outro gravou
  const queued = fn => (...a) => { const p = chain.then(() => fn(...a)); chain = p.catch(() => {}); return p; };

  async function load() {
    if (st) return st;
    if (!loading) {
      loading = (async () => {
        const raw = plain(file ? await fsx.readJson(file, null) : null);
        const old = plain(dataDir ? await fsx.readJson(path.join(dataDir, 'recomp-updater-config.json'), null) : null);
        st = {
          installs: new Map(Object.entries(plain(raw.installs)).filter(([, v]) => v && typeof v.tag === 'string' && typeof v.from === 'string')),
          rebuild: new Map(Object.entries(plain(raw.rebuild)).filter(([, v]) => typeof v === 'boolean')),
          building: new Map(Object.entries(plain(raw.building)).filter(([, v]) => v && typeof v.dest === 'string')),
          inputs: new Map(Object.entries(plain(raw.inputs)).map(([k, v]) => [k, plain(v)])),
          fallback: old.autoCompileAfterUpdate !== false // a opção geral de antes da escolha por jogo
        };
        return st;
      })();
    }
    return loading;
  }
  async function save() {
    if (!file) return;
    await fsx.writeJsonAtomic(file, { installs: Object.fromEntries(st.installs), rebuild: Object.fromEntries(st.rebuild), inputs: Object.fromEntries(st.inputs), building: Object.fromEntries(st.building) }, true);
  }
  // na dúvida, é como se estivesse aberto: o registro fica aqui e o library.json não é tocado
  async function launcherOpen() {
    try { return await isLauncherRunning(); }
    catch (e) { log('[fork:recomp] não deu para conferir se o RecompLauncher está aberto:', e.message); return true; }
  }

  return {
    load,
    // põe por cima da lista lida o que ainda não passou para o library.json; o que o RecompLauncher mudou depois é dele
    overlay: queued(async games => {
      await load();
      const seen = new Map(games.map(g => [g.key, g]));
      let changed = false;
      for (const [key, o] of st.installs) {
        const g = seen.get(key);
        if (!g) continue; // disco desligado ou programa ausente agora: quem decide que ele saiu é o library.json, no flush
        if (g.tag !== o.from && g.tag !== o.tag) { st.installs.delete(key); changed = true; continue; }
        if (g.tag === o.tag && o.from !== o.tag) { o.from = o.tag; changed = true; } // ele chegou na mesma versão: é dela que a próxima parte
        g.libTag = g.tag;
        g.tag = o.tag;
        if (o.version) g.version = o.version;
        if (o.asset) g.asset = o.asset;
        if (o.setUp) g.setUp = o.setUp;
        g.updatedAt = Math.max(g.updatedAt || 0, o.at || 0);
      }
      for (const [key, b] of st.building) {
        const out = (seen.get(key) || {}).outside;
        if (out && !out.kind && path.resolve(out.dest).toLowerCase() === path.resolve(b.dest).toLowerCase()) Object.assign(out, { kind: 'dkb', version: b.version, at: b.at, broken: true });
      }
      gone.clear();
      await Promise.all([...st.inputs.values()].flatMap(v => Object.values(v)).filter(Boolean).map(async p => { if (!(await fsx.exists(String(p)))) gone.add(p); }));
      if (changed) await save();
    }),
    files: async key => { const o = (await load()).installs.get(key); return o && Array.isArray(o.files) ? o.files : null; },
    // o jogo mudou: no library.json quando dá, aqui enquanto o RecompLauncher está aberto
    record: queued(async (libraryFile, game, patch) => {
      await load();
      const prev = st.installs.get(game.key);
      const next = { ...prev, ...patch, tag: patch.tag || (prev && prev.tag) || game.tag, from: (prev && prev.from) || game.libTag || game.tag, at: now() };
      if (!(await launcherOpen())) {
        if (!(await patchLibrary(libraryFile, [[game.key, next]], now)).length) return false;
        // o library.json já tem a versão nova: sobra de registro aqui não desfaz nada, o próximo flush limpa
        if (st.installs.delete(game.key)) await save().catch(e => log('[fork:recomp] recomp-own.json não gravado:', e.message));
        return true;
      }
      st.installs.set(game.key, next);
      try { await save(); }
      catch (e) { // quem chamou vai devolver os arquivos antigos: a memória volta junto
        if (prev) st.installs.set(game.key, prev); else st.installs.delete(game.key);
        throw e;
      }
      return true;
    }),
    flush: queued(async libraryFile => {
      await load();
      if (!st.installs.size || await launcherOpen()) return 0;
      const { lib } = await readLib(libraryFile);
      const due = [...st.installs].filter(([key, o]) => { const e = entryOf(lib, key); return e && (e.tag === o.from || e.tag === o.tag); });
      if (due.length) await patchLibrary(libraryFile, due, now);
      st.installs.clear(); // gravados, ou o jogo saiu ou mudou lá: na fila, nada novo entrou no meio
      await save();
      return due.length;
    }),
    rebuildOn(game) {
      if (!st) return true;
      if (st.rebuild.has(game.key)) return st.rebuild.get(game.key);
      if (game.outside) return true;
      return typeof game.rebuildAfterUpdate === 'boolean' ? game.rebuildAfterUpdate : st.fallback;
    },
    setRebuild: queued(async (key, on) => { await load(); st.rebuild.set(key, !!on); await save(); }),
    // o arquivo que sumiu não conta: volta a valer o do RecompLauncher, ou a tela pede de novo
    inputsOf: key => Object.fromEntries(Object.entries((st && st.inputs.get(key)) || {}).filter(([, p]) => !gone.has(p))),
    setInput: queued(async (key, input, file2) => { await load(); gone.delete(file2); st.inputs.set(key, { ...st.inputs.get(key), [input]: file2 }); await save(); }),
    askInput: queued(async (key, input) => { await load(); st.inputs.set(key, { ...st.inputs.get(key), [input]: '' }); await save(); }),
    // devolve a cópia dos saves de antes da primeira tentativa que não terminou
    startBuild: queued(async (game, copy) => {
      await load();
      const was = st.building.get(game.key), { dest, version, at } = game.outside;
      const next = was && was.dest === dest ? was : { dest, version, at, copy };
      st.building.set(game.key, next);
      await save();
      return next.copy || copy;
    }),
    endBuild: queued(async key => {
      await load();
      const mine = Object.entries(st.inputs.get(key) || {}), ok = mine.filter(([, p]) => p);
      if (ok.length < mine.length) st.inputs.set(key, Object.fromEntries(ok));
      if (st.building.delete(key) || ok.length < mine.length) await save();
    })
  };
}

module.exports = { createRecompOwn, patchLibrary, libraryEntry, defaultIsLauncherRunning };

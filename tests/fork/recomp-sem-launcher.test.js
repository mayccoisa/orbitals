'use strict';
// Recompilações sem abrir o RecompLauncher (docs/RECOMP-SEM-LAUNCHER-PLAN.md): biblioteca e pacotes falsos em pasta
// temporária; o "compilador" é um processo de mentira que guarda a linha de comando.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { createRecompLauncher, readLibrary } = require('../../main/fork/recomp-launcher');
const { createRecompUpdater } = require('../../main/fork/recomp-updater');
const { resolvePrepareCommand } = require('../../main/fork/recomp-recipe');

const URL_ZIP = 'https://github.com/a/jogo/releases/download/v2/jogo-windows.zip';
const put = (root, map) => { for (const [f, c] of Object.entries(map)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), c); } };
const DK = {
  inputs: [{ id: 'game', label: 'Seu .nup', formats: [{ type: 'file', extensions: ['nup'] }] }, { id: 'update', label: 'Update', optional: true }],
  prepare: { program: ['DKB-Recomp.exe'], args: ['--prepare', '--source={input:game}', '--update={input:update}', '--dest', '{install}/game'], keeps_copy: true, env: { DKB_X: '{install}/x', PATH: 'C:/mau' } }
};
const SIMPLES = { inputs: [{ id: 'game', label: 'ISO' }], prepare: { program: ['build.exe'], args: ['--game={input:game}'] } };

// entry: campos do jogo no library.json; pkg: arquivos do pacote instalado; zip: arquivos da versão nova
const dkFeito = st => { const f = path.join(st.dk, 'dkb-install.json'); fs.writeFileSync(f, JSON.stringify({ format: 1, release: '2+def', destination: st.dk, sources: {} })); return ['', 0]; };
async function montar({ entry = {}, pkg = {}, zip = {}, fora = null, aberto = false, saida = null } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-sem-rl-'));
  const root = path.join(base, 'rl'), dir = path.join(base, 'lib', 'jogo'), data = path.join(base, 'orbitals'), dk = path.join(base, 'DK');
  put(dir, { 'jogo.exe': 'v1', ...pkg });
  if (fora) put(dk, { 'dkb.exe': 'velho', 'dkb.ini': 'meu', 'profile/save.bin': 'meu-save', 'dkb-install.json': JSON.stringify({ format: 1, release: fora, destination: dk, sources: {} }) });
  put(root, {
    'cache/releases/a__jogo.json': JSON.stringify(['v2', 'v1', 'v0'].map((v, i) => ({ tag_name: v, published_at: `2026-12-0${5 - i}T00:00:00Z`, assets: [{ name: 'jogo-windows.zip', size: 3, browser_download_url: URL_ZIP }] }))),
    'library.json': JSON.stringify({ format: 4, settings: {}, installed: { jogo: { id: 'jogo', name: 'Jogo', repo: 'a/jogo', tag: 'v1', version: '1', path: dir, exe: fora ? path.join(dk, 'dkb.exe') : 'jogo.exe', files: ['jogo.exe'], ...entry } } })
  });
  fs.promises.statfs = async () => ({ bavail: 1e9, bsize: 4096 });
  const st = { aberto, dk, programas: [], jogando: false, rodou: [], abriu: 0 };
  const recomp = createRecompLauncher({ root, dataDir: data, read: readLibrary, setTimer: () => null, clearTimer: () => {}, isLauncherRunning: async () => { if (st.erro) throw new Error('tasklist'); return st.aberto; }, launch: async () => { st.abriu++; } });
  await recomp.refresh();
  const manual = { entries: () => [], apply: async () => null };
  const updater = createRecompUpdater({
    holdMs: 5, onDone: () => { st.avisos = (st.avisos || 0) + 1; }, recomp, recompManual: manual, dataDir: data, isGameRunning: () => st.jogando, processPaths: async () => { if (st.aoOlhar) st.aoOlhar(); return st.programas; },
    fetchFn: async () => ({ ok: true, url: URL_ZIP, headers: { get: () => '3' }, arrayBuffer: async () => Buffer.from('zip') }),
    extract: async (_z, w) => { put(w, zip); return { root: w }; },
    spawnFn: (bin, argv, opts) => {
      st.rodou.push({ bin, argv, opts });
      const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.kill = () => {};
      setImmediate(() => { const [txt, code] = saida ? saida(st) : ['', 0]; p.stdout.emit('data', txt); p.emit('close', code); });
      return p;
    }
  });
  const lib = () => JSON.parse(fs.readFileSync(path.join(root, 'library.json'), 'utf8')).installed.jogo;
  const mexerLib = fn => { const f = path.join(root, 'library.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); fn(j.installed.jogo, j); fs.writeFileSync(f, JSON.stringify(j)); };
  return { manual, base, dir, dk, data, recomp, updater, st, lib, mexerLib, jogo: () => recomp.info('rl-jogo'), ler: f => fs.readFileSync(path.join(dir, f), 'utf8'), fim: () => { recomp.stop(); fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } };
}
const caso = (nome, opts, fn) => test(nome, async () => { const c = await montar(opts); try { await fn(c); } finally { c.st.jogando = false; c.updater.cancel(); c.fim(); } }); // sem isto, uma falha com o jogo "aberto" deixa a fila esperando e o arquivo nunca termina

caso('RecompLauncher aberto: atualiza, não toca no library.json, e passa para lá quando ele fecha', { aberto: true, zip: { 'jogo.exe': 'v2', 'novo.dll': 'x' } }, async c => {
  const antes = JSON.stringify(c.lib());
  await c.updater.updateOne('rl-jogo');
  assert.equal(c.ler('jogo.exe'), 'v2');
  assert.equal(JSON.stringify(c.lib()), antes, 'o library.json não pode mudar com ele aberto');
  assert.deepEqual([c.jogo().update, c.jogo().version], [false, '2'], 'a tela já mostra a versão nova');
  c.st.aberto = false;
  await c.recomp.refresh({ force: true });
  assert.deepEqual([c.lib().tag, c.lib().prev_tag, c.lib().files], ['v2', 'v1', ['jogo.exe', 'novo.dll']]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(c.data, 'recomp-own.json'), 'utf8')).installs, {});
  assert.equal(c.st.abriu, 0);
});

caso('a versão atualizada com ele aberto continua valendo depois de reabrir o Orbitals', { aberto: true, zip: { 'jogo.exe': 'v2' } }, async c => {
  await c.updater.updateOne('rl-jogo');
  const outro = createRecompLauncher({ root: path.join(c.base, 'rl'), dataDir: c.data, read: readLibrary, setTimer: () => null, isLauncherRunning: async () => true });
  await outro.refresh();
  assert.equal(outro.info('rl-jogo').version, '2');
  outro.stop();
});

caso('se o RecompLauncher mexeu no jogo depois, vale o que ele gravou', { aberto: true, zip: { 'jogo.exe': 'v2' } }, async c => {
  await c.updater.updateOne('rl-jogo');
  c.mexerLib(e => { e.tag = 'v0'; e.version = '0'; });
  c.st.aberto = false;
  await c.recomp.refresh({ force: true });
  assert.equal(c.lib().tag, 'v0');
  assert.equal(c.jogo().version, '0');
});

caso('sem saber se ele está aberto, o library.json fica como está', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.st.erro = true;
  await c.updater.updateOne('rl-jogo');
  assert.equal(c.lib().tag, 'v1');
  assert.equal(c.jogo().version, '2');
});

caso('versão nova sem o programa do jogo: nada muda', { zip: { 'outro.exe': 'v2' } }, async c => {
  c.mexerLib(e => { e.files = ['jogo.exe', 'velho.dll']; });
  await assert.rejects(c.updater.updateOne('rl-jogo'), /mudou o programa/);
  assert.equal(c.ler('jogo.exe'), 'v1');
  assert.equal(c.lib().tag, 'v1');
});

caso('jogo de programa próprio dentro do pacote atualiza como os outros', { entry: { mode: 'own' }, zip: { 'jogo.exe': 'v2' } }, async c => {
  const r = await c.updater.updateAll();
  assert.equal(r.updated, 1);
  assert.equal(c.ler('jogo.exe'), 'v2');
  assert.equal(c.st.abriu, 0);
});

// ---- Donkey Kong: o jogo abre de fora do pacote ----
const dkPkg = { 'DKB-Recomp.exe': 'x', 'recomplauncher.json': JSON.stringify(DK) };
caso('Donkey Kong: pacote novo e jogo velho aparece como atualização e recompila na pasta dele, sem baixar de novo', {
  fora: '1+abc', entry: { mode: 'own', tag: 'v2', version: '2' }, pkg: dkPkg,
  saida: st => { const f = path.join(st.dk, 'dkb-install.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify({ ...j, release: '2+def' })); return ['progress 0.5 Compiling\n', 0]; }
}, async c => {
  assert.deepEqual([c.jogo().version, c.jogo().latest, c.jogo().update, c.jogo().pkgUpdate, c.jogo().rebuild.missing], ['1', 'v2', true, false, []]);
  const r = await c.updater.updateOne('rl-jogo', { compile: false }); // atualizar este jogo é compilar
  assert.equal(r.compiled, true);
  const { bin, argv, opts } = c.st.rodou[0];
  assert.equal(bin, path.join(c.dir, 'DKB-Recomp.exe'));
  assert.deepEqual(argv, ['--prepare', '--dest', c.dk], 'os arquivos que ninguém escolheu ficam de fora');
  assert.equal(opts.windowsHide, true);
  assert.equal(opts.env.DKB_X, path.join(c.dir, 'x'));
  assert.notEqual(opts.env.PATH, 'C:/mau');
  assert.equal(c.jogo().update, false);
  assert.equal(c.jogo().version, '2');
  const cop = path.join(c.data, 'recomp-saves', 'rl-jogo');
  assert.equal(fs.readFileSync(path.join(cop, fs.readdirSync(cop)[0], 'profile', 'save.bin'), 'utf8'), 'meu-save');
  assert.equal(c.st.abriu, 0);
});

caso('Donkey Kong: compilação que falha não conta como atualizado e diz o motivo', { fora: '1', entry: { tag: 'v2', version: '2' }, pkg: dkPkg, saida: () => ['progress 0.1 Checking\nwrong-input game The dump is damaged', 1] }, async c => {
  await assert.rejects(c.updater.updateOne('rl-jogo'), /código 1\. The dump is damaged/);
  assert.equal(c.jogo().update, true);
});

caso('Donkey Kong: sem espaço, avisa antes de rodar qualquer coisa', { fora: '1', entry: { tag: 'v2', version: '2' }, pkg: dkPkg }, async c => {
  fs.promises.statfs = async () => ({ bavail: 1000, bsize: 4096 });
  await assert.rejects(c.updater.updateOne('rl-jogo'), /Falta espaço no disco .* 13 GB/);
  assert.equal(c.st.rodou.length, 0);
});

caso('Donkey Kong desmarcado: fica fora do Atualizar todas', { fora: '1', entry: { tag: 'v2', version: '2' }, pkg: dkPkg }, async c => {
  assert.equal(c.jogo().rebuild.on, true);
  await c.recomp.own.setRebuild('jogo', false);
  assert.deepEqual((await c.updater.updateAll()).results, []);
});

// ---- a escolha por jogo ----
const comReceita = { 'build.exe': 'x', 'recomplauncher.json': JSON.stringify(SIMPLES) };
caso('escolha por jogo: vale a do Orbitals, depois a do RecompLauncher, depois a geral antiga', { entry: { setup_inputs: { game: __filename } }, pkg: comReceita, zip: { 'jogo.exe': 'v2', ...comReceita } }, async c => {
  assert.equal(c.jogo().rebuild.on, true, 'ninguém escolheu: a geral antiga nasce ligada');
  c.mexerLib(e => { e.rebuild_after_update = false; });
  await c.recomp.refresh({ force: true });
  assert.equal(c.jogo().rebuild.on, false);
  await c.recomp.own.setRebuild('jogo', true);
  assert.equal(c.jogo().rebuild.on, true);
  const r = await c.updater.updateOne('rl-jogo');
  assert.equal(r.compiled, true);
  assert.deepEqual(c.st.rodou[0].argv, [`--game=${__filename}`]);
  assert.equal(c.lib().set_up, 'v2');
});

caso('desligado: atualiza os arquivos, avisa que o jogo ficou velho e o Recompilar agora resolve', { aberto: true, entry: { set_up: 'v1', setup_inputs: { game: __filename } }, pkg: comReceita, zip: { 'jogo.exe': 'v2', ...comReceita } }, async c => {
  await c.recomp.own.setRebuild('jogo', false);
  await c.updater.updateOne('rl-jogo');
  assert.equal(c.st.rodou.length, 0);
  assert.equal(c.jogo().rebuild.stale, true);
  await c.updater.rebuildOne('rl-jogo');
  assert.equal(c.st.rodou.length, 1);
  assert.equal(c.jogo().rebuild.stale, false);
  assert.equal(c.lib().set_up, 'v1', 'com ele aberto, o library.json espera');
});

caso('arquivo original que falta: diz qual, e o que a pessoa apontar passa a valer', { pkg: comReceita }, async c => {
  assert.deepEqual(c.jogo().rebuild.missing, [{ id: 'game', label: 'ISO' }]);
  await assert.rejects(c.updater.rebuildOne('rl-jogo'), /Falta o arquivo do jogo original/);
  await c.recomp.own.setInput('jogo', 'game', __filename);
  assert.deepEqual(c.jogo().rebuild.missing, []);
  await c.updater.rebuildOne('rl-jogo');
  assert.deepEqual(c.st.rodou[0].argv, [`--game=${__filename}`]);
});

const respiro = (ms = 40) => new Promise(r => setTimeout(r, ms));
/** Espera acontecer, não um tempo fixo: com o PC cheio, 80 ms não bastavam. */
const ate = async f => { for (let i = 0; i < 2000 && !f(); i++) await respiro(5); };
const parada = c => ate(() => c.updater.getStatus().held);
caso('com jogo aberto o pedido espera na fila e roda quando ele fecha', { entry: { setup_inputs: { game: __filename } }, pkg: comReceita }, async c => {
  c.st.jogando = true;
  const p = c.updater.rebuildOne('rl-jogo');
  await parada(c);
  const s = c.updater.getStatus();
  assert.deepEqual([c.st.rodou.length, s.held, s.running, s.current, s.waiting], [0, true, true, null, [{ id: 'rl-jogo', title: 'Jogo' }]]);
  c.st.jogando = false;
  await p;
  assert.equal(c.st.rodou.length, 1);
  await ate(() => !c.updater.getStatus().running);
  assert.deepEqual([c.updater.getStatus().held, c.updater.getStatus().running], [false, false]);
});

caso('cancelar o que espera o jogo fechar esvazia a fila', { entry: { setup_inputs: { game: __filename } }, pkg: comReceita }, async c => {
  c.st.jogando = true;
  const p = c.updater.rebuildOne('rl-jogo');
  await parada(c);
  c.updater.cancel('rl-jogo');
  await assert.rejects(p, /cancelada/);
  c.st.jogando = false;
  await respiro();
  const s = c.updater.getStatus();
  assert.deepEqual([c.st.rodou.length, s.running, s.held, s.waiting, s.finished], [0, false, false, [], []]);
});

caso('jogo aberto no meio: o recomp em andamento termina e o próximo espera', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.manual.entries = () => [{ id: 'rm-b', title: 'B', update: true }];
  let aplicou = 0;
  c.manual.apply = async () => { aplicou++; return { title: 'B', version: '2' }; };
  c.st.aoOlhar = () => { c.st.jogando = true; };
  const todos = c.updater.updateAll();
  await parada(c);
  assert.equal(c.ler('jogo.exe'), 'v2', 'o que estava em andamento terminou com o jogo aberto');
  assert.deepEqual([aplicou, c.updater.getStatus().held, c.updater.getStatus().waiting.map(x => x.id)], [0, true, ['rm-b']]);
  c.st.jogando = false;
  assert.equal((await todos).updated, 2);
  assert.deepEqual(c.updater.getStatus().finished.map(x => x.id), ['rm-b', 'rl-jogo']);
});

caso('Recompilar agora com a atualização na fila: um pedido só, que baixa e compila', { entry: { setup_inputs: { game: __filename }, rebuild_after_update: false }, pkg: comReceita, zip: { 'jogo.exe': 'v2', ...comReceita } }, async c => {
  c.st.jogando = true;
  const um = c.updater.updateOne('rl-jogo'), dois = c.updater.rebuildOne('rl-jogo');
  await parada(c);
  assert.equal(c.updater.getStatus().waiting.length, 1);
  c.st.jogando = false;
  assert.equal((await um).compiled, true);
  assert.equal(await dois, await um);
  assert.equal(c.ler('jogo.exe'), 'v2');
});

caso('pedir de novo o jogo que está sendo cancelado entra na fila', { zip: { 'jogo.exe': 'v2' } }, async c => {
  let outra = null;
  c.st.aoOlhar = () => { c.st.aoOlhar = null; c.updater.cancel(); outra = c.updater.updateOne('rl-jogo'); };
  await assert.rejects(c.updater.updateOne('rl-jogo'), /cancelada/);
  assert.equal((await outra).version, 'v2');
});

caso('Recompilar e Atualizar na fila, e a versão nova chega por fora: ainda compila', { entry: { setup_inputs: { game: __filename } }, pkg: comReceita }, async c => {
  c.st.jogando = true;
  const um = c.updater.rebuildOne('rl-jogo'), dois = c.updater.updateOne('rl-jogo');
  await parada(c);
  c.recomp.info = (orig => id => ({ ...orig(id), update: false }))(c.recomp.info);
  c.st.jogando = false;
  assert.equal((await um).compiled, true);
  assert.equal(await dois, await um);
  assert.equal(c.st.rodou.length, 1);
});

caso('sem saber se o jogo está aberto, nada é trocado', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.st.aoOlhar = () => { c.st.jogando = true; throw new Error('sem lista'); };
  await assert.rejects(c.updater.updateOne('rl-jogo'), /Não deu para ver se este jogo está aberto/);
  assert.equal(c.ler('jogo.exe'), 'v1');
});

caso('cancelar no meio de uma troca que não volta inteira: o motivo aparece', { zip: { 'jogo.exe': 'v2' } }, async c => {
  const { rename } = fs.promises, exe = path.join(c.dir, 'jogo.exe');
  c.recomp.own.record = async () => { c.updater.cancel(); fs.promises.rename = async (a, b) => { if (b === exe) throw new Error('preso'); return rename(a, b); }; throw new Error('disco'); };
  try { await assert.rejects(c.updater.updateOne('rl-jogo'), e => /ficou guardada em/.test(e.message) && !e.canceled); } finally { fs.promises.rename = rename; }
  assert.match(c.updater.getStatus().finished[0].error, /ficou guardada em/);
});

caso('Atualizar todas com um jogo já pedido: um aviso só', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.st.jogando = true;
  c.updater.updateOne('rl-jogo');
  const todos = c.updater.updateAll();
  c.st.jogando = false;
  await todos;
  assert.equal(c.st.avisos, 1);
});

caso('cancelar um jogo só: a fila segue com o próximo', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.manual.entries = () => [{ id: 'rm-b', title: 'B', update: true }];
  c.manual.apply = async () => ({ title: 'B', version: '2' });
  c.st.aoOlhar = () => c.updater.cancel('rl-jogo');
  const um = c.updater.updateOne('rl-jogo'), dois = c.updater.updateOne('rm-b');
  await assert.rejects(um, /cancelada/);
  assert.equal((await dois).version, '2');
  assert.equal(c.ler('jogo.exe'), 'v1');
});

test('receita: opção em duas partes sai inteira, obrigatório falta, e o que não conhecemos não roda', () => {
  const on = () => true, m = (args, over = {}) => ({ inputs: [{ id: 'dlc9', optional: true }, { id: 'game' }], prepare: { program: ['b.exe'], args, ...over } });
  assert.deepEqual(resolvePrepareCommand(m(['--prepare', '--dlc9', '{input:dlc9}', '-x']), {}, 'C:/j', on).args, ['--prepare', '-x']);
  assert.deepEqual(resolvePrepareCommand(m(['--prepare', '{input:game}'], { keeps_copy: true }), { setUp: 'v1' }, 'C:/j', on).args, ['--prepare']);
  assert.equal(resolvePrepareCommand(m(['{input:game}'], { keeps_copy: true }), {}, 'C:/j', on).reason, 'missing_input');
  assert.deepEqual(resolvePrepareCommand(m(['--p', '{config}/X']), {}, 'C:/j', on).unknown, ['config']);
});

// ---- achados da revisão de 23/12/2026 ----
const DKV = { fora: '1', entry: { tag: 'v2', version: '2' }, pkg: dkPkg };
const own = c => JSON.parse(fs.readFileSync(path.join(c.data, 'recomp-own.json'), 'utf8'));
caso('tentar de novo várias vezes nunca descarta a cópia boa dos saves', { ...DKV, saida: st => { if (st.certo) return dkFeito(st); fs.writeFileSync(path.join(st.dk, 'profile', 'save.bin'), 'estragado'); return ['', 1]; } }, async c => {
  const cop = path.join(c.data, 'recomp-saves', 'rl-jogo'), salvos = () => fs.readdirSync(cop).map(n => fs.readFileSync(path.join(cop, n, 'profile', 'save.bin'), 'utf8'));
  for (let i = 0; i < 5; i++) await assert.rejects(c.updater.updateOne('rl-jogo'), e => fs.readFileSync(path.join(/estão em (.+)\.$/.exec(e.message)[1], 'profile', 'save.bin'), 'utf8') === 'meu-save');
  assert.ok(salvos().includes('meu-save'));
  c.st.certo = true;
  await c.updater.updateOne('rl-jogo');
  assert.deepEqual(salvos().sort(), ['estragado', 'estragado', 'estragado', 'meu-save']);
  assert.deepEqual(own(c).building, {});
});

caso('compilação interrompida que apagou o registro do instalador: o jogo continua dando para recompilar', { ...DKV, entry: { tag: 'v2', version: '2' }, saida: st => { if (st.certo) return dkFeito(st); fs.rmSync(path.join(st.dk, 'dkb-install.json'), { force: true }); return ['', 1]; } }, async c => {
  await assert.rejects(c.updater.updateOne('rl-jogo'));
  await c.recomp.refresh({ force: true });
  assert.deepEqual([c.jogo().update, c.jogo().version, !!c.jogo().rebuild], [true, '1', true]);
  c.st.certo = true;
  await c.updater.updateOne('rl-jogo');
  assert.deepEqual([c.jogo().update, c.jogo().version, c.jogo().rebuild.stale], [false, '2', false]);
});

caso('jogo já jogado sem saves na pasta: nada recompila', { ...DKV, entry: { tag: 'v2', version: '2', sessions: [[1700000000, 600]] } }, async c => {
  fs.rmSync(path.join(c.dk, 'profile'), { recursive: true }); fs.rmSync(path.join(c.dk, 'dkb.ini'));
  await assert.rejects(c.updater.updateOne('rl-jogo'), /Não achei os saves/);
  assert.equal(c.st.rodou.length, 0);
});

caso('cancelar durante a cópia dos saves não deixa compilar', DKV, async c => {
  c.st.aoOlhar = () => { c.st.aoOlhar = null; c.updater.cancel(); };
  await assert.rejects(c.updater.updateOne('rl-jogo'), /cancelada/);
  assert.equal(c.st.rodou.length, 0);
});

caso('programa aberto de dentro da pasta do jogo (por fora do Orbitals) barra a compilação e a troca', DKV, async c => {
  c.st.programas = [path.join(c.dk, 'dkb.exe')];
  await assert.rejects(c.updater.updateOne('rl-jogo'), /Feche dkb\.exe/);
  c.st.programas = [path.join(c.dir, 'DKB-Recomp.exe')];
  await assert.rejects(c.updater.rebuildOne('rl-jogo'), /Feche DKB-Recomp\.exe/);
  assert.equal(c.st.rodou.length, 0);
});

caso('o compilador que sai com 0 sem mudar o jogo não conta como compilado', DKV, async c => {
  await assert.rejects(c.updater.updateOne('rl-jogo'), /continua na versão antiga/);
});

caso('enquanto compila, só esse jogo fica sem abrir', { ...DKV, saida: st => { st.durante = [st.up.isWorkingOn('rl-jogo'), st.up.isWorkingOn('rl-outro')]; return dkFeito(st); } }, async c => {
  c.st.up = c.updater;
  await c.updater.updateOne('rl-jogo');
  assert.deepEqual([c.st.durante, c.updater.isWorkingOn('rl-jogo')], [[true, false], false]);
});

caso('gravação que falha não deixa o registro na versão nova', { aberto: true, zip: { 'jogo.exe': 'v2' } }, async c => {
  await c.recomp.own.load();
  fs.mkdirSync(path.join(c.data, 'recomp-own.json'), { recursive: true }); // rename por cima de pasta falha
  await assert.rejects(c.updater.updateOne('rl-jogo'));
  assert.equal(c.ler('jogo.exe'), 'v1');
  fs.rmSync(path.join(c.data, 'recomp-own.json'), { recursive: true });
  c.st.aberto = false;
  await c.recomp.refresh({ force: true });
  assert.equal(c.lib().tag, 'v1');
});

caso('passar o pendente e gravar outro jogo ao mesmo tempo não perde nenhum', { aberto: true }, async c => {
  c.mexerLib((_e, j) => { j.installed.b = { ...j.installed.jogo, id: 'b', repo: 'a/b' }; });
  const lib = path.join(c.base, 'rl', 'library.json'), todos = () => JSON.parse(fs.readFileSync(lib, 'utf8')).installed;
  await c.recomp.own.record(lib, { key: 'jogo', tag: 'v1' }, { tag: 'v2' });
  c.st.aberto = false;
  await Promise.all([c.recomp.own.flush(lib), c.recomp.own.record(lib, { key: 'b', tag: 'v1' }, { tag: 'v3' })]);
  assert.deepEqual([todos().jogo.tag, todos().b.tag], ['v2', 'v3']);
});

caso('reler depois de gravar não pega carona numa leitura que começou antes', { aberto: true }, async c => {
  const lendo = c.recomp.refresh({ force: true });
  let fim = false;
  lendo.then(() => { fim = true; });
  const nova = c.recomp.refresh({ force: true });
  await lendo;
  await c.recomp.own.record(path.join(c.base, 'rl', 'library.json'), { key: 'jogo', tag: 'v1' }, { tag: 'v2', version: '2' });
  assert.equal(fim, true);
  await nova;
  assert.equal(c.jogo().version, '2');
});

caso('disco desligado por um instante não apaga o que falta passar para o RecompLauncher', { aberto: true, zip: { 'jogo.exe': 'v2' } }, async c => {
  await c.updater.updateOne('rl-jogo');
  fs.renameSync(c.dir, c.dir + '-fora');
  await c.recomp.refresh({ force: true });
  fs.renameSync(c.dir + '-fora', c.dir);
  await c.recomp.refresh({ force: true });
  assert.deepEqual([c.jogo().version, c.jogo().update], ['2', false]);
});

caso('arquivo original apagado ou recusado volta a ser pedido na tela', { entry: { setup_inputs: { game: __filename } }, pkg: comReceita, saida: st => (st.certo ? ['', 0] : ['wrong-input game Wrong region\n', 1]) }, async c => {
  const iso = path.join(c.base, 'x.iso');
  fs.writeFileSync(iso, 'x');
  await c.recomp.own.setInput('jogo', 'game', iso);
  fs.rmSync(iso);
  await c.recomp.refresh({ force: true });
  assert.deepEqual(c.recomp.own.inputsOf('jogo'), {}, 'sumiu: volta a valer o do RecompLauncher');
  await assert.rejects(c.updater.rebuildOne('rl-jogo'), /Wrong region/);
  assert.equal(c.jogo().rebuild.missing.length, 1);
  c.st.certo = true;
  await c.recomp.own.setInput('jogo', 'game', __filename);
  await c.updater.rebuildOne('rl-jogo');
  assert.deepEqual(c.jogo().rebuild.missing, []);
});

test('receita: --dest={install}/game também vai para a pasta do jogo; sem destino, não roda', () => {
  const m = args => ({ prepare: { program: ['b.exe'], args } }), o = { outside: { kind: 'dkb', dest: 'D:/DK' } };
  assert.deepEqual(resolvePrepareCommand(m(['--dest={install}/game']), o, 'C:/j', () => true).args, ['--dest=D:/DK']);
  assert.equal(resolvePrepareCommand(m(['--prepare']), o, 'C:/j', () => true).reason, 'no_dest');
});

caso('o RecompLauncher alcançou a mesma versão e saiu outra: a atualização seguinte não perde o registro', { aberto: true }, async c => {
  const lib = path.join(c.base, 'rl', 'library.json');
  await c.recomp.own.record(lib, { key: 'jogo', tag: 'v1' }, { tag: 'v2', version: '2' });
  c.mexerLib(e => { e.tag = 'v2'; e.version = '2'; });
  await c.recomp.refresh({ force: true });
  await c.recomp.own.record(lib, c.jogo(), { tag: 'v3', version: '3', files: ['novo.dll'] });
  await c.recomp.refresh({ force: true });
  assert.equal(c.jogo().version, '3');
  assert.deepEqual(await c.recomp.own.files('jogo'), ['novo.dll']);
});

const comOpcao = { 'recomplauncher.json': JSON.stringify({ inputs: [{ id: 'dlss', label: 'DLSS' }], prepare: { program: ['build.bat'], args: ['--prepare'], options: [{ id: 'dlss', args: ['--dlss={input:dlss}'] }] } }), 'build.bat': 'x' };
caso('arquivo pedido só por uma opção da receita chega ao compilador', { entry: { setup_inputs: { dlss: __filename }, prepare_opts: { dlss: true } }, pkg: comOpcao, saida: () => ['', 0] }, async c => {
  await c.updater.rebuildOne('rl-jogo');
  assert.ok(JSON.stringify(c.st.rodou).includes('--dlss='), JSON.stringify(c.st.rodou));
});

test('receita: opção sem escolha salva segue o esquema público (ligada, menos com licença ou de outro sistema)', () => {
  const args = (o, e = {}) => resolvePrepareCommand({ prepare: { program: ['b.exe'], args: ['-p'], options: [{ id: 'x', args: ['--x'], ...o }] } }, e, 'C:/j', () => true).args.includes('--x');
  assert.deepEqual([args({}), args({ default: false }), args({ license: { name: 'n', url: 'https://a' }, default: true }), args({ os: ['linux'] }), args({ os: ['windows'] }), args({ gpu: 'amd' })], [true, false, false, false, true, false]);
  assert.equal(args({}, { prepareOpts: { x: false } }), false);
  assert.equal(args({ args: ['--x', '{input:dlss}'] }), false, 'sem o arquivo, a opção inteira fica de fora');
});

caso('Atualizar todas: o jogo que já terminou volta a abrir enquanto o próximo roda', { zip: { 'jogo.exe': 'v2' } }, async c => {
  c.manual.entries = () => [{ id: 'rm-b', title: 'B', update: true }];
  let preso = null;
  c.manual.apply = async () => { preso = c.updater.isWorkingOn('rl-jogo'); return { title: 'B', version: '2' }; };
  await c.updater.updateAll();
  assert.equal(preso, false);
});

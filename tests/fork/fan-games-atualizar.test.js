'use strict';
// Fan Games (docs/FAN-GAMES-PLAN.md): sugestão com confirmação, conferência e atualização pelo programa do próprio jogo.
// O roteiro das linhas @ foi gravado do Updater.exe de verdade contra um servidor local.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFanGames, parseLine, parseStatus, isKnown, reason } = require('../../main/fork/fan-games');

const KEY = 'a'.repeat(64);
function mundo(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-fan-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pasta = (nome, arquivos) => { const p = path.join(dir, nome); fs.mkdirSync(p, { recursive: true }); for (const [f, c] of Object.entries(arquivos)) fs.writeFileSync(path.join(p, f), c); return p; };
  const guiado = { 'Updater.exe': 'MZ', 'updater.json': JSON.stringify({ game: 'x', url: 'https://exemplo.test/', publicKey: KEY }) };
  const games = [
    { id: 'local-a', title: 'BEYOND JUMP ULTIMATE STARS', dir: pasta('bjus', guiado), platform: 'local', updaterPath: '' },
    { id: 'local-b', title: 'YGO Omega', dir: pasta('ygo', { 'OmegaUpdater.exe': 'MZ' }), platform: 'local', updaterPath: '' },
    { id: 'local-c', title: 'Jump Force', dir: pasta('jf', { 'Updater.exe': 'MZ' }), platform: 'local', updaterPath: '' },
    { id: 'local-d', title: 'Nome Qualquer', dir: pasta('outro', guiado), platform: 'local', updaterPath: '' }
  ];
  const g = id => games.find(x => x.id === id);
  const calls = [], done = [], news = [], prog = [];
  const estado = { jogando: false, latest: '1.1', agora: 1e12, roteiro: null };
  const localLib = {
    getShelfEntries: () => games.map(x => ({ ...x })),
    setGameUpdater: async (id, p) => { g(id).updaterPath = p; return { ok: true }; },
    setGamePlatform: async (id, p) => { if (!g(id)) return { ok: false }; g(id).platform = p; return { ok: true, id, platform: p }; },
    markUpdaterRun: async (id, ts) => { g(id).lastUpdatedAt = ts; }
  };
  const status = (exe, v, latest) => { const d = path.join(path.dirname(exe), 'updater'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'status.txt'), `installed=${v}\nlatest=${latest}\navailable=${v === latest ? 0 : 1}\n`); };
  const run = (exe, args, onLine) => {
    const c = { exe, args, killed: false };
    calls.push(c);
    let solta;
    const parado = new Promise(r => { solta = r; });
    const doneP = (async () => {
      if (args.includes('--check')) { status(exe, '1.0', estado.latest); return estado.latest === '1.0' ? 0 : 2; }
      if (estado.roteiro) return estado.roteiro(onLine, c, parado);
      for (const l of ['Checking for updates...', '@phase check', '@check 3 3 15000008 15000008', '@phase download 3 15000008', '@dl 7733248 15000008 2144464', '@phase apply', '@done 1.1']) onLine(l);
      status(exe, '1.1', '1.1');
      return 0;
    })();
    return { done: doneP, kill: () => { c.killed = true; solta(); } };
  };
  const fan = createFanGames({ dataDir: dir, localLib, run, isGameRunning: () => estado.jogando, onProgress: s => prog.push(s), onDone: r => done.push(r), onUpdates: l => news.push(l), now: () => estado.agora, holdMs: 20, ...extra });
  return { dir, games, g, calls, done, news, prog, estado, fan, localLib };
}

test('linhas do atualizador viram andamento, e o texto comum é ignorado', () => {
  assert.deepEqual(parseLine('@dl 7500000 15000000 2144464'), { phase: 'downloading', pct: 50, bytesDone: 7500000, bytesTotal: 15000000, bytesPerSec: 2144464 });
  assert.equal(parseLine('@phase apply').phase, 'applying');
  assert.deepEqual(parseLine('@done 1.1'), { version: '1.1' });
  assert.deepEqual(parseLine('@error the game is running'), { error: 'the game is running' });
  assert.equal(parseLine('Checking for updates...'), null);
  assert.deepEqual(parseStatus('installed=1.0.16\r\nlatest=1.0.17\r\navailable=1\r\n'), { installed: '1.0.16', latest: '1.0.17', available: true });
  assert.equal(parseStatus(''), null);
  assert.match(reason('the game is running, close it first'), /aberto/);
});

test('reconhece os fan games pelo nome, e jogo comercial parecido não entra', () => {
  for (const t of ['BEYOND JUMP ULTIMATE STARS', 'YGO Omega', 'One Piexel Offline', 'Digimon Mega Rumble Arena']) assert.ok(isKnown({ title: t }), t);
  for (const t of ['Jump Force', 'Digimon Story Time Stranger', 'ONE PIECE ODYSSEY', '']) assert.ok(!isKnown({ title: t }), t);
});

test('sugere e só move o que a pessoa confirmou; o recusado não volta sozinho', async t => {
  const m = mundo(t);
  assert.deepEqual((await m.fan.suggestions()).map(x => x.id), ['local-a', 'local-b']);
  assert.deepEqual((await m.fan.suggestions({ deep: true })).map(x => x.id), ['local-a', 'local-b', 'local-d'], 'com a pasta aberta, acha pelo atualizador guiado; o Updater.exe sozinho não basta');
  assert.ok(m.games.every(x => x.platform === 'local'), 'perguntar não move');
  await m.fan.accept(['local-a', 'inventado']);
  await m.fan.dismiss(['local-b']);
  assert.equal(m.g('local-a').platform, 'fangames');
  assert.match(m.g('local-a').updaterPath, /Updater\.exe$/);
  assert.equal(m.g('local-b').platform, 'local');
  assert.deepEqual(await m.fan.suggestions(), []);
  assert.deepEqual((await m.fan.suggestions({ all: true })).map(x => x.id), ['local-b'], 'nas Configurações ele continua');
});

test('o atualizador tirado à mão não volta na conferência', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  m.g('local-a').updaterPath = '';
  await m.fan.check();
  assert.equal(m.g('local-a').updaterPath, '');
});

test('confere só o guiado, avisa uma vez por versão e respeita as 12 horas e o jogo aberto', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a', 'local-b']);
  m.estado.jogando = true;
  assert.equal(await m.fan.check(), false);
  assert.equal(m.calls.length, 0);
  m.estado.jogando = false;
  await m.fan.check();
  assert.deepEqual(m.calls.map(c => [path.basename(c.exe), c.args.join(' ')]), [['Updater.exe', '--check --no-pause']], 'o atualizador do YGO Omega nunca roda sozinho');
  assert.deepEqual(m.fan.pending(), [{ id: 'local-a', title: 'BEYOND JUMP ULTIMATE STARS', version: '1.0', latest: '1.1' }]);
  assert.equal(m.fan.info('local-a', 'C:\\outro\\Updater.exe'), null, 'trocou o arquivo de atualização: a versão guardada não vale');
  assert.deepEqual(m.fan.info('local-a', m.g('local-a').updaterPath), { version: '1.0', latest: '1.1', update: true });
  assert.equal(m.fan.info('local-b', m.g('local-b').updaterPath), null);
  await m.fan.check();
  assert.equal(m.calls.length, 1, 'antes das 12 horas não pergunta de novo');
  m.estado.agora += 13 * 3600e3;
  await m.fan.check();
  assert.equal(m.calls.length, 2);
  assert.equal(m.news.length, 1, 'a mesma versão não vira outro aviso');
});

test('atualiza com andamento, marca a data e tira da lista', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  await m.fan.check();
  const r = await m.fan.update('local-a');
  await new Promise(x => setImmediate(x));
  assert.equal(r.version, '1.1');
  assert.deepEqual(m.calls.at(-1).args, ['--yes', '--machine', '--no-pause']);
  assert.ok(m.prog.some(s => s.phase === 'downloading' && s.pct === 51 && s.current.id === 'local-a'));
  assert.ok(m.prog.some(s => s.phase === 'applying'));
  assert.equal(m.g('local-a').lastUpdatedAt, m.estado.agora);
  assert.deepEqual(m.fan.pending(), []);
  assert.equal(m.done.length, 1);
  assert.equal(m.fan.getStatus().running, false);
});

test('com jogo aberto a atualização espera; o jogo em atualização não abre', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  m.estado.jogando = true;
  const p = m.fan.update('local-a');
  assert.equal(m.fan.getStatus().held, true);
  assert.equal(m.calls.length, 0);
  let durante = false;
  m.estado.roteiro = async on => { durante = m.fan.isWorkingOn('local-a'); on('@done 1.1'); return 0; };
  m.estado.jogando = false;
  await p;
  assert.equal(durante, true);
});

test('cancelar vale no download e não vale na troca dos arquivos', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  m.estado.roteiro = async (on, c, parado) => { on('@dl 1 10 1'); await parado; return -1; };
  const p = m.fan.update('local-a');
  while (m.fan.getStatus().phase !== 'downloading') await new Promise(x => setTimeout(x, 5));
  m.fan.cancel('local-a');
  await assert.rejects(p, /cancelada/);
  assert.equal(m.done.length, 0, 'cancelar não vira aviso');
  assert.equal(m.fan.getStatus().canceled, 'local-a', 'a tela precisa saber que foi cancelado, e não que está em dia');

  let segue;
  m.estado.roteiro = async on => { on('@phase apply'); await new Promise(r => { segue = r; }); on('@done 1.1'); return 0; };
  const q = m.fan.update('local-a');
  while (m.fan.getStatus().phase !== 'applying') await new Promise(x => setTimeout(x, 5));
  m.fan.cancel();
  assert.equal(m.calls.at(-1).killed, false);
  segue();
  assert.equal((await q).ok, true);
});

test('conferência que falha não trava a fila, e o clique aparece na hora', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  m.games.push({ id: 'local-e', title: 'Da pasta', dir: m.g('local-d').dir, platform: 'fangames', updaterPath: '' });
  let solta;
  m.localLib.setGameUpdater = () => new Promise((ok, no) => { solta = () => no(new Error('disco cheio')); });
  const c = m.fan.check({ force: true });
  c.catch(() => {});
  while (!solta) await new Promise(x => setTimeout(x, 5));
  const p = m.fan.update('local-a');
  assert.equal(m.fan.getStatus().current.id, 'local-a');
  solta();
  assert.equal((await p).ok, true);
  assert.equal(m.fan.isWorkingOn('local-a'), false);
});

test('fechar o app para a conferência em andamento', async t => {
  let morto = false, solta;
  const m = mundo(t, { run: () => ({ done: new Promise((ok, no) => { solta = no; }), kill: () => { morto = true; solta(new Error('parado')); } }) });
  await m.fan.accept(['local-a']);
  const c = m.fan.check();
  while (!solta) await new Promise(x => setTimeout(x, 5));
  m.fan.cancel();
  await c;
  assert.equal(morto, true);
});

test('falha do atualizador vira frase nossa e fica na lista para tentar de novo', async t => {
  const m = mundo(t);
  await m.fan.accept(['local-a']);
  await m.fan.check();
  m.estado.roteiro = async on => { on('@error the download failed'); return 1; };
  await assert.rejects(m.fan.update('local-a'), /internet/);
  await new Promise(x => setImmediate(x));
  assert.equal(m.fan.pending().length, 1);
  assert.equal(m.fan.getStatus().finished[0].ok, false);
  await assert.rejects(m.fan.update('local-b'), /não tem um atualizador/, 'o programa que não é guiado nunca roda por aqui');
});

test('fan-games-worker.js: roda o programa fora do processo principal e devolve linhas e código', async t => {
  const { Worker } = require('node:worker_threads');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-fanw-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const roda = args => new Promise((ok, no) => {
    const msgs = [], w = new Worker(path.join(__dirname, '../../main/fork/fan-games-worker.js'), { workerData: { exe: process.execPath, args, cwd: dir, out: path.join(dir, 's.txt') } });
    w.on('message', m => { msgs.push(m); if (m.pid && args[1].includes('setInterval')) w.postMessage('kill'); });
    w.on('error', no); w.on('exit', () => ok(msgs));
  });
  const a = await roda(['-e', "console.log('@phase check');console.log('@done é 1.1');process.exitCode=2"]);
  assert.deepEqual(a.filter(m => m.line).map(m => m.line), ['@phase check', '@done é 1.1']);
  assert.equal(a.at(-1).code, 2);
  assert.ok(!fs.existsSync(path.join(dir, 's.txt')), 'o arquivo de saída some no fim');
  const b = await roda(['-e', 'setInterval(()=>{},1000)']);
  assert.ok('code' in b.at(-1), 'parar funciona');
});

test('as sobras do atualizador: apaga as de outro dia, nunca a de um que pode estar rodando', async () => {
  const { limparSobras } = require('../../main/fork/fan-games');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-fan-t-')), velho = path.join(dir, 'velho.txt'), novo = path.join(dir, 'novo.txt');
  fs.writeFileSync(velho, ''); fs.writeFileSync(novo, '');
  const ontem = new Date(Date.now() - 2 * 86400000); fs.utimesSync(velho, ontem, ontem);
  await limparSobras(dir);
  assert.deepEqual(fs.readdirSync(dir), ['novo.txt']);
  await limparSobras(path.join(dir, 'nao-existe'));
});

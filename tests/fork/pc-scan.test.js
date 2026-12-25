'use strict';
// Um disco adormecido não pode parar o Orbitals: a procura nas lojas roda fora do processo principal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPcScan } = require('../../main/fork/pc-scan');

const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-pcscan-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const SEM_LOJAS = { gog: false, ubisoft: false, ea: false, xbox: false, quiver: false }; // não lê o PC de quem roda o teste
/** Thread de mentira: dorme de verdade (leitura síncrona num disco lento) e responde. */
function lenta(dir, corpo) {
  const f = path.join(dir, 'lenta.js');
  fs.writeFileSync(f, `const { parentPort, workerData } = require('worker_threads'); const dorme = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); ${corpo}`);
  return f;
}

test('disco adormecido: o processo principal segue vivo enquanto a procura espera', async t => {
  const dir = pasta(t);
  const s = createPcScan({ dataDir: dir, file: lenta(dir, `dorme(700); parentPort.postMessage({ out: { stores: [{ id: 'ea-x' }] } });`) });
  let maior = 0, antes = Date.now();
  const vigia = setInterval(() => { maior = Math.max(maior, Date.now() - antes); antes = Date.now(); }, 10);
  const r = await s.scan({});
  clearInterval(vigia);
  assert.deepEqual(r, { epic: [], stores: [{ id: 'ea-x' }], quiver: [], custom: [] });
  assert.ok(maior < 400, `parou ${maior} ms`);
});

// sem `file`, roda o main/fork/pc-scan-worker.js de verdade
test('a procura de verdade acha os jogos da Epic e os adicionados à mão, e respeita o que está desligado', async t => {
  const dir = pasta(t), man = path.join(dir, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'), exe = path.join(dir, 'Jogo.exe');
  fs.mkdirSync(man, { recursive: true }); fs.writeFileSync(exe, 'x');
  fs.writeFileSync(path.join(man, 'a.item'), JSON.stringify({ AppName: 'Sugar', DisplayName: 'Rocket', InstallLocation: dir, LaunchExecutable: 'Jogo.exe', AppCategories: ['games'] }));
  const velho = process.env.ProgramData; process.env.ProgramData = dir;
  t.after(() => { if (velho === undefined) delete process.env.ProgramData; else process.env.ProgramData = velho; });
  const s = createPcScan({ dataDir: dir }), custom = [{ id: 'm', title: 'Meu', exe }, { id: 'z', title: 'Sumiu', exe: exe + '.nada' }];
  const r = await s.scan({ ...SEM_LOJAS, custom });
  assert.deepEqual([r.epic.map(g => g.title), r.custom.map(g => g.id), r.stores, r.quiver], [['Rocket'], ['custom-m'], [], []]);
  assert.deepEqual((await s.scan({ ...SEM_LOJAS, epic: false })).epic, []);
});

test('pedidos iguais dividem a procura, mas cada um recebe a sua lista', async t => {
  const dir = pasta(t), conta = path.join(dir, 'conta');
  const s = createPcScan({ dataDir: dir, file: lenta(dir, `require('fs').appendFileSync(${JSON.stringify(conta)}, 'x'); dorme(100); parentPort.postMessage({ out: { epic: [{ id: 'e', title: 'A' }] } });`) });
  const [a, b] = await Promise.all([s.scan({}), s.scan({})]);
  a.epic[0].title = 'Outro';
  assert.equal(b.epic[0].title, 'A'); assert.equal(fs.readFileSync(conta, 'utf8'), 'xx', 'uma para as lojas e uma para o resto');
});

test('disco que não responde: vale a última lista boa, sem erro e com o motivo no registro', async t => {
  const dir = pasta(t), trava = path.join(dir, 'trava'), log = [];
  const s = createPcScan({ dataDir: dir, limitMs: 900, log: (...a) => log.push(a.join(' ')), file: lenta(dir, `if (require('fs').existsSync(${JSON.stringify(trava)})) dorme(2500); else parentPort.postMessage({ out: { stores: [{ id: 'gog-1' }] } });`) });
  assert.equal((await s.scan({})).stores.length, 1);
  fs.writeFileSync(trava, '');
  assert.equal((await s.scan({})).stores.length, 1, 'a estante não esvazia');
  assert.deepEqual((await s.scan({ gog: false })).stores, [], 'sem lista anterior: vazia');
  assert.match(log.join('\n'), /não respondeu a tempo/);
});

// 24/12/2026: mover ou desinstalar um jogo ficava esperando as lojas (3 a 14 s) para a Biblioteca mudar
test('lojas lentas não seguram a Biblioteca: vale a última lista na hora, e a tela só é avisada se algo mudou', async t => {
  const dir = pasta(t), lista = path.join(dir, 'lista.json'); let avisos = 0;
  const s = createPcScan({ dataDir: dir, changed: () => avisos++, file: lenta(dir, `if (workerData.jobs[0][0] === 'stores') { dorme(1500); parentPort.postMessage({ out: { stores: JSON.parse(require('fs').readFileSync(${JSON.stringify(lista)}, 'utf8')) } }); } else parentPort.postMessage({ out: { custom: workerData.jobs[0][2] } });`) });
  const espera = ms => new Promise(r => setTimeout(r, ms));
  fs.writeFileSync(lista, '[{"id":"gog-1"}]');
  assert.deepEqual((await s.scan({ custom: [1] })).stores, [{ id: 'gog-1' }], 'a primeira espera a resposta');
  let t0 = Date.now(), r = await s.scan({ custom: [2] });
  assert.ok(Date.now() - t0 < 1200, `esperou ${Date.now() - t0} ms`);
  assert.deepEqual([r.stores, r.custom], [[{ id: 'gog-1' }], [2]], 'o jogo adicionado à mão é sempre o de agora');
  await espera(2200); assert.equal(avisos, 0, 'nada mudou: não refaz a tela');
  fs.writeFileSync(lista, '[]');
  assert.equal((await s.scan({ custom: [2] })).stores.length, 1);
  await espera(2200); assert.equal(avisos, 1, 'o jogo saiu da loja: avisa uma vez');
  assert.deepEqual((await s.scan({ custom: [2] })).stores, []);
  t0 = Date.now(); await s.scan({ gog: false }); assert.ok(Date.now() - t0 >= 1400, 'configuração nova espera a resposta certa');
});

test('Configurações: conta por loja, null na que não deu para ler', async t => {
  const dir = pasta(t);
  const s = createPcScan({ dataDir: dir, file: lenta(dir, `parentPort.postMessage({ out: { epic: [1, 2], gog: null, xbox: [], quiver: ['C:\\\\Q'], found: 'C:\\\\Q' } });`) });
  assert.deepEqual(await s.status({}), { quiver: 'C:\\Q', epic: 2, gog: null, ubisoft: null, ea: null, xbox: 0 });
  assert.equal(await s.findQuiver(), 'C:\\Q');
});

test('o main.js não procura jogos de loja por conta própria', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main.js'), 'utf8');
  assert.deepEqual(src.match(/pcgames\.(storeGames|epicGames|quiverGames|customGames|gogGames|ubisoftGames|eaGames|xboxGames|quiverRoots|quiverFind)\(/g) || [], []);
});

'use strict';
// [FORK] A estante de Jogos Locais não toca o disco de jogo nenhum (25/12/2026): um statSync por jogo, com 196 jogos num
// HD ocupado, deixou a janela "Não está respondendo" por 94 s. O ícone vem do índice em memória do exe-icon.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createExeIconManager } = require('../../main/fork/exe-icon');

const main = fs.readFileSync(path.join(__dirname, '..', '..', 'main.js'), 'utf8');
const trecho = main.slice(main.indexOf('async function buildLibrary()'), main.indexOf('const recompGame = g =>'));

test('estante local: buildLibrary pega o ícone do índice em memória, nunca do disco do jogo', () => {
  assert.ok(trecho.length > 1000, 'o trecho da estante foi achado');
  assert.match(trecho, /fork\.localShelfIcon\(g\)/);
  assert.doesNotMatch(trecho, /icons\.cachedSync|cachePathFor/, 'icons.cachedSync faz statSync no .exe de cada jogo');
  assert.doesNotMatch(trecho.slice(trecho.indexOf('for (const g of localRaw)')), /\b(stat|exists|readdir|access)Sync\(/);
});

test('estante local: 196 jogos num disco que não responde não custam nenhuma leitura síncrona', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-estante-'));
  const nomes = ['statSync', 'lstatSync', 'existsSync', 'readdirSync', 'accessSync', 'readFileSync'], reais = {};
  try {
    fs.mkdirSync(path.join(dir, 'local-icons'));
    const items = {};
    for (let i = 0; i < 196; i++) items['local-' + i] = { f: `${String(i).padStart(20, '0')}.png`, accent: '#102030', at: 1 };
    fs.writeFileSync(path.join(dir, 'local-icons', 'index.json'), JSON.stringify({ items }));
    const m = createExeIconManager({ dataDir: dir });
    let leituras = 0;
    for (const n of nomes) { reais[n] = fs[n]; fs[n] = (...a) => { leituras++; return reais[n](...a); }; }
    let achados = 0;
    for (let i = 0; i < 196; i++) if (m.shelfIcon({ id: 'local-' + i, exe: 'F:\\Jogos\\' + i + '.exe' })) achados++;
    for (const n of nomes) fs[n] = reais[n];
    assert.equal(leituras, 0);
    assert.equal(achados, 196, 'todos continuam com ícone');
  } finally {
    for (const n of Object.keys(reais)) fs[n] = reais[n];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('estante local: jogo novo ganha ícone por trás, com o app parado, e a estante é avisada uma vez só', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-estante-'));
  try {
    const exe = path.join(dir, 'novo.exe');
    fs.writeFileSync(exe, 'MZ');
    let livre, avisos = [], extraiu = 0;
    const parado = new Promise(r => { livre = r; });
    const m = createExeIconManager({ dataDir: dir, shelfDelayMs: 0, waitIdle: () => parado, onExtracted: n => avisos.push(n),
      getFileIcon: async () => { extraiu++; return { isEmpty: () => false, toPNG: () => Buffer.from('png'), toBitmap: () => Buffer.alloc(64, 200) }; } });
    const jogos = [{ id: 'novo', exe }, { id: 'sumiu', exe: path.join(dir, 'nao-existe.exe') }, { id: 'sem-exe', exe: '' }];
    const monta = () => jogos.map(g => m.shelfIcon(g));
    assert.deepEqual(monta(), [null, null, null]);
    monta();
    await new Promise(r => setTimeout(r, 40));
    assert.equal(extraiu, 0, 'espera o app parar');
    livre();
    for (let i = 0; i < 100 && !avisos.length; i++) await new Promise(r => setTimeout(r, 10));
    assert.ok(monta()[0].endsWith('.png'));
    await new Promise(r => setTimeout(r, 40));
    assert.deepEqual([avisos, extraiu], [[1], 1], 'quem não tem programa não é tentado de novo na mesma sessão');
    await m.flush();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('estante: os emuladores também não são lidos de forma síncrona', () => {
  assert.doesNotMatch(trecho, /paths\.isFile\(/);
  const icons = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'icons.js'), 'utf8');
  assert.doesNotMatch(icons, /statSync/);
  const pedido = main.slice(main.indexOf("handle('emusetup:status'"), main.indexOf("handle('racore:get'"));
  assert.match(pedido, /fork\.emuStatus\(/);
  assert.doesNotMatch(pedido, /emusetup\.|racores\.|retroCore\(|Sync\(/);
});

test('estante: com o disco do emulador lento, fica o último ícone achado e não pede montagem à toa', async () => {
  const vm = require('node:vm');
  const corpo = main.slice(main.indexOf('let iconLateT = null;'), main.indexOf('// (beta.7) store games: real store titles'));
  const avisos = [];
  const roda = (known, achado) => vm.runInNewContext(corpo + ';iconQuick("x")', { Promise, clearTimeout, emuPath: p => p, alive: () => true, win: { webContents: { send: (...a) => avisos.push(a) } },
    setTimeout: (f, ms) => setTimeout(f, ms / 50), icons: { lastIcon: () => known, iconFor: () => new Promise(r => setTimeout(() => r(achado), 90)) } });
  assert.equal(await roda('a.png', 'a.png'), 'a.png');
  await new Promise(r => setTimeout(r, 150));
  assert.equal(avisos.length, 0);
  assert.equal(await roda(null, 'a.png'), null);
  await new Promise(r => setTimeout(r, 150));
  assert.equal(avisos.length, 1, 'na primeira vez a estante é avisada quando ele chega');
});

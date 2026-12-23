'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { createSteamLive, compilar, lerLinha, createRitmo } = require('../../main/fork/steam-live');
const { createSteamDownloadsManager } = require('../../main/fork/steam-downloads');

const linha = apps => JSON.stringify({ apps });
const pausa = ms => new Promise(r => setTimeout(r, ms));

test('lerLinha: fases, parado e números impossíveis', () => {
  const { apps } = lerLinha(linha({ 10: [0x61, 50, 200], 11: [0, 0, 0], 12: [1 | 4, 0, 0], 13: [0x21, 300, 200], x: [1, 1, 1] }));
  assert.deepEqual(apps.get('10'), { rodando: true, fase: 'downloading', feito: 50, total: 200 });
  assert.deepEqual(apps.get('11'), { rodando: false });
  assert.equal(apps.get('12').fase, 'verifying');
  assert.equal(apps.get('13').total, 0); // feito maior que o total: a Steam mudou de formato
  assert.equal(apps.has('x'), false);
  assert.equal(lerLinha('lixo'), null);
  assert.deepEqual(lerLinha('{"erro":"steam-fechada"}'), { erro: 'steam-fechada' });
});

test('ritmo: média da janela, tempo restante e recomeço', () => {
  const r = createRitmo();
  assert.deepEqual(r.medir('10', 0, 1000, 0), { bytesPerSec: 0, etaSec: 0 });
  assert.deepEqual(r.medir('10', 200, 1000, 2000), { bytesPerSec: 100, etaSec: 8 });
  assert.equal(r.medir('10', 200, 1000, 13000).bytesPerSec, 0); // parou de entrar dado
  assert.equal(r.medir('10', 0, 1000, 14000).bytesPerSec, 0);   // recomeçou do zero
});

test('ritmo: a rede que quase para por segundos não multiplica o tempo restante', () => {
  const r = createRitmo();
  let feito = 0, x;
  for (let s = 0; s <= 50; s++) x = r.medir('10', feito += 20e6, 20e9, s * 1000);
  const antes = x.etaSec;
  for (let s = 51; s <= 62; s++) x = r.medir('10', feito += 1e5, 20e9, s * 1000);
  assert.ok(x.bytesPerSec < 1e6, 'a velocidade mostra a queda');
  assert.ok(x.etaSec < antes * 1.5, `o tempo foi de ${antes} s para ${x.etaSec} s`);
});

function falso() {
  const p = new EventEmitter();
  p.escrito = []; p.stdout = new EventEmitter(); p.stdout.setEncoding = () => {};
  p.stdin = Object.assign(new EventEmitter(), { writable: true, write: x => p.escrito.push(x.trim()), end: () => { p.fim = true; setImmediate(() => p.emit('exit', 0)); } });
  p.kill = () => {};
  p.diz = l => p.stdout.emit('data', l + '\n');
  return p;
}

test('auxiliar: abre só com jogo, troca a lista e fecha sem jogo', async () => {
  const abertos = [];
  const l = createSteamLive({ plataforma: 'win32', preparar: async () => 'x', abrir: () => { const p = falso(); abertos.push(p); return p; }, sobraMs: 10 });
  l.setApps([]); await pausa(5);
  assert.equal(abertos.length, 0);
  l.setApps(['10', 'a;b']); await pausa(5);
  assert.deepEqual(abertos[0].escrito, ['apps 10']);
  abertos[0].diz(linha({ 10: [0x21, 1, 2] }));
  l.setApps(['10', '11']);
  assert.deepEqual(abertos[0].escrito, ['apps 10', 'apps 10 11']);
  l.setApps([]); await pausa(40);
  assert.equal(abertos[0].fim, true);
  l.dispose();
});

test('auxiliar: Steam que mudou desliga de vez, e Linux nem tenta', async () => {
  let n = 0, p;
  const l = createSteamLive({ plataforma: 'win32', preparar: async () => 'x', abrir: () => { n++; return (p = falso()); } });
  l.setApps(['10']); await pausa(5);
  p.emit('exit', 6);
  l.setApps(['11']); await pausa(5);
  assert.equal(n, 1);
  l.dispose();
  const lin = createSteamLive({ plataforma: 'linux', preparar: async () => { n++; return 'x'; } });
  lin.setApps(['10']); await pausa(5);
  assert.equal(n, 1);
});

test('auxiliar de verdade compila e fecha junto com o Orbitals', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals live com espaço '));
  try {
    const exe = await compilar(dir);
    assert.equal(await compilar(dir), exe);
    assert.deepEqual(fs.readdirSync(dir), [path.basename(exe)]);
    const p = require('child_process').spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let saida = ''; p.stdout.on('data', d => { saida += d; }); p.stdin.on('error', () => {});
    const fim = new Promise(r => p.on('exit', r));
    p.stdin.end(); // sem Steam sai com 2; com Steam, sai com 0 porque o Orbitals "fechou"
    const c = await Promise.race([fim, pausa(8000).then(() => 'preso')]);
    assert.ok([0, 2].includes(c), `saiu com ${c}: ${saida}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('downloads: o ao vivo passa por cima do arquivo parado em 0%, mantém o PC acordado e guarda o terminado', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-steam-vivo-'));
  const apps = path.join(dir, 'Steam', 'steamapps');
  fs.mkdirSync(apps, { recursive: true }); fs.mkdirSync(path.join(dir, 'Steam', 'logs'));
  const grava = f => fs.writeFileSync(path.join(apps, 'appmanifest_570.acf'), `"AppState" { "appid" "570" "name" "Dota 2" "StateFlags" "${f}" "BytesDownloaded" "0" "BytesToDownload" "900" "SizeOnDisk" "1000" }`);
  let manda, ultima = null, pedidos = [], acordado = false, estado = null;
  const amostra = (rodando, extra = {}) => { ultima = { apps: new Map([['570', rodando ? { rodando: true, fase: 'downloading', feito: 470, total: 1000, bytesPerSec: 10, etaSec: 53 } : { rodando: false }]]), ...extra }; manda(ultima); };
  const mgr = createSteamDownloadsManager({
    dataDir: path.join(dir, 'data'), getSteamPath: () => path.join(dir, 'Steam'), onChanged: s => { estado = s; }, setAwake: v => { acordado = v; },
    createLive: ({ onSample }) => { manda = onSample; return { setApps: x => { pedidos = x; }, last: () => ultima, dispose() {} }; }
  });
  const espera = async f => { for (let i = 0; i < 100 && !f(); i++) await pausa(10); return f(); };
  try {
    grava(1026); fs.writeFileSync(path.join(dir, 'Steam', 'logs', 'content_log.txt'), '[2026-12-16 11:21:31] AppID 570 App update changed : Running Update,Downloading,\n');
    const s = await mgr.refresh();
    assert.equal(s.active[0].progressPct, 0);
    assert.ok(s.active[0].freeBytes > 0 && s.active[0].drive);
    assert.deepEqual(pedidos, ['570']);
    assert.equal(acordado, true);
    amostra(true);
    assert.equal(estado.active[0].progressPct, 47);
    assert.equal(estado.active[0].etaSec, 53);
    assert.equal(estado.badgesByGameId['steam-570'].progressPct, 47);
    assert.equal((await mgr.refresh()).active[0].progressPct, 47, 'a leitura dos arquivos não pode voltar para 0%');
    await mgr.setConfig({ keepAwake: false });
    assert.equal(acordado, false);
    await mgr.setConfig({ keepAwake: true });
    amostra(false); // pausado na Steam
    assert.ok(await espera(() => estado.queued.length === 1 && !estado.active.length));
    assert.equal(acordado, false);
    ultima = null; grava(4);
    const f = await mgr.refresh({ notify: true });
    assert.deepEqual(f.finished.map(x => x.title), ['Dota 2']);
    assert.deepEqual(pedidos, []);
  } finally { mgr.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('auxiliar: duas quedas desligam na sessão, e Steam fechada espaça as tentativas', async t => {
  const conta = async codigo => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let n = 0;
    const l = createSteamLive({ plataforma: 'win32', preparar: async () => 'x', abrir: () => { n++; const p = falso(); queueMicrotask(() => p.emit('exit', codigo)); return p; } });
    l.setApps(['10']);
    for (let s = 0; s < 3600; s += 5) { for (let i = 0; i < 6; i++) await Promise.resolve(); t.mock.timers.tick(5000); }
    l.dispose(); t.mock.timers.reset();
    return n;
  };
  assert.equal(await conta(3221225477), 2); // acesso inválido: a Steam mudou por dentro
  const n = await conta(2);
  assert.ok(n > 5 && n < 25, `Steam fechada por 1 h abriu ${n} vezes`);
});

function pastaSteam(flags, extra = '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-steam-largado-')), apps = path.join(dir, 'Steam', 'steamapps');
  fs.mkdirSync(apps, { recursive: true });
  const grava = f => fs.writeFileSync(path.join(apps, 'appmanifest_570.acf'), `"AppState" { "appid" "570" "name" "Dota 2" "StateFlags" "${f}" "BytesDownloaded" "300" "BytesToDownload" "900" ${extra} }`);
  grava(flags);
  return { dir, grava };
}

test('PC acordado: download largado pela metade não prende o PC, com ou sem registro da Steam', async () => {
  for (const flags of [6, 1026, 131072 + 4]) for (const log of [null, '[2026-12-16 11:21:31] Loaded 1 apps\n']) {
    const { dir } = pastaSteam(flags);
    if (log) { fs.mkdirSync(path.join(dir, 'Steam', 'logs')); fs.writeFileSync(path.join(dir, 'Steam', 'logs', 'content_log.txt'), log); }
    let acordado = null;
    const mgr = createSteamDownloadsManager({ dataDir: path.join(dir, 'data'), getSteamPath: () => path.join(dir, 'Steam'), setAwake: v => { acordado = v; } });
    try { await mgr.refresh(); assert.equal(acordado, false, `flags ${flags}`); } finally { mgr.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('ao vivo: só manda o que mudou, sem a lista de não instalados; e leituras juntas concluem uma vez', async () => {
  const { dir, grava } = pastaSteam(1026);
  let manda, ultima = null; const enviados = [], fins = [];
  const mgr = createSteamDownloadsManager({ dataDir: path.join(dir, 'data'), getSteamPath: () => path.join(dir, 'Steam'), onChanged: s => enviados.push(s), onCompleted: x => fins.push(x.appid),
    createLive: ({ onSample }) => { manda = onSample; return { setApps() {}, last: () => ultima, dispose() {} }; } });
  const am = feito => { ultima = { apps: new Map([['570', { rodando: true, fase: 'downloading', feito, total: 900, bytesPerSec: 10, etaSec: 5 }]]) }; };
  try {
    am(300); await mgr.refresh();
    enviados.length = 0;
    for (let i = 0; i < 10; i++) manda(ultima);
    assert.equal(enviados.length, 1);
    assert.equal('notInstalled' in enviados[0], false);
    am(400); manda(ultima);
    assert.equal(enviados.length, 2);
    ultima = null; grava(4);
    await Promise.all([1, 2, 3, 4].map(() => mgr.refresh({ notify: true })));
    assert.deepEqual(fins, ['570']);
    assert.equal((await mgr.refresh()).finished.length, 1);
    fs.rmSync(path.join(dir, 'Steam', 'steamapps', 'appmanifest_570.acf'));
    assert.deepEqual((await mgr.refresh()).finished, [], 'desinstalado não fica em Terminados');
  } finally { mgr.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('auxiliar: gravação final não volta para "Iniciando"', async () => {
  const fases = [], p = falso();
  const l = createSteamLive({ plataforma: 'win32', preparar: async () => 'x', abrir: () => p, onSample: s => s && fases.push(s.apps.get('10').fase || 'parado') });
  l.setApps(['10']); await pausa(5);
  for (const estado of [1, 0x61, 1 | 1024, 0, 1]) p.diz(linha({ 10: [estado, 10, 200] }));
  l.dispose();
  assert.deepEqual(fases, ['starting', 'downloading', 'staging', 'parado', 'starting']);
});

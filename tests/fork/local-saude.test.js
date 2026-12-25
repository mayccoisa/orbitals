'use strict';
// Jogos Locais: saúde da biblioteca (docs/JOGOS-LOCAIS-SAUDE-PLAN.md, fatia 1)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createLocalLibraryManager } = require('../../main/fork/local-library');
const { findMoved, newInstallDir, folderLikeness } = require('../../main/fork/local-relocate');

const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-saude-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true });
function writeExe(file, bytes = 64) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(bytes, 1));
}
const UI_SRC = fs.readFileSync(path.join(__dirname, '../../renderer/fork/local/local-ui.js'), 'utf8');
const GRID_SRC = fs.readFileSync(path.join(__dirname, '../../renderer/fork/local/local-grid.js'), 'utf8');
function fnBody(name) {
  const i = UI_SRC.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} existe na tela`);
  const j = UI_SRC.indexOf('\n  function ', i + 10);
  return UI_SRC.slice(i, j < 0 ? undefined : j);
}
const fieldsRead = (body, v) => [...new Set([...body.matchAll(new RegExp(`\\b${v}\\.([a-zA-Z_]+)`, 'g'))].map(m => m[1]))];

async function libWithGames(tmp, games) {
  const lib = path.join(tmp, 'Jogos');
  for (const g of games) writeExe(path.join(lib, g.dir, g.exe), g.bytes || 64);
  // arquivo próprio e vazio: sem ele o gerenciador importa as pastas reais do Playnite da máquina
  const dataDir = path.join(tmp, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'local-library.json'), '{}');
  const m = createLocalLibraryManager({ dataDir, log: () => {} });
  await m.addFolder(lib);
  const scan = await m.scanNow();
  await m.importGames(scan.found);
  return { m, lib };
}

// Bugs 1 e 2: a tela lia campos que o back end não manda e mostrava "undefined" e linhas vazias
test('saude: Corrigir, Novos e Logs leem só campos que o back end manda', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Celeste', exe: 'Celeste.exe' }, { dir: 'Hades', exe: 'Hades.exe', bytes: 90 }]);
    await m.checkIntegrity();
    fs.rmSync(path.join(lib, 'Celeste'), { recursive: true });
    fs.renameSync(path.join(lib, 'Hades'), path.join(lib, 'Hades Novo'));

    const integ = await m.checkIntegrity();
    assert.equal(integ.broken.length, 2);
    const brokenKeys = Object.keys(integ.broken[0]);
    for (const f of fieldsRead(fnBody('buildFixItems'), 'b')) {
      assert.ok(brokenKeys.includes(f), `Corrigir lê b.${f}, mas checkIntegrity manda ${brokenKeys.join(', ')}`);
    }
    const scan = await m.scanNow();
    const movedScan = scan.found.find(x => x.mudouDeLugar);
    assert.ok(movedScan, 'a varredura marca o Hades como "mudou de lugar"');
    for (const [fn, v] of [['buildFixItems', 's'], ['renderNewPanel', 'g']]) {
      for (const f of fieldsRead(fnBody(fn), v)) {
        assert.ok(f in movedScan || ['jaExiste', 'driveTag'].includes(f), `${fn} lê ${v}.${f}, mas a varredura manda ${Object.keys(movedScan).join(', ')}`);
      }
    }

    const st = await m.getSummaryState();
    assert.ok(st.historicoImportacoes.length >= 1);
    const histKeys = Object.keys(st.historicoImportacoes[0]);
    for (const f of fieldsRead(fnBody('renderLogsTab'), 'h')) {
      assert.ok(histKeys.includes(f), `Histórico lê h.${f}, mas o histórico tem ${histKeys.join(', ')}`);
    }

    const lost = await m.searchLostGames();
    const itemKeys = Object.keys(lost.items[0]);
    for (const f of fieldsRead(fnBody('buildFixItems'), 'r')) {
      assert.ok(itemKeys.includes(f), `Corrigir lê r.${f}, mas searchLostGames manda ${itemKeys.join(', ')}`);
    }
  } finally { rm(tmp); }
});

// Bug 3: pasta renomeada não era achada
test('saude: acha jogo com a pasta renomeada e corrige mantendo o id', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Hollow Knight', exe: 'hollow_knight.exe', bytes: 300 }]);
    const id = m.getShelfEntries()[0].id;
    await m.checkIntegrity(); // grava o tamanho do .exe
    fs.renameSync(path.join(lib, 'Hollow Knight'), path.join(lib, 'HK - GOTY'));

    const r = await m.searchLostGames();
    assert.equal(r.items.length, 1);
    const it = r.items[0];
    assert.equal(it.novoCaminhoExe, path.join(lib, 'HK - GOTY', 'hollow_knight.exe'));
    assert.equal(it.novoInstallDir, path.join(lib, 'HK - GOTY'));
    assert.equal(it.confianca, 'certain');

    const rel = await m.relinkGames([it]);
    assert.equal(rel.relinked, 1);
    const g = m.getShelfEntries()[0];
    assert.equal(g.id, id, 'o id (tempo jogado, capa) continua o mesmo');
    assert.equal(g.exe, it.novoCaminhoExe);
    assert.equal((await m.checkIntegrity()).broken.length, 0);
  } finally { rm(tmp); }
});

test('saude: .exe em subpasta guarda a raiz do jogo no lugar novo', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: path.join('Hades II', 'Ship'), exe: 'Hades2.exe' }]);
    const g0 = m.getShelfEntries()[0];
    assert.equal(g0.dir, path.join(lib, 'Hades II'));
    fs.renameSync(path.join(lib, 'Hades II'), path.join(lib, 'Hades 2'));
    const it = (await m.searchLostGames()).items[0];
    assert.equal(it.novoInstallDir, path.join(lib, 'Hades 2'), 'a raiz é Hades 2, não Ship');
  } finally { rm(tmp); }
});

test('saude: dois candidatos parecidos ficam "provável", nunca corrigem sozinhos', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Ori', exe: 'ori.exe', bytes: 100 }]);
    await m.checkIntegrity();
    fs.rmSync(path.join(lib, 'Ori'), { recursive: true });
    writeExe(path.join(lib, 'Ori DE', 'ori.exe'), 100);
    writeExe(path.join(lib, 'Ori Backup', 'ori.exe'), 100);
    const it = (await m.searchLostGames()).items[0];
    assert.equal(it.confianca, 'likely');
    assert.equal(it.candidatos.length, 2);
  } finally { rm(tmp); }
});

test('saude: jogo que sumiu de vez fica "Não encontrado" sem candidato', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Cuphead', exe: 'Cuphead.exe' }]);
    fs.rmSync(path.join(lib, 'Cuphead'), { recursive: true });
    const it = (await m.searchLostGames()).items[0];
    assert.equal(it.confianca, 'none');
    assert.equal(it.novoCaminhoExe, '');
    assert.equal(it.selecionado, false);
  } finally { rm(tmp); }
});

// segurança: a página não escolhe um caminho qualquer
test('saude: relink recusa .exe que a busca não propôs e que está fora das pastas monitoradas', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Celeste', exe: 'Celeste.exe' }]);
    const id = m.getShelfEntries()[0].id;
    fs.rmSync(path.join(lib, 'Celeste'), { recursive: true });
    const fora = path.join(tmp, 'Fora', 'evil.exe');
    writeExe(fora);
    await m.searchLostGames();
    const r = await m.relinkGames([{ id, novoCaminhoExe: fora, novoInstallDir: path.dirname(fora) }]);
    assert.equal(r.relinked, 0);
    assert.equal(r.rejected, 1);
    // ..\ para fugir da pasta monitorada também não passa
    const r2 = await m.relinkGames([{ id, novoCaminhoExe: path.join(lib, '..', 'Fora', 'evil.exe'), novoInstallDir: lib }]);
    assert.equal(r2.relinked, 0);
  } finally { rm(tmp); }
});

test('saude: "Apontar o .exe" corrige com o arquivo escolhido e recusa o que não é .exe', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: path.join('Hades II', 'Ship'), exe: 'Hades2.exe' }]);
    const id = m.getShelfEntries()[0].id;
    fs.rmSync(path.join(lib, 'Hades II'), { recursive: true });
    const outro = path.join(tmp, 'OutroHD', 'Hades II', 'Ship', 'Hades2.exe');
    writeExe(outro);

    assert.equal(await m.pickStartDir(id), lib, 'o diálogo abre no ancestral mais próximo que existe');
    assert.equal((await m.relinkFromPicked(id, path.join(tmp, 'x.txt'))).ok, false);
    assert.equal((await m.relinkFromPicked('local-nada', outro)).ok, false);

    const r = await m.relinkFromPicked(id, outro);
    assert.equal(r.ok, true);
    const g = m.getShelfEntries()[0];
    assert.equal(g.exe, outro);
    assert.equal(g.dir, path.join(tmp, 'OutroHD', 'Hades II'));
  } finally { rm(tmp); }
});

test('saude: tamanho do .exe é guardado ao importar e atualizado na conferência', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Celeste', exe: 'Celeste.exe', bytes: 50 }]);
    assert.equal((await m.getSummaryState()).games[0].exeSize, 50);
    writeExe(path.join(lib, 'Celeste', 'Celeste.exe'), 80); // jogo atualizado
    await m.checkIntegrity();
    assert.equal((await m.getSummaryState()).games[0].exeSize, 80);
  } finally { rm(tmp); }
});

// funções puras da busca (sem disco)
test('relocate: troca de letra de HD é achada e é "certa" com o mesmo tamanho', async () => {
  const sizes = new Map([['F:\\Jogos\\Hades\\Hades.exe', 500]]);
  const [r] = await findMoved({
    lost: [{ id: 'a', title: 'Hades', exePath: 'D:\\Jogos\\Hades\\Hades.exe', installDir: 'D:\\Jogos\\Hades', exeSize: 500 }],
    exeIndex: new Map(),
    drives: ['C:', 'D:', 'F:', 'G:'],
    sizeOf: async p => (sizes.has(p) ? sizes.get(p) : null)
  });
  assert.equal(r.confidence, 'certain');
  assert.equal(r.best.exePath, 'F:\\Jogos\\Hades\\Hades.exe');
  assert.equal(r.best.installDir, 'F:\\Jogos\\Hades');
  assert.equal(r.best.reason, 'drive');
});

test('relocate: game.exe genérico em pasta sem relação não vira candidato', async () => {
  const [r] = await findMoved({
    lost: [{ id: 'a', title: 'Celeste', exePath: 'D:\\J\\Celeste\\game.exe', installDir: 'D:\\J\\Celeste' }],
    exeIndex: new Map([['game.exe', ['D:\\J\\Outro Jogo\\game.exe', 'D:\\J\\Celeste (2018)\\game.exe']]]),
    drives: [],
    sizeOf: async () => 10
  });
  assert.equal(r.candidates.length, 1);
  assert.equal(r.best.exePath, 'D:\\J\\Celeste (2018)\\game.exe');
  assert.equal(r.confidence, 'likely', 'sem tamanho guardado nunca é "certo"');
});

test('relocate: .exe renomeado é achado pela pasta com o nome do jogo', async () => {
  const [r] = await findMoved({
    lost: [{ id: 'a', title: 'Dead Cells', exePath: 'D:\\J\\Dead Cells\\deadcells.exe', installDir: 'D:\\J\\Dead Cells' }],
    exeIndex: new Map([['deadcells_gl.exe', ['E:\\Games\\Dead Cells\\deadcells_gl.exe']]]),
    drives: [],
    sizeOf: async () => 10
  });
  assert.equal(r.best.exePath, 'E:\\Games\\Dead Cells\\deadcells_gl.exe');
  assert.equal(r.best.reason, 'folder');
  assert.equal(r.confidence, 'likely');
});

test('relocate: newInstallDir e folderLikeness', () => {
  assert.equal(newInstallDir('D:\\J\\Hades II', 'D:\\J\\Hades II\\Ship\\Hades2.exe', 'F:\\X\\Hades 2\\Ship\\Hades2.exe'), 'F:\\X\\Hades 2');
  // subpasta diferente: a raiz vira a pasta do .exe
  assert.equal(newInstallDir('D:\\J\\Hades II', 'D:\\J\\Hades II\\Ship\\Hades2.exe', 'F:\\X\\Hades2.exe'), 'F:\\X');
  assert.equal(folderLikeness('Hollow Knight', ['Hollow Knight']), 1);
  assert.ok(folderLikeness('Hollow Knight GOTY', ['Hollow Knight']) >= 0.8);
  assert.equal(folderLikeness('Celeste', ['Hades']), 0);
});

// revisão de código: um .exe de lixo na pasta do jogo não pode vir como candidato (ordem alfabética o escolhia)
test('relocate: crash handler e desinstalador na pasta com o nome do jogo não viram candidato', async () => {
  const junk = f => /crash|unins|redist/i.test(f);
  const [r] = await findMoved({
    lost: [{ id: 'a', title: 'Hollow Knight', exePath: 'D:\\J\\Hollow Knight\\hollow_knight.exe', installDir: 'D:\\J\\Hollow Knight' }],
    exeIndex: new Map([
      ['unitycrashhandler64.exe', ['D:\\J\\Hollow Knight\\UnityCrashHandler64.exe']],
      ['unins000.exe', ['D:\\J\\Hollow Knight\\unins000.exe']],
      ['hollowknight.exe', ['D:\\J\\Hollow Knight\\HollowKnight.exe']]
    ]),
    drives: [],
    sizeOf: async () => 10,
    isJunkExe: junk
  });
  assert.deepEqual(r.candidates.map(c => path.win32.basename(c.exePath)), ['HollowKnight.exe']);
});

// ── Fatia 2 (D5 e D3) ───────────────────────────────────────────────────────────────────────────────
test('desinstalado: marcar tira da lista de problemas, mantém o id e chega na prateleira', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Cuphead', exe: 'Cuphead.exe' }, { dir: 'Celeste', exe: 'Celeste.exe' }]);
    const cup = m.getShelfEntries().find(g => g.title === 'Cuphead');
    fs.rmSync(path.join(lib, 'Cuphead'), { recursive: true });
    assert.equal((await m.checkIntegrity()).broken.length, 1);

    const r = await m.markUninstalled([cup.id, 'local-nao-existe']);
    assert.equal(r.marked, 1);
    const integ = await m.checkIntegrity();
    assert.equal(integ.broken.length, 0, 'desinstalado não volta para "precisa de atenção"');
    assert.deepEqual(integ.uninstalled.map(x => x.id), [cup.id]);
    const shelf = m.getShelfEntries();
    assert.equal(shelf.length, 2, 'continua na biblioteca');
    assert.equal(shelf.find(g => g.id === cup.id).uninstalled, true);
    assert.equal(shelf.find(g => g.title === 'Celeste').uninstalled, false);
    assert.equal((await m.markUninstalled([cup.id])).marked, 0, 'marcar de novo não muda nada');
  } finally { rm(tmp); }
});

test('desinstalado: volta sozinho quando o .exe reaparece (conferência e ao jogar)', async () => {
  const tmp = mkTemp();
  try {
    const { m } = await libWithGames(tmp, [{ dir: 'Cuphead', exe: 'Cuphead.exe' }, { dir: 'Ori', exe: 'ori.exe' }]);
    const [a, b] = m.getShelfEntries();
    const exeA = a.exe;
    const exeB = b.exe;
    fs.renameSync(exeA, exeA + '.bak');
    fs.renameSync(exeB, exeB + '.bak');
    await m.markUninstalled([a.id, b.id]);

    // a conferência devolve o jogo
    fs.renameSync(exeA + '.bak', exeA);
    const integ = await m.checkIntegrity();
    assert.equal(integ.returned, 1);
    assert.equal(m.getShelfEntries().find(g => g.id === a.id).uninstalled, false);

    // conferir ao jogar: sumido responde present=false; quando volta, sai do estado
    let chk = await m.checkGame(b.id);
    assert.deepEqual([chk.known, chk.present, chk.uninstalled], [true, false, true]);
    fs.renameSync(exeB + '.bak', exeB);
    chk = await m.checkGame(b.id);
    assert.deepEqual([chk.present, chk.uninstalled], [true, false]);
    assert.equal(m.getShelfEntries().find(g => g.id === b.id).uninstalled, false);
    assert.equal((await m.checkGame('local-nada')).known, false);
  } finally { rm(tmp); }
});

test('desinstalado: achar o jogo de novo (relink) tira o estado', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Hollow Knight', exe: 'hollow_knight.exe' }]);
    const id = m.getShelfEntries()[0].id;
    fs.renameSync(path.join(lib, 'Hollow Knight'), path.join(lib, 'HK'));
    await m.markUninstalled([id]);
    const it = (await m.searchLostGames()).items[0];
    await m.relinkGames([it]);
    assert.equal(m.getShelfEntries()[0].uninstalled, false);
  } finally { rm(tmp); }
});

test('ao jogar: o manager confere jogo local antes de abrir e a tela tem a passagem única', () => {
  const mgr = fs.readFileSync(path.join(__dirname, '../../renderer/fork/layouts/manager.js'), 'utf8');
  assert.match(mgr, /game\.source === 'local' && LL && LL\.guardLaunch && !LL\.consumePass\(game\.id\)/);
  assert.match(UI_SRC, /guardLaunch,\s*\n\s*consumePass/);
  // a passagem vale uma vez: guardLaunch libera, consumePass gasta
  const ctx = { window: {}, console };
  ctx.window = ctx;
  ctx.FORK_ESC = s => String(s);
  require('node:vm').runInNewContext(GRID_SRC, ctx);
  require('node:vm').runInNewContext(UI_SRC, ctx);
  const L = ctx.FORK_LOCAL_LIB;
  assert.equal(L.consumePass('local-a'), false);
  let went = 0;
  ctx.boxshelf = { fork: { localCheckGame: async () => ({ ok: true, known: true, present: true, uninstalled: false }) } };
  return L.guardLaunch({ id: 'local-a' }, () => { went++; }).then(() => {
    assert.equal(went, 1);
    assert.equal(L.consumePass('local-a'), true);
    assert.equal(L.consumePass('local-a'), false, 'só uma vez');
  });
});

// revisão da fatia 2: clique duplo, ponte ausente e releitura que já estava rodando
test('ao jogar: clique duplo abre uma vez, sem ponte não entra em laço, releitura enfileira', async () => {
  const load = () => {
    const ctx = { console, FORK_ESC: s => String(s) };
    ctx.window = ctx;
    require('node:vm').runInNewContext(GRID_SRC, ctx);
    require('node:vm').runInNewContext(UI_SRC, ctx);
    return ctx;
  };
  // clique duplo: a conferência é lenta, os dois cliques chegam juntos
  let ctx = load();
  let release;
  ctx.boxshelf = { fork: { localCheckGame: () => new Promise(r => { release = () => r({ ok: true, known: true, present: true }); }) } };
  let went = 0;
  const p1 = ctx.FORK_LOCAL_LIB.guardLaunch({ id: 'local-a' }, () => { went++; });
  const p2 = ctx.FORK_LOCAL_LIB.guardLaunch({ id: 'local-a' }, () => { went++; });
  release();
  await Promise.all([p1, p2]);
  assert.equal(went, 1, 'só um launch');

  // sem a ponte: segue uma vez e deixa a passagem (o manager não chama a guarda de novo)
  ctx = load();
  went = 0;
  await ctx.FORK_LOCAL_LIB.guardLaunch({ id: 'local-b' }, () => { went++; });
  assert.equal(went, 1);
  assert.equal(ctx.FORK_LOCAL_LIB.consumePass('local-b'), true);
});

// pedido do dono (09/12): o aviso de jogo novo mostra um símbolo de jogo novo, não o sino
test('aviso: jogo novo leva o símbolo "new-game" até o toast; nome estranho cai no sino', () => {
  const { buildToastPayload } = require('../../main/fork/achievement-toast');
  const p = buildToastPayload({ type: 'notification', item: { title: 'Jogo novo nas suas pastas', icon: 'new-game' } });
  assert.equal(p.generic, true);
  assert.equal(p.glyph, 'new-game');
  const bad = buildToastPayload({ type: 'notification', item: { title: 'x', icon: '<img onerror=1>' } });
  assert.equal(bad.glyph, '');
  const toastSrc = fs.readFileSync(path.join(__dirname, '../../renderer/fork/achievements/toast.js'), 'utf8');
  assert.match(toastSrc, /'new-game':/, 'o toast sabe desenhar o símbolo');
  const popSrc = fs.readFileSync(path.join(__dirname, '../../renderer/fork/notifications/notifications-popover.js'), 'utf8');
  assert.match(popSrc, /'new-game':/, 'a central de notificações também');
});

// revisão de segurança: a troca de HD nunca grava a raiz do disco como pasta do jogo
test('relocate: troca de HD com .exe em subpasta não devolve a raiz do disco', async () => {
  const [r] = await findMoved({
    lost: [{ id: 'a', title: 'X', exePath: 'D:\\G\\Ship\\X.exe', installDir: 'D:\\G' }],
    exeIndex: new Map([['x.exe', ['F:\\Ship\\X.exe']]]),
    drives: [],
    sizeOf: async () => 10
  });
  assert.notEqual(r.best.installDir, 'F:');
  assert.equal(r.best.installDir, 'F:\\Ship');
});

// Fatia 3: na busca de "novos", o jogo que mudou de pasta aparece como "mudou de lugar" e nunca como novo
test('novos: pasta renomeada aparece como "mudou de lugar", não vem marcada e não conta como nova', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Hollow Knight', exe: 'hollow_knight.exe', bytes: 300 }, { dir: 'Hades', exe: 'Hades.exe' }]);
    await m.checkIntegrity(); // grava o tamanho
    fs.renameSync(path.join(lib, 'Hollow Knight'), path.join(lib, 'Hollow Knight GOTY'));
    writeExe(path.join(lib, 'Dead Cells', 'deadcells.exe'));
    const r = await m.scanNow();
    const hk = r.found.find(x => x.pastaRaiz.endsWith('Hollow Knight GOTY'));
    const dc = r.found.find(x => x.pastaRaiz.endsWith('Dead Cells'));
    assert.equal(hk.mudouDeLugar, true);
    assert.equal(hk.selecionado, false);
    assert.equal(hk.jogoNome, 'Hollow Knight');
    assert.equal(hk.mesmoTamanho, true);
    assert.ok(!dc.mudouDeLugar && dc.selecionado && !dc.jaExiste);
    // corrigir pelo achado: o mesmo id, sem duplicar
    const before = (await m.getSummaryState()).gamesCount;
    const rel = await m.relinkGames([{ id: hk.jogoId, novoCaminhoExe: hk.caminhoExe, novoInstallDir: hk.pastaRaiz }]);
    assert.equal(rel.relinked, 1);
    assert.equal((await m.getSummaryState()).gamesCount, before);
    const again = await m.scanNow();
    assert.equal(again.found.find(x => x.pastaRaiz.endsWith('Hollow Knight GOTY')).jaExiste, true);
  } finally { rm(tmp); }
});

test('novos: mesmo nome de .exe com tamanho diferente é jogo novo; sem tamanho, só com a pasta parecida', () => {
  const { matchMovedInScan } = require('../../main/fork/local-relocate');
  const lost = [{ id: 'a', title: 'Celeste', exePath: 'D:/J/Celeste/Celeste.exe', installDir: 'D:/J/Celeste', exeSize: 100 }];
  assert.equal(matchMovedInScan([{ caminhoExe: 'E:/X/Celeste/Celeste.exe', pastaRaiz: 'E:/X/Celeste', size: 999 }], lost).size, 0);
  assert.equal(matchMovedInScan([{ caminhoExe: 'E:/X/Celeste/Celeste.exe', pastaRaiz: 'E:/X/Celeste', size: 100 }], lost).get(0).sameSize, true);
  const noSize = [{ ...lost[0], exeSize: 0 }];
  assert.equal(matchMovedInScan([{ caminhoExe: 'E:/X/Outro/Celeste.exe', pastaRaiz: 'E:/X/Outro', size: 5 }], noSize).size, 0);
  assert.equal(matchMovedInScan([{ caminhoExe: 'E:/X/Celeste Mods/Celeste.exe', pastaRaiz: 'E:/X/Celeste Mods', size: 5 }], noSize).size, 1);
  // dois achados para o mesmo jogo: fica só o que bate o tamanho
  const two = matchMovedInScan([
    { caminhoExe: 'E:/A/Celeste/Celeste.exe', pastaRaiz: 'E:/A/Celeste', size: 7 },
    { caminhoExe: 'E:/B/Celeste/Celeste.exe', pastaRaiz: 'E:/B/Celeste', size: 100 }
  ], [{ ...lost[0], exeSize: 100 }]);
  assert.deepEqual([...two.keys()], [1]);
});

test('vigia: jogo que mudou de lugar não dispara o aviso de jogo novo', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../main/fork/local-watch.js'), 'utf8');
  assert.match(src, /!g\.jaExiste && !g\.mudouDeLugar/);
});

// Aviso de jogos novos (dono, 25/12/2026): clicar abria uma tela procurando tudo de novo. A lista da última busca fica guardada.
test('saude: a última busca abre pronta, sem ler o disco, e acompanha o que já foi importado', async () => {
  const tmp = mkTemp();
  try {
    const { m, lib } = await libWithGames(tmp, [{ dir: 'Celeste', exe: 'Celeste.exe' }]);
    writeExe(path.join(lib, 'Hades', 'Hades.exe'), 90); writeExe(path.join(lib, 'Tunic', 'Tunic.exe'), 80);
    const scan = await m.scanNow();
    const novos = () => m.getLastFound().filter(x => !x.jaExiste).map(x => x.nome);
    assert.deepEqual(novos(), ['Hades', 'Tunic']);
    await m.importGames(scan.found.filter(x => x.nome === 'Hades'));
    assert.deepEqual(novos(), ['Tunic'], 'o importado sai dos novos sem buscar de novo');
    await m.removeFolder(lib);
    assert.deepEqual(m.getLastFound(), [], 'pasta que saiu das monitoradas não oferece jogo');
  } finally { rm(tmp); }
});

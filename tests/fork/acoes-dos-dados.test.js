'use strict';
// Botões que apagam, restauram ou resumem dados do usuário: lixeira do Memory Card, histórico, Jogos Locais, arte das
// plataformas, capturas e conquistas. Tudo em pasta temporária.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-dados-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('Memory Card: excluir manda para a lixeira, restaurar traz de volta, e só a lixeira apaga de vez', async t => {
  const vault = require('../../main/fork/savevault');
  const dados = pasta(t), saves = path.join(pasta(t), 'save');
  fs.mkdirSync(saves); fs.writeFileSync(path.join(saves, 'slot.sav'), 'progresso');
  vault.init({ userDataDir: dados, ludusaviDir: '', ludusaviManifest: '' });
  await vault.setSchedule({ includeDetected: false }); // só o jogo do teste, nunca os saves deste PC
  await vault.registerEntry({ id: 'n64:a', systemId: 'n64', title: 'Jogo A', savePath: saves, autoBackup: true });
  await vault.runAutoBackupBatch({ reason: 'scheduled' });
  const zips = () => fs.readdirSync(dados, { recursive: true }).map(String).filter(f => f.endsWith('.zip')).map(f => path.join(dados, f));
  const [zip] = zips();
  assert.ok(zip, 'o backup existe');

  const { trashed } = await vault.deleteSnapshot({ zipPath: zip, entryId: 'n64:a' });
  assert.equal(fs.existsSync(zip), false);
  assert.equal(fs.existsSync(trashed.trashPath), true, 'o arquivo foi para a lixeira, não sumiu');
  assert.equal(trashed.title, 'Jogo A');

  assert.equal((await vault.restoreFromTrash({ trashId: trashed.id })).ok, true);
  assert.equal(fs.existsSync(zip), true);
  await assert.rejects(vault.restoreFromTrash({ trashId: trashed.id }), /não encontrado/);

  const outra = (await vault.deleteSnapshot({ zipPath: zip, entryId: 'n64:a' })).trashed;
  assert.deepEqual(await vault.purgeTrashItem({ trashId: 'nada' }), { ok: false });
  assert.equal(fs.existsSync(outra.trashPath), true, 'id errado não apaga nada');
  assert.deepEqual(await vault.purgeTrashItem({ trashId: outra.id }), { ok: true });
  assert.equal(zips().length, 0);

  fs.writeFileSync(path.join(saves, 'slot.sav'), 'progresso 2');
  fs.utimesSync(path.join(saves, 'slot.sav'), new Date(), new Date(Date.now() + 9000));
  await vault.runAutoBackupBatch({ reason: 'scheduled' });
  await vault.deleteSnapshot({ zipPath: zips()[0], entryId: 'n64:a' });
  assert.deepEqual(await vault.emptyTrash(), { ok: true, removed: 1 });
  assert.equal(zips().length, 0);
  assert.equal(fs.existsSync(path.join(saves, 'slot.sav')), true, 'o save do jogo nunca é tocado');
  await assert.rejects(vault.deleteSnapshot({ zipPath: path.join(os.tmpdir(), 'fora.zip') }), /podem ser removidos/);
});

test('Memory Card: ligar e desligar o backup automático de um jogo', async t => {
  const vault = require('../../main/fork/savevault');
  const dados = pasta(t), saves = pasta(t);
  vault.init({ userDataDir: dados, ludusaviDir: '', ludusaviManifest: '' });
  await vault.registerEntry({ id: 'n64:b', systemId: 'n64', title: 'Jogo B', savePath: saves, autoBackup: false });
  const lido = () => JSON.stringify(fs.readdirSync(dados, { recursive: true }).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dados, f), 'utf8'))));
  await vault.toggleAutoBackup('n64:b', true);
  assert.match(lido(), /"autoBackup":true/);
  await vault.toggleAutoBackup('n64:b', false);
  assert.match(lido(), /"autoBackup":false/);
  await vault.enableAutoForDetected(null, []);
  assert.equal(await vault.enableAutoForDetected(null, []), 0, 'apertar de novo não cadastra nada repetido');
  assert.match(lido(), /"id":"n64:b"[^}]*"autoBackup":false/, 'quem o dono desligou continua desligado');
});

test('retrospectiva soma por ano e limpar o histórico zera tudo', t => {
  const atividade = require('../../main/fork/activity');
  const dados = pasta(t);
  const em = (a, m, d) => new Date(a, m, d, 20).getTime();
  const s = (id, ini, seg) => ({ id, title: id, systemId: 'pc', startedAt: ini, endedAt: ini + seg * 1000, durationSec: seg });
  fs.writeFileSync(path.join(dados, 'activity-sessions.json'), JSON.stringify({ version: 1, sessions: [s('a', em(2026, 2, 1), 3600), s('b', em(2026, 2, 2), 1800), s('a', em(2025, 5, 1), 600)] }));
  atividade.init({ userDataDir: dados }); atividade.load();
  const r = atividade.retrospective({ year: 2026 });
  assert.deepEqual([r.year, r.totalSec, r.totalSessions, r.years], [2026, 5400, 2, [2026, 2025]], 'os dez minutos de 2025 ficam no ano deles');
  assert.equal(atividade.retrospective({ year: 1999 }).year, 2026, 'ano sem jogo cai no mais recente');
  assert.deepEqual(atividade.clearAll(), { ok: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dados, 'activity-sessions.json'), 'utf8')).sessions, []);
});

test('Jogos Locais: tirar da biblioteca, limpar o histórico e esquecer pasta nunca apagam arquivo', async t => {
  const { createLocalLibraryManager } = require('../../main/fork/local-library');
  const dados = pasta(t), jogos = pasta(t), exe = path.join(jogos, 'Aventura', 'Aventura.exe');
  fs.mkdirSync(path.dirname(exe)); fs.writeFileSync(exe, 'MZ' + 'x'.repeat(4000));
  let mudou = 0;
  const lib = createLocalLibraryManager({ dataDir: dados, onLibraryChanged: () => mudou++ });
  await lib.importFolderCandidates(path.dirname(exe), [{ exePath: exe, title: 'Aventura' }]);
  const ids = lib.getShelfEntries().map(g => g.id);
  assert.equal(ids.length, 1);
  assert.equal((await lib.applyDriveTagsToAll()).ok, true);
  assert.equal((await lib.removeGames(['outro'])).removed, 0);
  mudou = 0;
  assert.equal((await lib.removeGames(ids)).removed, 1);
  assert.equal(mudou, 1, 'a tela é avisada');
  assert.equal(lib.getShelfEntries().length, 0);
  assert.equal(fs.existsSync(exe), true);
  await lib.clearHistory();
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dados, fs.readdirSync(dados).find(f => /local.*\.json$/.test(f))), 'utf8')).historicoImportacoes, []);
  await lib.addFanGameFolder(jogos);
  assert.deepEqual(lib.getFanGameFolders(), [jogos]);
  await lib.removeFanGameFolder(jogos);
  assert.deepEqual(lib.getFanGameFolders(), []);
  assert.equal(fs.existsSync(exe), true);
});

test('arte da plataforma: escolher troca, limpar volta ao padrão, arquivo que não é imagem é ignorado', t => {
  const meta = require('../../main/fork/platform-meta');
  const dados = pasta(t), img = path.join(dados, 'minha.PNG'), txt = path.join(dados, 'nota.txt');
  fs.writeFileSync(img, 'img'); fs.writeFileSync(txt, 'x');
  meta.init(dados);
  const arte = () => fs.readdirSync(meta.getArtDir());
  meta.setArtImage('SNES', 'hardware', img);
  assert.deepEqual(arte(), ['snes-hardware.png']);
  meta.setArtImage('snes', 'hardware', txt);
  meta.setArtImage('../..', 'card', img);
  assert.deepEqual(arte(), ['snes-hardware.png'], 'nada fora da pasta nem de outro tipo');
  meta.clearArtImage('snes', 'hardware');
  assert.deepEqual(arte(), []);
  assert.equal(fs.existsSync(img), true, 'a imagem original fica');
});

test('capturas: print na hora vai para o jogo aberto, aparece no Guia e fica no registro', async t => {
  const cp = require('node:child_process'), real = cp.execFile;
  cp.execFile = (exe, args, opts, fim) => { fs.writeFileSync(opts.env.BX_SHOT_OUT, 'PNG'.repeat(500)); fim(null); }; // sem câmera de verdade
  t.after(() => { cp.execFile = real; });
  delete require.cache[require.resolve('../../main/fork/captures')];
  const { createCapturesManager } = require('../../main/fork/captures');
  const dados = pasta(t), origem = pasta(t), destino = pasta(t), avisos = [];
  const cap = createCapturesManager({ dataDir: dados, log() {}, getShelves: () => [], getSessions: () => [], fileUrl: p => 'bsfile:' + p, onChanged: e => avisos.push(e) });
  t.after(() => cap.dispose && cap.dispose());
  await cap.saveConfig({ sourceFolders: origem, destinationFolder: destino });
  const r = await cap.captureNow({ reason: 'guide', gameName: 'Jogo Teste' });
  assert.equal(r.ok, true);
  assert.ok(r.file.startsWith(path.join(destino, 'Jogo Teste') + path.sep), r.file);
  assert.equal(fs.existsSync(r.file), true);
  assert.equal(avisos.find(a => a.captured).reason, 'guide');
  const guia = await cap.recentForGuide(6);
  assert.equal(guia.length, 1);
  assert.equal(guia[0].gameName, 'Jogo Teste');
  await new Promise(ok => setTimeout(ok, 50));
  assert.match((await cap.readRecentLogs()).join('\n'), /Captura \(guide\)/);
});

test('conquistas: resumo por jogo e configurações salvas', async t => {
  const { createAchievementsManager } = require('../../main/fork/achievements');
  const dados = pasta(t);
  fs.writeFileSync(path.join(dados, 'achievements.json'), JSON.stringify({ version: 1, games: [{ key: 'Steam:7', provider: 'Steam', providerGameId: '7', title: 'Jogo Sete', total: 2,
    achievements: [{ id: 'a', name: 'A', unlocked: true, unlockedAt: 5 }, { id: 'b', name: 'B', unlocked: false }] }] }));
  const m = createAchievementsManager({ dataDir: dados, getShelves: () => [{ id: 'pc', games: [{ id: 'pc:steam-7', appid: '7', source: 'steam', title: 'Jogo Sete' }] }] });
  t.after(() => m.stop());
  const mapa = await m.summaryMap();
  assert.deepEqual(mapa.byAppId['7'], { earned: 1, total: 2 });
  assert.deepEqual(mapa.byId['pc:steam-7'], { earned: 1, total: 2 });
  await m.saveSettings({ screenshotOnAchievement: true });
  assert.equal((await m.getSettings()).screenshotOnAchievement, true);
});

test('Playnite: acha a pasta apontada e recusa pasta sem Playnite', async t => {
  const pn = require('../../main/fork/playnite-import');
  const casa = os.homedir; const vazio = pasta(t);
  os.homedir = () => vazio; t.after(() => { os.homedir = casa; });
  const env = { a: process.env.APPDATA, l: process.env.LOCALAPPDATA };
  process.env.APPDATA = vazio; process.env.LOCALAPPDATA = vazio;
  t.after(() => { process.env.APPDATA = env.a; process.env.LOCALAPPDATA = env.l; });
  const d = pn.detectPlaynite(vazio);
  if (d.found) return t.diagnostic('há um Playnite em disco nesta máquina: a recusa não pôde ser vista');
  assert.deepEqual(d, { found: false });
  const r = await pn.importFromPlaynite({ playniteDir: vazio, shelves: [] });
  assert.equal(r.ok, false);
  assert.match(r.error, /Playnite não encontrada/);
});

test('ícone do programa: só pede o que falta', async t => {
  const { createExeIconManager } = require('../../main/fork/exe-icon');
  const pedidos = [];
  const m = createExeIconManager({ dataDir: pasta(t), getFileIcon: async f => { pedidos.push(f); return null; } });
  assert.deepEqual(await m.ensureIconsForGames([]), { extracted: 0 });
  assert.deepEqual(await m.ensureIconsForGames([{ id: 'x', exe: 'C:\\nao-existe\\x.exe' }, { id: 'sem-exe' }]), { extracted: 0 });
  assert.ok(pedidos.length <= 1, 'jogo sem programa não é consultado');
});

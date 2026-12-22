'use strict';
// Importar mods de gerenciadores (docs/MODS-NUVEM-PLAN.md, fatia 3), com pastas falsas no molde de cada um.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { createModsManager } = require('../../main/fork/mods');
const { createModsImport, parseModsYml, fixDoorstopConfig } = require('../../main/fork/mods-import');

const GAME = 'steam-1030300';
const INI = '[General]\r\nenabled = true\r\ntarget_assembly=BepInEx\\core\\BepInEx.Preloader.dll\r\n[UnityMono]\r\ndll_search_path_override =\r\ndebug_enabled = false\r\n';
const yml = list => list.map(([name, version, enabled]) => `- manifestVersion: 1
  name: ${name}
  authorName: ${name.split('-')[0]}
  displayName: ${name.split('-')[1]}
  description: >-
    texto com
    major: 9
  dependencies:
    - BepInEx-BepInExPack_Silksong-5.4.2304
  versionNumber:
    major: ${version[0]}
    minor: ${version[1]}
    patch: ${version[2]}
  enabled: ${enabled}
  icon: 'C:\\x\\icon.png'
`).join('');

async function write(root, files) {
  for (const [rel, data] of Object.entries(files)) {
    await fsp.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await fsp.writeFile(path.join(root, rel), data);
  }
}
async function tree(root) {
  const out = {};
  for (const e of await fsp.readdir(root, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out[path.relative(root, path.join(e.parentPath, e.name)).replace(/\\/g, '/')] = await fsp.readFile(path.join(e.parentPath, e.name), 'utf8');
  }
  return out;
}

async function lab(t) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'orb-mods-import-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const appData = path.join(root, 'Roaming');
  const gameDir = path.join(root, 'Hollow Knight Silksong');
  const flags = { gameDir, running: false, owner: true, free: Infinity };
  await write(gameDir, { 'Hollow Knight Silksong.exe': 'exe' });
  await fsp.mkdir(appData, { recursive: true });
  const mods = createModsManager({
    dataDir: path.join(root, 'data'), getGameDir: async () => flags.gameDir, isGameRunning: () => flags.running, isOwner: async () => flags.owner
  });
  const events = [];
  const imp = createModsImport({ mods, getTitle: () => 'Hollow Knight: Silksong', appData, freeSpace: async () => flags.free, emit: e => events.push(e) });
  const listed = async () => (await mods.getState(GAME)).mods.map(m => [m.name, m.enabled]);
  return { root, appData, gameDir, flags, mods, imp, events, listed };
}

const r2Files = {
  'mods.yml': yml([['BepInEx-BepInExPack_Silksong', [5, 4, 2304], true], ['Autor-Mapa', [1, 2, 3], true], ['Autor-Desligado', [0, 1, 0], false]]),
  '_state/installation_state.yml': 'x', 'changelog.txt': 'x', 'LogOutput.log': 'x',
  'winhttp.dll': 'doorstop', 'doorstop_config.ini': INI, '.doorstop_version': '4.3.0',
  'BepInEx/core/BepInEx.Preloader.dll': 'pre', 'BepInEx/core/0Harmony.dll': 'har',
  'BepInEx/LogOutput.log': 'log', 'BepInEx/cache/chainloader_typeloader.dat': 'c',
  'BepInEx/config/BepInEx.cfg': 'cfg', 'BepInEx/config/autor.mapa.cfg': 'zoom=1',
  'BepInEx/plugins/Autor-Mapa/Mapa.dll': 'mapa', 'BepInEx/plugins/Autor-Mapa/manifest.json': '{}',
  'BepInEx/patchers/Autor-Mapa/P.dll': 'patch',
  'BepInEx/plugins/Autor-Desligado/D.dll.old': 'd', 'BepInEx/plugins/Autor-Desligado/manifest.json.old': '{}'
};
const r2Dir = appData => path.join(appData, 'r2modmanPlus-local', 'HollowKnightSilksong', 'profiles', 'Default');

test('Silksong com perfil do r2modman: lista, importa e deixa pronto para abrir o jogo direto', async t => {
  const { appData, gameDir, imp, listed, mods, events } = await lab(t);
  const dir = r2Dir(appData);
  await write(dir, r2Files);
  await write(path.join(appData, 'r2modmanPlus-local', 'HollowKnight', 'profiles', 'Outro'), r2Files);
  const source = await tree(appData);

  const s = await imp.scan({ gameId: GAME });
  assert.equal(s.perfis.length, 1, 'o Hollow Knight comum não se mistura');
  const [perfil] = s.perfis;
  assert.deepEqual([perfil.nome, perfil.gerenciador, perfil.gerenciadorNome, perfil.suportado], ['Default', 'r2modman', 'r2modman', true]);
  assert.deepEqual(perfil.mods.map(m => [m.nome, m.versao, m.ativo, m.tipo]), [
    ['BepInEx', '5.4.2304', true, 'carregador'], ['Mapa', '1.2.3', true, 'mod'], ['Desligado', '0.1.0', false, 'mod'], ['Configurações dos mods', '', true, 'config']
  ]);
  assert.match(perfil.id, /^[a-f0-9]{24}$/);
  assert.ok(!JSON.stringify(s).includes('Roaming'), 'nenhum caminho vai para a tela');
  assert.deepEqual([s.jogoJaTemBepInEx, perfil.avisos], [false, []]);

  const r = await imp.run({ gameId: GAME, perfis: [perfil.id] });
  assert.deepEqual([r.ok, r.importados, r.ativados, r.needsGameDir, r.erroAtivacao, r.avisos], [true, 4, 3, false, '', []]);
  assert.deepEqual(await listed(), [['BepInEx 5.4.2304', true], ['Mapa 1.2.3', true], ['Desligado 0.1.0', false], ['Configurações dos mods', true]]);
  assert.deepEqual(await tree(gameDir), {
    'Hollow Knight Silksong.exe': 'exe', 'winhttp.dll': 'doorstop', 'doorstop_config.ini': INI, '.doorstop_version': '4.3.0',
    'BepInEx/core/BepInEx.Preloader.dll': 'pre', 'BepInEx/core/0Harmony.dll': 'har',
    'BepInEx/config/BepInEx.cfg': 'cfg', 'BepInEx/config/autor.mapa.cfg': 'zoom=1',
    'BepInEx/plugins/Autor-Mapa/Mapa.dll': 'mapa', 'BepInEx/plugins/Autor-Mapa/manifest.json': '{}', 'BepInEx/patchers/Autor-Mapa/P.dll': 'patch'
  });
  // o desligado entra sem o .old: ligar no Orbitals basta
  const off = (await mods.getState(GAME)).mods[2];
  await mods.toggleMod({ gameId: GAME, modId: off.id, enabled: true });
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/plugins/Autor-Desligado/D.dll'), 'utf8'), 'd');

  // editar no jogo não pode chegar ao gerenciador (cópia, nunca hardlink)
  await fsp.writeFile(path.join(gameDir, 'BepInEx/config/autor.mapa.cfg'), 'zoom=5');
  assert.deepEqual(await tree(appData), source, 'a pasta do gerenciador ficou intacta');
  assert.equal(events.at(-1).fase, 'fim');
});

test('reimportar não duplica; pacote atualizado substitui; config ajustada no jogo é mantida', async t => {
  const { appData, gameDir, imp, listed } = await lab(t);
  const dir = r2Dir(appData);
  await write(dir, r2Files);
  const perfis = [(await imp.scan({ gameId: GAME })).perfis[0].id];
  await imp.run({ gameId: GAME, perfis });
  const again = await imp.run({ gameId: GAME, perfis });
  assert.deepEqual([again.importados, again.substituidos, again.jaExistiam, again.ativados], [0, 0, 4, 0]);

  await fsp.writeFile(path.join(gameDir, 'BepInEx/config/autor.mapa.cfg'), 'zoom=7');
  await write(dir, { 'BepInEx/plugins/Autor-Mapa/Mapa.dll': 'mapa 2', 'BepInEx/config/autor.mapa.cfg': 'zoom=2' });
  const upd = await imp.run({ gameId: GAME, perfis });
  assert.deepEqual([upd.importados, upd.substituidos, upd.jaExistiam], [0, 1, 3]);
  assert.match(upd.avisos.join(), /foram mantidas/);
  assert.equal((await listed()).length, 4);
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/plugins/Autor-Mapa/Mapa.dll'), 'utf8'), 'mapa 2');
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/config/autor.mapa.cfg'), 'utf8'), 'zoom=7');
});

test('sem pasta do jogo entra tudo desligado; depois da pasta, importar de novo ativa', async t => {
  const { appData, gameDir, flags, imp, listed } = await lab(t);
  await write(r2Dir(appData), r2Files);
  flags.gameDir = '';
  const s = await imp.scan({ gameId: GAME });
  assert.equal(s.temPastaDoJogo, false);
  const r = await imp.run({ gameId: GAME, perfis: [s.perfis[0].id] });
  assert.deepEqual([r.importados, r.ativados, r.needsGameDir], [4, 0, true]);
  assert.ok((await listed()).every(m => !m[1]));
  flags.gameDir = gameDir;
  const r2 = await imp.run({ gameId: GAME, perfis: [s.perfis[0].id] });
  assert.deepEqual([r2.jaExistiam, r2.ativados], [4, 3]);
});

test('BepInEx que já estava no jogo: avisa, guarda e devolve', async t => {
  const { appData, gameDir, imp, mods } = await lab(t);
  await write(r2Dir(appData), r2Files);
  await write(gameDir, { 'winhttp.dll': 'antigo', 'BepInEx/core/BepInEx.Preloader.dll': 'antigo' });
  const s = await imp.scan({ gameId: GAME });
  assert.equal(s.jogoJaTemBepInEx, true);
  const r = await imp.run({ gameId: GAME, perfis: [s.perfis[0].id] });
  assert.match(r.avisos.join(), /já tinha o BepInEx/);
  assert.equal(await fsp.readFile(path.join(gameDir, 'winhttp.dll'), 'utf8'), 'doorstop');
  assert.equal((await imp.scan({ gameId: GAME })).jogoJaTemBepInEx, false);
  for (const m of r.state.mods) if (m.enabled) await mods.toggleMod({ gameId: GAME, modId: m.id, enabled: false });
  assert.deepEqual(await tree(gameDir), { 'Hollow Knight Silksong.exe': 'exe', 'winhttp.dll': 'antigo', 'BepInEx/core/BepInEx.Preloader.dll': 'antigo' });
});

test('Thunderstore Mod Manager e Gale (sem mods.yml): ligado sai do .old e versão do manifest.json', async t => {
  const { root, appData, imp } = await lab(t);
  await write(path.join(appData, 'Thunderstore Mod Manager', 'DataFolder', 'HollowKnightSilksong', 'profiles', 'TMM'), r2Files);
  const { 'mods.yml': _yml, ...semYml } = r2Files;
  await write(path.join(appData, 'com.kesomannen.gale', 'hollow-knight-silksong', 'profiles', 'Meu'), {
    ...semYml, 'BepInEx/plugins/Autor-Mapa/manifest.json': '{"version_number":"3.0.0"}', 'BepInEx/plugins/solto.dll': 's'
  });
  const custom = path.join(root, 'gale-em-outro-lugar');
  await write(path.join(appData, 'com.kesomannen.gale'), { 'prefs.json': JSON.stringify({ dataDir: custom }) });
  await write(path.join(custom, 'hollow-knight-silksong', 'profiles', 'Extra'), semYml);
  await write(path.join(appData, 'r2modmanPlus-local', 'HollowKnightSilksong', 'profiles', 'Melon'), { 'mods.yml': yml([['A-B', [1, 0, 0], true]]), 'MelonLoader/x.dll': 'x' });

  const { perfis } = await imp.scan({ gameId: GAME });
  assert.deepEqual(perfis.map(p => [p.gerenciador, p.nome, p.suportado]).sort(), [
    ['gale', 'Extra', true], ['gale', 'Meu', true], ['r2modman', 'Melon', false], ['thunderstore', 'TMM', true]
  ]);
  assert.match(perfis.find(p => p.nome === 'Melon').motivo, /BepInEx/);
  assert.deepEqual(perfis.find(p => p.nome === 'Meu').mods.map(m => [m.nome, m.versao, m.ativo]), [
    ['BepInEx', '', true], ['Desligado', '', false], ['Mapa', '3.0.0', true], ['Outros arquivos do perfil', '', true], ['Configurações dos mods', '', true]
  ]);
});

test('Vortex: o destino vem do registro de implantação; sem ele, não adivinha', async t => {
  const { appData, gameDir, flags, imp } = await lab(t);
  const staging = path.join(appData, 'Vortex', 'hollowknightsilksong', 'mods');
  await write(staging, {
    __vortex_staging_folder: '{}', 'BepInEx-26-5-4-23-1757000000/BepInEx/core/BepInEx.Preloader.dll': 'pre', 'BepInEx-26-5-4-23-1757000000/winhttp.dll': 'w',
    'Mapa-32-1-2-0-1757000001/Mapa.dll': 'mapa', 'Mapa-32-1-2-0-1757000001/perdeu.txt': 'conflito', 'Parado/x.dll': 'x'
  });
  const semRegistro = (await imp.scan({ gameId: GAME })).perfis[0];
  assert.deepEqual([semRegistro.gerenciador, semRegistro.suportado], ['vortex', false]);
  assert.match(semRegistro.motivo, /Implantar mods/);
  const none = await imp.run({ gameId: GAME, perfis: [semRegistro.id] });
  assert.deepEqual([none.importados, none.ignorados.length], [0, 1]);

  const registro = (targetPath, files) => JSON.stringify({ version: 1, instance: 'i', targetPath, files: files.map(([source, relPath]) => ({ source, relPath, time: 1 })) });
  await write(staging, {
    'vortex.deployment.json': registro(gameDir, [['BepInEx-26-5-4-23-1757000000', 'winhttp.dll']]),
    'vortex.deployment.bepinex-plugins.json': registro(path.join(gameDir, 'BepInEx', 'plugins'), [['Mapa-32-1-2-0-1757000001', 'Mapa.dll']]),
    'vortex.deployment.fora.json': registro(path.dirname(gameDir), [['Parado', 'x.dll']])
  });
  const p = (await imp.scan({ gameId: GAME })).perfis[0];
  assert.deepEqual(p.mods.map(m => [m.nome, m.versao, m.ativo, m.arquivos]), [['BepInEx', '5.4.23', true, 2], ['Mapa', '1.2.0', true, 2], ['Parado', '', false, 0]]);
  const r = await imp.run({ gameId: GAME, perfis: [p.id] });
  assert.deepEqual([r.importados, r.ativados, r.ignorados.map(i => i.nome)], [2, 2, ['Parado']]);
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/plugins/perdeu.txt'), 'utf8'), 'conflito');
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/core/BepInEx.Preloader.dll'), 'utf8'), 'pre');
  flags.gameDir = '';
  assert.match((await imp.scan({ gameId: GAME })).perfis[0].motivo, /Escolha a pasta do jogo/);
});

test('Vortex de hoje: o registro mora na pasta do jogo, um por tipo de mod', async t => {
  const { appData, gameDir, imp } = await lab(t);
  const staging = path.join(appData, 'Vortex', 'hollowknightsilksong', 'mods');
  await write(staging, { __vortex_staging_folder: '{}', 'vortex.deployment.msgpack': 'x', 'Pack/winhttp.dll': 'w', 'Mapa/Mapa.dll': 'mapa' });
  const reg = (stagingPath, targetPath, source, relPath) => JSON.stringify({ version: 1, stagingPath, targetPath, files: [{ source, relPath, target: '' }] });
  await write(gameDir, {
    'vortex.deployment.hollowknightsilksong-bepinex.json': reg(staging, gameDir, 'Pack', 'winhttp.dll'),
    'BepInEx/plugins/vortex.deployment.hollowknightsilksong-bepinex-plugins.json': reg(staging, path.join(gameDir, 'BepInEx', 'plugins'), 'Mapa', 'Mapa.dll'),
    'Mods/vortex.deployment.outro.json': reg('D:\\outro\\staging', gameDir, 'Mapa', 'Mapa.dll')
  });
  const p = (await imp.scan({ gameId: GAME })).perfis.find(x => x.gerenciador === 'vortex');
  assert.deepEqual([p.suportado, p.mods.map(m => [m.nome, m.ativo, m.arquivos])], [true, [['Mapa', true, 1], ['Pack', true, 1]]]);
});

// Molde do Silksong e do Dressmaker reais: DLL solta, pasta, Mods\, link do Vortex e o que os mods geram sozinhos.
const instalados = {
  'winhttp.dll': 'w', 'winhttp.dll.vortex_backup': 'w', 'doorstop_config.ini': INI, 'BepInEx/core/BepInEx.dll': 'core', 'BepInEx/LogOutput.log': 'log',
  'BepInEx/cache/x.dat': 'c', 'BepInEx/config/BepInEx.cfg': 'cfg', 'BepInEx/config/Moda/garment-cache/a.bin': 'c', 'BepInEx/config/Moda/peca.export-cache.json': 'c',
  'BepInEx/config/Moda/runtime-backups/a.bin': 'c', 'BepInEx/plugins/Mapa.dll': 'mapa', 'BepInEx/plugins/Mapa-LICENSE': 'lic', 'BepInEx/plugins/Backup-Total/B.dll': 'b',
  'BepInEx/plugins/Vida/manifest.json': '{"name":"Barra de vida","version_number":"2.1.3"}', 'BepInEx/plugins/Vida/Vida.dll': 'vida', 'BepInEx/plugins/Vida/__folder_managed_by_vortex': '',
  'Mods/natal/mod.json': '{"name":"Natal","version":"1.0.1"}', 'Mods/natal/cena.png': 'png'
};

test('mods já na pasta do jogo: adota sem tocar em nada, e desativar tira de verdade', async t => {
  const { root, gameDir, imp, mods, listed } = await lab(t);
  await write(gameDir, instalados);
  const real = path.join(root, 'staging', 'Link', 'Link.dll');
  await write(root, { 'staging/__vortex_staging_folder': '{}', 'staging/Link/Link.dll': 'por link' });
  await write(gameDir, { 'BepInEx/vortex.deployment.json': JSON.stringify({ stagingPath: path.join(root, 'staging'), files: [] }) });
  const link = path.join(gameDir, 'BepInEx/plugins/Link.dll');
  const comLink = await fsp.symlink(real, link).then(() => true, e => { if (e.code === 'EPERM') return false; throw e; });
  const antes = await tree(gameDir);

  const s = await imp.scan({ gameId: GAME });
  assert.equal(s.jogoJaTemBepInEx, false, 'adotar não troca o BepInEx de lá');
  const p = s.perfis.find(x => x.gerenciador === 'jogo');
  assert.deepEqual([s.perfis.length, s.perfis.at(-1), p.suportado], [2, p, true]);
  assert.deepEqual(p.mods.map(m => [m.nome, m.versao, m.arquivos]), [
    ['BepInEx', '', 3], ['Backup-Total', '', 1], ['Barra de vida', '2.1.3', 2], ...(comLink ? [['Link', '', 1]] : []), ['Mapa', '', 2], ['Natal', '1.0.1', 2], ['Configurações dos mods', '', 1]
  ]);

  const r = await imp.run({ gameId: GAME, perfis: [p.id] });
  assert.deepEqual([r.erroAtivacao, r.avisos, r.ignorados], ['', [], []]);
  assert.ok((await listed()).every(m => m[1]), 'entram ativos');
  assert.deepEqual(await tree(gameDir), antes, 'nada foi escrito na pasta do jogo');
  if (comLink) assert.ok((await fsp.lstat(link)).isSymbolicLink(), 'o link do Vortex continua link');
  assert.deepEqual((await mods.internals.readState(GAME)).backups, {}, 'o mod não vira backup de si mesmo');

  // desligar tira da pasta do jogo, religar devolve
  const mapa = r.state.mods.find(m => m.name === 'Mapa');
  await mods.toggleMod({ gameId: GAME, modId: mapa.id, enabled: false });
  await assert.rejects(fsp.stat(path.join(gameDir, 'BepInEx/plugins/Mapa.dll')), { code: 'ENOENT' });
  await mods.toggleMod({ gameId: GAME, modId: mapa.id, enabled: true });
  assert.equal(await fsp.readFile(path.join(gameDir, 'BepInEx/plugins/Mapa.dll'), 'utf8'), 'mapa');
  if (comLink) {
    await mods.toggleMod({ gameId: GAME, modId: r.state.mods.find(m => m.name === 'Link').id, enabled: false });
    assert.equal(await fsp.readFile(real, 'utf8'), 'por link', 'o arquivo do Vortex não é apagado');
  }
});

test('adotar de novo não duplica e leva a atualização feita à mão no jogo', async t => {
  const { gameDir, imp, listed } = await lab(t);
  await write(gameDir, instalados);
  const perfis = [(await imp.scan({ gameId: GAME })).perfis[0].id];
  await imp.run({ gameId: GAME, perfis });
  const n = (await listed()).length;
  const igual = await imp.run({ gameId: GAME, perfis });
  assert.deepEqual([igual.importados, igual.substituidos, igual.jaExistiam], [0, 0, n]);

  await write(gameDir, { 'BepInEx/plugins/Vida/Vida.dll': 'vida 2', 'BepInEx/plugins/Vida/novo.png': 'n', 'BepInEx/config/BepInEx.cfg': 'cfg 2', 'BepInEx/plugins/Novo.dll': 'novo' });
  const antes = await tree(gameDir);
  const r = await imp.run({ gameId: GAME, perfis });
  assert.deepEqual([r.importados, r.substituidos, r.jaExistiam], [1, 2, n - 2]);
  assert.equal(r.state.mods.find(m => /Barra de vida/.test(m.name)).fileCount, 3);
  assert.deepEqual(await tree(gameDir), antes);
});

test('o que o Orbitals já pôs no jogo por outro caminho não é adotado de novo', async t => {
  const { appData, gameDir, imp } = await lab(t);
  await write(r2Dir(appData), r2Files);
  await imp.run({ gameId: GAME, perfis: [(await imp.scan({ gameId: GAME })).perfis[0].id] });
  assert.deepEqual((await imp.scan({ gameId: GAME })).perfis.map(p => p.gerenciador), ['r2modman'], 'pasta do jogo sem nada novo some da lista');
  await write(gameDir, { 'BepInEx/plugins/Avulso.dll': 'a' });
  const p = (await imp.scan({ gameId: GAME })).perfis.find(x => x.gerenciador === 'jogo');
  assert.deepEqual(p.mods.map(m => m.nome), ['Avulso']);
});

// ---------- depois de adotar (revisão de 22/12/2026) ----------

async function adotado(t, files = {}) {
  const l = await lab(t);
  await write(l.gameDir, { ...instalados, ...files });
  l.perfis = (await l.imp.scan({ gameId: GAME })).perfis.map(p => p.id);
  l.adotar = () => l.imp.run({ gameId: GAME, perfis: l.perfis });
  l.mod = async name => (await l.mods.getState(GAME)).mods.find(m => m.name.startsWith(name));
  l.liga = async (name, enabled) => l.mods.toggleMod({ gameId: GAME, modId: (await l.mod(name)).id, enabled });
  l.ler = rel => fsp.readFile(path.join(l.gameDir, rel), 'utf8').catch(e => e.code);
  await l.adotar();
  return l;
}

test('adotado e editado depois: desligar guarda a edição, religar devolve ela', async t => {
  const l = await adotado(t);
  await write(l.gameDir, { 'BepInEx/config/BepInEx.cfg': 'ajuste meu', 'BepInEx/plugins/Mapa.dll': 'MAPA' }); // o segundo tem o mesmo tamanho
  for (const [nome, rel, v] of [['Configurações', 'BepInEx/config/BepInEx.cfg', 'ajuste meu'], ['Mapa', 'BepInEx/plugins/Mapa.dll', 'MAPA']]) {
    await l.liga(nome, false);
    assert.equal(await l.ler(rel), 'ENOENT');
    await l.liga(nome, true);
    assert.equal(await l.ler(rel), v);
    // religado, vira hardlink: o jogo que grava trocando o arquivo desfaz o vínculo
    await fsp.rm(path.join(l.gameDir, rel));
    await write(l.gameDir, { [rel]: `${v} 2` });
    await l.liga(nome, false);
    await l.liga(nome, true);
    assert.equal(await l.ler(rel), `${v} 2`);
  }
});

test('adotar de novo com outro mod por cima não perde o arquivo coberto', async t => {
  const l = await adotado(t);
  const src = path.join(l.root, 'por-cima');
  await write(src, { 'BepInEx/plugins/Vida/Vida.dll': 'outro', 'BepInEx/plugins/X/x.dll': 'x' });
  await l.mods.addMod({ gameId: GAME, mode: 'folder', sourcePath: src, name: 'Por cima' });
  await l.liga('Por cima', true);
  assert.equal(await l.ler('BepInEx/plugins/Vida/Vida.dll'), 'outro');
  await write(l.gameDir, { 'BepInEx/plugins/Vida/novo.png': 'n' });
  assert.equal((await l.adotar()).substituidos, 1);
  await l.liga('Por cima', false);
  assert.equal(await l.ler('BepInEx/plugins/Vida/Vida.dll'), 'vida');
  assert.equal(await l.ler('BepInEx/plugins/Vida/novo.png'), 'n');
});

test('adotado desligado: o que aparecer no lugar entra à parte, sem apagar a cópia guardada', async t => {
  const l = await adotado(t);
  await l.liga('Mapa', false);
  await write(l.gameDir, { 'BepInEx/plugins/Mapa.dll': 'novo' });
  const r = await l.adotar();
  assert.deepEqual([r.importados, r.substituidos], [1, 0]);
  assert.deepEqual(r.state.mods.filter(m => m.name === 'Mapa').map(m => m.enabled).sort(), [false, true]);
});

test('DLL da raiz sem o BepInEx instalado é do jogo e não vira mod', async t => {
  const { gameDir, imp } = await lab(t);
  await write(gameDir, { 'version.dll': 'do jogo', 'Mods/A/a.txt': 'a' });
  const [p] = (await imp.scan({ gameId: GAME })).perfis;
  assert.deepEqual(p.mods.map(m => m.nome), ['A']);
});

test('a pasta do jogo não entra junto com outro perfil', async t => {
  const { appData, gameDir, imp, listed } = await lab(t);
  await write(r2Dir(appData), r2Files);
  await write(gameDir, instalados);
  const perfis = (await imp.scan({ gameId: GAME })).perfis.map(p => p.id);
  assert.equal(perfis.length, 2);
  await assert.rejects(imp.run({ gameId: GAME, perfis }), /sozinho/);
  assert.deepEqual(await listed(), []);
});

test('remover adotado manda a cópia para a Lixeira; se ela recusar, o mod fica', async t => {
  const l = await adotado(t);
  const lixo = [];
  let recusa = true;
  const mods = createModsManager({ dataDir: path.join(l.root, 'data'), getGameDir: async () => l.gameDir, trashItem: async f => { if (recusa) throw new Error('sem lixeira'); lixo.push(await tree(f)); } });
  const id = (await l.mod('Mapa')).id;
  assert.equal((await l.mod('Mapa')).adotado, true);
  await assert.rejects(mods.removeMod({ gameId: GAME, modId: id }), /sem lixeira/);
  assert.deepEqual([(await l.mod('Mapa')).enabled, await l.ler('BepInEx/plugins/Mapa.dll')], [false, 'ENOENT']);
  recusa = false;
  await mods.removeMod({ gameId: GAME, modId: id });
  assert.equal(lixo[0]['BepInEx/plugins/Mapa.dll'], 'mapa');
  assert.equal(await l.mod('Mapa'), undefined);
});

test('link para fora do jogo e do Vortex não é seguido, e registro com caminho de rede é ignorado', async t => {
  const { root, gameDir, imp } = await lab(t);
  await write(root, { 'Documentos/senha.txt': 'segredo', 'staging/__vortex_staging_folder': '{}', 'staging/M/m.dll': 'm' });
  await write(gameDir, {
    'Mods/A/a.txt': 'a',
    'Mods/vortex.deployment.json': JSON.stringify({ stagingPath: '\\\\servidor\\x', targetPath: gameDir, files: [] }),
    'vortex.deployment.b.json': JSON.stringify({ stagingPath: path.join(root, 'staging'), targetPath: gameDir, files: [{ source: 'M' }] })
  });
  const real = fsp.realpath, rd = fsp.readdir;
  // criar link exige privilégio no Windows: simula os dois links na leitura da pasta
  const alvo = { 'n.txt': path.join(root, 'Documentos', 'senha.txt'), 'm.dll': path.join(root, 'staging', 'M', 'm.dll') };
  t.mock.method(fsp, 'readdir', async (d, o) => {
    const r = await rd(d, o);
    if (o && o.withFileTypes && path.resolve(d) === path.join(gameDir, 'Mods', 'A')) for (const name of Object.keys(alvo)) r.push({ name, isDirectory: () => false, isFile: () => false, isSymbolicLink: () => true });
    return r;
  });
  t.mock.method(fsp, 'realpath', async f => real(path.dirname(f) === path.join(gameDir, 'Mods', 'A') && alvo[path.basename(f)] ? alvo[path.basename(f)] : f));
  const s = await imp.scan({ gameId: GAME });
  const p = s.perfis.find(x => x.gerenciador === 'jogo');
  assert.deepEqual(p.mods.map(m => [m.nome, m.arquivos]), [['A', 2]], 'a.txt e o link do Vortex');
  assert.equal(s.perfis.filter(x => x.gerenciador === 'vortex').length, 1);
});

test('id de perfil é opaco; travas e disco cheio valem; falha na ativação deixa tudo importado e desligado', async t => {
  const { appData, gameDir, flags, imp, listed } = await lab(t);
  const dir = r2Dir(appData);
  await write(dir, r2Files);
  for (const id of [dir, '../x', '']) await assert.rejects(imp.run({ gameId: GAME, perfis: [id] }), /Perfil não encontrado/);
  const perfis = [(await imp.scan({ gameId: GAME })).perfis[0].id];
  flags.running = true;
  await assert.rejects(imp.run({ gameId: GAME, perfis }), /Feche o jogo/);
  flags.running = false;
  flags.owner = false;
  await assert.rejects(imp.run({ gameId: GAME, perfis }), /conta principal/);
  flags.owner = true;
  flags.free = 10;
  await assert.rejects(imp.run({ gameId: GAME, perfis }), /Falta espaço/);
  flags.free = Infinity;
  assert.deepEqual(await listed(), []);

  await fsp.mkdir(path.join(gameDir, 'BepInEx/plugins/Autor-Mapa/Mapa.dll'), { recursive: true });
  const r = await imp.run({ gameId: GAME, perfis });
  assert.match(r.erroAtivacao, /conflito com pasta/);
  assert.equal(r.ativados, 0);
  assert.ok((await listed()).length === 4 && (await listed()).every(m => !m[1]));
  assert.deepEqual(await tree(gameDir), { 'Hollow Knight Silksong.exe': 'exe' });
});

test('mods.yml e doorstop_config.ini', () => {
  assert.deepEqual(parseModsYml(yml([['A-B', [1, 0, 2], false]])), [{ pacote: 'A-B', nome: 'B', versao: '1.0.2', ativo: false }]);
  assert.deepEqual(parseModsYml('[]'), []);
  assert.deepEqual(parseModsYml('{{{ nada'), []);

  const perfil = 'C:\\Users\\x\\r2\\profiles\\P';
  const has = rel => rel.toLowerCase() === 'bepinex/core/bepinex.preloader.dll';
  assert.deepEqual(fixDoorstopConfig(INI, perfil, has), { text: INI, changed: false, okTarget: true });
  const abs = INI.replace('BepInEx\\core', `${perfil}\\BepInEx\\core`).replace('enabled = true', 'enabled = false').replace('override =', `override = "${perfil}\\libs"`);
  const fixed = fixDoorstopConfig(abs, perfil, has);
  assert.equal(fixed.text, INI.replace('override =', 'override = libs'));
  assert.match(fixDoorstopConfig('[UnityDoorstop]\nenabled=true\ntargetAssembly=D:\\outro\\X.dll\n', perfil, has).text, /targetAssembly=BepInEx\\core\\BepInEx\.Preloader\.dll/);
  assert.equal(fixDoorstopConfig(INI, perfil, () => false).okTarget, false);
});

// ---------- pasta escolhida à mão (fatia 4) ----------

async function pickLab(t) {
  const l = await lab(t);
  const dialog = { path: '', calls: [] };
  const make = () => createModsImport({
    mods: l.mods, getTitle: () => 'Hollow Knight: Silksong', appData: l.appData, dataDir: path.join(l.root, 'data'), freeSpace: async () => Infinity,
    openDialog: async (_win, opts) => { dialog.calls.push(opts); return dialog.path ? { canceled: false, filePaths: [dialog.path] } : { canceled: true, filePaths: [] }; }
  });
  const data = path.join(l.root, 'Outro disco', 'r2');
  const profile = path.join(data, 'HollowKnightSilksong', 'profiles', 'Meu');
  await write(profile, r2Files);
  await write(path.join(data, 'LethalCompany', 'profiles', 'Outro'), r2Files);
  return { ...l, dialog, make, data, profile };
}

test('escolher pasta: aceita a de dados, a do jogo, a profiles e a de um perfil, sem alterar nada nela', async t => {
  const { dialog, make, data, profile, root } = await pickLab(t);
  const before = await tree(data);
  for (const dir of [data, path.join(data, 'HollowKnightSilksong'), path.dirname(profile), profile]) {
    await fsp.rm(path.join(root, 'data', 'mods-import.json'), { force: true });
    dialog.path = dir;
    const r = await make().pickRoot({ gameId: GAME });
    assert.equal(r.ok, true, dir);
    assert.deepEqual(r.perfis.map(p => [p.nome, p.suportado]), [['Meu', true]], dir);
    assert.deepEqual(Object.keys(r).sort(), Object.keys(await make().scan({ gameId: GAME })).sort(), 'mesmo formato do scan');
  }
  assert.deepEqual(await tree(data), before);
  assert.deepEqual(dialog.calls[0].properties, ['openDirectory']);
});

test('escolher pasta: a escolha fica gravada para este jogo, sem repetir, e o perfil importa', async t => {
  const { dialog, make, data, profile, root, listed } = await pickLab(t);
  assert.equal((await make().scan({ gameId: GAME })).perfis.length, 0, 'fora do lugar padrão não acha sozinho');
  dialog.path = data;
  await make().pickRoot({ gameId: GAME });
  await make().pickRoot({ gameId: GAME });
  dialog.path = profile;
  await make().pickRoot({ gameId: GAME });
  const saved = JSON.parse(await fsp.readFile(path.join(root, 'data', 'mods-import.json'), 'utf8'));
  assert.equal(saved.pastas.length, 2);
  const again = make(); // outra abertura do app
  const s = await again.scan({ gameId: GAME });
  assert.equal(s.perfis.length, 1, 'a mesma pasta por dois caminhos é um perfil só');
  assert.equal((await again.run({ gameId: GAME, perfis: [s.perfis[0].id] })).ok, true);
  assert.ok((await listed()).length >= 3);
});

test('escolher pasta: cancelar não grava, pasta sem perfil explica, e só a conta principal escolhe', async t => {
  const { dialog, make, root, flags, gameDir } = await pickLab(t);
  assert.deepEqual(await make().pickRoot({ gameId: GAME }), { ok: false, canceled: true });
  dialog.path = gameDir;
  await assert.rejects(make().pickRoot({ gameId: GAME }), /Nenhum perfil deste jogo nessa pasta/);
  await assert.rejects(fsp.stat(path.join(root, 'data', 'mods-import.json')), { code: 'ENOENT' });
  const n = dialog.calls.length;
  flags.owner = false;
  await assert.rejects(make().pickRoot({ gameId: GAME, dir: root }));
  assert.equal(dialog.calls.length, n, 'nem abre o diálogo');
});

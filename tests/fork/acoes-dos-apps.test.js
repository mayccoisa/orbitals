'use strict';
// Botões de música, Discord, mods, anotações, emuladores, atualização, repacks e nuvem que nenhum teste executava.
// Rede, janelas e programas são falsos: nada sai deste PC e nada abre.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-apps-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const json = (corpo, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => corpo, text: async () => JSON.stringify(corpo) });

function telaFalsa() {
  const v = { limites: null, feitos: [], volta: true };
  v.janela = { contentView: { addChildView() {}, removeChildView() {} }, isDestroyed: () => false };
  v.View = class {
    constructor() {
      this.webContents = { isDestroyed: () => false, setUserAgent() {}, setWindowOpenHandler() {}, on() {}, close() {}, reload: () => v.feitos.push('recarregar'),
        loadURL: async u => { v.feitos.push(u); }, navigationHistory: { canGoBack: () => v.volta, goBack: () => v.feitos.push('voltar') } };
    }
    setBounds(b) { v.limites = b; } setVisible() {}
  };
  return v;
}
for (const [nome, arquivo, fabrica, abrir, mover, navegar] of [
  ['YouTube Music', 'music-hub', 'createMusicHubManager', 'ytShow', 'ytBounds', 'ytNav'],
  ['Discord', 'discord-hub', 'createDiscordHubManager', 'webShow', 'webBounds', 'webNav']]) {
  test(`${nome}: a página acompanha o tamanho da janela, volta, recarrega e vai ao início`, t => {
    const v = telaFalsa(), m = require('../../main/fork/' + arquivo)[fabrica]({ dataDir: pasta(t), getWin: () => v.janela, WebContentsView: v.View });
    t.after(() => m.dispose());
    assert.deepEqual(m[navegar]('reload'), { ok: false }, 'sem página aberta não há o que recarregar');
    m[mover]({ x: 1, y: 1, width: 500, height: 500 });
    assert.equal(v.limites, null);
    m[abrir]({ x: 0, y: 0, width: 800, height: 600 });
    m[mover]({ x: 10, y: 20, width: 900, height: 700 });
    assert.deepEqual(v.limites, { x: 10, y: 20, width: 900, height: 700 });
    v.feitos.length = 0;
    m[navegar]('back'); m[navegar]('reload'); m[navegar]('home'); m[navegar]('qualquer');
    assert.equal(v.feitos.length, 3);
    assert.deepEqual(v.feitos.slice(0, 2), ['voltar', 'recarregar']);
    assert.match(v.feitos[2], /^https:\/\/(music\.youtube|discord)\.com/);
    v.volta = false; m[navegar]('back');
    assert.equal(v.feitos.length, 3, 'sem página anterior, voltar não faz nada');
  });
}

test('Spotify: busca, tela inicial e desconectar', async t => {
  const dados = pasta(t), pedidos = [];
  const { createMusicHubManager } = require('../../main/fork/music-hub');
  const faixa = { id: '1', name: 'Faixa', uri: 'spotify:track:1', artists: [{ name: 'Banda' }], duration_ms: 1000 };
  const busca = async u => { pedidos.push(u);
    if (u.includes('/search')) return json({ tracks: { items: [faixa, null] }, playlists: { items: [{ id: 'p', name: 'Lista', uri: 'spotify:playlist:p', tracks: { total: 3 } }] } });
    if (u.endsWith('/me/player')) return json({ is_playing: true, item: faixa, device: { id: 'd', name: 'TV', volume_percent: 40 } });
    return json({ items: [], devices: [{ id: 'd', name: 'TV', is_active: true }] }); };
  const vazio = createMusicHubManager({ dataDir: dados, fetch: busca });
  t.after(() => vazio.dispose());
  assert.equal((await vazio.spotifyOverview()).connected, false);
  assert.equal(pedidos.length, 0, 'sem conta ligada nada vai para a rede');
  assert.deepEqual(await vazio.spotifySearch('  '), { tracks: [], playlists: [] });

  fs.writeFileSync(path.join(dados, 'music-hub.json'), JSON.stringify({ spotifyClientId: 'teste', tokensPlain: JSON.stringify({ accessToken: 'ficticio', refreshToken: 'ficticio', expiresAt: Date.now() + 9e6 }) }));
  const m = createMusicHubManager({ dataDir: dados, fetch: busca });
  t.after(() => m.dispose());
  const inicio = await m.spotifyOverview();
  assert.deepEqual([inicio.playback.title, inicio.playback.artist, inicio.playback.volumePct, inicio.devices[0].active], ['Faixa', 'Banda', 40, true]);
  const r = await m.spotifySearch('a & b');
  assert.ok(pedidos.at(-1).endsWith('q=a%20%26%20b'));
  assert.deepEqual([r.tracks.length, r.tracks[0].title, r.playlists[0].tracksTotal], [1, 'Faixa', 3]);
  await m.spotifyDisconnect();
  assert.equal((await m.spotifyOverview()).connected, false);
  assert.doesNotMatch(fs.readFileSync(path.join(dados, 'music-hub.json'), 'utf8'), /ficticio/, 'a chave some do disco');
});

test('YouTube Music do PC: buscar, tocar lista e parear falam só com o programa local', async t => {
  const { createMusicHubManager } = require('../../main/fork/music-hub');
  const pedidos = [], sites = [];
  const m = createMusicHubManager({ dataDir: pasta(t), openExternal: async u => { sites.push(u); },
    fetch: async (u, o) => { pedidos.push(String(u)); return json({ accessToken: 'ficticio', contents: {} }, 200, o); } });
  t.after(() => m.dispose());
  await m.ytLocalSearch('banda').catch(e => assert.ok(!(e instanceof TypeError), e.stack));
  await m.ytLocalPlayPlaylist({ playlistId: 'PL1234567890', title: 'Lista' }).catch(e => assert.ok(!(e instanceof TypeError), e.stack));
  await m.ytLocalPair().catch(e => assert.ok(!(e instanceof TypeError), e.stack));
  assert.ok(pedidos.length > 0);
  for (const p of pedidos) assert.match(p, /^http:\/\/127\.0\.0\.1:/);
  await assert.rejects(m.openYtClientSite('outro'), /desconhecido/);
  await m.openYtClientSite('pear');
  assert.match(sites[0], /^https:\/\//);
});

test('abrir Discord e YouTube Music: usa o programa instalado e avisa quando não há', async t => {
  const { createCompanionInstaller } = require('../../main/fork/companion-apps');
  const local = pasta(t), abertos = [];
  const apps = createCompanionInstaller({ env: { LOCALAPPDATA: local, APPDATA: local }, spawn: (exe, args) => { abertos.push([path.basename(exe), args]); return { unref() {} }; } });
  await assert.rejects(async () => apps.launchDiscord(), /não está instalado/);
  await assert.rejects(async () => apps.launchPear(), /não está instalado/);
  for (const f of ['Discord/Update.exe', 'Programs/youtube-music/YouTube Music.exe']) { fs.mkdirSync(path.dirname(path.join(local, f)), { recursive: true }); fs.writeFileSync(path.join(local, f), 'MZ'); }
  apps.launchDiscord();
  await apps.launchPear({ background: true });
  assert.deepEqual(abertos, [['Update.exe', ['--processStart', 'Discord.exe']], ['YouTube Music.exe', ['--start-in-tray']]]);
});

test('páginas de download abrem só o endereço oficial', async t => {
  const sites = [], openExternal = async u => { sites.push(u); };
  const d = require('../../main/fork/discord-hub').createDiscordHubManager({ dataDir: pasta(t), openExternal });
  t.after(() => d.dispose());
  await d.openDevPortal();
  await require('../../main/fork/video-recorder').createVideoRecorder({ dataDir: pasta(t), openExternal }).openDownloadPage();
  assert.match(sites[0], /^https:\/\/discord\.com\/developers/);
  assert.match(sites[1], /^https:\/\//);
});

test('mods: escolher a pasta de preparo e a pasta do jogo', async t => {
  const { createModsManager } = require('../../main/fork/mods');
  const preparo = pasta(t), jogo = pasta(t);
  let escolha = { canceled: true, filePaths: [] }, dono = true;
  fs.writeFileSync(path.join(jogo, 'jogo.exe'), 'MZ');
  const m = createModsManager({ dataDir: pasta(t), openDialog: async () => escolha, isOwner: async () => dono });
  assert.deepEqual(await m.pickStagingDir(), { ok: false, canceled: true });
  assert.deepEqual(await m.pickGameDir({ gameId: 'g1' }), { ok: false, canceled: true });
  escolha = { canceled: false, filePaths: [preparo] };
  assert.equal((await m.pickStagingDir()).config.stagingDir, path.resolve(preparo));
  escolha = { canceled: false, filePaths: [jogo] };
  assert.ok(JSON.stringify(await m.pickGameDir({ gameId: 'g1' })).includes(JSON.stringify(jogo).slice(1, -1)));
  dono = false;
  await assert.rejects(m.pickStagingDir(), /conta principal/);
});

test('anotações: imagem escolhida é copiada, respeita o limite e recusa outro tipo de arquivo', async t => {
  const { createGameNotesManager } = require('../../main/fork/game-notes');
  const dados = pasta(t), origem = pasta(t);
  const f = n => { const p = path.join(origem, n); fs.writeFileSync(p, n); return p; };
  const m = createGameNotesManager({ dataDir: dados, fileUrl: p => 'bsfile:' + p, openDialog: async () => ({ canceled: false, filePaths: [f('a.png'), f('b.exe'), f('c.jpg')] }) });
  const r = await m.pickImages({ gameId: 'g1' });
  assert.equal(r.images.length, 2);
  for (const i of r.images) assert.ok(i.path.startsWith(path.join(dados, 'game-notes-media')) && fs.existsSync(i.path));
  assert.deepEqual((await m.pickImages({ gameId: 'g1', currentCount: 999 })).images, []);
});

test('emuladores: procurar versão nova e recusar atualizar sem o programa apontado', async t => {
  const { createEmuDownload } = require('../../main/fork/emu-download');
  const ed = createEmuDownload({ dataDir: pasta(t), docsDir: pasta(t), platform: 'win32', fetchFn: async () => { throw new Error('sem rede'); } });
  assert.equal((await ed.checkUpdate('../x', '')).supported, false);
  const r = await ed.checkUpdate('cemu', '');
  assert.deepEqual([r.supported, r.updateAvailable], [true, false], 'sem internet não promete versão nova');
  assert.ok(r.error);
  await assert.rejects(ed.updateInPlace('cemu', ''), /Aponte o executável/);
  await assert.rejects(ed.updateInPlace('nao-existe', ''), /não possui|desconhecido/);
});

test('atualização: lista de novidades e cancelar sem download em curso', async t => {
  const { createAutoUpdaterManager } = require('../../main/fork/auto-updater');
  const appRoot = pasta(t);
  fs.writeFileSync(path.join(appRoot, 'CHANGELOG.md'), '# Changelog\n\n## [1.2.0] - 2026-01-02\n\n- Novidade dois\n\n## [1.1.0] - 2026-01-01\n\n- Novidade um\n');
  const u = createAutoUpdaterManager({ dataDir: pasta(t), appRoot, currentVersion: '1.1.0', siteManifestUrl: '' });
  const c = await u.getChangelog();
  assert.deepEqual([c.currentVersion, c.latestVersion, c.hasUpdate, c.entries.map(e => e.version)], ['1.1.0', '1.1.0', false, ['1.2.0', '1.1.0']]);
  assert.equal(typeof u.cancelDownload(), 'object');
});

test('repacks: carregar mais junta sem repetir, abrir o detalhe e recusar imagem de endereço interno', async t => {
  const { createRepackHubManager } = require('../../main/fork/repack-hub');
  const pedidos = [];
  const item = n => `<article class="post"><h1 class="entry-title"><a href="https://fitgirl-repacks.site/jogo-${n}/">Jogo ${n}</a></h1><div class="entry-content">Repack Size: 1 GB</div></article>`;
  let paginas = 0;
  const bom = createRepackHubManager({ dataDir: pasta(t), autoSeedPlaynite: false, fetcher: async url => ({ status: 200, finalUrl: url, html: item(++paginas) }) });
  await bom.getFeed({ source: 'fitgirl', force: true });
  const mais = await bom.loadMore({ source: 'fitgirl' });
  // 24/12/2026: a resposta voltava só com { addedCount } e o botão "Carregar mais" não mudava nada na tela
  assert.deepEqual([mais.ok, mais.items.length, mais.counts.fitgirl, mais.addedCount], [true, 3, 3, 2]);

  const m = createRepackHubManager({ dataDir: pasta(t), autoSeedPlaynite: false, fetcher: async url => { pedidos.push(url); throw new Error('fora do ar'); } });
  const r = await m.loadMore({ source: 'fitgirl' });
  assert.ok(pedidos.length >= 1);
  assert.match(JSON.stringify(r), /fora do ar/, 'site fora do ar vira aviso, não tela quebrada');
  assert.equal((await m.getItemDetail({ id: 'fitgirl:x' })).ok, true, 'sem endereço devolve o que já tinha');
  await assert.rejects(m.getItemDetail({ id: 'fitgirl:x', url: 'https://fitgirl-repacks.site/x/' }), /fora do ar/);
  for (const u of ['', 'http://127.0.0.1/a.png', 'file:///c:/a.png']) assert.equal((await m.cacheImage(u)).ok, false);
});

test('imagens: buscar capa pede o nome, e arte do PC só aceita imagem', async t => {
  const { createImageSearch } = require('../../main/fork/image-search');
  const dados = pasta(t), avisos = [];
  const s = createImageSearch({ dataDir: dados, log() {}, saveCover: async () => ({ ok: true }), onArt: (...a) => avisos.push(a) });
  assert.match((await s.search('g1', ' ', 'cover')).error || '', /Escreva o nome|desconhecido/);
  assert.equal((await s.search('g1', 'nome', 'outro')).ok, false);
  assert.deepEqual(await s.page(0), { ok: true, items: [], more: false });
  const png = path.join(dados, 'a.png'), ruim = path.join(dados, 'b.png');
  fs.writeFileSync(png, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]));
  fs.writeFileSync(ruim, 'isto é texto');
  assert.deepEqual(await s.saveLocalArt('g1', 'hero', png), { ok: true, kind: 'hero' });
  assert.equal((await s.saveLocalArt('g1', 'hero', ruim)).ok, false);
  assert.equal((await s.saveLocalArt('g1', 'outra', png)).ok, false);
  assert.ok(avisos.length <= 1);
});

test('nuvem: testar a chave, sincronizar e cancelar login falam só com o servidor da conta', async t => {
  const { createHubSyncManager } = require('../../main/fork/hub-sync');
  const pedidos = [];
  const base = { currentVersion: '1.0.0', autoImportPlaynite: false, hardwareProbe: async () => ({}) };
  const semConta = createHubSyncManager({ ...base, dataDir: pasta(t), httpClient: async u => { pedidos.push(u); return { status: 200, text: '' }; } });
  t.after(() => semConta.stop && semConta.stop());
  assert.equal(semConta.contaId(), '');
  assert.equal((await semConta.syncNow({})).ok, false);
  assert.equal(pedidos.length, 0, 'sem conta ligada nada sai deste PC');
  assert.deepEqual(semConta.cancelPendingLogin(), { ok: true });

  const m = createHubSyncManager({ ...base, dataDir: pasta(t), testHub: { url: 'http://127.0.0.1:9', key: 'chave-ficticia' },
    httpClient: async u => { pedidos.push(u); return { status: 200, text: JSON.stringify({ ok: true, aparelho: 'TV da sala' }) }; } });
  t.after(() => m.stop && m.stop());
  const r = await m.testConnection();
  assert.deepEqual([r.ok, r.deviceName], [true, 'TV da sala']);
  assert.match(m.contaId(), /^[0-9a-f]{16}$/);
  assert.equal((await m.steamExchange(true)).aparelho, 'TV da sala');
  await m.syncNow({});
  assert.ok(pedidos.length >= 3);
  for (const p of pedidos) assert.match(p, /^http:\/\/127\.0\.0\.1:9\//);
  assert.equal(m.importFromPlaynite({ customDir: '' }).ok, false);
});

test('loja e notícias: usam o que já está guardado, sem ir à internet', async t => {
  const real = globalThis.fetch; let rede = 0;
  globalThis.fetch = async () => { rede++; throw new Error('sem rede'); };
  t.after(() => { globalThis.fetch = real; });
  const loja = pasta(t);
  fs.writeFileSync(path.join(loja, 'store-config.json'), JSON.stringify({ steamId: '' }));
  const s = require('../../main/fork/store').createStoreManager({ dataDir: loja, log() {}, getSteamPath: () => '' });
  const cfg = s.getConfig();
  fs.writeFileSync(path.join(loja, 'store-cache.json'), JSON.stringify({ steamId: cfg.steamId, updatedAt: Date.now(), marca: 'guardado' }));
  assert.equal((await s.getStoreData()).marca, 'guardado');
  const noticias = require('../../main/fork/news'), pn = pasta(t);
  noticias.init({ userDataDir: pn });
  fs.writeFileSync(path.join(pn, 'news-cache.json'), JSON.stringify({ fetchedAt: Date.now(), items: [{ id: '1', title: 'Lançamento do jogo', url: 'https://exemplo.com/1', source: 'Site', publishedAt: Date.now(), image: 'https://exemplo.com/a.png' }] }));
  const n = await noticias.getNews();
  assert.deepEqual([n.cached, n.items.length, n.items[0].image], [true, 1, ''], 'imagem de fora não entra na tela');
  assert.equal(rede, 0);
});

test('recompilações: situação antes de qualquer atualização', async t => {
  const u = require('../../main/fork/recomp-updater').createRecompUpdater({ dataDir: pasta(t) });
  assert.deepEqual([u.getStatus().running, u.getStatus().phase], [false, 'idle']);
  const l = require('../../main/fork/recomp-launcher').createRecompLauncher({ root: '', dataDir: pasta(t), setTimer: () => null, clearTimer() {} });
  assert.deepEqual(l.pending(), []);
  assert.equal(typeof (typeof l.libraryDir === 'function' ? l.libraryDir() : l.libraryDir), 'string');
});

test('gravação: o mesmo botão liga e desliga, e o vídeo é fechado direito', async t => {
  const cp = require('node:child_process'), { EventEmitter } = require('node:events'), real = cp.spawn, id = require.resolve('../../main/fork/video-recorder');
  const dados = pasta(t), saida = pasta(t), abertos = []; // gravador falso: nenhuma tela é gravada e nada é baixado
  fs.mkdirSync(path.join(dados, 'tools')); fs.writeFileSync(path.join(dados, 'tools', 'ffmpeg.exe'), 'MZ');
  cp.spawn = (exe, args) => { const c = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {}; c.ordens = [];
    c.stdin = { write: s => { c.ordens.push(s); setImmediate(() => c.emit('exit', 0)); } }; abertos.push({ exe, args, c }); return c; };
  delete require.cache[id];
  t.after(() => { cp.spawn = real; delete require.cache[id]; });
  const r = require(id).createVideoRecorder({ dataDir: dados, getOutputDir: () => saida, startAudioCapture: async () => null });
  const liga = await r.toggle({ gameName: 'Jogo', encoder: 'libx264', source: 'gdigrab' });
  assert.deepEqual([liga.ok, r.getState().recording, abertos.length], [true, true, 1]);
  assert.equal(path.dirname(liga.file), saida);
  const para = await r.toggle({});
  assert.deepEqual([para.wasRecording, para.file, r.getState().recording, abertos.length], [true, liga.file, false, 1]);
  assert.deepEqual(abertos[0].c.ordens, ['q\n'], 'pede para o gravador terminar o arquivo, em vez de matar');
});

test('app de abertura do modo Console: adicionar duas vezes não repete', t => {
  const { createConsoleBootManager } = require('../../main/fork/console-boot');
  const m = createConsoleBootManager({ dataDir: pasta(t), platform: 'win32', argv: [], startupAppsDelayMs: 3600000, log() {},
    registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} }, explorerAdapter: { isShellRunning: async () => true }, spawnFn: () => { throw new Error('nada pode abrir'); } });
  t.after(() => m.dispose && m.dispose());
  m.addCustomStartupApp({ name: 'App', path: 'C:\\Apps\\app.exe' });
  assert.equal(m.addCustomStartupApp({ name: 'App', path: 'C:\\APPS\\APP.EXE' }).length, 1);
  assert.throws(() => m.addCustomStartupApp({}), /executável válido/);
});

test('aviso de conquista: abre uma janela sem foco e respeita o aviso desligado', async t => {
  const id = require.resolve('electron'), antes = require.cache[id], janelas = [];
  class Janela { constructor(o) { this.o = o; this.webContents = { setWindowOpenHandler() {}, on() {} }; janelas.push(this); }
    setIgnoreMouseEvents() {} setAlwaysOnTop() {} on() {} async loadFile() {} isDestroyed() { return !!this.fim; } destroy() { this.fim = true; } close() { this.fim = true; } showInactive() { this.vista = true; } show() { throw new Error('roubaria o foco'); } }
  require.cache[id] = { id, filename: id, loaded: true, exports: { BrowserWindow: Janela, screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }) } } };
  t.after(() => { if (antes) require.cache[id] = antes; else delete require.cache[id]; });
  const aviso = require('../../main/fork/achievement-toast').createAchievementToast({ getWindow: () => null });
  t.after(() => aviso.dispose());
  const ev = ligado => ({ type: 'unlock', game: { title: 'Jogo', total: 2 }, achievement: { name: 'Primeira', rarity: 10 }, settings: { toastEnabled: ligado } });
  aviso.push(ev(false));
  await new Promise(r => setTimeout(r, 30));
  assert.equal(janelas.length, 0);
  aviso.push(ev(true));
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual([janelas.length, janelas[0].vista, janelas[0].o.focusable], [1, true, false]);
});

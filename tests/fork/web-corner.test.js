'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createCorner, cleanPrefs, place } = require('../../main/fork/web-corner');
const { createWebApps } = require('../../main/fork/web-apps');
const nav = require('../../main/fork/web-nav');
const guia = require('../../renderer/fork/guide/corner');
const { webAction, BUILT_IN } = require('../../renderer/fork/theme/apps-rules');

const TELA = { x: 1920, y: 0, width: 1920, height: 1080 };
function janela(nome) {
  const w = Object.assign(new EventEmitter(), { nome, morta: false, visivel: false, chamadas: [], isDestroyed: () => w.morta, isVisible: () => w.visivel, getBounds: () => TELA,
    getContentBounds: () => (w.area ? { width: w.area.width, height: w.area.height } : { width: 1920, height: 1080 }), webContents: Object.assign(new EventEmitter(), { setBackgroundThrottling: v => { w.dorme = v; }, focus: () => { w.chamadas.push('foco'); } }) });
  w.contentView = { filhos: [], addChildView(v) { this.filhos.push(v); }, removeChildView(v) { this.filhos = this.filhos.filter(x => x !== v); } };
  for (const m of ['setAlwaysOnTop', 'moveTop', 'setIgnoreMouseEvents', 'setContentProtection', 'focus', 'show']) w[m] = (...a) => w.chamadas.push(m + (a.length ? ':' + a[0] : ''));
  w.setBounds = b => { w.area = b; w.emit('resize'); }; w.showInactive = () => { w.visivel = true; }; w.hide = () => { w.visivel = false; }; w.destroy = () => { w.morta = true; };
  return w;
}
function bancada(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-canto-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const b = { dir, main: janela('orbitals'), eventos: [], uso: [], video: { playing: true }, url: 'https://www.youtube.com/tv#/watch?v=1', volume: 'da página', tocou: 0, urls: [] };
  class BrowserWindow { constructor(o) { b.opcoes = o; b.mini = janela('canto'); return b.mini; } }
  const electron = () => ({ BrowserWindow, screen: { getDisplayMatching: () => ({ bounds: TELA }), getPrimaryDisplay: () => ({ bounds: TELA }) } });
  class View {
    constructor() {
      const wc = this.webContents = Object.assign(new EventEmitter(), {
        session: Object.assign(new EventEmitter(), { setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, webRequest: { onHeadersReceived() {} } }),
        isDestroyed: () => !!wc.morto, close: () => { wc.morto = true; }, setUserAgent() {}, getUserAgent: () => 'x', setWindowOpenHandler() {}, getURL: () => b.url,
        loadURL: async u => { b.urls.push(u); }, insertCSS: async () => '', navigationHistory: { canGoBack: () => false }, debugger: { isAttached: () => true, sendCommand: async (m, p) => { if (m === 'Input.dispatchMouseEvent') (b.ratos ||= []).push([p.type, p.x, p.y]); } },
        executeJavaScriptInIsolatedWorld: async (_w, [{ code }]) => {
          const [, nome, arg] = /^\(function (\w+)[^]*\)\(([^]*?)\)$/.exec(code) || [];
          if (nome === 'pageVideo') return b.video;
          if (nome === 'pageCursor') return arg && arg !== 'null' && arg !== 'undefined' ? { x: 50, y: 40, fx: 0.5, fy: 0.5 } : null;
          if (nome === 'pageMedia') { b.tocou++; const que = JSON.parse(arg); if (b.video) b.video.playing = que === 'play' ? true : que === 'pause' ? false : !b.video.playing; return true; }
          if (nome === 'pageVolume') b.volume = arg === '' || arg === 'null' ? 'da página' : Number(arg);
          return null;
        }
      });
      b.view = this;
    }
    setBackgroundColor() {} setBounds(x) { this.bounds = x; } setVisible(v) { this.visivel = v; }
  }
  b.canto = createCorner({ dataDir: dir, electron });
  b.web = createWebApps({ getWin: () => b.main, WebContentsView: View, corner: b.canto, onChanged: e => b.eventos.push(e.state), onUse: (id, on) => b.uso.push([id, on]) });
  b.abre = async (id = 'youtube') => { await b.web.open({ id }); b.view.webContents.emit('dom-ready'); };
  return b;
}

test('o vídeo muda de janela sem recarregar, sem foco, sem clique e fora das capturas', async t => {
  const b = bancada(t);
  await b.abre();
  b.main.chamadas.length = 0;
  assert.deepEqual(await b.web.toCorner(), { ok: true });
  assert.deepEqual([b.opcoes.focusable, b.opcoes.skipTaskbar, b.opcoes.frame], [false, true, false]);
  assert.deepEqual([b.main.contentView.filhos.length, b.mini.contentView.filhos.length, b.mini.visivel], [0, 1, true]);
  assert.deepEqual([b.view.bounds.width, b.view.bounds.height], [480, 270]);
  for (const c of ['setIgnoreMouseEvents:true', 'setContentProtection:true', 'setAlwaysOnTop:true']) assert.ok(b.mini.chamadas.includes(c), c);
  assert.ok(!b.mini.chamadas.includes('focus') && !b.mini.chamadas.includes('show'));
  assert.deepEqual([b.urls.length, b.volume, b.eventos.at(-1)], [1, 0.5, 'corner']);
  b.view.webContents.emit('focus'); b.view.webContents.emit('dom-ready'); await new Promise(setImmediate);
  assert.ok(!b.main.chamadas.includes('foco'), 'nada puxa o foco para o Orbitals durante o jogo');
  assert.deepEqual(await b.web.key({ key: 'ok' }), { ok: false }, 'os botões do controle não chegam mais na página');
  b.web.visible({ on: false });
  assert.equal(b.view.visivel, true, 'a tela do Orbitals não esconde o vídeo do canto');
});

test('abrir o app de novo traz o vídeo para a tela cheia do ponto em que está', async t => {
  const b = bancada(t);
  await b.abre(); await b.web.toCorner();
  assert.equal((await b.web.open({ id: 'youtube' })).state, 'ready');
  assert.deepEqual([b.main.contentView.filhos.length, b.mini.morta, b.urls.length, b.volume, b.eventos.at(-1)], [1, true, 1, 'da página', 'ready']);
  assert.deepEqual([b.view.bounds.width, b.view.bounds.height], [1920, 1080]);
  assert.deepEqual(await b.web.key({ key: 'ok' }), { ok: true });
});

test('ao ir para o canto, o ponteiro sai da página e nada fica aceso debaixo dele', async t => {
  const b = bancada(t);
  await b.abre();
  await b.web.point({ on: true }); await b.web.point({ dx: 0.1 });
  assert.deepEqual(b.ratos.at(-1), ['mouseMoved', 50, 40]);
  assert.equal(b.main.dorme, false);
  await b.web.toCorner(); await new Promise(setImmediate);
  assert.deepEqual(b.ratos.at(-1), ['mouseMoved', -1, -1]);
  assert.equal(b.main.dorme, true, 'no canto ela não cobre mais a tela');
  await b.web.open({ id: 'youtube' });
  assert.equal(b.main.dorme, false, 'voltou do canto para a tela cheia');
});

test('jogo abriu: vídeo tocando vai para o canto; pausado, na lista ou em app fora da regra, a página fecha', async t => {
  const casos = [
    [{}, true], [{ video: { playing: false } }, false], [{ video: null }, false], [{ url: 'https://www.youtube.com/tv#/' }, false],
    [{ app: 'stremio', url: 'https://web.stremio.com/#/player/abc' }, true], [{ app: 'ytmusic', url: 'https://music.youtube.com/#/watch' }, false]
  ];
  for (const [c, fica] of casos) {
    const b = bancada(t);
    if ('video' in c) b.video = c.video;
    if (c.url) b.url = c.url;
    await b.abre(c.app);
    await b.web.gameStarted();
    assert.equal((await b.web.cornerState()).on, fica, JSON.stringify(c));
    assert.equal(!!b.view.webContents.morto, !fica, JSON.stringify(c));
  }
});

test('o jogo que abre com o vídeo já no canto não mexe nele, e o jogo abrindo junto com o Y não cria duas janelas', async t => {
  const b = bancada(t);
  b.video.playing = true;
  await b.abre();
  const [a] = await Promise.all([b.web.toCorner(), b.web.gameStarted()]);
  assert.equal(a.ok, true);
  const mini = b.mini;
  b.video.playing = false;
  await b.web.gameStarted();
  assert.equal(b.mini, mini); assert.equal((await b.web.cornerState()).on, true);
});

test('fechar o vídeo enquanto ele muda de janela não deixa janela sobrando', async t => {
  const b = bancada(t);
  await b.abre();
  const p = b.web.toCorner(); b.web.close(); await p;
  assert.ok(!b.mini || b.mini.morta);
  assert.deepEqual(await b.web.cornerState(), { on: false });
});

test('Guia: volume, canto, tamanho, esconder, mostrar e fechar', async t => {
  const b = bancada(t);
  await b.abre(); await b.web.toCorner();
  await b.web.cornerDo({ action: 'volume', value: 30 });
  assert.equal(b.volume, 0.3);
  const s = await b.web.cornerDo({ action: 'corner', value: 'bottom-left' });
  assert.deepEqual([s.on, s.corner, s.volume, s.size], [true, 'bottom-left', 30, 'medium']);
  assert.deepEqual(b.mini.area, place(TELA, { corner: 'bottom-left', size: 'medium' }));
  await b.web.cornerDo({ action: 'size', value: 'large' }); assert.ok(b.mini.area.width > 600);
  await b.web.cornerDo({ action: 'size', value: '__proto__' }); assert.ok(b.mini.area.width > 300, 'valor estranho volta ao normal, sem quebrar');
  let r = await b.web.cornerDo({ action: 'hide' });
  assert.deepEqual([r.hidden, r.playing, b.mini.visivel], [true, false, false]);
  r = await b.web.cornerDo({ action: 'show' });
  assert.deepEqual([r.hidden, r.playing, b.mini.visivel], [false, true, true]);
  const vezes = await Promise.all([b.web.cornerDo({ action: 'hide' }), b.web.cornerDo({ action: 'hide' })]);
  assert.deepEqual([vezes[1].hidden, b.video.playing, b.mini.visivel], [true, false, false], 'dois toques rápidos não deixam som sem imagem');
  await Promise.all([b.web.cornerDo({ action: 'hide' }), b.web.cornerDo({ action: 'show' })]);
  assert.deepEqual([b.video.playing, b.mini.visivel], [true, true], 'vale o último pedido');
  b.uso.splice(3);
  assert.deepEqual(b.uso.map(u => u[1]), [true, true, false, true].filter((v, i, l) => i === 0 || v !== l[i - 1]), 'escondido não conta tempo');
  assert.deepEqual(await b.web.cornerDo({ action: 'close' }), { on: false });
  assert.ok(b.mini.morta && b.view.webContents.morto);
  assert.deepEqual(b.uso.at(-1), ['youtube', false]);
  await new Promise(ok => setTimeout(ok, 500));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(b.dir, 'web-corner.json'), 'utf8')).corner, 'bottom-left');
});

test('as escolhas guardadas são conferidas e a janela fica dentro da tela nos quatro cantos', () => {
  assert.deepEqual(cleanPrefs({ corner: 'x', size: 'constructor', volume: 900 }), { corner: 'top-right', size: 'medium', volume: 100 });
  assert.deepEqual(cleanPrefs(null), { corner: 'top-right', size: 'medium', volume: 50 });
  assert.equal(cleanPrefs({ volume: 0 }).volume, 0);
  for (const [corner] of guia.CORNERS) for (const [size] of guia.SIZES) {
    const r = place(TELA, { corner, size });
    assert.ok(r.x >= TELA.x && r.y >= 0 && r.x + r.width <= TELA.x + TELA.width && r.y + r.height <= TELA.height, corner + size);
  }
  assert.equal(guia.after(guia.CORNERS, 'bottom-right'), 'top-right'); assert.equal(guia.after(guia.SIZES, 'small', -1), 'large');
});

test('na página: o volume fica quando o vídeo troca e volta ao que era', () => {
  const ouve = {}, v = [{ volume: 0.8, readyState: 4, paused: false }];
  const antes = globalThis.document;
  globalThis.document = { querySelectorAll: () => v, addEventListener: (e, f) => { ouve[e] = f; } };
  try {
    assert.deepEqual(nav.pageVideo(), { playing: true });
    nav.pageVolume(0.3); assert.equal(v[0].volume, 0.3);
    const novo = { volume: 1 }; ouve.loadeddata({ target: novo }); assert.equal(novo.volume, 0.3);
    v[0].volume = 1; ouve.volumechange({ target: v[0] }); assert.equal(v[0].volume, 0.3);
    nav.pageVolume(null); assert.equal(v[0].volume, 0.8);
    v[0].volume = 0.6; ouve.volumechange({ target: v[0] }); assert.equal(v[0].volume, 0.6);
  } finally { globalThis.document = antes; for (const k of ['Keep', 'Before', 'Volume']) delete globalThis['orbitals' + k]; }
});

test('o Y só vale nos apps que podem ir para o canto', () => {
  const app = id => BUILT_IN.find(a => a.id === id);
  assert.deepEqual(webAction('y', app('youtube')), { corner: true }); assert.deepEqual(webAction('y', app('stremio')), { corner: true });
  for (const id of ['netflix', 'ytmusic', 'browser']) assert.deepEqual(webAction('y', app(id)), {});
});

test('PiP: abrir direto pelo Guia, minimizar só áudio, arrastar/redimensionar com Guia aberto e salvar por app', async t => {
  const b = bancada(t);
  // 1. Abrir direto pelo Guia sem precisar abrir em tela cheia antes
  const opened = await b.web.cornerDo({ action: 'open', value: 'youtube' });
  assert.equal(opened.on, true);
  assert.equal(opened.id, 'youtube');
  assert.equal(b.mini.visivel, true);
  assert.equal(b.urls.at(-1), 'https://www.youtube.com/tv');

  // 2. Minimizar só áudio: esconde a janela mas NÃO pausa o vídeo e continua contando uso
  b.video.playing = true;
  const tocouAntes = b.tocou;
  const ao = await b.web.cornerDo({ action: 'audioOnly' });
  assert.deepEqual([ao.hidden, ao.audioOnly, ao.playing, b.mini.visivel], [true, true, true, false]);
  assert.equal(b.tocou, tocouAntes, 'só áudio não pausa o vídeo');
  const back = await b.web.cornerDo({ action: 'show' });
  assert.deepEqual([back.hidden, back.audioOnly, back.playing, b.mini.visivel], [false, false, true, true]);

  // 3. Arrastar/redimensionar enquanto o Guia está aberto + salvar por app
  b.mini.getBounds = () => b.mini.area;
  b.web.cornerInteractive(true);
  assert.equal(b.mini._orbitalsChromeTop, 26);
  assert.equal(b.view.bounds.y, 26);
  assert.equal(b.mini.chamadas.at(-1), 'moveTop');
  b.mini.area = { x: 2000, y: 120, width: 640, height: 360 };
  b.mini.emit('moved');
  assert.equal((await b.web.cornerState()).hasCustom, true);

  // Fechar o Guia trava a janela de novo e remove a barra superior
  b.web.cornerInteractive(false);
  assert.equal(b.mini._orbitalsChromeTop, 0);
  assert.equal(b.view.bounds.y, 0);
  assert.ok(b.mini.chamadas.includes('setIgnoreMouseEvents:true'));

  // Outro app (Stremio) não herda o retângulo personalizado do YouTube
  await b.web.cornerDo({ action: 'close' });
  const st = await b.web.cornerDo({ action: 'open', value: 'stremio' });
  assert.equal(st.id, 'stremio');
  assert.equal(st.hasCustom, false);
  await b.web.cornerDo({ action: 'corner', value: 'bottom-left' });

  // Ao voltar pro YouTube, ele lembra da posição personalizada dele
  await b.web.cornerDo({ action: 'close' });
  const ytAgain = await b.web.cornerDo({ action: 'open', value: 'youtube' });
  assert.equal(ytAgain.hasCustom, true);
  assert.deepEqual(b.mini.area, { x: 2000, y: 120, width: 640, height: 360 });

  // Resetar posição volta pro canto padrão
  const reset = await b.web.cornerDo({ action: 'resetPos' });
  assert.equal(reset.hasCustom, false);

  // 4. Linhas do Guia (fechado -> abrir YouTube/Stremio; só áudio -> Mostrar vídeo + play/pause)
  let state = { on: false };
  const ctrl = guia.create({ api: { corner: async () => state }, changed: () => {}, failed: () => {} });
  const rowsClosed = [];
  ctrl.rows({ addRow: r => rowsClosed.push(r.id), addSep: () => {}, leaveSubView: () => {} });
  assert.ok(rowsClosed.includes('corner-open-youtube') && rowsClosed.includes('corner-open-stremio'));
  state = { on: true, id: 'youtube', hidden: true, audioOnly: true, playing: true, volume: 50, corner: 'top-right', size: 'medium' };
  await ctrl.load();
  const rowsAudio = [];
  ctrl.rows({ addRow: r => rowsAudio.push(r.id), addSep: () => {}, leaveSubView: () => {} });
  assert.ok(rowsAudio.includes('corner-play') && rowsAudio.includes('corner-hide'));
  assert.equal(ctrl.title().sub, 'YouTube · Só áudio');
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createWebApps, allowed, APPS } = require('../../main/fork/web-apps');
const { siteUa } = require('../../main/fork/web-page');
const { createStremioServer } = require('../../main/fork/stremio-server');

function bancada({ server = null } = {}) {
  const b = { eventos: [], teclas: [], ratos: [], isolado: [], acordado: [], views: [] };
  const janela = Object.assign(new EventEmitter(), { isDestroyed: () => false, isFocused: () => !b.atras, getContentBounds: () => ({ width: 1280, height: 720 }), webContents: Object.assign(new EventEmitter(), { setBackgroundThrottling: v => { b.dorme = v; }, focus: () => { b.focos = (b.focos || 0) + 1; } }) });
  janela.contentView = { filhos: [], addChildView(v) { this.filhos.push(v); }, removeChildView(v) { this.filhos = this.filhos.filter(x => x !== v); } };
  b.sessao = Object.assign(new EventEmitter(), { setPermissionRequestHandler: f => { b.pede = f; }, setPermissionCheckHandler: f => { b.checa = f; }, webRequest: { onHeadersReceived: (_f, fn) => { b.cabecalho = fn; } } });
  class View {
    constructor(o) {
      this.prefs = o.webPreferences; this.visivel = true; b.views.push(this);
      const wc = this.webContents = Object.assign(new EventEmitter(), {
        isLoadingMainFrame: () => !!b.indo,
        session: b.sessao, urls: [], morto: false, isDestroyed: () => wc.morto, setUserAgent: u => { wc.ua = u; }, getUserAgent: () => 'x Chrome/142.0.7444.265 Electron/39 y', getURL: () => wc.urls.at(-1) || '',
        setWindowOpenHandler: f => { wc.abrir = f; }, loadURL: async u => { wc.urls.push(u); }, insertCSS: async () => '', insertText: async v => { b.texto = v; }, delete: () => { b.texto = ''; },
        close: () => { wc.morto = true; }, navigationHistory: { canGoBack: () => !!b.voltar, goBack: () => { b.voltou = (b.voltou || 0) + 1; } },
        executeJavaScriptInIsolatedWorld: async (_w, [{ code }], gesto) => { const nome = /^\(function (\w+)/.exec(code)[1]; if (nome === 'pageKeep') { b.guardas = (b.guardas || 0) + 1; return true; } b.isolado.push(nome); assert.equal(gesto, true); return (b.resposta || {})[nome]; },
        debugger: { isAttached: () => !!wc.ligado, attach: () => { wc.ligado = true; }, sendCommand: async (_c, e) => { if (/^mouse/.test(e.type)) b.ratos.push(e); else if (e.type !== 'keyUp') b.teclas.push(e.key); } }
      });
    }
    setBackgroundColor() {} setBounds(x) { this.bounds = x; } setVisible(v) { this.visivel = v; }
  }
  b.janela = janela;
  b.web = createWebApps({ getWin: () => janela, WebContentsView: View, onChanged: e => b.eventos.push(e), keepAwake: v => b.acordado.push(v), server });
  b.abre = async id => { const r = await b.web.open({ id }); b.wc = b.views.at(-1).webContents; b.wc.emit('dom-ready'); b.wc.emit('did-finish-load'); return r; };
  return b;
}

test('com um App por cima, a tela do Orbitals fica acordada: é ela que lê o controle', async () => {
  for (const id of ['stremio', 'youtube']) {
    const b = bancada();
    await b.abre(id);
    assert.equal(b.dorme, false, id + ': coberta, o Chromium leria o controle 1 vez por segundo');
    b.web.close();
    assert.equal(b.dorme, true, id + ': fechou, volta ao normal');
  }
});

const evento = () => ({ parou: false, preventDefault() { this.parou = true; } });

test('só abre os endereços da lista, em https', () => {
  assert.ok(allowed(APPS.youtube, 'https://www.youtube.com/tv')); assert.ok(allowed(APPS.stremio, 'https://web.stremio.com/#/detail'));
  for (const u of ['http://www.youtube.com/', 'https://youtube.com.mau.com/', 'https://a@www.youtube.com/', 'https://www.youtube.com:444/', 'file:///c:/x', 'javascript:1', '', null]) assert.equal(allowed(APPS.youtube, u), false, String(u));
  assert.equal(siteUa('Orbitals/1 Chrome/142.0.7444.265 Electron/39'), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36');
});

test('app fora da lista não abre nem cria página', async () => {
  const b = bancada();
  for (const id of ['', 'hbo', '__proto__', 'constructor', undefined]) assert.equal((await b.web.open({ id })).ok, false, String(id));
  assert.equal(b.views.length, 0);
});

test('a página nasce isolada, cobre a janela e não ganha permissão, janela nova, download nem controle', async () => {
  const b = bancada();
  await b.abre('youtube');
  const v = b.views[0];
  assert.deepEqual([v.prefs.sandbox, v.prefs.contextIsolation, v.prefs.nodeIntegration, v.prefs.partition, v.prefs.preload], [true, true, false, 'persist:orbitals-youtube', undefined]);
  assert.deepEqual(v.bounds, { x: 0, y: 0, width: 1280, height: 720 });
  assert.deepEqual(b.eventos.map(e => e.state), ['loading', 'ready']);
  b.pede(b.wc, 'media', r => assert.equal(r, false), { requestingUrl: 'https://www.youtube.com/' });
  assert.equal(b.checa(b.wc, 'loopback-network', 'https://www.youtube.com'), false);
  assert.deepEqual(b.wc.abrir({ url: 'https://www.youtube.com/x' }), { action: 'deny' });
  const d = evento(); b.sessao.emit('will-download', d); assert.ok(d.parou);
  b.cabecalho({ responseHeaders: {} }, r => assert.match(r.responseHeaders['Permissions-Policy'][0], /gamepad=\(\)/));
  for (const [ev, url, parou] of [['will-navigate', 'https://mau.com/', true], ['will-navigate', 'https://accounts.google.com/', false], ['will-redirect', 'https://mau.com/', true]]) { const e = evento(); b.wc.emit(ev, e, url, false, true); assert.equal(e.parou, parou, url); }
});

test('o Stremio só pode falar com o servidor deste PC', async () => {
  const b = bancada();
  await b.abre('stremio');
  assert.equal(b.checa(b.wc, 'loopback-network', 'https://web.stremio.com'), true);
  assert.equal(b.checa(b.wc, 'loopback-network', 'https://mau.com'), false);
  assert.equal(b.checa(b.wc, 'geolocation', 'https://web.stremio.com'), false);
});

test('comandos: só os da lista, e só com a página à mostra', async () => {
  const b = bancada();
  await b.abre('youtube');
  for (const key of ['up', 'ok', 'back', 'playpause', 'F12', '__proto__', '', undefined]) await b.web.key({ key });
  assert.deepEqual(b.teclas, ['ArrowUp', 'Enter', 'Escape', 'MediaPlayPause']);
  b.web.visible({ on: false });
  assert.equal(b.views[0].visivel, false);
  assert.equal((await b.web.key({ key: 'up' })).ok, false);
  b.web.visible({ on: true });
  assert.equal((await b.web.key({ key: 'up' })).ok, true);
});

test('site comum: anda pelos itens, A clica, B volta e no começo fecha, vídeo cheio pausa e avança', async () => {
  const b = bancada();
  await b.abre('ytmusic');
  b.resposta = { pageMove: true, pageClick: true };
  assert.equal(b.guardas, 1, 'a guarda do foco entra quando a página carrega');
  await b.web.key({ key: 'down' }); await b.web.key({ key: 'ok' });
  assert.deepEqual(b.isolado, ['pageMove', 'pageField', 'pageClick']); assert.deepEqual(b.teclas, []);
  b.isolado.length = 0; b.resposta = { pageMove: 'video', pageClick: false };
  await b.web.key({ key: 'right' }); await b.web.key({ key: 'ok' }); await b.web.key({ key: 'playpause' });
  assert.deepEqual(b.isolado, ['pageMove', 'pageMedia', 'pageField', 'pageClick', 'pageMedia', 'pageMedia']);
  b.voltar = true; await b.web.key({ key: 'back' }); assert.equal(b.voltou, 1);
  b.voltar = false; await b.web.key({ key: 'back' }); assert.equal(b.eventos.at(-1).state, 'closed');
});

test('campo de texto: devolve o pedido, recebe o texto e nunca o escreve no log', async () => {
  const b = bancada();
  await b.abre('ytmusic');
  b.resposta = { pageField: { password: true, value: '', label: 'Senha', submit: true }, pageSelect: true };
  assert.equal((await b.web.key({ key: 'ok' })).edit.label, 'Senha');
  assert.equal((await b.web.text({ text: 'abc', submit: true })).ok, true);
  assert.equal(b.texto, 'abc'); assert.deepEqual(b.teclas, ['Enter']);
  assert.equal((await b.web.text({ text: 'a'.repeat(201) })).ok, false);
  assert.equal((await b.web.text({ text: 5 })).ok, false);
});

test('toque na página devolve o controle ao Orbitals; num campo de texto, pede o teclado', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const b = bancada(), espera = async () => { t.mock.timers.tick(300); for (let i = 0; i < 10; i++) await Promise.resolve(); };
  await b.abre('ytmusic');
  b.focos = 0; b.resposta = { pageTapped: true };
  b.wc.emit('input-event', {}, { type: 'mouseMove' }); await espera(); assert.equal(b.focos, 0);
  b.wc.emit('input-event', {}, { type: 'mouseUp' }); await espera(); assert.equal(b.focos, 1);
  assert.equal(b.eventos.at(-1).edit, undefined);
  b.resposta.pageField = { label: 'Buscar', value: '', password: false, submit: true };
  b.wc.emit('input-event', {}, { type: 'touchEnd' }); b.wc.emit('input-event', {}, { type: 'gestureTap' }); await espera();
  assert.equal(b.focos, 2, 'um toque só, contado uma vez'); assert.equal(b.eventos.at(-1).edit.label, 'Buscar');
  b.wc.emit('dom-ready'); assert.equal(b.focos, 3, 'outra página do mesmo site também devolve o foco');
  b.wc.emit('input-event', {}, { type: 'mouseUp' }); b.web.close(); await espera(); assert.equal(b.focos, 3);
});

test('página carregando: setas e A não ficam na fila, e o B responde na hora', async () => {
  const b = bancada();
  await b.abre('ytmusic');
  b.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false }); b.isolado.length = 0;
  for (const key of ['down', 'ok', 'playpause']) assert.equal((await b.web.key({ key })).ok, true);
  assert.deepEqual(b.isolado, []);
  await b.web.key({ key: 'back' }); assert.equal(b.eventos.at(-1).state, 'closed');
});

test('página que nunca termina de carregar: o controle vale assim que ela existe', async () => {
  const b = bancada();
  await b.web.open({ id: 'youtube' });
  b.wc = b.views[0].webContents;
  b.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false });
  assert.equal((await b.web.key({ key: 'down' })).ok, false);
  b.wc.emit('dom-ready');
  assert.equal(b.eventos.at(-1).state, 'ready');
  await b.web.key({ key: 'down' });
  assert.deepEqual(b.teclas, ['ArrowDown']);
});

test('a página toma o foco ao carregar: ele volta ao Orbitals depois do evento, menos com o app fechado', async () => {
  for (const id of ['youtube', 'ytmusic']) {
    const b = bancada();
    await b.web.open({ id });
    b.wc = b.views[0].webContents; b.focos = 0;
    b.wc.emit('focus');
    assert.equal(b.focos, 0, 'dentro do evento o Windows ignoraria o pedido');
    await new Promise(setImmediate);
    assert.equal(b.focos, 1, id);
    b.atras = true; b.wc.emit('focus'); await new Promise(setImmediate);
    assert.equal(b.focos, 1, 'com outro programa na frente, nada puxa o foco');
    b.atras = false; b.wc.emit('focus'); b.web.close(); await new Promise(setImmediate);
    assert.equal(b.focos, 1);
  }
});

test('controle como mouse: liga, anda, rola, A clica no ponto, a seta esconde e desligar tira', async () => {
  for (const id of ['youtube', 'ytmusic']) {
    const b = bancada();
    await b.abre(id);
    b.resposta = { pageCursor: { x: 640, y: 360, fx: 0.5, fy: 0.5 } };
    assert.equal((await b.web.point({ dx: 0.1, dy: 0 })).ok, false, 'desligado, o analógico não anda');
    assert.equal((await b.web.point({ on: true })).ok, true);
    assert.deepEqual([b.isolado.filter(n => n === 'pageCursor').length, b.isolado.at(-1)], [1, 'pageNote']);
    await b.web.point({ dx: 0.1, dy: 0, sy: 0.05 });
    assert.deepEqual(b.ratos.map(r => r.type), ['mouseMoved', 'mouseMoved', 'mouseWheel']);
    assert.equal(b.ratos.at(-1).deltaY, 36, '5% de uma tela de 720');
    b.ratos.length = 0; await b.web.key({ key: 'ok' });
    assert.deepEqual(b.ratos.map(r => [r.type, r.x, r.y]), [['mousePressed', 640, 360], ['mouseReleased', 640, 360]]);
    assert.deepEqual(b.teclas, []);
    b.wc.emit('dom-ready'); await new Promise(setImmediate);
    assert.equal(b.ratos.at(-1).type, 'mouseMoved', 'página nova: o ponteiro volta');
    b.ratos.length = 0; await b.web.key({ key: 'down' }); await b.web.key({ key: 'ok' });
    assert.deepEqual(b.ratos.map(r => [r.type, r.x, r.y]), [['mouseMoved', -1, -1]], 'a seta tira o mouse da página, uma vez, e o A seguinte é do item');
    await b.web.point({ dx: 0, dy: 0, sy: 0.1 });
    assert.deepEqual([b.ratos.at(-1).x, b.ratos.at(-1).y], [640, 360], 'sem ponteiro, rola pelo meio');
    await b.web.point({ on: false }); b.ratos.length = 0;
    await b.web.point({ dx: 0.1, dy: 0.1, sy: 0.1 });
    assert.deepEqual(b.ratos, []);
  }
});

test('ponteiro ligado e ainda parado, ou sumido sobre o vídeo: o A é do item, não do ponto', async () => {
  const b = bancada();
  await b.abre('youtube');
  b.resposta = { pageCursor: { x: 640, y: 360, fx: 0.5, fy: 0.5 } };
  await b.web.point({ on: true }); await b.web.key({ key: 'ok' });
  assert.deepEqual(b.teclas, ['Enter'], 'acabou de abrir');
  await b.web.point({ dx: 0.1, dy: 0 }); b.resposta.pageCursorSeen = false; await b.web.key({ key: 'ok' });
  assert.deepEqual(b.teclas, ['Enter', 'Enter'], 'o ponteiro sumiu por ficar parado');
  b.resposta.pageCursorSeen = true; b.ratos.length = 0; await b.web.key({ key: 'ok' });
  assert.deepEqual([b.teclas.length, b.ratos.length], [2, 2], 'à vista, clica no ponto');
});

test('desligar no meio de um movimento não deixa o ponteiro voltar, e ligar atrás de um aviso vale', async () => {
  const b = bancada();
  await b.abre('ytmusic');
  b.resposta = { pageCursor: { x: 1, y: 1, fx: 0, fy: 0 }, pageMove: true };
  await b.web.point({ on: true }); await b.web.point({ dx: 0.1, dy: 0 });
  const anda = b.web.point({ dx: 0.1, dy: 0 }), fecha = b.web.point({ on: false });
  await Promise.all([anda, fecha]);
  b.isolado.length = b.ratos.length = 0; await b.web.key({ key: 'ok' });
  assert.deepEqual(b.ratos, []); assert.equal(b.isolado[0], 'pageField');
  b.web.visible({ on: false }); assert.equal((await b.web.point({ on: true })).ok, false);
  b.web.visible({ on: true }); assert.equal((await b.web.point({ dx: 0.1, dy: 0 })).ok, true);
});

test('clique barrado ou que virou download não prende o controle', async () => {
  const b = bancada();
  await b.abre('ytmusic');
  b.resposta = { pageCursor: { x: 1, y: 1, fx: 0, fy: 0 }, pageMove: true };
  b.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false });
  b.indo = true; b.wc.emit('did-fail-load', {}, -3, '', '', true); b.isolado.length = 0; await b.web.key({ key: 'down' });
  assert.deepEqual(b.isolado, [], 'trocada por outra: a nova ainda não chegou');
  b.indo = false; b.wc.emit('did-fail-load', {}, -3, '', '', true); await b.web.key({ key: 'down' });
  assert.ok(b.isolado.length > 0, 'nada mais está a caminho');
});

test('fechar solta tudo, e a tela que recarrega não deixa a página para trás', async () => {
  const b = bancada();
  await b.abre('youtube');
  b.janela.webContents.emit('did-navigate');
  assert.equal(b.eventos.at(-1).state, 'closed');
  assert.deepEqual([b.janela.contentView.filhos.length, b.wc.morto, b.janela.listenerCount('resize'), b.janela.webContents.listenerCount('did-navigate')], [0, true, 0, 0]);
  assert.deepEqual(b.acordado, [true, false]);
  assert.equal(b.web.close().ok, true);
});

test('erro de rede vira aviso; navegação trocada por outra não', async () => {
  const b = bancada();
  await b.web.open({ id: 'youtube' });
  const wc = b.views[0].webContents;
  wc.emit('did-fail-load', {}, -3, '', '', true); wc.emit('did-fail-load', {}, -106, '', '', false);
  assert.equal(b.eventos.at(-1).state, 'loading');
  wc.emit('did-fail-load', {}, -106, '', '', true);
  assert.equal(b.eventos.at(-1).state, 'error'); assert.ok(b.eventos.at(-1).message);
});

test('Stremio: liga o servidor antes, avisa quando falta e desliga ao fechar, mesmo fechado no meio', async () => {
  let solta, parou = 0;
  const b = bancada({ server: { ensure: () => new Promise(ok => { solta = ok; }), stop: () => { parou++; } } });
  const p = b.web.open({ id: 'stremio' });
  assert.equal(b.janela.contentView.filhos.length, 0, 'a página espera o servidor');
  b.web.close(); solta({ ok: true });
  assert.equal((await p).closed, true); assert.equal(parou, 2, 'o servidor que ligou depois do fechar também para');
  const q = b.web.open({ id: 'stremio' }); solta({ ok: false, missing: true });
  assert.equal((await q).closed, true);
  assert.equal(b.eventos.at(-1).state, 'note'); assert.match(b.eventos.at(-1).message, /Stremio instalado/);
  assert.equal(b.janela.contentView.filhos.length, 0, 'sem o programa, pergunta antes de abrir');
  const f = b.web.open({ id: 'stremio', force: true }); solta({ ok: false, missing: true });
  assert.equal((await f).ok, true); assert.equal(b.janela.contentView.filhos.length, 1);
});

test('o que roda dentro da página é enviado inteiro, sem depender de nada de fora', () => {
  const nav = require('../../main/fork/web-nav');
  for (const f of ['pageMove', 'pageMedia', 'pageField', 'pageTapped', 'pageClick', 'pageSelect']) {
    const code = nav.call(nav[f], 'up'); // texto do argumento sempre por JSON
    assert.ok(code.startsWith('(function ' + f), f);
    const alvo = new Proxy({ JSON, Math, Object, String, Array, innerWidth: 100, innerHeight: 100, scrollBy() {}, getComputedStyle: () => ({}), document: { querySelector: () => null, querySelectorAll: () => [], elementFromPoint: () => null, activeElement: null, documentElement: { dataset: {} } } }, { has: () => true, get: (o, k) => { if (k === Symbol.unscopables) return undefined; if (k in o) return o[k]; throw new ReferenceError(f + ' usa ' + String(k)); } });
    assert.ok(!new Function('fora', 'with (fora) { return ' + code + ' }')(alvo), f + ' em página vazia não faz nada');
  }
  assert.equal(new Function('document', 'return ' + nav.call(nav.pageCursor))({ querySelector: () => null }), null, 'sem cursor na tela, tirar o cursor não faz nada');
  assert.equal(nav.call(nav.pageClick, '"); alert(1); ("').includes('\\"); alert(1); (\\"'), true);
});

test('servidor do Stremio (stremio-server-worker): sobe fora do processo principal, desliga a pedido e conta quando não sobe', async () => {
  const { once } = require('node:events');
  const { spawnAside } = require('../../main/fork/stremio-server');
  const o = { windowsHide: true, stdio: 'ignore' };
  const p = spawnAside(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], o);
  setTimeout(() => p.kill(), 300);
  await once(p, 'exit');
  const ruim = spawnAside('nao-existe-orbitals.exe', [], o);
  const [e] = await once(ruim, 'error');
  assert.match(e.message, /ENOENT/);
  ruim.kill(); // depois de acabar, desligar não quebra
});

test('servidor do Stremio: usa o que já está no ar, acha o instalado e só desliga o que ligou', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-stremio-'));
  try {
    const nada = createStremioServer({ env: { LOCALAPPDATA: raiz }, isUp: async () => false });
    assert.deepEqual(await nada.ensure(), { ok: false, missing: true });
    fs.mkdirSync(path.join(raiz, 'Programs', 'Stremio'), { recursive: true });
    for (const f of ['stremio-runtime.exe', 'server.js']) fs.writeFileSync(path.join(raiz, 'Programs', 'Stremio', f), '');
    let no = false, mortos = 0, pedidos = [];
    const spawn = (exe, args, o) => { pedidos.push([path.basename(exe), args, o.windowsHide]); no = true; return Object.assign(new EventEmitter(), { kill: () => { mortos++; no = false; } }); };
    const s = createStremioServer({ env: { LOCALAPPDATA: raiz }, isUp: async () => no, spawn, stepMs: 1 });
    assert.deepEqual(await s.ensure(), { ok: true, own: true });
    await s.ensure(); assert.deepEqual(pedidos, [['stremio-runtime.exe', ['server.js'], true]]);
    s.stop(); s.stop(); assert.equal(mortos, 1);
    let sobe; const dois = createStremioServer({ env: { LOCALAPPDATA: raiz }, isUp: async () => no, spawn, stepMs: 1 });
    no = false; pedidos = []; mortos = 0; sobe = [dois.ensure(), dois.ensure()]; await Promise.all(sobe);
    assert.equal(pedidos.length, 1, 'dois pedidos juntos ligam um só'); dois.stop(); assert.equal(mortos, 1);
    pedidos = []; mortos = 0; const antigo = dois.ensure(); dois.stop(); const novo = dois.ensure();
    assert.equal((await antigo).ok, false); assert.equal((await novo).ok, true); dois.stop();
    assert.equal(pedidos.length, mortos, 'abrir, fechar e abrir de novo não deixa processo solto');
    no = true; const outro = createStremioServer({ env: {}, isUp: async () => true, spawn });
    assert.deepEqual(await outro.ensure(), { ok: true, own: false }); mortos = 0; outro.stop(); assert.equal(mortos, 0, 'o servidor aberto pelo próprio Stremio continua');
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

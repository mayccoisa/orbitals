'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createEdge, build } = require('../../main/fork/web-edge');
const { createWebApps } = require('../../main/fork/web-apps');
const { createBrowserStore, toUrl } = require('../../main/fork/web-browser');

const volta = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

/** O auxiliar de mentira: anota os comandos e responde ao que a página de verdade responderia. */
function bancada({ prepare = async () => 'web-edge.exe', respostas = {} } = {}) {
  const b = { procs: [], eventos: [], baixados: [], log: [], respostas, visitas: [], esquecidas: 0, favoritos: [] };
  const open = (_exe, args) => {
    const p = Object.assign(new EventEmitter(), { args, cmds: [], mortes: 0, stdout: Object.assign(new EventEmitter(), { setEncoding() {} }) });
    p.kill = () => { p.mortes++; p.emit('exit', 1); };
    p.diz = (...a) => p.stdout.emit('data', a.join('\t') + '\n');
    p.stdin = Object.assign(new EventEmitter(), { writable: true, end() { p.fim = true; }, write(l) {
      const c = l.trimEnd().split('\t'); p.cmds.push(c);
      if (c[0] === 'limpa') setImmediate(() => p.diz('r', c[1], '{}'));
      if (c[0] !== 'cdp' || b.mudo) return;
      const a = JSON.parse(c[3]), nome = c[2] === 'Runtime.evaluate' && /^\(function (\w+)/.exec(a.expression)[1];
      const r = c[2] === 'Page.getFrameTree' ? { frameTree: { frame: { id: 'F' } } } : c[2] === 'Page.createIsolatedWorld' ? { executionContextId: 7 } : nome ? { result: { value: b.respostas[nome] } } : {};
      setImmediate(() => p.diz('r', c[1], JSON.stringify(r)));
    } });
    b.procs.push(p);
    return p;
  };
  const h = Buffer.alloc(8); h.writeBigUInt64LE(4242n);
  const janela = Object.assign(new EventEmitter(), { isDestroyed: () => false, getNativeWindowHandle: () => h, getContentBounds: () => ({ width: 1280, height: 720 }), webContents: Object.assign(new EventEmitter(), { focus() {} }) });
  b.edge = createEdge({ binDir: 'x', userDir: 'dados', prepare, open, onDownload: r => b.baixados.push(r), log: (...a) => b.log.push(a.join(' ')) });
  b.web = createWebApps({ getWin: () => janela, onChanged: e => b.eventos.push(e), log: (...a) => b.log.push(a.join(' ')), edge: b.edge,
    browser: { state: async () => ({ favorites: b.favoritos, recent: [] }), favorite: async (p, on) => { b.favoritos = on ? [p] : []; return true; }, visited: async p => { b.visitas.push(p); }, forget: async () => { b.esquecidas++; } } });
  b.abre = async o => { const r = b.web.open(o); await volta(); const p = b.p = b.procs.at(-1); p.diz('pronta'); assert.equal((await r).ok, true); p.diz('indo'); p.diz('pagina', 0, 0, 'https://site.com/', 'Site'); await volta(); return p; };
  b.nomes = () => b.p.cmds.filter(c => c[0] === 'cdp').map(c => (c[2] === 'Runtime.evaluate' ? /^\(function (\w+)/.exec(JSON.parse(c[3]).expression)[1] : c[2]));
  return b;
}

test('streaming: a janela do Edge recebe o dono, o perfil e a lista de endereços, e só aparece pronta', async () => {
  const b = bancada();
  const p = await b.abre({ id: 'netflix' });
  assert.deepEqual(p.args, ['4242', 'dados', 'netflix', 'pt-BR', '.netflix.com']);
  assert.deepEqual(p.cmds.filter(c => c[0] !== 'cdp'), [['abre', 'https://www.netflix.com/browse'], ['mostra', '1']]);
  assert.deepEqual(b.eventos.map(e => e.state), ['loading', 'ready']);
  b.web.visible({ on: false }); b.web.visible({ on: false }); b.web.visible({ on: true });
  assert.deepEqual(p.cmds.filter(c => c[0] === 'mostra').map(c => c[1]), ['1', '0', '1']);
  b.web.close();
  assert.deepEqual([p.cmds.at(-1)[0], b.eventos.at(-1).state], ['sai', 'closed']);
});

// O Google recusa a senha no motor do Orbitals ("Não foi possível fazer o login") e aceita no do Edge: conferido nos dois em 25/12/2026.
test('YouTube Music abre no motor do Edge, com o caminho do login do Google liberado', async () => {
  const b = bancada();
  const p = await b.abre({ id: 'ytmusic' });
  assert.equal(p.args[2], 'ytmusic');
  const hosts = p.args[4].split(',');
  for (const h of ['music.youtube.com', 'accounts.google.com', 'accounts.google.com.br', 'accounts.youtube.com', 'gds.google.com']) assert.ok(hosts.includes(h), h);
  assert.ok(!hosts.some(h => h.startsWith('.') || h === '*'), 'só endereços exatos');
  assert.deepEqual(p.cmds.filter(x => x[0] !== 'cdp').slice(0, 2), [['abre', 'https://music.youtube.com/'], ['mostra', '1']]);
  b.web.close();
});

test('sem o motor do Edge, streaming e Navegador não abrem', async () => {
  const w = createWebApps({ getWin: () => null });
  for (const id of ['netflix', 'browser']) assert.equal((await w.open({ id, url: 'a.com' })).ok, false);
  assert.equal((await w.clear()).ok, false); assert.equal((await w.browserState()).ok, false);
});

test('falta do WebView2, falha ao preparar e queda viram aviso na tela', async () => {
  const b = bancada();
  let r = b.web.open({ id: 'netflix' }); await volta(); b.procs[0].diz('erro', 'sem-webview2');
  assert.equal((await r).closed, true); assert.match(b.eventos.at(-1).message, /WebView2/);
  const c = bancada({ prepare: async () => { throw new Error('csc'); } });
  assert.equal((await c.web.open({ id: 'netflix' })).closed, true); assert.equal(c.eventos.at(-1).state, 'error'); assert.equal(c.procs.length, 0);
  await b.abre({ id: 'netflix' }); b.p.diz('caiu');
  assert.deepEqual([b.eventos.at(-1).state, b.p.mortes], ['error', 1]);
  await b.abre({ id: 'netflix' }); b.p.diz('falhou', 'OperationCanceled'); assert.equal(b.eventos.at(-1).state, 'ready', 'navegação trocada não é erro');
  b.p.diz('falhou', 'HostNameNotResolved'); assert.equal(b.eventos.at(-1).state, 'error');
});

test('fechar enquanto o auxiliar abre não deixa janela para trás', async () => {
  const b = bancada();
  const r = b.web.open({ id: 'netflix' }); await volta();
  b.web.close();
  assert.equal((await r).closed, true); assert.equal(b.procs[0].cmds.at(-1)[0], 'sai');
  assert.equal(b.eventos.at(-1).state, 'closed');
});

test('setas, A, B, rolagem e texto chegam ao motor do Edge num mundo isolado', async () => {
  const b = bancada({ respostas: { pageMove: true, pageClick: true, pageSelect: true, pageScroll: true } });
  await b.abre({ id: 'netflix' });
  await new Promise(r => setTimeout(r, 20)); assert.ok(b.nomes().includes('pageKeep'), 'a guarda do foco entra quando a página carrega');
  b.p.cmds.length = 0;
  await b.web.key({ key: 'down' }); await b.web.key({ key: 'ok' }); await b.web.key({ key: 'pgdn' });
  assert.deepEqual(b.nomes(), ['pageMove', 'pageField', 'pageClick', 'pageScroll']);
  assert.ok(b.p.cmds.every(c => JSON.parse(c[3]).contextId === 7 && JSON.parse(c[3]).userGesture));
  b.p.cmds.length = 0;
  assert.equal((await b.web.text({ text: 'segredo\tx', submit: true })).ok, true);
  assert.deepEqual(b.nomes(), ['pageSelect', 'Input.insertText', 'Input.dispatchKeyEvent', 'Input.dispatchKeyEvent']);
  assert.ok(b.p.cmds.every(c => c.length === 4), 'tab no texto não quebra a linha do comando');
  assert.ok(!b.log.join().includes('segredo'));
  b.p.diz('historico', 1, 0, 'https://www.netflix.com/title/1', 'x'); await b.web.key({ key: 'back' });
  assert.equal(b.p.cmds.at(-1)[0], 'volta');
  b.p.diz('indo'); b.p.cmds.length = 0; await b.web.key({ key: 'down' }); assert.deepEqual(b.p.cmds, [], 'trocando de página, a seta não vai para a próxima');
});

test('cursor: soma o que chega no meio, clica onde está e volta a andar por itens com o direcional', async () => {
  const b = bancada({ respostas: { pageCursor: { x: 10, y: 20, fx: 0.1, fy: 0.2 }, pageTapped: true, pageField: { label: 'Buscar', value: '', password: false, submit: true }, pageMove: true } });
  await b.abre({ id: 'browser', url: 'site.com' }); await b.web.point({ on: true });
  b.p.cmds.length = 0;
  await Promise.all([b.web.point({ dx: 0.1, dy: 0 }), b.web.point({ dx: 0.05, dy: 9, sy: 0.05 }), b.web.point({ dx: NaN, dy: undefined })]);
  const passos = b.p.cmds.filter(c => /pageCursor/.test(c[3])).map(c => /\)\((\{.*\})\)$/.exec(JSON.parse(c[3]).expression)[1]);
  assert.deepEqual(passos.map(x => JSON.parse(x)), [{ dx: 0.1, dy: 0, x: 0.1, y: 0.2 }, { dx: 0.05, dy: 0.2, x: 0.1, y: 0.2 }]);
  const m = b.p.cmds.filter(c => c[2] === 'Input.dispatchMouseEvent').map(c => JSON.parse(c[3]));
  assert.deepEqual(m.map(x => [x.type, x.x, x.y]), [['mouseMoved', 10, 20], ['mouseMoved', 10, 20], ['mouseWheel', 10, 20]]);
  b.p.cmds.length = 0;
  assert.equal((await b.web.key({ key: 'ok' })).edit.label, 'Buscar');
  assert.deepEqual(b.nomes(), ['pageCursorSeen', 'Input.dispatchMouseEvent', 'Input.dispatchMouseEvent', 'pageTapped', 'pageField']);
  b.p.cmds.length = 0; await b.web.key({ key: 'left' });
  assert.deepEqual(b.nomes(), ['pageCursor', 'Input.dispatchMouseEvent', 'pageMove']);
});

test('página travada não segura o controle: depois da espera ela é encerrada', async t => {
  const b = bancada();
  await b.abre({ id: 'netflix' });
  b.mudo = true;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const r = b.web.key({ key: 'down' });
  t.mock.timers.tick(15000); assert.equal(b.p.mortes, 0, 'PC cheio: página lenta não é página travada');
  t.mock.timers.tick(5001);
  assert.equal((await r).ok, false); assert.equal(b.p.mortes, 1); assert.equal(b.eventos.at(-1).state, 'error');
});

test('página lenta: View fecha na hora, sem esperar a resposta', async () => {
  const b = bancada();
  await b.abre({ id: 'netflix' });
  b.mudo = true;
  const r = b.web.key({ key: 'down' });
  b.web.close();
  assert.equal(b.eventos.at(-1).state, 'closed'); assert.deepEqual(b.p.cmds.at(-1), ['sai']);
  b.p.emit('exit', 0); assert.equal((await r).ok, false);
});

test('a página que cai ou o auxiliar que sai sozinho deixam o motivo no registro', async () => {
  let b = bancada();
  await b.abre({ id: 'netflix' });
  b.p.diz('caiu', 'RenderProcessExited Crashed 5');
  assert.ok(b.log.some(l => l.includes('caiu: RenderProcessExited Crashed 5')), b.log.join()); assert.equal(b.eventos.at(-1).state, 'error');
  b = bancada();
  await b.abre({ id: 'netflix' });
  b.p.emit('exit', 3);
  assert.ok(b.log.some(l => l.includes('o auxiliar saiu: 3')), b.log.join()); assert.equal(b.eventos.at(-1).state, 'error');
});

test('pergunta da própria página: enquanto espera a resposta, ela não conta como travada', async t => {
  const b = bancada();
  await b.abre({ id: 'browser', url: 'site.com' });
  b.mudo = true;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const r = b.web.key({ key: 'down' });
  b.p.diz('pergunta', 1, 'confirma', 'Sair sem salvar?', '', '');
  t.mock.timers.tick(60000); assert.equal(b.p.mortes, 0);
  b.web.answer({ n: '1', yes: true }); assert.deepEqual(b.p.cmds.at(-1), ['responde', '1', '1']);
  t.mock.timers.tick(20001); assert.equal((await r).ok, false); assert.equal(b.p.mortes, 1, 'respondida, a espera normal volta');
});

test('Navegador: endereço, favorito da página aberta, pergunta que vale uma vez e download que termina depois de fechar', async () => {
  const b = bancada();
  await b.abre({ id: 'browser', url: 'gatos fofos' });
  assert.equal(b.p.args[4], '*');
  assert.equal(b.p.cmds.find(c => c[0] === 'abre')[1], 'https://www.google.com/search?q=gatos%20fofos');
  await b.web.open({ id: 'browser', url: 'example.com' }); assert.equal(b.procs.length, 1, 'outro endereço usa a mesma janela');
  assert.deepEqual(b.visitas.at(-1), { url: 'https://site.com/', title: 'Site' });
  assert.equal((await b.web.favorite({ on: true })).page.favorite, true);
  assert.equal(b.web.go({ to: 'reload' }).ok, true); assert.equal(b.p.cmds.at(-1)[0], 'recarrega');
  for (const to of ['sai', '', undefined]) assert.equal(b.web.go({ to }).ok, false);
  b.p.diz('indo'); b.p.diz('pergunta', 1, 'baixar', 'jogo.zip', 'site.com', 2048);
  assert.deepEqual(b.eventos.at(-1).ask, { n: '1', kind: 'baixar', text: 'jogo.zip', from: 'site.com', bytes: 2048 });
  assert.equal(b.web.answer({ n: '9', yes: true }).ok, false);
  assert.equal(b.web.answer({ n: '1', yes: 'sim' }).ok, true); assert.deepEqual(b.p.cmds.at(-1), ['responde', '1', '0'], 'só um sim de verdade baixa');
  assert.equal(b.web.answer({ n: '1', yes: true }).ok, false);
  b.p.cmds.length = 0; await b.web.key({ key: 'down' }); assert.ok(b.nomes().includes('pageMove'), 'download andando não segura os botões');
  b.p.diz('baixando', 'jogo.zip'); b.web.close(); b.p.diz('baixou', 1, 'jogo.zip');
  assert.deepEqual([b.baixados, b.p.mortes], [[{ ok: true, name: 'jogo.zip' }], 0]);
});

test('Limpar dados: fecha a página, limpa o perfil do Navegador e esquece as últimas páginas', async () => {
  const b = bancada();
  await b.abre({ id: 'browser', url: 'site.com' });
  const r = b.web.clear(); await volta();
  const p = b.procs[1]; p.diz('pronta');
  assert.equal((await r).ok, true);
  assert.deepEqual([p.args[2], p.cmds.map(c => c[0]), b.esquecidas, b.eventos.at(-1).state], ['browser', ['limpa', 'sai'], 1, 'closed']);
});

test('o que se digita: endereço, endereço local ou busca; esquema estranho nunca vira endereço', () => {
  for (const [a, e] of [['twitch.tv', 'https://twitch.tv/'], [' HTTP://a.com/x?y=1 ', 'http://a.com/x?y=1'], ['localhost:3000', 'http://localhost:3000/'], ['192.168.0.1/admin', 'http://192.168.0.1/admin'], ['', '']]) assert.equal(toUrl(a), e);
  for (const a of ['javascript:alert(1)', 'file:///c:/x', 'ms-settings:x', 'https://u:s@a.com', 'o que é rpg?', 'versao 1.2']) assert.ok(toUrl(a).startsWith('https://www.google.com/search?q='), a);
});

test('favoritos e últimas páginas: gravam, sobrevivem a arquivo ruim e guardam uma página por site', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-browser-')), f = path.join(dataDir, 'browser.json');
  try {
    const s = createBrowserStore({ dataDir });
    await s.favorite({ url: 'https://a.com/', title: 'A' }, true); await s.favorite({ url: 'https://a.com/', title: 'A2' }, true);
    assert.equal(await s.favorite({ url: 'javascript:1' }, true), false);
    for (const u of ['https://a.com/1', 'https://b.com/', 'https://a.com/2', 'file:///x']) await s.visited({ url: u, title: 't' });
    assert.deepEqual((await createBrowserStore({ dataDir }).state()), { favorites: [{ url: 'https://a.com/', title: 'A2' }], recent: [{ url: 'https://a.com/2', title: 't' }, { url: 'https://b.com/', title: 't' }] });
    await s.forget(); assert.equal((await s.state()).recent.length, 0); assert.equal((await s.state()).favorites.length, 1);
    fs.writeFileSync(f, '{"favorites":[5,{"url":"file:///x"},{"url":"https://c.com"}],"recent":"x"}');
    assert.deepEqual(await createBrowserStore({ dataDir }).state(), { favorites: [{ url: 'https://c.com/', title: 'c.com' }], recent: [] });
    fs.writeFileSync(f, 'quebrado'); assert.deepEqual(await createBrowserStore({ dataDir }).state(), { favorites: [], recent: [] });
  } finally { fs.rmSync(dataDir, { recursive: true, force: true }); }
});

test('modo Desktop: YouTube Music abre com foco/teclado nativo sem devolver foco ao clicar em campo de texto', async () => {
  const b = bancada({ respostas: { pageTapped: true, pageField: { label: 'E-mail ou telefone', value: '', password: false, submit: true } } });
  const p = await b.abre({ id: 'ytmusic', desktop: true });
  assert.equal(p.args[5], 'desktop');
  p.cmds.length = 0;
  const evBefore = b.eventos.length;
  p.diz('foco');
  await new Promise(r => setTimeout(r, 320));
  assert.ok(!p.cmds.some(c => c[0] === 'devolve'), 'no Modo Desktop não pode roubar o foco do teclado ao clicar no e-mail');
  assert.equal(b.eventos.length, evBefore, 'no Modo Desktop não dispara overlay de edição virtual ao clicar');
  b.web.close();
});

test('o auxiliar compila neste Windows com o pacote da Microsoft, uma vez só', { skip: process.platform !== 'win32' }, async () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-edge-'));
  try {
    fs.mkdirSync(path.join(bin, 'web-edge-000000000000'));
    const exe = await build(bin);
    assert.deepEqual(fs.readdirSync(path.dirname(exe)).sort(), ['Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll', 'web-edge.exe']);
    assert.equal(fs.readdirSync(bin).length, 1, 'a versão velha sai');
    assert.equal(await build(bin, { exec: () => { throw new Error('compilou de novo'); } }), exe);
  } finally { fs.rmSync(bin, { recursive: true, force: true }); }
});

'use strict';
// [FORK] TELAS-ANTIGAS-PLAN (06/12/2026): o dono via os fundos antigos do Boxshelf (estante 3D e sala) ao abrir o app,
// ao abrir um jogo, no painel antigo de Ajustes e quando o Console não carregava. Estes testes rodam o manager.js real
// numa sandbox com relógio falso e cobrem: a cobertura do Orbitals (#fkCover), o hub que só sai quando a tela de
// abertura do jogo entra, a escolha de build do Switch 2 cancelada, o aviso de falha do Console e a abertura no Console
// sem montar o Desktop antes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const flush = () => new Promise(r => setImmediate(r));

function fakeEl(id = '') {
  const s = new Set();
  return {
    id, children: [], parentNode: null, attrs: {}, innerHTML: '',
    classList: {
      add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c),
      toggle: (c, v) => { const on = v === undefined ? !s.has(c) : !!v; if (on) s.add(c); else s.delete(c); return on; }
    },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, scrollIntoView() {},
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    insertBefore(c, ref) {
      c.parentNode = this;
      const i = this.children.indexOf(ref);
      this.children.splice(i < 0 ? this.children.length : i, 0, c);
      return c;
    }
  };
}

function setup({ consoleReady = true, launchMode = 'now' } = {}) {
  // relógio e timers falsos: o handoff mede o tempo por performance.now()
  let now = 1000;
  let seq = 0;
  let timers = [];
  const setT = (fn, ms) => { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; };
  const clearT = id => { timers = timers.filter(x => x.id !== id); };
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await flush();
      timers.sort((a, b) => a.at - b.at || a.id - b.id);
      const next = timers[0];
      if (!next || next.at > end) break;
      timers.shift();
      now = next.at;
      next.fn();
    }
    now = end;
    await flush();
  }

  const app = fakeEl('app');
  const hub = fakeEl('forkHub');
  app.appendChild(hub);
  let pickerOn = false;
  const toastEl = fakeEl('toast');
  toastEl.textContent = '';
  const observers = [];
  const launched = [];
  const mounts = [];
  const modals = [];
  let consoleMounted = false;

  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    setTimeout: setT, clearTimeout: clearT, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    performance: { now: () => now },
    MutationObserver: class { constructor(cb) { this.cb = cb; observers.push(this); } observe() {} disconnect() {} },
    document: {
      activeElement: null,
      head: { appendChild(n) { setT(() => (n.onerror && n.onerror()), 1); return n; } },
      body: { children: [], classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, appendChild: c => c, contains: () => true },
      getElementById: id => (id === 'app' ? app : id === 'forkHub' ? hub : id === 'toast' ? toastEl : app.children.find(c => c.id === id) || null),
      querySelector: sel => (sel === '.buildpick.on:not(.coverpick)' && pickerOn ? {} : null),
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      addEventListener() {}
    },
    FORK_MODAL: {
      open(o) {
        const btns = {};
        const back = {
          o, closed: false,
          _fkClose() { if (back.closed) return; back.closed = true; if (o.onClose) o.onClose(); },
          querySelector(sel) {
            const k = (sel.match(/data-cf="(\w+)"/) || [])[1];
            if (!btns[k]) {
              const b = fakeEl();
              b.handlers = [];
              b.addEventListener = (_, f) => b.handlers.push(f);
              b.click = () => b.handlers.forEach(f => f());
              btns[k] = b;
            }
            return btns[k];
          },
          querySelectorAll: () => []
        };
        modals.push(back);
        return back;
      },
      top: () => null,
      closeAll() {}
    },
    FORK_LAYOUT_RECOMP_HUB: { mount() { mounts.push('recomp'); }, unmount() {}, handleAction: () => false }
  };
  sandbox.window = sandbox;
  if (consoleReady) {
    sandbox.FORK_FOCUS = {};
    sandbox.FORK_CONSOLE = {
      isMounted: () => consoleMounted,
      mount: () => { consoleMounted = true; mounts.push('console'); },
      unmount: () => { consoleMounted = false; }
    };
  }
  const shelf = { id: 'sw2', games: [{ id: 'sw2:1', title: 'Jogo' }] };
  sandbox.BS_FORK_BRIDGE = {
    getShelves: () => [shelf], playSfx() {}, saveLayoutMode() {}, saveForkTheme() {}, isGuideBlocked: () => false,
    launchGame: g => {
      launched.push(g.id);
      if (launchMode === 'now') app.classList.add('launching'); // Steam, PC e emulador sem escolha: showLaunch na hora
      if (launchMode === 'picker') pickerOn = true;            // Switch 2: escolha de build primeiro
    }
  };
  vm.runInNewContext(read('renderer/fork/layouts/manager.js'), sandbox);
  return {
    hub: sandbox.FORK_HUB, hubEl: hub, app, launched, mounts, modals, observers, advance,
    cover: () => app.children.find(c => c.id === 'fkCover'),
    setPicker: on => { pickerOn = on; },
    showToast: msg => { toastEl.textContent = msg; toastEl.classList.add('on'); },
    startLaunch: () => app.classList.add('launching')
  };
}

async function consoleOn(t) {
  t.hub.init('shelf3d', 'console');
  await t.advance(10);
  assert.equal(t.hub.getTheme(), 'console');
  assert.ok(t.hubEl.classList.contains('open'));
}

test('cobertura: nasce dentro de #app, por baixo do hub, e já ligada antes do init', () => {
  const t = setup();
  const c = t.cover();
  assert.ok(c, '#fkCover criado no carregamento do manager');
  assert.ok(t.app.children.indexOf(c) < t.app.children.indexOf(t.hubEl), 'fica antes do #forkHub');
  assert.equal(c.classList.contains('off'), false, 'antes do init a abertura nunca mostra o fundo antigo');
});

test('cobertura: some só no tema Padrão com a Prateleira 3D', async () => {
  const a = setup();
  a.hub.init('shelf3d', 'padrao');
  assert.equal(a.cover().classList.contains('off'), true, 'Prateleira 3D no Padrão: a estante é a tela');
  const b = setup();
  b.hub.init('recomp-hub', 'padrao');
  assert.equal(b.cover().classList.contains('off'), false, 'Desktop: fica');
  const c = setup();
  c.hub.init('shelf3d', 'console');
  assert.equal(c.cover().classList.contains('off'), false, 'Console: fica, mesmo enquanto carrega');
  // trocar para a Prateleira 3D no Padrão desliga; voltar ao menu lateral liga de novo
  b.hub.setLayout('shelf3d', false);
  assert.equal(b.cover().classList.contains('off'), true);
  b.hub.setLayout('recomp-hub', false);
  assert.equal(b.cover().classList.contains('off'), false);
});

test('abrir jogo: o hub fica até a tela de abertura entrar e some junto com ela', async () => {
  const t = setup({ launchMode: 'now' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  assert.deepEqual(t.launched, ['sw2:1']);
  assert.ok(t.hubEl.classList.contains('open'), 'no mesmo tique o hub continua na tela (antes: fechava e mostrava a estante)');
  await t.advance(1);
  assert.ok(t.hubEl.classList.contains('fk-hub-leaving'), 'com #launch entrando, o hub começa a sumir');
  assert.ok(t.hubEl.classList.contains('open'));
  await t.advance(300);
  assert.equal(t.hubEl.classList.contains('open'), false, 'depois do fade o hub fecha por baixo da tela de abertura');
  assert.equal(t.hubEl.classList.contains('fk-hub-leaving'), false, 'a classe do fade não sobra para a volta do jogo');
  t.hub.onReturnFromGameOrPanel();
  assert.ok(t.hubEl.classList.contains('open'));
  assert.equal(t.hubEl.classList.contains('fk-hub-handoff'), false, 'na volta o hub recebe clique de novo');
});

test('abrir jogo: enquanto espera a tela de abertura, o input não vai para a estante escondida', async () => {
  const t = setup({ launchMode: 'none' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(100);
  assert.equal(t.hub.isOpen(), true, 'o hub segue dono do input');
  let prevented = false;
  assert.equal(t.hub.key({ key: 'Enter', preventDefault: () => { prevented = true; } }), true, 'tecla engolida');
  assert.ok(prevented);
});

test('abrir jogo: a escolha de build recebe o input e, cancelada, o hub volta inteiro', async () => {
  const t = setup({ launchMode: 'picker' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(100);
  assert.ok(t.hubEl.classList.contains('open'), 'o Console fica atrás da escolha, não a estante');
  assert.equal(t.hub.isOpen(), false, 'com a escolha na tela, o upstream entrega o controle a ela');
  t.setPicker(false); // cancelou
  await t.advance(400);
  assert.ok(t.hubEl.classList.contains('open'));
  assert.equal(t.hub.isOpen(), true, 'o hub volta a ser dono do input');
  assert.equal(t.hubEl.classList.contains('fk-hub-handoff'), false);
  assert.equal(t.hubEl.classList.contains('fk-hub-leaving'), false);
});

test('abrir jogo: escolheu a build, a tela de abertura entra e o hub fecha', async () => {
  const t = setup({ launchMode: 'picker' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(100);
  t.setPicker(false);
  t.startLaunch();
  await t.advance(60);
  assert.ok(t.hubEl.classList.contains('fk-hub-leaving'));
  await t.advance(300);
  assert.equal(t.hubEl.classList.contains('open'), false);
});

test('abrir jogo: nada saiu em 4 s, o hub volta; a tela de abertura que chega depois ainda fecha o hub', async () => {
  const t = setup({ launchMode: 'none' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(4100);
  assert.ok(t.hubEl.classList.contains('open'));
  assert.equal(t.hub.isOpen(), true);
  assert.equal(t.hubEl.classList.contains('fk-hub-handoff'), false, 'voltou interativo');
  // a IPC do jogo demorou: #launch entra depois da volta
  t.startLaunch();
  for (const o of t.observers) o.cb([]);
  await t.advance(1);
  assert.ok(t.hubEl.classList.contains('fk-hub-leaving'), 'o observador pega a tela de abertura atrasada');
  await t.advance(300);
  assert.equal(t.hubEl.classList.contains('open'), false);
});

test('Console não carregou: aviso com Tentar de novo e Ir para o Desktop, sem cair na estante', async () => {
  const t = setup({ consoleReady: false });
  t.hub.init('recomp-hub', 'console');
  assert.deepEqual(t.mounts, [], 'abrindo no Console, o menu lateral do Desktop não monta antes');
  await t.advance(50);
  assert.equal(t.modals.length, 1, 'aviso aberto');
  assert.match(t.modals[0].o.html, /data-cf="retry"/);
  assert.match(t.modals[0].o.html, /data-cf="desktop"/);
  assert.ok(t.hubEl.classList.contains('open'), 'o fundo do Orbitals segue na tela');
  assert.equal(t.cover().classList.contains('off'), false);
  assert.deepEqual(t.mounts, [], 'nada do Desktop montou ainda');
  t.modals[0].querySelector('[data-cf="desktop"]').click();
  await t.advance(10);
  assert.equal(t.modals[0].closed, true);
  assert.equal(t.hub.getLayout(), 'recomp-hub');
  assert.ok(t.mounts.includes('recomp'), 'Ir para o Desktop abre o menu lateral');
  assert.ok(t.hubEl.classList.contains('open'));
});

test('Console não carregou: fechar o aviso sem escolher leva ao Desktop, nunca a uma tela vazia', async () => {
  const t = setup({ consoleReady: false });
  t.hub.init('shelf3d', 'console');
  await t.advance(50);
  assert.equal(t.modals.length, 1);
  t.modals[0]._fkClose();
  await t.advance(10);
  assert.equal(t.hub.getLayout(), 'recomp-hub');
  assert.ok(t.mounts.includes('recomp'));
});

test('Console não carregou: Tentar de novo pede o Console outra vez', async () => {
  const t = setup({ consoleReady: false });
  t.hub.init('shelf3d', 'console');
  await t.advance(50);
  t.modals[0].querySelector('[data-cf="retry"]').click();
  await t.advance(50);
  assert.equal(t.modals.length, 2, 'falhou de novo: aviso de novo, não a estante');
  assert.ok(t.hubEl.classList.contains('open'));
});

test('abertura no Console: o layout do Desktop fica guardado sem montar o menu lateral', async () => {
  const t = setup();
  t.hub.init('recomp-hub', 'console');
  await t.advance(10);
  assert.equal(t.hub.getLayout(), 'recomp-hub', 'o layout salvo continua sendo o do Desktop');
  assert.deepEqual(t.mounts, ['console'], 'só o Console montou');
});

test('CSS: cobertura entre a estante (z < 10) e #launch (z 20); some com Details e Personalizar', () => {
  const css = read('renderer/fork/fork.css');
  assert.match(css, /#fkCover\s*\{[^}]*z-index:\s*10;[^}]*background:\s*#090c12/);
  assert.match(css, /#app\.details-open #fkCover/);
  assert.match(css, /#app\.settings-open #fkCover/);
  assert.match(css, /#forkHub\.fk-hub-leaving\s*\{[^}]*opacity:\s*0/);
  const style = read('renderer/style.css');
  assert.match(style, /\.launch\{position:absolute;inset:0;z-index:20/, '#launch continua acima da cobertura');
  assert.match(style, /\.settings\{[^}]*z-index:9/, 'o painel da estante continua abaixo da cobertura');
});

test('abrir jogo: a escolha de build que volta depois do seletor de arquivo recebe o controle', async () => {
  const t = setup({ launchMode: 'picker' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(100);
  t.setPicker(false); // "+ Adicionar emulador": a escolha sai e abre o seletor de arquivo do Windows
  await t.advance(400);
  assert.equal(t.hub.isOpen(), true, 'o hub voltou');
  t.setPicker(true);  // escolheu o exe: a escolha aparece de novo, já sem o handoff
  assert.equal(t.hub.isOpen(), false, 'a escolha visível sempre recebe o controle, nunca o hub escondido atrás');
});

test('abrir jogo: o upstream recusou com um aviso (ex.: .nup sem build), o hub volta na hora', async () => {
  const t = setup({ launchMode: 'none' });
  await consoleOn(t);
  t.hub.launchById('sw2:1');
  await t.advance(60);
  t.showToast('None of your Switch 2 builds can open .nup games.');
  await t.advance(120);
  assert.equal(t.hub.isOpen(), true);
  assert.equal(t.hubEl.classList.contains('fk-hub-handoff'), false, 'sem 4 s de controle morto');
});

test('abertura no museu: o init do fork também roda (a cobertura não fica presa no Padrão)', () => {
  const app = read('renderer/app.js');
  const i = app.indexOf('musBootSplash=()=>');
  assert.ok(i > 0);
  const museumBranch = app.slice(i, app.indexOf('return}', i) + 7);
  assert.match(museumBranch, /afterReveal\(\);return\}$/, 'o ramo do museu chama afterReveal (FORK_HUB.init)');
  assert.match(app, /function afterReveal\(\)\{[^\n]*FORK_HUB\.init\(/);
});

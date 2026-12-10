'use strict';
// [FORK] Regressão: abrir o Guia segurando R3 em um jogo de PC (Steam/ROG Ally) travava o console inteiro.
// Causas cobertas:
// 1. Auto-pause chamava NtSuspendProcess (suspendGame) em jogos de PC/Steam ANTES de tirar o foco da tela cheia.
// 2. Pausa manual via togglePause() precisa garantir foco no Guia antes de suspender o jogo.
// 3. Timeout em suspendGame() podia deixar o jogo suspenso para sempre se o PowerShell respondesse depois.
// 4. Reset de $r3Held usava 0x0080 fixo em vez de $r3Mask.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const childProcess = require('node:child_process');

function loadHomemenuWithMocks() {
  const order = [];
  let winFocused = false;
  let winFocusable = false;
  let winVisible = false;
  const sent = [];

  const mockWin = {
    isDestroyed: () => false,
    isVisible: () => winVisible,
    isFocused: () => winFocused,
    getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
    setBounds() {},
    setAlwaysOnTop() {},
    showInactive() { winVisible = true; order.push('win:show'); },
    moveTop() {},
    hide() { winVisible = false; order.push('win:hide'); },
    destroy() { winVisible = false; },
    setFocusable(v) { winFocusable = !!v; order.push(`win:focusable:${!!v}`); },
    focus() { winFocused = true; order.push('win:focus'); },
    setIgnoreMouseEvents() {},
    getNativeWindowHandle: () => Buffer.from([7, 0, 0, 0, 0, 0, 0, 0]),
    loadFile() {},
    on() {},
    webContents: {
      isLoading: () => false,
      on() {},
      once() {},
      send(ch, payload) { sent.push({ ch, payload }); }
    }
  };

  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === 'electron') {
      return {
        BrowserWindow: function () { return mockWin; },
        screen: {
          getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }),
          getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } })
        },
        app: { whenReady: () => new Promise(() => {}) },
        powerMonitor: { on() {} }
      };
    }
    if (req === './homeach') {
      return { available: async () => ({ on: false }), list: async () => null };
    }
    return origLoad.call(this, req, parent, isMain);
  };

  const modPath = require.resolve('../../main/homemenu');
  delete require.cache[modPath];
  const homemenu = require(modPath);
  const restore = () => { Module._load = origLoad; };
  return { homemenu, order, sent, getState: () => ({ winFocused, winFocusable, winVisible }), restore };
}

test('Steam/PC game: abrir o Guia (R3) nunca chama NtSuspendProcess automaticamente e toma foco na hora', async () => {
  const { homemenu, order, getState, restore } = loadHomemenuWithMocks();
  let suspendCalls = 0;
  const mockPadwatch = {
    setMenu: on => order.push(`pad:menu:${on}`),
    focusOnce: hwnd => { order.push(`pad:focusGuide:${hwnd}`); return true; },
    front: () => { order.push('pad:frontGame'); return true; },
    suspendGame: async () => { suspendCalls++; order.push('pad:suspend'); return true; },
    resumeGame: async () => { order.push('pad:resume'); return true; },
    hasSuspended: () => false,
    sendKeys: async () => { order.push('pad:keys'); return true; },
    homeFromNintendo: () => false
  };

  try {
    homemenu.init({
      padwatch: mockPadwatch,
      log: () => {},
      shouldAutoPause: () => true,
      getUi: () => ({ confirmButton: 'a' })
    });
    homemenu.begin({ systemId: 'pc', exe: 'C:\\Steam\\steamapps\\common\\Hades\\Hades.exe', systemName: 'Steam', title: 'Hades', hotkeys: {} });
    homemenu.ready();

    await homemenu.open();
    assert.equal(homemenu.isOpen(), true);
    assert.equal(suspendCalls, 0, 'abrir o Guia em jogo da Steam nunca pode chamar NtSuspendProcess automaticamente');
    assert.equal(getState().winFocusable, true, 'Guia ficou focável para sobrepor jogo em tela cheia');
    assert.equal(getState().winFocused, true, 'Guia recebeu foco');
    assert.ok(order.includes('pad:focusGuide:7'), 'padwatch recebeu FOCUS para o Guia');

    homemenu.end();
  } finally {
    restore();
  }
});

test('Emulador com atalho de pausa (Dolphin): auto-pause ainda envia a tecla nativa sem usar NtSuspendProcess', async () => {
  const { homemenu, order, restore } = loadHomemenuWithMocks();
  let suspendCalls = 0;
  const sentKeys = [];
  const mockPadwatch = {
    setMenu: on => order.push(`pad:menu:${on}`),
    focusOnce: hwnd => { order.push(`pad:focusGuide:${hwnd}`); return true; },
    front: () => { order.push('pad:frontGame'); return true; },
    suspendGame: async () => { suspendCalls++; order.push('pad:suspend'); return true; },
    resumeGame: async () => { order.push('pad:resume'); return true; },
    hasSuspended: () => false,
    sendKeys: async keys => { sentKeys.push(keys); order.push(`pad:keys:${keys.join(',')}`); return true; },
    homeFromNintendo: () => false
  };

  try {
    homemenu.init({
      padwatch: mockPadwatch,
      log: () => {},
      shouldAutoPause: () => true,
      getUi: () => ({ confirmButton: 'a' })
    });
    homemenu.begin({ systemId: 'gc', exe: 'C:\\Emulators\\Dolphin\\Dolphin.exe', systemName: 'GameCube', title: 'Wind Waker', hotkeys: {} });
    homemenu.ready();

    await homemenu.open();
    assert.equal(suspendCalls, 0, 'emulador com tecla de pausa não usa NtSuspendProcess');
    assert.deepEqual(sentKeys, [['f10']], 'enviou a tecla nativa de pausa do Dolphin');
    homemenu.end();
  } finally {
    restore();
  }
});

test('Pausa manual (togglePause) em jogo de PC: garante foco no Guia ANTES de suspender e sempre retoma ao fechar', async () => {
  const { homemenu, order, restore } = loadHomemenuWithMocks();
  let suspended = false;
  const mockPadwatch = {
    setMenu: on => order.push(`pad:menu:${on}`),
    focusOnce: hwnd => { order.push(`pad:focusGuide:${hwnd}`); return true; },
    front: () => { order.push('pad:frontGame'); return true; },
    suspendGame: async () => { suspended = true; order.push('pad:suspend'); return true; },
    resumeGame: async () => { suspended = false; order.push('pad:resume'); return true; },
    hasSuspended: () => suspended,
    sendKeys: async () => true,
    homeFromNintendo: () => false
  };

  try {
    homemenu.init({
      padwatch: mockPadwatch,
      log: () => {},
      shouldAutoPause: () => true,
      getUi: () => ({ confirmButton: 'a' })
    });
    homemenu.begin({ systemId: 'pc', exe: 'C:\\Steam\\Game.exe', systemName: 'Steam', title: 'Game', hotkeys: {} });
    homemenu.ready();

    await homemenu.open();
    order.length = 0;

    const r = await homemenu.togglePause();
    assert.equal(r.paused, true);
    const focusIdx = order.indexOf('pad:focusGuide:7');
    const suspIdx = order.indexOf('pad:suspend');
    assert.ok(focusIdx >= 0 && suspIdx > focusIdx, `foco no Guia (${focusIdx}) precisa acontecer ANTES do NtSuspendProcess (${suspIdx})`);

    order.length = 0;
    await homemenu.act('resume');
    await new Promise(res => setTimeout(res, 90));
    const resIdx = order.indexOf('pad:resume');
    const frontIdx = order.indexOf('pad:frontGame');
    assert.ok(resIdx >= 0 && frontIdx > resIdx, `resumeGame (${resIdx}) precisa acontecer ANTES de devolver foco (${frontIdx})`);
    homemenu.end();
  } finally {
    restore();
  }
});

test('Segurança contra timeout de suspendGame: se padwatch reportar processo suspenso, fechar o Guia sempre retoma', async () => {
  const { homemenu, order, restore } = loadHomemenuWithMocks();
  let suspended = true; // simula processo suspenso tardiamente após timeout
  const mockPadwatch = {
    setMenu: on => order.push(`pad:menu:${on}`),
    focusOnce: () => true,
    front: () => { order.push('pad:frontGame'); return true; },
    suspendGame: async () => false,
    resumeGame: async () => { suspended = false; order.push('pad:resume'); return true; },
    hasSuspended: () => suspended,
    sendKeys: async () => true,
    homeFromNintendo: () => false
  };

  try {
    homemenu.init({
      padwatch: mockPadwatch,
      log: () => {},
      shouldAutoPause: () => true,
      getUi: () => ({ confirmButton: 'a' })
    });
    homemenu.begin({ systemId: 'pc', exe: 'C:\\Steam\\Game.exe', systemName: 'Steam', title: 'Game', hotkeys: {} });
    homemenu.ready();
    await homemenu.open();

    // Mesmo com session.paused === false, se padwatch.hasSuspended() for true, act('resume') precisa chamar resumeGame()
    await homemenu.act('resume');
    assert.ok(order.includes('pad:resume'), 'act("resume") retomou processo que estava suspenso no padwatch');
    homemenu.end();
  } finally {
    restore();
  }
});

test('padwatch: reset de r3Held usa $r3Mask (não 0x0080 fixo) e exporta hasSuspended', { skip: process.platform !== 'win32' }, () => {
  const scripts = [];
  let fakeProc = null;
  const realSpawn = childProcess.spawn;
  childProcess.spawn = (cmd, args) => {
    const ps1 = args[args.indexOf('-File') + 1];
    scripts.push(fs.readFileSync(ps1, 'utf8'));
    const p = new EventEmitter();
    p.stdout = new EventEmitter();
    p.stderr = new EventEmitter();
    p.kill = () => {};
    p.pid = 0;
    fakeProc = p;
    return p;
  };
  const modPath = require.resolve('../../main/padwatch');
  delete require.cache[modPath];
  const padwatch = require(modPath);
  childProcess.spawn = realSpawn;

  const cmdFile = path.join(os.tmpdir(), `orb-r3-freeze-${process.pid}.txt`);
  try {
    assert.equal(typeof padwatch.hasSuspended, 'function', 'padwatch exporta hasSuspended()');
    padwatch.start('l3+r3', 900, () => {}, { home: true, r3Home: 1500, r3Mask: 0x0300, cmdFile });
    assert.equal(scripts.length, 1);
    assert.match(scripts[0], /\(\$b -band \$r3Mask\) -ne \$r3Mask/, 'reset de $r3Held respeita $r3Mask configurável');
    assert.equal(padwatch.hasSuspended(), false);

    fakeProc.stdout.emit('data', Buffer.from('SUSP-STATE 4242\n'));
    assert.equal(padwatch.hasSuspended(), true);
    fakeProc.stdout.emit('data', Buffer.from('SUSP-STATE 0\n'));
    assert.equal(padwatch.hasSuspended(), false);
  } finally {
    try { padwatch.stop(); } catch {}
    fs.rmSync(cmdFile, { force: true });
  }
});

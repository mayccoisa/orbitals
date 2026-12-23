'use strict';
// Bancada dos testes do ROG Ally: Guia, controlador e ligação (ally-guide.js) DE VERDADE; só o chip, o relógio e o Windows
// são de mentira. Usada pelos testes tests/fork/ally-*.test.js. ÁREA SENSÍVEL: skill ally-botoes antes de mexer.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const { ligarAllyAoGuia, ganchosArmoury } = require('../../main/fork/ally-guide');
const { createSystemGuideManager } = require('../../main/fork/system-guide');

const RAIZ = path.join(__dirname, '..', '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-ally-banc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
}

// Gravação do ally-config.json na memória: sem disco no meio, milhares de passos rodam em segundos e sempre na mesma ordem
function discoNaMemoria() {
  const p = fs.promises;
  p.mkdir = async () => {}; p.writeFile = async () => {}; p.rename = async () => {};
}

const volta = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
// relógio de mentira: o teste anda o tempo e vê o que o app faria
function relogio() {
  let agora = 1000, seq = 0; const fila = new Map();
  return {
    now: () => agora,
    setTimer: (fn, ms) => { fila.set(++seq, { at: agora + ms, fn }); return seq; },
    clearTimer: id => fila.delete(id),
    async andar(ms) {
      const fim = agora + ms;
      for (;;) {
        await volta();
        const prox = [...fila].filter(([, x]) => x.at <= fim).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!prox) break;
        fila.delete(prox[0]); agora = prox[1].at; prox[1].fn();
      }
      agora = fim; await volta();
    }
  };
}

// chip que guarda o que os botões mandam e o modo que vale DE VERDADE, e não o que o Orbitals acha
function chip(pid = '1B4C') {
  const c = { presente: true, erro: '', explode: '', teclasFalham: false, teclas: 'fabrica', modo: 'controle', chamadas: [] };
  c.runHelper = async (acao, modo, keys = 0) => {
    c.chamadas.push({ acao, modo, keys });
    if (c.explode) throw new Error(c.explode);
    if (c.erro) return { ok: false, found: false, pid: '', error: c.erro, keys: '' };
    if (!c.presente) return { ok: true, found: false, pid: '', error: '', keys: '' };
    if (acao === 'set') { c.modo = modo === 3 ? 'desktop' : 'controle'; c.teclas = 'fabrica'; } // trocar o modo pode devolver as de fábrica
    if (keys && c.teclasFalham) return { ok: true, found: true, pid, error: '', keys: 'setfeature 31' };
    if (keys === 1) c.teclas = 'guia'; else if (keys === 2) c.teclas = 'fabrica';
    return { ok: true, found: true, pid, error: '', keys: keys ? 'ok' : '' };
  };
  return c;
}

function aparelho(t, hotkey, { c = chip(), dir = tmp(t), allyConfig } = {}) {
  if (hotkey !== undefined) fs.writeFileSync(path.join(dir, 'guide-config.json'), JSON.stringify({ guideHotkey: hotkey }));
  if (allyConfig !== undefined) fs.writeFileSync(path.join(dir, 'ally-config.json'), typeof allyConfig === 'string' ? allyConfig : JSON.stringify(allyConfig));
  const r = relogio(), reg = new Map(), ocupados = new Set(), logs = [], log = (...x) => logs.push(x.join(' '));
  const ap = { reg, ocupados, logs, c, r, dir, abriu: 0, lancar: 0 };
  const gs = {
    register: (a, fn) => { if (ap.lancar > 0) { ap.lancar--; throw new Error('registro indisponível'); } if (ocupados.has(a) || reg.has(a)) return false; reg.set(a, fn); return true; },
    unregister: a => reg.delete(a)
  };
  ap.guide = createSystemGuideManager({ dataDir: dir, log, setTimer: r.setTimer, clearTimer: r.clearTimer });
  t.after(() => ap.guide.stop());
  ap.ally = ligarAllyAoGuia({ guide: ap.guide, dataDir: dir, runHelper: c.runHelper, setTimer: r.setTimer, now: r.now, log });
  ap.armoury = ganchosArmoury(() => ap.ally, log);
  ap.ligar = async (ms = 1000) => {
    ap.guide.applyHotkey(gs, () => { ap.abriu++; });
    ap.ally.startup().catch(e => log('ally startup failed:', e.message)); // igual ao index.js
    await r.andar(ms);
  };
  // o botão físico: manda o que está gravado no chip AGORA; de fábrica, nada chega ao Guia sem o Armoury Crate
  ap.apertar = k => {
    const antes = ap.abriu, fn = c.presente && c.teclas === 'guia' && reg.get(k === 'M1' ? 'F18' : 'F17');
    if (fn) fn();
    return ap.abriu > antes;
  };
  return ap;
}

// o menu do Guia de verdade (main/homemenu.js) com janela e Electron de mentira
function menuDoGuia(opts = {}) {
  let foco = false;
  const win = {
    isDestroyed: () => false, isVisible: () => true, isFocused: () => foco, getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
    getNativeWindowHandle: () => Buffer.from([7, 0, 0, 0, 0, 0, 0, 0]), focus() { foco = true; },
    webContents: { isLoading: () => false, on() {}, once() {}, send() {} }
  };
  for (const k of ['setBounds', 'setAlwaysOnTop', 'showInactive', 'moveTop', 'hide', 'destroy', 'setFocusable', 'setIgnoreMouseEvents', 'loadFile', 'on']) win[k] = () => {};
  const tela = { bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const orig = Module._load;
  Module._load = function (req, ...resto) {
    if (req === 'electron') return { BrowserWindow: function () { return win; }, screen: { getDisplayMatching: () => tela, getPrimaryDisplay: () => tela }, app: { whenReady: () => new Promise(() => {}) }, powerMonitor: { on() {} } };
    if (req === './homeach') return { available: async () => ({ on: false }), list: async () => null };
    return orig.call(this, req, ...resto);
  };
  const mod = require.resolve('../../main/homemenu');
  delete require.cache[mod];
  const menu = require(mod);
  const padwatch = { setMenu() {}, focusOnce: () => true, front: () => true, suspendGame: async () => true, resumeGame: async () => true, hasSuspended: () => false, sendKeys: async () => true, homeFromNintendo: () => false };
  menu.init({ padwatch, log: () => {}, shouldAutoPause: () => false, getUi: () => ({ confirmButton: 'a' }), ...opts });
  return { menu, restaurar: () => { Module._load = orig; delete require.cache[mod]; } };
}

module.exports = { RAIZ, ler, tmp, discoNaMemoria, relogio, chip, aparelho, menuDoGuia };

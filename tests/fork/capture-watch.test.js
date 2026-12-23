'use strict';
// [FORK] Print tirado por outro programa (M2 do Ally pelo Armoury Crate, Barra de Jogos): aviso e som na hora, uma vez só
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createCaptureWatch } = require('../../main/fork/capture-watch');
const { createVolumeOsd } = require('../../main/fork/volume-osd');

const isImage = n => /\.(png|jpe?g)$/i.test(n);
const ate = async (fn, ms = 6000) => { for (const fim = Date.now() + ms; Date.now() < fim;) { if (fn()) return true; await new Promise(r => setTimeout(r, 40)); } return false; };

test('print de outro programa na pasta vigiada avisa uma vez; vídeo, arquivo antigo e print do próprio Orbitals não', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-print-'));
  const vistos = [], w = createCaptureWatch({ getFolders: () => [dir], isImage, onShot: f => vistos.push(path.basename(f)) });
  t.after(() => { w.dispose(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  w.sync(); w.sync();
  w.ignore(path.join(dir, 'meu.png'));
  fs.writeFileSync(path.join(dir, 'meu.png'), 'x');
  fs.writeFileSync(path.join(dir, 'clipe.mp4'), 'x');
  fs.writeFileSync(path.join(dir, 'ally.png'), 'x');
  fs.appendFileSync(path.join(dir, 'ally.png'), 'y');
  assert.ok(await ate(() => vistos.length), 'o print não foi avisado');
  await new Promise(r => setTimeout(r, 500));
  assert.deepEqual(vistos, ['ally.png']);
});

test('arquivo antigo que chega à pasta e print que já saiu dela não avisam; espera terminar de ser gravado', async () => {
  let cb; const vistos = [], st = { 'velho.png': [{ size: 9, mtimeMs: 0 }], 'cresce.png': [{ size: 0, mtimeMs: 1e6 }, { size: 5, mtimeMs: 1e6 }, { size: 9, mtimeMs: 1e6 }, { size: 9, mtimeMs: 1e6 }] };
  let lidas = 0;
  const w = createCaptureWatch({
    getFolders: () => ['C:\\prints'], isImage, onShot: f => vistos.push(path.basename(f)), now: () => 1e6, wait: async () => {},
    watchImpl: (_d, fn) => { cb = fn; return { on() {}, close() {} }; },
    stat: async f => { const l = st[path.basename(f)]; if (!l) throw Object.assign(new Error('x'), { code: 'ENOENT' }); if (/cresce/.test(f)) lidas++; const s = l.length > 1 ? l.shift() : l[0]; return { ...s, isFile: () => true }; }
  });
  w.sync();
  for (const n of ['velho.png', 'sumiu.png', 'cresce.png', 'cresce.png', '..\\..\\cresce.png']) cb('rename', n);
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual(vistos, ['cresce.png']);
  assert.equal(lidas, 4);
});

test('pasta que ainda não existe não derruba e passa a ser vigiada quando nasce', () => {
  let existe = false, n = 0;
  const w = createCaptureWatch({ getFolders: () => ['C:\\x'], isImage, onShot() {}, watchImpl: () => { if (!existe) throw Object.assign(new Error('x'), { code: 'ENOENT' }); n++; return { on() {}, close() {} }; } });
  w.sync(); existe = true; w.sync(); w.sync();
  assert.equal(n, 1);
});

test('aviso do print: o botão da pessoa fura o "Silenciar em jogo"; o automático, não', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../main/fork/index.js'), 'utf8');
  assert.match(src, /forceToast: info\.reason === 'atalho' \|\| info\.reason === 'externo'/);
  assert.match(src, /captures\.watchShots\(\);/);
});

// ---------- barra de volume ----------
function bancada() {
  const log = { js: [], mostrou: 0, escondeu: 0, fechou: 0, janelas: 0 }, timers = [];
  let soltar = null;
  class BrowserWindow {
    constructor(o) { this.o = o; this.morta = false; log.janelas++; log.opts = o; this.webContents = { setWindowOpenHandler() {}, on() {}, executeJavaScript: async js => { log.js.push(js); } }; }
    setIgnoreMouseEvents() {} on(_e, fn) { this.fim = fn; } isDestroyed() { return this.morta; } setBounds(b) { log.b = b; } setAlwaysOnTop() {} moveTop() {}
    showInactive() { log.mostrou++; } hide() { log.escondeu++; } destroy() { this.morta = true; log.fechou++; }
    loadFile() { return new Promise(r => { soltar = r; }); }
  }
  let agora = 0;
  const osd = createVolumeOsd({
    electron: () => ({ BrowserWindow, screen: { getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1280, height: 720 } }) } }),
    now: () => agora, setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; }, clearTimer: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }
  });
  return { osd, log, abrir: () => soltar(), passa: () => { for (const t of timers.splice(0)) t.fn(); }, relogio: v => { agora = v; } };
}

test('barra de volume: apertos seguidos usam uma janela só, com o nível mais novo, sem roubar o foco, e ela some', async () => {
  const b = bancada();
  const p = b.osd.show({ level: 22, muted: false }); b.osd.show({ level: 24, muted: false }); b.osd.show({ level: 26, muted: false });
  b.abrir(); await p;
  assert.equal(b.log.janelas, 1);
  assert.deepEqual(b.log.js, ['mostrar(26, false)']);
  assert.equal(b.log.opts.focusable, false);
  assert.ok(b.log.b.x > 0 && b.log.b.y > 500 && b.log.b.y + b.log.b.height < 720, 'embaixo, no meio, dentro da tela');
  await b.osd.show({ level: 26, muted: true });
  assert.equal(b.log.js.at(-1), 'mostrar(26, true)');
  b.passa(); assert.equal(b.log.js.at(-1), 'esconder()');
  b.passa(); assert.equal(b.log.escondeu, 1); assert.equal(b.log.fechou, 1);
});

test('barra de volume: calada logo depois da barra do Guia, valor estranho não abre nada e nada abre depois de fechar', async () => {
  const b = bancada();
  b.osd.quiet(1000); await b.osd.show({ level: 30 }); assert.equal(b.log.janelas, 0);
  b.relogio(2000); await b.osd.show({ level: 'x' }); await b.osd.show(null); assert.equal(b.log.janelas, 0);
  b.osd.dispose(); await b.osd.show({ level: 30 }); assert.equal(b.log.janelas, 0);
});

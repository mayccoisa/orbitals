'use strict';
// M1/M2 do ROG Ally: o Armoury Crate manda um atalho de teclado e o Orbitals abre o Guia com ele.
// O toque de verdade no Windows fica no roteiro (fluxo-console-m1-guia e fluxo-desk-m1-guia).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSystemGuideManager, GUIDE_HOTKEY_PRESETS } = require('../../main/fork/system-guide');
const { teclas } = require('../../scripts/regressao/apertar-atalho.cjs');

function setup(t, saved) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-m1-'));
  if (saved) fs.writeFileSync(path.join(dir, 'guide-config.json'), JSON.stringify(saved));
  const logs = [], reg = new Map(), taken = new Set();
  const gs = { register: (a, fn) => { if (taken.has(a)) return false; reg.set(a, fn); return true; }, unregister: a => reg.delete(a) };
  const m = createSystemGuideManager({ dataDir: dir, log: (...x) => logs.push(x.join(' ')) });
  t.after(() => { m.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { dir, m, gs, reg, taken, logs };
}

for (const [hotkey, accel] of [['Ctrl+Shift+G', 'CommandOrControl+Shift+G'], ['F13', 'F13']]) {
  test(`M1/M2: ${hotkey} salvo volta a abrir o Guia quando o app reabre ou atualiza`, t => {
    const s = setup(t, { guideHotkey: hotkey });
    let opened = 0;
    assert.equal(s.m.applyHotkey(s.gs, () => { opened++; }).registered, true);
    assert.deepEqual([...s.reg.keys()], ['F17', 'F18', accel]); // F17 e F18: o que o M1/M2 gravado no controle manda
    s.reg.get(accel)();
    assert.equal(opened, 1);
  });
}

test('M1/M2: mudar outra opção do Guia não derruba o atalho', t => {
  const s = setup(t, { guideHotkey: 'F13' });
  s.m.applyHotkey(s.gs, () => {});
  s.m.setConfig({ holdR3ToOpen: false });
  s.m.setConfig({ fpsOverlayPosition: 'top-right' });
  assert.deepEqual([...s.reg.keys()].sort(), ['F13', 'F17', 'F18']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(s.dir, 'guide-config.json'), 'utf8')).guideHotkey, 'F13');
});

test('M1/M2: atalho tomado por outro programa aparece no log, não some calado', t => {
  const s = setup(t, { guideHotkey: 'F13' });
  s.taken.add('F13');
  assert.equal(s.m.applyHotkey(s.gs, () => {}).registered, false);
  assert.ok(s.logs.some(l => l.includes('already taken') && l.includes('F13')));
});

test('M1/M2: F13 e Ctrl+Shift+G estão entre as opções', () => {
  assert.ok(GUIDE_HOTKEY_PRESETS.includes('F13') && GUIDE_HOTKEY_PRESETS.includes('Ctrl+Shift+G'));
});

// (21/12/2026) As telas chamavam boxshelf.fork.guideSetConfig, que não existia no preload: salvar não gravava nada.
test('M1/M2: a tela do botão do Guia chega ao processo principal', async () => {
  const Module = require('node:module');
  const calls = []; let api;
  const load = Module._load;
  Module._load = function (req) {
    if (req !== 'electron') return load.apply(this, arguments);
    return { contextBridge: { exposeInMainWorld: (n, o) => { if (n === 'boxshelf') api = o; } }, webUtils: {}, ipcRenderer: { on() {}, send() {}, invoke: async (c, a) => { calls.push([c, a]); return { ok: true, data: {} }; } } };
  };
  const file = path.join(__dirname, '..', '..', 'preload.js');
  try { delete require.cache[require.resolve(file)]; require(file); } finally { Module._load = load; }
  await api.fork.guideGetConfig();
  await api.fork.guideSetConfig({ guidePadHold: 'l3', guideHotkey: 'F13', holdR3ToOpen: true, repackShowTab: true });
  assert.deepEqual(calls, [['guide:getConfig', undefined], ['guide:setConfig', { guidePadHold: 'l3', guideHotkey: 'F13', holdR3ToOpen: true }]]);
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'main', 'fork', 'index.js'), 'utf8');
  for (const [c] of calls) assert.ok(src.includes(`handle('${c}'`), c);
});

test('condutor do roteiro aperta as teclas certas', () => {
  assert.deepEqual(teclas('Ctrl+Shift+G'), [0x11, 0x10, 0x47]);
  assert.deepEqual(teclas('F13'), [0x7C]);
  assert.throws(() => teclas('Foo'));
});

test('M1/M2 gravados no Ally: F17 e F18 abrem o Guia, e segurar o botão abre uma vez só', t => {
  const s = setup(t, { guideHotkey: 'F13' });
  let opened = 0;
  s.m.applyHotkey(s.gs, () => { opened++; });
  s.m.setAllyKeys(true);
  s.m.setAllyKeys(true);
  assert.deepEqual([...s.reg.keys()].sort(), ['F13', 'F17', 'F18']);
  for (let i = 0; i < 5; i++) s.reg.get('F18')();
  assert.equal(opened, 1);
  s.m.setAllyKeys(false);
  assert.deepEqual([...s.reg.keys()], ['F13']);
});

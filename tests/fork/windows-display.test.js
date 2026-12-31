'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createWindowsDisplayManager,
  parseWindowsOutput,
  parseDisplayRates,
  normalizePowerPlan
} = require('../../main/fork/windows-display');
const winUi = require('../../renderer/fork/guide/windows');
const dpUi = require('../../renderer/fork/guide/display-power');

test('windows-display: normaliza janelas (com ícone base64 seguro), taxas de Hz e planos de energia', () => {
  const sampleIcon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const w = parseWindowsOutput({ hwnd: '12345', pid: 42, processName: 'notepad', title: 'Notas', minimized: false, icon: sampleIcon });
  assert.equal(w.length, 1);
  assert.equal(w[0].hwnd, '12345');
  assert.equal(w[0].icon, sampleIcon);
  assert.equal(parseWindowsOutput({ hwnd: '12346', title: 'X', icon: 'javascript:alert(1)' })[0].icon, '');
  assert.equal(parseWindowsOutput([{ hwnd: 'bad' }, { hwnd: '12345', title: 'A' }, { hwnd: '12345', title: 'Dup' }]).length, 1);

  const d = parseDisplayRates({ width: 1920, height: 1080, hz: 120, rates: [144, 60, 120, 60, 10] });
  assert.deepEqual(d.rates, [60, 120, 144]);
  assert.equal(d.hz, 120);

  assert.equal(normalizePowerPlan('Economia de energia'), 'economia');
  assert.equal(normalizePowerPlan('Alto desempenho'), 'desempenho');
  assert.equal(normalizePowerPlan('Equilibrado'), 'equilibrado');
});

test('guide UI: controllers de Janelas abertas e Tela e Energia montam linhas e acionam IPC', async () => {
  const calls = [];
  const sampleIcon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const api = {
    listWindows: async () => ({ ok: true, windows: [{ hwnd: '900', pid: 7, processName: 'chrome', title: 'YouTube', minimized: false, icon: sampleIcon }] }),
    focusWindow: async h => { calls.push(['focus', h]); return { ok: true }; },
    closeWindow: async h => { calls.push(['close', h]); return { ok: true }; },
    getDisplayPower: async () => ({
      ok: true,
      brightness: { supported: true, level: 60 },
      display: { width: 1920, height: 1080, hz: 60, rates: [60, 120] },
      hdr: { supported: true, enabled: false },
      power: { plan: 'equilibrado' },
      lossless: { installed: true, running: false }
    }),
    setBrightness: async l => { calls.push(['bright', l]); return { ok: true, brightness: { supported: true, level: l } }; },
    setRefreshRate: async hz => { calls.push(['hz', hz]); return { ok: true, display: { width: 1920, height: 1080, hz, rates: [60, 120] } }; },
    setHdr: async on => { calls.push(['hdr', on]); return { ok: true, hdr: { supported: true, enabled: on } }; },
    setPowerPlan: async p => { calls.push(['plan', p]); return { ok: true, power: { plan: p } }; },
    toggleLossless: async () => { calls.push(['lossless']); return { ok: true, launched: true, running: true }; }
  };

  const wCtrl = winUi.create({ api, changed: () => {}, showToast: () => {}, closeGuide: () => calls.push(['closed']) });
  await wCtrl.load();
  const wRows = [];
  wCtrl.rows({ addRow: r => wRows.push(r), addSep: () => {}, addLabel: () => {}, htmlParts: [], leaveSubView: () => {} });
  const itemRow = wRows.find(r => r.id === 'win-item:900');
  assert.ok(itemRow, 'lista mostra 1 item por janela sem duplicar');
  assert.equal(itemRow.thumb, sampleIcon, 'mostra o ícone real da janela');
  assert.equal(itemRow.thumbSq, true);
  assert.equal(wRows.filter(r => r.id.includes('900')).length, 1);
  itemRow.onChoose(); // seleciona a janela para escolher Abrir ou Fechar
  const actRows = [];
  wCtrl.rows({ addRow: r => actRows.push(r), addSep: () => {}, addLabel: () => {}, htmlParts: [], leaveSubView: () => {} });
  const focusRow = actRows.find(r => r.id === 'win-focus:900');
  assert.ok(focusRow && actRows.find(r => r.id === 'win-close:900'));
  await focusRow.onChoose();
  assert.deepEqual(calls.slice(0, 2), [['focus', '900'], ['closed']]);

  const dpCtrl = dpUi.create({ api, changed: () => {}, showToast: () => {} });
  await dpCtrl.load();
  const dpRows = [];
  dpCtrl.rows({ addRow: r => dpRows.push(r), addSep: () => {}, addLabel: () => {}, htmlParts: [], leaveSubView: () => {} });
  await dpRows.find(r => r.id === 'dp-bright').onStep(1);
  await dpRows.find(r => r.id === 'dp-hz').onChoose();
  await dpRows.find(r => r.id === 'dp-hdr').onChoose();
  await dpRows.find(r => r.id === 'dp-plan').onChoose();
  await dpRows.find(r => r.id === 'dp-lossless').onChoose();
  assert.deepEqual(calls.slice(2), [['bright', 70], ['hz', 120], ['hdr', true], ['plan', 'desempenho'], ['lossless']]);
});

test('windows-display (real Windows read-only): lista janelas e lê display/energia sem erro', async t => {
  if (process.platform !== 'win32') return t.skip('Windows only');
  const mgr = createWindowsDisplayManager({ log: () => {} });
  try {
    const wins = await mgr.listOpenWindows();
    assert.equal(wins.ok, true);
    assert.ok(Array.isArray(wins.windows));

    const dp = await mgr.getDisplayPowerState();
    assert.equal(dp.ok, true);
    assert.ok(dp.display.width > 0 && dp.display.height > 0 && dp.display.hz >= 24);
    assert.ok(['economia', 'equilibrado', 'desempenho'].includes(dp.power.plan));

    // Validação de entrada segura nas ações internas (sem alterar nada no sistema real)
    assert.deepEqual(await mgr.focusWindow('invalido'), { ok: false });
    assert.deepEqual(await mgr.closeWindow('invalido'), { ok: false });
    assert.deepEqual(await mgr.setRefreshRate(5), { ok: false });
  } finally {
    mgr.stop();
  }
});

test('windows-display: ações internas (brilho, HDR, energia, Lossless Scaling) com worker simulado', async () => {
  const sent = [];
  const mgr = createWindowsDisplayManager({
    findLossless: () => '',
    callFn: async (cmd, payload) => {
      sent.push([cmd, payload]);
      if (cmd === 'setBrightness') return { ok: true, brightness: { supported: true, level: payload.level } };
      if (cmd === 'setHdr') return { ok: true, hdr: { supported: true, enabled: payload.enabled } };
      if (cmd === 'setPowerPlan') return { ok: true, power: { plan: 'desempenho' } };
      if (cmd === 'displayPower') return { ok: true, brightness: { supported: true, level: 80 }, display: { width: 1920, height: 1080, hz: 120, rates: [60, 120] }, hdr: { supported: true, enabled: true }, power: { plan: 'desempenho' }, losslessRunning: true };
      if (cmd === 'sendLosslessKey') return { ok: true };
      return { ok: true };
    }
  });
  assert.equal((await mgr.setBrightness(130)).brightness.level, 100);
  assert.equal((await mgr.setHdr(true)).hdr.enabled, true);
  assert.equal((await mgr.setPowerPlan('desempenho')).ok, true);
  assert.deepEqual(await mgr.toggleLosslessScaling(), { ok: true, launched: false, running: true });
  assert.ok(sent.some(([c]) => c === 'sendLosslessKey'));
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createWindowsDisplayManager,
  parseWindowsOutput,
  mergeWindowThumbnails,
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

test('windows-display: mescla miniaturas reais por HWND e renderiza carrossel tela cheia com controles', async () => {
  const sampleThumb = 'data:image/jpeg;base64,' + 'A'.repeat(64);
  const sampleIcon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const merged = mergeWindowThumbnails(
    [
      { hwnd: '101', title: 'Jogo A', processName: 'jogo', minimized: false, icon: sampleIcon, thumbnail: '' },
      { hwnd: '202', title: 'Chrome', processName: 'chrome', minimized: true, icon: sampleIcon, thumbnail: '' }
    ],
    [
      { id: 'window:101:0', name: 'Jogo A', thumbnail: sampleThumb },
      { id: 'window:999:0', name: 'Invalido', thumbnail: 'javascript:alert(1)' }
    ]
  );
  assert.equal(merged[0].thumbnail, sampleThumb);
  assert.equal(merged[1].thumbnail, '');

  const mgr = createWindowsDisplayManager({
    callFn: async cmd => (cmd === 'listWindows' ? { ok: true, windows: [{ hwnd: '101', pid: 1, processName: 'jogo', title: 'Jogo A', icon: sampleIcon }] } : { ok: true }),
    captureWindows: async () => [{ id: 'window:101:0', name: 'Jogo A', thumbnail: sampleThumb }]
  });
  const live = await mgr.listOpenWindows();
  assert.equal(live.windows[0].thumbnail, sampleThumb);

  const actions = [];
  const ctrl = winUi.create({
    api: {
      listWindows: async () => ({ ok: true, windows: merged }),
      focusWindow: async h => { actions.push(['focus', h]); return { ok: true }; },
      closeWindow: async h => { actions.push(['close', h]); return { ok: true }; }
    },
    changed: () => {},
    showToast: m => actions.push(['toast', m]),
    closeGuide: () => actions.push(['closed'])
  });
  await ctrl.load();
  const html = ctrl.renderFull({ glyph: k => (k === 'ok' ? 'A' : 'B'), glyphX: k => k.toUpperCase() });
  assert.ok(html.includes('ws-stage') && html.includes('ws-shot') && html.includes('ws-fallback') && html.includes('Alternar para janela'));
  assert.equal(ctrl.index(), 0);
  assert.equal(ctrl.move(1), true);
  assert.equal(ctrl.index(), 1);
  assert.equal(ctrl.move(1), false); // clamped at end
  ctrl.onPress('x');
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(actions[0], ['close', '202']);
  ctrl.onPress('left');
  assert.equal(ctrl.index(), 0);
  ctrl.onPress('a');
  await new Promise(r => setTimeout(r, 20));
  assert.ok(actions.some(([k, v]) => k === 'focus' && v === '101'));
  let left = false;
  ctrl.onPress('b', { leaveSubView: () => { left = true; } });
  assert.equal(left, true);
});

'use strict';
// Os botões do Guia que mexem no Windows (som, Bluetooth, Wi-Fi, avião, teclado, FPS): cada um manda a ordem certa ao
// ajudante de sistema, com o valor limpo, e devolve a resposta dele. O ajudante aqui é falso: nada do Windows muda.
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const ordens = [];
let responder = () => ({ ok: true });
const spawnReal = cp.spawn;
cp.spawn = () => {
  const p = new EventEmitter();
  p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.kill = () => { p.killed = true; };
  p.stdin = { write: linha => {
    const { id, cmd, ...dados } = JSON.parse(linha);
    ordens.push([cmd, dados]);
    const r = responder(cmd, dados);
    setImmediate(() => p.stdout.emit('data', Buffer.from(JSON.stringify(r instanceof Error ? { id, ok: false, error: r.message } : { id, ok: true, data: r }) + '\n')));
  }, end() {} };
  return p;
};
const guia = require('../../main/fork/system-guide');
cp.spawn = spawnReal;

const so = { skip: process.platform !== 'win32' && 'o ajudante de sistema só existe no Windows' };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-guia-acoes-'));
const g = guia.createSystemGuideManager({ dataDir: dir });
test.after(() => { if (g.dispose) g.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
const pediu = async (fn, ...args) => { ordens.length = 0; const volta = await g[fn](...args); return { volta, ordem: ordens[0] }; };

test('volume e mudo: valor sempre entre 0 e 100, e o microfone não se confunde com o som', so, async () => {
  responder = (cmd, d) => ({ audio: { volume: d.volume } });
  assert.deepEqual((await pediu('setVolume', 33.4)).ordem, ['setVolume', { volume: 33 }]);
  assert.deepEqual((await pediu('setVolume', 900)).ordem, ['setVolume', { volume: 100 }]);
  assert.deepEqual((await pediu('setVolume', -5)).ordem, ['setVolume', { volume: 0 }]);
  assert.deepEqual((await pediu('setVolume', 'x')).ordem, ['setVolume', { volume: 0 }]);
  assert.deepEqual((await pediu('setMute', true)).ordem, ['setMute', { muted: true, isMic: false }]);
  assert.deepEqual((await pediu('setMute', false, true)).ordem, ['setMute', { muted: false, isMic: true }]);
  assert.deepEqual((await pediu('setAudioOutput', 'fone')).ordem, ['setAudioOutput', { deviceId: 'fone' }]);
});

test('Bluetooth, Wi-Fi e modo avião mandam a ordem do botão', so, async () => {
  responder = () => ({ feito: true });
  assert.deepEqual((await pediu('setBluetoothEnabled', true)).ordem, ['setBluetooth', { enabled: true }]);
  assert.deepEqual((await pediu('setWifiEnabled', false)).ordem, ['setWifi', { enabled: false }]);
  assert.deepEqual((await pediu('setAirplaneMode', true)).ordem, ['setAirplane', { enabled: true }]);
  assert.deepEqual((await pediu('connectBluetoothDevice', { deviceId: 'd1', mac: 'AA' })).ordem, ['btConnect', { deviceId: 'd1', mac: 'AA', connect: true }]);
  assert.deepEqual((await pediu('connectBluetoothDevice', { deviceId: 'd1', connect: false })).ordem, ['btConnect', { deviceId: 'd1', mac: '', connect: false }]);
  assert.deepEqual((await pediu('scanBluetoothDevices')).ordem, ['btScan', {}]);
  const par = await pediu('pairBluetoothDevice', 'd2');
  assert.deepEqual(par, { ordem: ['btPair', { deviceId: 'd2' }], volta: { feito: true } });
});

test('desempenho, música tocando e som por programa', so, async () => {
  responder = cmd => (cmd === 'perf' ? { cpu: 12 } : { media: null, sessions: null });
  assert.deepEqual((await pediu('getPerf')).volta, { cpu: 12 });
  const m = await pediu('getMedia', { includeThumb: 1 });
  assert.deepEqual(m.ordem, ['media', { includeThumb: true }]);
  assert.ok('media' in m.volta && Array.isArray(m.volta.sessions), 'sem nada tocando a tela ainda recebe lista');
  assert.deepEqual((await pediu('getAudioSessions')).volta, { sessions: [] });
});

test('o atalho do contador de FPS só troca de estado quando o Windows aceita', so, async () => {
  responder = () => ({ ok: true });
  const liga = await pediu('triggerFpsHotkey', 'ctrl+p');
  assert.deepEqual(liga.ordem, ['hotkey', { spec: 'ctrl+p' }]);
  const antes = liga.volta.enabled;
  responder = () => ({ ok: false });
  assert.equal((await pediu('triggerFpsHotkey')).volta.enabled, antes);
});

test('teclado na tela abre pelo ajudante, sem abrir outro programa', so, async () => {
  responder = () => ({ ok: true });
  assert.deepEqual(await pediu('showTouchKeyboard'), { volta: { ok: true, method: 'ITipInvocation' }, ordem: ['touchKbd', {}] });
});

test('falha do Windows chega à tela como recusa', so, async () => {
  responder = () => new Error('sem adaptador');
  await assert.rejects(g.setWifiEnabled(true), /sem adaptador/);
});

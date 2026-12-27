'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

function loadCaptureSound() {
  let listener = null;
  const played = [];
  let offScheduled = 0;
  const ctx = {
    window: {
      boxshelf: { fork: { onCapturesChanged: fn => { listener = fn; } } },
      Sound: { play: name => played.push(name) },
      soundOff: () => {}
    },
    console,
    setTimeout: fn => { offScheduled++; return fn; }
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'renderer/fork/captures/capture-sound.js'), 'utf8'), ctx);
  return { fire: d => listener && listener(d), played, getOffCount: () => offScheduled };
}

test('capture-sound: toca som instantâneo para print, clipe 30s e gravação sem duplicar no captured', () => {
  const h = loadCaptureSound();
  h.fire({ sound: 'shot' });
  h.fire({ captured: 1, soundPlayed: true }); // não deve tocar de novo
  h.fire({ sound: 'clip' });
  h.fire({ sound: 'recStart' });
  h.fire({ sound: 'recStop' });
  h.fire({ captured: 1 }); // print externo/automático ainda toca shot
  h.fire({ sound: 'invalido' }); // ignorado
  assert.deepEqual(h.played, ['shot', 'clip', 'recStart', 'recStop', 'shot']);
  assert.equal(h.getOffCount(), 5);
});

test('sound.js e main: definem vozes clip/recStart/recStop e disparam antes da gravação', () => {
  const soundSrc = fs.readFileSync(path.join(ROOT, 'renderer/sound.js'), 'utf8');
  assert.ok(soundSrc.includes('clip()'), 'sound.js deve definir clip()');
  assert.ok(soundSrc.includes('recStart()'), 'sound.js deve definir recStart()');
  assert.ok(soundSrc.includes('recStop()'), 'sound.js deve definir recStop()');

  const capSrc = fs.readFileSync(path.join(ROOT, 'main/fork/captures.js'), 'utf8');
  assert.ok(capSrc.indexOf("onChanged({ sound: 'shot' })") < capSrc.indexOf('await captureScreenPng(rawFile)'), 'som do print deve tocar antes de captureScreenPng');

  const idxSrc = fs.readFileSync(path.join(ROOT, 'main/fork/index.js'), 'utf8');
  assert.ok(idxSrc.indexOf("sound: 'clip'") < idxSrc.indexOf('await videoRecorder.saveReplayClip'), 'som do clipe 30s deve tocar antes de saveReplayClip');
  assert.ok(idxSrc.indexOf("wasRec ? 'recStop' : 'recStart'") < idxSrc.indexOf('await videoRecorder.toggle'), 'som de gravação deve tocar antes de videoRecorder.toggle');
});

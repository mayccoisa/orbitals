// [FORK] Sons do Guia e do print (docs/SONS-GUIA-PRINT-PLAN.md).
// Origem (20/12/2026): o Guia abria com os dois cliques secos do "open" e o print pelo atalho não tocava nada.
// O motor roda de verdade aqui, sobre um Web Audio de mentira que conta quantas fontes de som começam.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function motor() {
  let starts = 0;
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const node = () => new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'start') return () => { starts++; };
      if (/^(gain|frequency|Q|pan|delayTime|threshold|knee|ratio|attack|release|detune|playbackRate)$/.test(k)) return (t[k] = param());
      return () => node();
    },
    set: (t, k, v) => { t[k] = v; return true; }
  });
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = 'running'; this.destination = node(); }
    createBuffer(ch, n) { const d = Array.from({ length: ch }, () => new Float32Array(n)); return { numberOfChannels: ch, length: n, sampleRate: 44100, getChannelData: i => d[i] }; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  for (const m of ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createStereoPanner', 'createDynamicsCompressor', 'createWaveShaper', 'createConvolver', 'createDelay', 'createChannelSplitter', 'createChannelMerger']) Ctx.prototype[m] = () => node();
  const win = { AudioContext: Ctx, addEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false }) };
  const sb = { window: win, performance: { now: () => Date.now() }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, console, Math, Date, Promise, Float32Array, Uint8Array, Map, Set, WeakMap, JSON, Number, String, Array, Object, Error, CustomEvent: class {}, navigator: {}, document: { addEventListener() {}, hidden: false } };
  sb.window.window = win; sb.AudioContext = Ctx;
  vm.createContext(sb);
  vm.runInContext(read('renderer/sound.js'), sb, { filename: 'sound.js' });
  const S = win.Sound;
  return { S, tocou: nome => { const a = starts; S.play(nome); return starts - a; } };
}

for (const tema of ['xbox', 'aero', 'handheld', 'musicbox', 'living', 'disc']) {
  test(`no tema ${tema}, abrir e fechar o Guia e o print tocam som próprio`, () => {
    const { S, tocou } = motor();
    S.set({ theme: tema, enabled: true, volume: .7 });
    for (const nome of ['guideOpen', 'guideClose', 'shot']) assert.ok(tocou(nome) > 0, `${nome} não tocou no tema ${tema}`);
  });
}

test('com os sons do Orbitals desligados, nenhuma das três deixas toca', () => {
  const { S, tocou } = motor();
  S.set({ theme: 'xbox', enabled: false });
  for (const nome of ['guideOpen', 'guideClose', 'shot']) assert.strictEqual(tocou(nome), 0, `${nome} tocou com o som desligado`);
});

test('o Guia abre com o Sopro e fecha com o espelho dele', () => {
  const home = read('renderer/home.js');
  assert.match(home, /cue\('guideOpen'\)/, 'abrir o Guia não toca guideOpen');
  assert.match(home, /action === 'quit' \? 'guideClose' : 'open'/, 'voltar ao jogo ou sair não toca guideClose');
});

test('o print pelo Guia não toca o som de abrir (o Obturador vem da janela principal)', () => {
  const home = read('renderer/home.js');
  const bloco = /await guideApi\.captureNow\(\);[\s\S]*?catch/.exec(home);
  assert.ok(bloco, 'não achei o print do Guia');
  assert.doesNotMatch(bloco[0], /cue\(/, 'o print do Guia ainda toca um som próprio e dobraria com o Obturador');
});

test('a janela principal toca o Obturador a cada captura salva', () => {
  const idx = read('renderer/index.html');
  assert.match(idx, /<script src="fork\/captures\/capture-sound\.js"><\/script>/, 'index.html não carrega capture-sound.js');
  const cs = read('renderer/fork/captures/capture-sound.js');
  assert.match(cs, /onCapturesChanged/);
  assert.match(cs, /Sound\.play\('shot'\)/);
  const main = read('main/fork/captures.js');
  assert.match(main, /onChanged\(\{\s*captured: 1/, 'captureNow deixou de avisar captured: 1');
});

test('o aviso de captura dispara o som só quando houve captura', () => {
  let ouvinte = null, tocado = 0;
  const win = { boxshelf: { fork: { onCapturesChanged: fn => { ouvinte = fn; } } }, Sound: { play: n => { if (n === 'shot') tocado++; } } };
  const sb = { window: win, Sound: win.Sound, Number };
  vm.createContext(sb);
  vm.runInContext(read('renderer/fork/captures/capture-sound.js'), sb);
  assert.ok(ouvinte, 'não se inscreveu no aviso de capturas');
  ouvinte({ moved: 3 });
  assert.strictEqual(tocado, 0, 'organizar a pasta não pode tocar o Obturador');
  ouvinte({ captured: 1, file: 'x.png' });
  assert.strictEqual(tocado, 1);
});

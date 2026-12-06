// [FORK] Todo som oferecido nas Configurações e no menu rápido precisa tocar a própria voz.
// Origem (06/12/2026): o padrão virou "xbox" na 1.23.0, mas o motor (renderer/sound.js) não tinha "xbox"
// na lista de vozes e caía no Aero. O dono escolhia Xbox e ouvia Aero.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const sound = read('renderer/sound.js');
const settings = read('renderer/settings.js');
const app = read('renderer/app.js');
const config = read('main/config.js');

// ids que o resolve() do motor trata por conta própria, fora da lista de vozes
const ESPECIAIS = new Set(['off', 'melody', 'musicbox']);
const voices = JSON.parse(/const VOICES = (\[[^\]]*\])/.exec(sound)[1].replace(/'/g, '"'));
const idsDe = trecho => [...trecho.matchAll(/\["([a-z]+)","/g)].map(m => m[1]);

test('o motor de som tem a voz Xbox, que é o padrão', () => {
  assert.match(config, /soundTheme: 'xbox'/, 'padrão da config é xbox');
  assert.ok(voices.includes('xbox'), `VOICES do sound.js não tem xbox: ${voices.join(', ')}`);
});

test('todo som das Configurações toca a própria voz', () => {
  const opts = idsDe(/const VOICE_OPTS=\[(.*?)\];/.exec(settings)[1]);
  assert.ok(opts.length > 3);
  for (const id of opts) if (!ESPECIAIS.has(id)) assert.ok(voices.includes(id), `Configurações oferece "${id}", que o motor troca por Aero`);
});

test('o menu rápido oferece o Xbox e só vozes que existem', () => {
  const qm = idsDe(/const QM_SOUNDS=\[(.*?)\];/.exec(app)[1]);
  assert.ok(qm.includes('xbox'), `menu rápido sem xbox: ${qm.join(', ')}`);
  for (const id of qm) if (!ESPECIAIS.has(id)) assert.ok(voices.includes(id), `menu rápido oferece "${id}", que o motor troca por Aero`);
});

test('a lista de sons do motor mostra o Xbox com nome', () => {
  assert.match(sound, /\['xbox', '[^']+', '[^']+'\]/, 'BUILT do sound.js sem a linha do xbox (nameOf cai em "Aero")');
});

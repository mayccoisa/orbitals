'use strict';
// [FORK] "Abrir o Guia segurando R3" existe nas Configurações do Console, do Desktop e no onboarding e grava
// holdR3ToOpen. Quem o ajudante do controle lê é guidePadHold: sem a tradução o interruptor não fazia nada em
// nenhum dos dois modos. Paridade: o mesmo patch vale venha de qualquer modo.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createSystemGuideManager, guidePadMask } = require('../../main/fork/system-guide');

function manager() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-r3-toggle-'));
  return { g: createSystemGuideManager({ dataDir: dir }), dir };
}

test('desligar o interruptor desliga o R3 no ajudante e fica gravado', () => {
  const { g, dir } = manager();
  assert.equal(g.getConfig().holdR3ToOpen, true);
  const c = g.setConfig({ holdR3ToOpen: false });
  assert.equal(c.guidePadHold, 'off');
  assert.equal(c.holdR3ToOpen, false);
  assert.equal(guidePadMask(c.guidePadHold), 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'guide-config.json'), 'utf8')).guidePadHold, 'off');
});

test('religar volta ao R3; com outro botão escolhido, religar não troca a escolha', () => {
  const { g } = manager();
  g.setConfig({ holdR3ToOpen: false });
  assert.equal(g.setConfig({ holdR3ToOpen: true }).guidePadHold, 'r3');
  g.setConfig({ guidePadHold: 'l3' });
  assert.equal(g.setConfig({ holdR3ToOpen: true }).guidePadHold, 'l3');
});

test('a escolha explícita do botão vence o interruptor no mesmo patch', () => {
  const { g } = manager();
  assert.equal(g.setConfig({ holdR3ToOpen: false, guidePadHold: 'back' }).guidePadHold, 'back');
});

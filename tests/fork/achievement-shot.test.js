'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAchievementShot } = require('../../main/fork/achievement-shot');
const ev = (title = 'Alfa') => ({ game: { title } });
const volta = () => new Promise(r => setImmediate(r));

test('print limpo: o aviso só aparece depois de a foto ficar pronta', async () => {
  const ordem = []; let pronta;
  const s = createAchievementShot({ shouldShot: () => true, captureNow: () => new Promise(r => { ordem.push('começou'); pronta = () => { ordem.push('foto'); r(); }; }) });
  s.antes(ev(), () => ordem.push('aviso'));
  await volta();
  assert.deepEqual(ordem, ['começou']);
  pronta(); await volta();
  assert.deepEqual(ordem, ['começou', 'foto', 'aviso']);
});

test('print limpo: foto que falha ou trava não segura o aviso, e ele sai uma vez só', async () => {
  let avisos = 0; const logs = [];
  const falha = createAchievementShot({ shouldShot: () => true, log: (...a) => logs.push(a.join(' ')), captureNow: async () => { throw new Error('sem tela'); } });
  falha.antes(ev(), () => avisos++); await volta();
  assert.equal(avisos, 1); assert.match(logs[0], /sem tela/);
  let solta; const trava = createAchievementShot({ shouldShot: () => true, captureNow: () => new Promise(r => { solta = r; }) });
  trava.antes(ev(), () => avisos++, 20);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(avisos, 2);
  solta(); await volta();
  assert.equal(avisos, 2);
});

test('sem print pedido, o aviso sai na hora e nenhuma foto é tirada', async () => {
  let fotos = 0, avisos = 0;
  const s = createAchievementShot({ shouldShot: () => false, captureNow: async () => { fotos++; } });
  s.antes(ev(), () => avisos++); s.depois(ev(), 0);
  await Promise.resolve(); // só o tempo de a leva terminar
  assert.deepEqual([fotos, avisos], [0, 1]);
});

test('print só de platina: o bronze da mesma leva não aparece na foto, venha antes ou depois dela', async () => {
  for (const leva of [['bronze', 'platina'], ['platina', 'bronze']]) {
    const ordem = []; let pronta;
    const s = createAchievementShot({ shouldShot: e => e.tier === 'platina', captureNow: () => new Promise(r => { pronta = () => { ordem.push('foto'); r(); }; }) });
    for (const tier of leva) s.antes({ ...ev(), tier }, () => ordem.push(tier));
    await volta();
    assert.deepEqual(ordem, [], leva.join());
    pronta(); await volta();
    assert.equal(ordem[0], 'foto'); assert.deepEqual(ordem.slice(1).sort(), ['bronze', 'platina']);
    s.antes({ ...ev(), tier: 'bronze' }, () => ordem.push('outro')); await volta();
    assert.equal(ordem.at(-1), 'outro'); // foto já pronta não segura mais ninguém
  }
});

test('conquistas do mesmo instante dividem a foto; outro jogo ou outro momento tira a sua', async () => {
  let t = 1000, avisos = 0; const fotos = [];
  const s = createAchievementShot({ shouldShot: () => true, now: () => t, captureNow: async o => { fotos.push(o.gameName); } });
  for (let i = 0; i < 3; i++) s.antes(ev(), () => avisos++);
  await volta();
  assert.deepEqual([fotos.length, avisos], [1, 3]);
  s.antes(ev('Beta'), () => {}); t += 400; s.antes(ev('Beta'), () => {});
  await volta();
  assert.deepEqual(fotos, ['Alfa', 'Beta', 'Beta']);
});

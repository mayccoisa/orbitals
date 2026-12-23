'use strict';
// CONTRATO, camada "matriz": cada tecla do Guia × cada Ally × cada modo × cada momento de risco (dono, 22/12/2026: "nenhuma
// outra melhoria feita quebre essa parte"). Onde a nightling.3 falhou foi numa casa da matriz que ninguém testou.
// Roda no portão de publicação. Não apague nem afrouxe um caso sem o dono pedir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { discoNaMemoria, chip, aparelho, tmp } = require('./ally-bancada');
const { ganchosArmoury } = require('../../main/fork/ally-guide');
const { GUIDE_HOTKEY_PRESETS, usaBotoesDoAlly } = require('../../main/fork/system-guide');
discoNaMemoria();

const LIGAM = ['Ctrl+Shift+G', 'F13'];
const NAO_LIGAM = GUIDE_HOTKEY_PRESETS.filter(k => !LIGAM.includes(k));
const MODOS = ['controle', 'desktop', 'auto'];

// ----- tecla × aparelho × boot -----
for (const hotkey of LIGAM) {
  for (const pid of ['1B4C', '1ABE']) {
    test(`boot: ${hotkey} no Ally ${pid} grava os botões, e M1 e M2 estão registrados`, async t => {
      const ap = aparelho(t, hotkey, { c: chip(pid) });
      await ap.ligar();
      assert.equal(ap.c.teclas, 'guia');
      assert.ok(ap.reg.has('F17') && ap.reg.has('F18'));
      assert.equal(ap.apertar('M1'), true);
    });
  }
  for (const s of [5, 20, 60, 110]) {
    test(`boot: ${hotkey}, controle que só aparece ${s} s depois é gravado`, async t => {
      const ap = aparelho(t, hotkey);
      ap.c.presente = false;
      await ap.ligar(s * 1000);
      ap.c.presente = true;
      await ap.r.andar(70000);
      assert.equal(ap.apertar('M2'), true);
    });
  }
  test(`boot: ${hotkey}, tecla presa por outro programa e controle atrasado ao mesmo tempo`, async t => {
    const ap = aparelho(t, hotkey);
    for (const k of ['F17', 'F18', 'F13', 'CommandOrControl+Shift+G']) ap.ocupados.add(k);
    ap.c.presente = false;
    await ap.ligar(8000);
    ap.ocupados.clear(); ap.c.presente = true;
    await ap.r.andar(120000);
    assert.equal(ap.apertar('M1'), true);
  });
}
for (const hotkey of NAO_LIGAM) {
  test(`boot: com ${hotkey} os botões nunca são tocados, em nenhum momento, e o log diz por quê`, async t => {
    const ap = aparelho(t, hotkey);
    await ap.ligar();
    for (const x of [() => ap.armoury.onStoreAppStep(), () => ap.armoury.onStoreAppSettled(), () => ap.ally.setContext({ inGame: true }, 'jogo'),
      () => ap.ally.healKeys('Guia aberto'), () => ap.ally.reapply('volta da suspensão'), () => ap.ally.setMode('desktop'), () => ap.ally.guideClosed(),
      () => ap.ally.setContext({ inGame: false }, 'jogo')]) { x(); await ap.r.andar(70000); }
    assert.ok(ap.c.chamadas.every(x => !x.keys), 'nenhum pedido com teclas');
    assert.equal(ap.reg.has('F18'), false);
    assert.ok(ap.logs.some(l => l.includes('M1/M2 não abrem o Guia') && l.includes(hotkey)));
  });
}

// ----- modo × momento de risco: depois de cada um, os botões continuam no Guia -----
const MOMENTOS = {
  'o Armoury Crate sobe': ap => { ap.c.teclas = 'fabrica'; ap.armoury.onStoreAppStep(); },
  'o Armoury Crate assenta': ap => { ap.c.teclas = 'fabrica'; ap.armoury.onStoreAppSettled(); },
  'um jogo abre': async ap => { ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(1500); ap.c.teclas = 'fabrica'; },
  'um jogo abre e o perfil chega tarde': async ap => { ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(40000); ap.c.teclas = 'fabrica'; },
  'um jogo fecha': async ap => { ap.ally.setContext({ inGame: true }, 'jogo'); await ap.r.andar(90000); ap.ally.setContext({ inGame: false }, 'jogo fechou'); ap.c.teclas = 'fabrica'; },
  'o Guia abre': async ap => { await ap.r.andar(61000); ap.c.teclas = 'fabrica'; ap.ally.healKeys('Guia aberto'); },
  'volta da suspensão': async ap => { ap.c.teclas = 'fabrica'; ap.c.presente = false; ap.ally.reapply('volta da suspensão'); await ap.r.andar(9000); ap.c.presente = true; },
  'troca para Controle': ap => { ap.ally.setMode('controle'); },
  'troca para Desktop': ap => { ap.ally.setMode('desktop'); },
  'troca para Automático': ap => { ap.ally.setMode('auto'); },
  'vai para a área de trabalho': ap => { ap.ally.setContext({ onDesktop: true }, 'minimizou'); },
  'troca de tema': ap => { ap.ally.setContext({ theme: 'padrao' }, 'Modo Desktop'); }
};
for (const modo of MODOS) {
  for (const [nome, fazer] of Object.entries(MOMENTOS)) {
    test(`momento: no modo ${modo}, depois que ${nome}, o M1 abre o Guia`, async t => {
      const ap = aparelho(t, 'Ctrl+Shift+G');
      await ap.ligar();
      await ap.ally.setMode(modo);
      await ap.r.andar(1000);
      await fazer(ap);
      await ap.r.andar(65000);
      assert.equal(ap.c.teclas, 'guia');
      assert.equal(ap.apertar('M1'), true);
    });
  }
}

// ----- troca de modo: as nove idas e vindas, e o que a pessoa escolhe chega ao chip -----
for (const de of MODOS) {
  for (const para of MODOS) {
    test(`modo: de ${de} para ${para} sempre chega ao chip, mesmo trocado por fora`, async t => {
      const ap = aparelho(t, 'Ctrl+Shift+G');
      await ap.ligar();
      await ap.ally.setMode(de);
      const quer = para === 'desktop' ? 'desktop' : 'controle';
      ap.c.modo = quer === 'desktop' ? 'controle' : 'desktop'; // o Command Center trocou, sem avisar
      const n = ap.c.chamadas.length, r = await ap.ally.setMode(para);
      assert.equal(r.ok, true);
      assert.equal(r.state.mode, para);
      assert.ok(ap.c.chamadas.length > n, 'falou com o chip');
      assert.equal(ap.c.modo, quer);
      assert.equal(ap.c.teclas, 'guia');
    });
  }
}
for (const para of MODOS) {
  test(`modo: ${para} escolhido num jogo resiste ao programa da ASUS depois que o Guia fecha`, async t => {
    const ap = aparelho(t, 'F13');
    await ap.ligar();
    ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(90000);
    await ap.ally.setMode(para);
    const quer = para === 'desktop' ? 'desktop' : 'controle'; // Automático num jogo é controle
    ap.ally.guideClosed();
    await ap.r.andar(500); ap.c.modo = quer === 'desktop' ? 'controle' : 'desktop';
    await ap.r.andar(1500); ap.c.modo = quer === 'desktop' ? 'controle' : 'desktop'; // e de novo, mais tarde
    await ap.r.andar(5000);
    assert.equal(ap.c.modo, quer);
  });
}
test('modo: o ajudante falha na hora da escolha, a tela fica sabendo, e fechar o Guia tenta de novo', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  ap.c.erro = 'setfeature 31';
  assert.equal((await ap.ally.setMode('desktop')).ok, false);
  ap.c.erro = '';
  ap.ally.guideClosed(); await ap.r.andar(6000);
  assert.equal(ap.c.modo, 'desktop');
});
test('modo: cliques seguidos valem pelo último, e nome estranho não chega ao chip', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  ap.ally.setMode('desktop'); ap.ally.setMode('auto'); await ap.ally.setMode('controle');
  assert.equal(ap.c.modo, 'controle');
  const n = ap.c.chamadas.length;
  for (const x of ['', 'Desktop', null, undefined, 3, {}, '../x', '__proto__']) assert.equal((await ap.ally.setMode(x)).ok, false);
  assert.equal(ap.c.chamadas.length, n);
});

// ----- o que dá errado no Windows -----
test('falha: ajudante que LANÇA erro no boot (disco cheio, antivírus) não mata a ligação: os botões voltam sozinhos', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  ap.c.explode = 'EACCES: ally.ps1';
  await ap.ligar(10000);
  ap.c.explode = '';
  await ap.r.andar(120000);
  assert.equal(ap.apertar('M1'), true);
});
test('falha: ajudante que LANÇA erro no meio do jogo não derruba nada', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  ap.c.explode = 'EBUSY'; ap.c.teclas = 'fabrica';
  ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(8000);
  assert.equal((await ap.ally.setMode('desktop')).ok, false);
  ap.c.explode = '';
  await ap.r.andar(60000);
  assert.equal(ap.c.teclas, 'guia');
});
test('falha: o Windows LANÇA erro ao registrar as teclas no boot e elas são tentadas de novo', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  ap.lancar = 3; // F17, F18 e o atalho
  await ap.ligar();
  await ap.r.andar(60000);
  assert.deepEqual([...ap.reg.keys()].sort(), ['CommandOrControl+Shift+G', 'F17', 'F18']);
});
test('falha: o chip aceita o modo e recusa as teclas no boot; elas são insistidas até entrar', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  ap.c.teclasFalham = true;
  await ap.ligar(15000);
  assert.equal(ap.c.teclas, 'fabrica');
  ap.c.teclasFalham = false;
  await ap.r.andar(120000);
  assert.equal(ap.apertar('M2'), true);
});
test('falha: ally-config.json cortado, vazio ou de outra versão não deixa os botões mudos', async t => {
  for (const x of ['', '{"mode":', 'null', '[]', '{"mode":"turbo","seen":"9999"}', { mode: 'desktop' }, { mode: 'auto', keysBound: true, seen: '1B4C' }]) {
    const ap = aparelho(t, 'Ctrl+Shift+G', { allyConfig: x });
    await ap.ligar();
    assert.equal(ap.apertar('M1'), true, JSON.stringify(x));
  }
});
test('falha: guide-config.json perdido na atualização volta da cópia com Ctrl+Shift+G, e não para Alt+G', async t => {
  for (const estrago of [f => fs.writeFileSync(f, ''), f => fs.writeFileSync(f, '{"gu'), f => fs.writeFileSync(f, '\0'.repeat(200)), f => fs.unlinkSync(f)]) {
    const dir = tmp(t), velho = aparelho(t, 'Alt+G', { dir });
    velho.guide.setConfig({ guideHotkey: 'Ctrl+Shift+G' });
    estrago(path.join(dir, 'guide-config.json'));
    const novo = aparelho(t, undefined, { dir });
    await novo.ligar();
    assert.equal(novo.apertar('M1'), true);
  }
});
test('falha: ganchos do Armoury Crate sem o controle pronto, ou com ele falhando, não derrubam o boot', async () => {
  const logs = [], g = ganchosArmoury(() => null, (...x) => logs.push(x.join(' ')));
  g.onStoreAppStep(); g.onStoreAppSettled();
  const ruim = ganchosArmoury(() => ({ rewriteSoon: async () => { throw new Error('a'); }, reapply: async () => { throw new Error('b'); } }), (...x) => logs.push(x.join(' ')));
  ruim.onStoreAppStep(); ruim.onStoreAppSettled();
  await new Promise(r => setImmediate(r));
  assert.equal(logs.length, 2);
});
test('falha: instalação nova com suspensões seguidas antes de achar o controle não vira "não tem Ally"', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  ap.c.presente = false;
  await ap.ligar();
  for (let i = 0; i < 12; i++) { ap.ally.reapply('volta da suspensão'); await ap.r.andar(2000); }
  ap.c.presente = true;
  ap.ally.reapply('volta da suspensão'); await ap.r.andar(5000);
  assert.equal(ap.apertar('M1'), true);
});
test('falha: só a F18 presa por outro programa, com o resto livre, também é pega quando solta', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  ap.ocupados.add('F18');
  await ap.ligar(5000);
  assert.equal(ap.apertar('M1'), false);
  ap.ocupados.clear();
  await ap.r.andar(60000);
  assert.equal(ap.apertar('M1'), true);
});
test('falha: tentativas gastas em segundos não contam como "não tem Ally": o jogo que abre grava os botões', async t => {
  for (let vezes = 5; vezes <= 16; vezes++) {
    const ap = aparelho(t, 'Ctrl+Shift+G');
    ap.c.presente = false;
    await ap.ligar(7000);
    for (let i = 0; i < vezes; i++) { ap.ally.reapply('volta da suspensão'); await ap.r.andar(1000); }
    ap.c.presente = true;
    ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(5500);
    assert.equal(ap.apertar('M1'), true, vezes + ' suspensões');
  }
});
test('tecla salva escrita de outro jeito ou estranha nunca quebra a regra', () => {
  for (const k of ['ctrl+shift+g', 'CTRL+SHIFT+G', 'f13', 'F13']) assert.equal(usaBotoesDoAlly(k), true, k);
  for (const k of [null, undefined, '', 0, {}, [], 'F14', 'Shift+G', 'G']) assert.equal(usaBotoesDoAlly(k), false, String(k));
});
test('segurar o botão repete a tecla no Windows: o Guia abre uma vez só', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  for (let i = 0; i < 30; i++) ap.apertar('M1');
  assert.equal(ap.abriu, 1);
});

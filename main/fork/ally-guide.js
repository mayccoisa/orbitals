'use strict';
// [FORK] Liga o M1/M2 do ROG Ally ao Guia. ÁREA SENSÍVEL: leia .claude/skills/ally-botoes/SKILL.md antes de mexer.
// O index.js usa estas duas funções e os testes de contrato também (tests/fork/ally-config-real.test.js): ligação feita à
// mão no index.js foi o que deixou a nightling.3 com os testes verdes e os botões mudos no Ally do dono.

const { createAllyController } = require('./ally-controller');
const { usaBotoesDoAlly } = require('./system-guide');

function ligarAllyAoGuia({ guide, ...opts }) {
  return createAllyController({
    ...opts,
    guideHotkey: () => guide.getConfig().guideHotkey,
    guideKeys: () => usaBotoesDoAlly(guide.getConfig().guideHotkey),
    onKeys: on => guide.setAllyKeys(on)
  });
}

// O Armoury Crate pode gravar o perfil dele no controle toda vez que sobe, e sem o Explorer ele sobe e morre várias vezes
// no boot console: o M1/M2 vai de novo a cada passo do vigia, e não só quando ele termina.
function ganchosArmoury(getAlly, log) {
  const com = (nome, fn) => () => { const a = getAlly(); if (a) Promise.resolve(fn(a)).catch(e => log(`ally ${nome} failed:`, e.message)); };
  return {
    onStoreAppStep: com('rewrite', a => a.rewriteSoon('Armoury Crate subiu ou caiu')),
    onStoreAppSettled: com('reapply', a => a.reapply('depois do Armoury Crate'))
  };
}

module.exports = { ligarAllyAoGuia, ganchosArmoury };

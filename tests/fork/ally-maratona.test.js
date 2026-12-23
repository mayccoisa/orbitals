'use strict';
// CONTRATO, camada "maratona": centenas de dias de uso sorteados (dono, 22/12/2026). Abre jogo, fecha, suspende, o Armoury
// Crate sobe e cai, o chip some, a pessoa troca o modo, tudo em ordem sorteada, e no fim os botões TÊM de abrir o Guia.
// Pega a combinação que ninguém pensou em escrever. O sorteio é fixo: a mesma semente repete a mesma história, e a falha diz
// qual foi. Roda no portão de publicação. Não apague nem afrouxe um caso sem o dono pedir.
const test = require('node:test');
const assert = require('node:assert/strict');
const { discoNaMemoria, chip, aparelho } = require('./ally-bancada');
discoNaMemoria();

const HISTORIAS = 40, PASSOS = 30, LOTES = 5;
function sorteio(semente) {
  let s = semente >>> 0;
  const n = () => { s = (s + 0x6D2B79F5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  return { ate: max => Math.floor(n() * max), um: l => l[Math.floor(n() * l.length)] };
}

// cada passo é algo que acontece no Ally de verdade; o que o programa da ASUS estraga vem sempre com o aviso que o app recebe
const PASSO = {
  async armouryPasso(ap) { ap.c.teclas = 'fabrica'; ap.armoury.onStoreAppStep(); },
  async armouryFim(ap) { ap.c.teclas = 'fabrica'; ap.armoury.onStoreAppSettled(); },
  async abreJogo(ap, s) { ap.ally.setContext({ inGame: true }, 'jogo abriu'); await ap.r.andar(s.ate(50000)); if (!ap.jogo) ap.c.teclas = 'fabrica'; ap.jogo = true; },
  async fechaJogo(ap, s) { ap.ally.setContext({ inGame: false }, 'jogo fechou'); await ap.r.andar(s.ate(2500)); if (ap.jogo) ap.c.teclas = 'fabrica'; ap.jogo = false; },
  async suspende(ap, s) { ap.c.presente = false; ap.c.teclas = 'fabrica'; ap.ally.reapply('volta da suspensão'); await ap.r.andar(s.ate(60000)); ap.c.presente = true; },
  async abreGuia(ap) { ap.ally.healKeys('Guia aberto'); },
  async escolhe(ap, s) { const m = s.um(['controle', 'desktop', 'auto']); const r = await ap.ally.setMode(m); if (r.ok) ap.escolha = m; await ap.r.andar(s.ate(3000)); ap.ally.guideClosed(); },
  async tema(ap, s) { ap.ally.setContext({ theme: s.um(['console', 'padrao']) }, 'tema'); },
  async minimiza(ap) { ap.ally.setContext({ onDesktop: true }, 'minimizou'); },
  async foco(ap) { ap.ally.setContext({ onDesktop: false }, 'Orbitals em foco'); ap.ally.healKeys('Orbitals em foco'); },
  async ajudanteFalha(ap, s) { ap.c[s.um(['erro', 'explode'])] = 'EBUSY'; await ap.r.andar(s.ate(30000)); ap.c.erro = ap.c.explode = ''; },
  async teclasFalham(ap, s) { ap.c.teclasFalham = true; await ap.r.andar(s.ate(30000)); ap.c.teclasFalham = false; }
};

async function viver(t, hotkey, semente) {
  const s = sorteio(semente), ap = aparelho(t, hotkey, { c: chip(s.um(['1B4C', '1ABE'])) }), historia = [];
  if (s.ate(3) === 0) ap.c.presente = false; // controle atrasado no boot
  await ap.ligar(s.ate(20000));
  ap.c.presente = true;
  for (let i = 0; i < PASSOS; i++) {
    const nome = s.um(Object.keys(PASSO));
    historia.push(nome);
    await PASSO[nome](ap, s);
    await ap.r.andar(s.um([0, 200, 3000, 20000, 90000]));
  }
  await ap.r.andar(300000); // tudo quieto
  return { ap, historia: `semente ${semente}: ${historia.join(' → ')}` };
}

for (let lote = 0; lote < LOTES; lote++) {
  test(`maratona ${lote + 1}: depois de qualquer história, o Guia abre pelo M1 e o modo escolhido vale`, async t => {
    for (let i = 0; i < HISTORIAS; i++) {
      const semente = lote * 1000 + i;
      const { ap, historia } = await viver(t, i % 2 ? 'F13' : 'Ctrl+Shift+G', semente);
      // a última chance que a pessoa sempre tem: abrir o Guia pelo R3
      await ap.ally.healKeys('Guia aberto'); await ap.r.andar(1000);
      assert.equal(ap.c.teclas, 'guia', historia);
      assert.ok(ap.reg.has('F17') && ap.reg.has('F18'), historia);
      assert.equal(ap.apertar('M1'), true, historia);
      for (const m of ['desktop', 'controle']) {
        assert.equal((await ap.ally.setMode(m)).ok, true, historia);
        ap.ally.guideClosed(); await ap.r.andar(600);
        ap.c.modo = m === 'desktop' ? 'controle' : 'desktop'; // a ASUS desfaz
        await ap.r.andar(6000);
        assert.equal(ap.c.modo, m, historia);
        assert.equal(ap.c.teclas, 'guia', historia);
      }
    }
  });
}

test('maratona: sem falha do ajudante, os botões se recuperam sozinhos, sem precisar do R3', async t => {
  const tirados = ['ajudanteFalha', 'teclasFalham'].map(k => { const f = PASSO[k]; delete PASSO[k]; return [k, f]; });
  try {
    for (let i = 0; i < HISTORIAS; i++) {
      const { ap, historia } = await viver(t, 'Ctrl+Shift+G', 90000 + i);
      assert.equal(ap.apertar('M2'), true, historia);
      if (ap.escolha === 'controle' || ap.escolha === 'desktop') assert.equal(ap.c.modo, ap.escolha, historia);
    }
  } finally { for (const [k, f] of tirados) PASSO[k] = f; }
});

test('maratona: quem usa outra tecla do Guia passa por tudo isso sem ter um botão mexido', async t => {
  for (let i = 0; i < HISTORIAS; i++) {
    const { ap, historia } = await viver(t, ['Alt+G', 'off', 'F9', 'Ctrl+Alt+G'][i % 4], 70000 + i);
    assert.ok(ap.c.chamadas.every(x => !x.keys), historia);
    assert.equal(ap.reg.has('F18'), false, historia);
  }
});

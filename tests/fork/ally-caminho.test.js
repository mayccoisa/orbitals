'use strict';
// CONTRATO, camada "caminho": da tela até o chip, e as cercas que barram a melhoria que desliga um elo sem querer (dono,
// 22/12/2026). As outras camadas provam as peças; esta prova que elas continuam ligadas umas nas outras.
// Roda no portão de publicação. Não apague nem afrouxe um caso sem o dono pedir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { RAIZ, ler, aparelho, menuDoGuia } = require('./ally-bancada');
const { GUIDE_HOTKEY_PRESETS } = require('../../main/fork/system-guide');

function arquivos(dir) {
  return fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).flatMap(e => {
    const f = dir + '/' + e.name;
    return e.isDirectory() ? (/node_modules|vendor/.test(e.name) ? [] : arquivos(f)) : (/\.js$/.test(e.name) ? [f] : []);
  });
}

// ----- fechar o Guia avisa o controle, com o menu de verdade -----
for (const acao of ['resume', 'desktop', 'fullscreen-toggle', 'theme-toggle']) {
  test(`caminho: fechar o Guia no Início (${acao}) avisa o controle uma vez, depois da ação`, async () => {
    const ordem = [], { menu, restaurar } = menuDoGuia({ onShelf: a => ordem.push(a), onClosed: () => ordem.push('fechou') });
    try {
      assert.equal(menu.openShelf({ title: 'Orbitals' }), true);
      await menu.act(acao);
      assert.deepEqual(ordem, [acao, 'fechou']);
      await menu.act(acao);
      assert.equal(ordem.filter(x => x === 'fechou').length, 1, 'Guia já fechado não avisa de novo');
    } finally { restaurar(); }
  });
}
for (const acao of ['resume', 'save', 'quit', 'forceQuit']) {
  test(`caminho: fechar o Guia dentro de um jogo (${acao}) avisa o controle`, async () => {
    let fechou = 0; const { menu, restaurar } = menuDoGuia({ onClosed: () => { fechou++; } });
    try {
      menu.begin({ systemId: 'ps2', exe: 'pcsx2.exe', systemName: 'PS2', title: 'Jogo', hotkeys: {} });
      menu.ready();
      await menu.open();
      assert.equal(menu.isOpen(), true);
      assert.equal(fechou, 0);
      await menu.act(acao);
      assert.equal(menu.isOpen(), false);
      assert.equal(fechou, 1);
      menu.end();
    } finally { restaurar(); }
  });
}
test('caminho: escolher no Guia, fechar no menu de verdade e o jogo voltar deixa o chip no modo escolhido', async t => {
  const ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  const { menu, restaurar } = menuDoGuia({ onClosed: () => ap.ally.guideClosed() });
  try {
    menu.begin({ systemId: 'pc', exe: 'jogo.exe', systemName: 'PC', title: 'Jogo', hotkeys: {} });
    menu.ready(); await menu.open();
    await ap.ally.setMode('controle');
    await menu.act('resume');
    ap.c.modo = 'desktop';
    await ap.r.andar(6000);
    assert.equal(ap.c.modo, 'controle');
    menu.end();
  } finally { restaurar(); }
});

// ----- a função da tela, tirada do arquivo de verdade -----
function telaDoGuia(allySetMode, sys) {
  const src = ler('renderer/home.js'), a = src.indexOf('const ALLY_MODES = ['), b = src.indexOf('function leaveSubView()');
  assert.ok(a > 0 && b > a, 'chooseAllyMode continua em renderer/home.js');
  const cx = { sys, avisos: [], desenhos: 0, guideApi: { allySetMode }, open: true, subView: 'ally' };
  cx.showToast = x => cx.avisos.push(x); cx.render = () => { cx.desenhos++; };
  vm.runInNewContext(src.slice(a, b) + '\nthis.escolher = chooseAllyMode; this.modos = ALLY_MODES;', cx);
  return cx;
}
test('tela: escolher um modo chama o chip, mesmo o que já aparece ativo, e a tela fica com a resposta', async () => {
  for (const atual of ['controle', 'desktop', 'auto']) {
    for (const novo of ['controle', 'desktop', 'auto']) {
      const pedidos = [], cx = telaDoGuia(async m => { pedidos.push(m); return { ok: true, state: { mode: m } }; }, { ally: { mode: atual } });
      await cx.escolher(novo);
      assert.deepEqual(pedidos, [novo]);
      assert.equal(cx.sys.ally.mode, novo);
      assert.equal(cx.desenhos, 1);
    }
  }
});
test('tela: falha avisa a pessoa e não trava a próxima escolha', async () => {
  let vez = 0; const cx = telaDoGuia(async m => { vez++; if (vez === 1) throw new Error('x'); return vez === 2 ? { ok: false, reason: 'no-device' } : { ok: true, state: { mode: m } }; }, { ally: { mode: 'controle' } });
  await cx.escolher('desktop'); await cx.escolher('desktop'); await cx.escolher('desktop');
  assert.equal(vez, 3);
  assert.ok(cx.avisos.includes('Não foi possível trocar o modo') && cx.avisos.includes('Controle do Ally não encontrado'));
  assert.equal(cx.sys.ally.mode, 'desktop');
});
test('tela: os três modos da tela são os que o controlador aceita', async t => {
  const cx = telaDoGuia(async () => null, {}), ap = aparelho(t, 'Ctrl+Shift+G');
  await ap.ligar();
  assert.equal(cx.modos.length, 3);
  for (const m of cx.modos) assert.equal((await ap.ally.setMode(m.id)).ok, true, m.id);
});

// ----- pontes entre a tela e o processo principal -----
function ponte(arquivo) {
  const chamadas = [], exposto = {};
  const ipcRenderer = { invoke: async (ch, ...a) => { chamadas.push([ch, ...a]); return { ok: true, data: null }; }, on() {}, send() {}, sendSync: () => null, removeListener() {}, once() {} };
  const electron = { contextBridge: { exposeInMainWorld: (k, v) => { exposto[k] = v; } }, ipcRenderer, webUtils: { getPathForFile: () => '' }, webFrame: { setZoomFactor() {}, getZoomFactor: () => 1 } };
  const janela = { addEventListener() {} };
  vm.runInNewContext(ler(arquivo), { require: m => (m === 'electron' ? electron : {}), process: { platform: 'win32', argv: [], env: {}, versions: {} }, console, window: janela, document: { addEventListener() {} }, location: { search: '' }, setTimeout, clearTimeout, URLSearchParams, URL });
  return { chamadas, exposto };
}
test('ponte: o Guia pede a troca no canal que o app atende', async () => {
  const { chamadas, exposto } = ponte('preload-home.js');
  await exposto.home.guide.allySetMode('desktop');
  assert.equal(chamadas[0][0], 'fork:ally:setMode');
  assert.equal(chamadas[0][1].mode, 'desktop');
  const idx = ler('main/fork/index.js');
  assert.match(idx, /handle\('fork:ally:setMode', o => \(ally \? ally\.setMode\(/);
  assert.match(idx, /handle\('fork:ally:getState'/);
});
test('ponte: a tela "Botão do Guia" grava de verdade a tecla (na nightling.20 a função não existia)', async () => {
  const { chamadas, exposto } = ponte('preload.js');
  await exposto.boxshelf.fork.guideSetConfig({ guideHotkey: 'Ctrl+Shift+G' });
  await exposto.boxshelf.fork.allySetMode('auto');
  assert.deepEqual(JSON.parse(JSON.stringify(chamadas)), [['guide:setConfig', { guideHotkey: 'Ctrl+Shift+G' }], ['fork:ally:setMode', { mode: 'auto' }]]);
  assert.match(ler('main/fork/index.js'), /guide:setConfig/);
});

// ----- cercas -----
test('cerca: as telas oferecem exatamente as teclas que o app entende', () => {
  const naTela = /const GUIDE_HOTKEY_PRESETS = (\[[^\]]+\])/.exec(ler('renderer/home.js'));
  assert.deepEqual(JSON.parse(naTela[1].replace(/'/g, '"')), GUIDE_HOTKEY_PRESETS);
  const modal = ler('renderer/fork/onboarding/guide-button-modal.js');
  const opts = modal.slice(modal.indexOf('const KEY_OPTS'), modal.indexOf('function padLabel'));
  assert.deepEqual([...opts.matchAll(/^\s+\['([^']+)'/gm)].map(m => m[1]), GUIDE_HOTKEY_PRESETS);
});
test('cerca: nenhum outro arquivo do processo principal decide por conta própria se a tecla usa os botões', () => {
  const fora = arquivos('main').filter(f => f !== 'main/fork/system-guide.js' && /(?<!typeof opts\.)guideHotkey\s*(===|!==|==|!=)|(===|!==)\s*['"](F13|Ctrl\+Shift\+G)['"]/.test(ler(f)));
  assert.deepEqual(fora, []);
  assert.doesNotMatch(ler('main.js'), /guideHotkey\s*(===|!==)/);
});
test('cerca: o controlador só nasce em ally-guide.js, que o app e os testes usam', () => {
  const quem = [...arquivos('main'), 'main.js'].filter(f => /createAllyController\(/.test(ler(f)));
  assert.deepEqual(quem.sort(), ['main/fork/ally-controller.js', 'main/fork/ally-guide.js']);
});
test('cerca: o Orbitals nunca encerra o Armoury Crate nem programa da ASUS', () => {
  for (const f of [...arquivos('main'), 'main.js']) {
    ler(f).split('\n').forEach((l, i) => {
      if (/taskkill|Stop-Process|\.Kill\(|\.kill\(/.test(l)) assert.doesNotMatch(l, /armoury|asus|rogally/i, `${f}:${i + 1}`);
    });
  }
});
test('cerca: o vigia do Armoury Crate avisa a cada subida e a cada queda', () => {
  const src = ler('main/fork/console-boot.js');
  assert.equal((src.match(/^\s+onStoreAppStep\(\);/gm) || []).length, 2);
  assert.match(src, /activateStoreApp\(item\)[^\n]*\.then\(onStoreAppSettled\)/);
});
test('cerca: todo teste do Ally está no portão, e o portão roda antes da Nightling e da estável', async () => {
  const { CONTRATOS } = await import('../../scripts/portao-ally.mjs');
  const testes = fs.readdirSync(__dirname).filter(f => /^ally-.*\.test\.js$/.test(f)).map(f => 'tests/fork/' + f);
  for (const f of testes) assert.ok(CONTRATOS[f] > 0, f + ' fora do portão');
  const rel = ler('scripts/fork-release.js');
  assert.equal((rel.match(/^\s+allyGate\(\);/gm) || []).length, 2, 'publish e nightling');
  assert.doesNotMatch(ler('scripts/portao-ally.mjs'), /process\.env\.\w*(SKIP|PULAR|SEM)/i, 'sem atalho para pular');
});
test('cerca: a regra continua escrita, e os arquivos que ela cita existem', () => {
  assert.match(ler('AGENTS.md'), /ZONA SENSÍVEL: botões do ROG Ally/);
  const skill = ler('.claude/skills/ally-botoes/SKILL.md');
  for (const f of ['scripts/portao-ally.mjs', 'scripts/ally-conferir.mjs', 'scripts/ally-sabotagem.mjs', 'main/fork/ally-guide.js']) {
    assert.ok(skill.includes(f), f + ' citado na skill');
    assert.ok(fs.existsSync(path.join(RAIZ, f)), f);
  }
});

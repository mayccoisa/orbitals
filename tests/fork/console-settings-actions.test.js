'use strict';
// [FORK] Regressão (07/12/2026): botões de ação nas Configurações do Console (Procurar atualização,
// Atualizar jogos da Steam e Criar atalhos) davam zero feedback visível (status no fundo do scroll,
// updater não abria a modal e Steam dependia de módulo opcional sem fallback).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// as linhas moram em console-settings-rows.js; as ações, em console-settings.js
const LER = f => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', f), 'utf8');
const SRC = LER('console-settings.js') + LER('console-settings-rows.js');

test('console-settings: o aviso fica embaixo, fora da lista rolável, e nunca na barra de cima (dono, 23/12/2026)', () => {
  const idxStatus = SRC.indexOf('class="fkcs-status"');
  const idxList = SRC.indexOf('class="fkcs-list fk-modal-body"');
  const idxFoot = SRC.indexOf('class="fkcs-foot"');
  assert.ok(idxStatus > 0 && idxList > 0 && idxFoot > 0, 'status, lista e rodapé precisam existir');
  assert.ok(idxStatus > idxList && idxStatus < idxFoot, 'o aviso vem depois da lista e antes do rodapé');
  const css = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-settings.css'), 'utf8');
  const regra = (css.match(/\n\.fkcs-status\{([^}]*)\}/) || [])[1] || '';
  assert.match(regra, /position:absolute/, 'solto da lista: aparece sem rolar');
  assert.match(regra, /bottom:/, 'preso embaixo');
});

test('console-settings: checkUpdateNow abre a modal do updater quando encontra versão nova', () => {
  const m = SRC.match(/else if \(rowId === 'checkUpdateNow'[\s\S]*?(?=else if \(rowId === 'createShortcuts')/);
  assert.ok(m, 'handler de checkUpdateNow existe');
  assert.match(m[0], /FORK_UPDATER\s*&&\s*window\.FORK_UPDATER\.openModal/, 'abre a modal de atualização quando há update');
});

test('console-settings: steamDlRefresh funciona mesmo sem FORK_STEAM_DOWNLOADS carregado (fallback IPC)', () => {
  const m = SRC.match(/else if \(rowId === 'steamDlRefresh'[\s\S]*?(?=else if \(rowId === 'steamDlOpen')/);
  assert.ok(m, 'handler de steamDlRefresh existe');
  assert.doesNotMatch(m[0], /rowId === 'steamDlRefresh'\s*&&\s*window\.FORK_STEAM_DOWNLOADS/, 'não pode ignorar o clique se FORK_STEAM_DOWNLOADS não estiver carregado');
  assert.match(m[0], /steamDownloadsRefreshOwned|steamDownloadsState/, 'usa fallback direto via IPC da Steam');
});

test('console-settings: createShortcuts sempre mostra feedback (tanto indisponível quanto concluído)', () => {
  const m = SRC.match(/else if \(rowId === 'createShortcuts'[\s\S]*?(?=else if \(rowId === 'redoOnboarding')/);
  assert.ok(m, 'handler de createShortcuts existe');
  assert.match(m[0], /Atalhos criados na Área de Trabalho e no Menu Iniciar/, 'tem mensagem padrão de sucesso');
});

test('console-settings: todo botão/linha declarado em buildRows tem handler em runRowAction ou changeSelect', () => {
  const buildMatch = SRC.match(/function buildRows\(catId, [^\n]*[\s\S]*?return \[\];\s*\}/);
  assert.ok(buildMatch, 'buildRows encontrado');
  const ids = [...buildMatch[0].matchAll(/id:\s*'([a-zA-Z0-9_]+)'(?!, type: 'note')/g)].map(m => m[1]);
  assert.ok(ids.length >= 25, 'esperado ao menos 25 itens nas Configurações do Console');
  const missing = ids.filter(id => !SRC.includes(`rowId === '${id}'`));
  assert.deepEqual(missing, [], 'nenhuma linha de buildRows pode ficar sem handler');
});

test('desktop-settings: checkUpdates, refreshSteam e createShortcuts têm fallback e mensagem garantida', () => {
  const ds = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'desktop', 'desktop-settings.js'), 'utf8');
  const mUpd = ds.match(/else if \(act === 'checkUpdates'\)[\s\S]*?(?=else if \(act === 'createShortcuts')/);
  assert.ok(mUpd && /updaterCheck/.test(mUpd[0]), 'checkUpdates tem fallback via f.updaterCheck');
  const mSteam = ds.match(/else if \(act === 'refreshSteam'\)[\s\S]*?(?=else if \(act === 'openSteamDownloads')/);
  assert.ok(mSteam && /steamDownloadsRefreshOwned/.test(mSteam[0]), 'refreshSteam tem fallback direto via IPC');
  const mSc = ds.match(/else if \(act === 'createShortcuts'\)[\s\S]*?(?=else if \(act === 'refreshSteam')/);
  assert.ok(mSc && /Atalhos criados na Área de Trabalho e no Menu Iniciar/.test(mSc[0]), 'createShortcuts tem fallback de mensagem');
});

test('console-settings: expõe os novos sons do Boxshelf (disc, handheld, living) e importação de pacotes', () => {
  for (const id of ['xbox', 'disc', 'handheld', 'living', 'aero', 'melody', 'musicbox']) {
    assert.ok(SRC.includes(`'${id}'`), `pacote de som ${id} precisa estar listado em SOUND_THEMES`);
  }
  assert.match(SRC, /id:\s*'soundTheme'/, 'seletor de pacote de som dos menus existe');
  assert.match(SRC, /id:\s*'importSoundPack'/, 'ação de importar pacote de som customizado existe');
  assert.match(SRC, /soundPackPick\('folder'\)/, 'usa IPC soundPackPick para importar pacote');
});

test('manager: aviso de BIOS ausente bloqueia abertura de ROM até confirmar ou configurar', async () => {
  const vm = require('node:vm');
  let launched = 0;
  let modalHtml = '';
  const listeners = {};
  const fakeModal = {
    _fkClose() {},
    querySelector(sel) {
      return { addEventListener: (_ev, fn) => { listeners[sel] = fn; } };
    }
  };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    performance: { now: () => 0 },
    MutationObserver: class { observe() {} disconnect() {} },
    document: { body: { contains: () => true, appendChild() {} }, activeElement: null, getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} }
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.boxshelf = {
    emuSetupStatus: async () => ({ supported: true, name: 'PCSX2', bios: { ok: false, need: 'req' } }),
    openBiosFolder: async () => true
  };
  sandbox.window.FORK_MODAL = {
    open(opts) { modalHtml = opts.html; return fakeModal; },
    top: () => null
  };
  sandbox.window.BS_FORK_BRIDGE = {
    getShelves: () => [{ id: 'ps2', name: 'PlayStation 2', games: [{ id: 'ps2:gow', kind: 'rom', title: 'God of War' }] }],
    launchGame: () => { launched++; },
    playSfx: () => {}
  };
  const mgrSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'layouts', 'manager.js'), 'utf8');
  vm.runInNewContext(mgrSrc, sandbox);
  sandbox.window.FORK_HUB.launchById('ps2:gow');
  await new Promise(r => setImmediate(r));
  assert.equal(launched, 0, 'não deve lançar o jogo enquanto BIOS obrigatória está ausente');
  assert.match(modalHtml, /PCSX2 precisa de uma BIOS/, 'modal de aviso de BIOS ausente foi exibida');
  listeners['[data-bios-act="anyway"]']();
  assert.equal(launched, 1, 'clicar em Jogar mesmo assim segue com o lançamento');
});

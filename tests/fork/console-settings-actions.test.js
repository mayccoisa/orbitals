'use strict';
// [FORK] Regressão (07/12/2026): botões de ação nas Configurações do Console (Procurar atualização,
// Atualizar jogos da Steam e Criar atalhos) davam zero feedback visível (status no fundo do scroll,
// updater não abria a modal e Steam dependia de módulo opcional sem fallback).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'theme', 'console-settings.js'), 'utf8');

test('console-settings: barra de status fica visível no topo (antes das linhas roláveis), nunca escondida no fim', () => {
  const idxStatus = SRC.indexOf('class="fkcs-status"');
  const idxList = SRC.indexOf('class="fkcs-list fk-modal-body"');
  assert.ok(idxStatus > 0 && idxList > 0, 'status e lista precisam existir');
  assert.ok(idxStatus < idxList, 'fkcs-status deve ficar acima da lista rolável para ser visível sem rolar');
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
  const buildMatch = SRC.match(/function buildRows\(catId\)[\s\S]*?return \[\];\s*\}/);
  assert.ok(buildMatch, 'buildRows encontrado');
  const ids = [...buildMatch[0].matchAll(/id:\s*'([a-zA-Z0-9_]+)'/g)].map(m => m[1]);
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

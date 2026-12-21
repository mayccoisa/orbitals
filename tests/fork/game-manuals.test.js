'use strict';
// [FORK] Testes da iniciativa Manual no perfil do jogo (docs/MANUAL-PERFIL-PLAN.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createGameManualsManager, gameFolderKey, naturalCompare } = require('../../main/fork/game-manuals');
const consoleManual = require('../../renderer/fork/theme/console-manual');
const consoleGame = require('../../renderer/fork/theme/console-game');

test('gameFolderKey sanitiza ids perigosos e evita colisões', () => {
  assert.throws(() => gameFolderKey(''), /inválido/);
  const k1 = gameFolderKey('../windows/system32:foo');
  const k2 = gameFolderKey('steam-1245620');
  const k3 = gameFolderKey('steam:1245620');
  assert.ok(!k1.includes('..') && !k1.includes('/') && !k1.includes('\\'));
  assert.notEqual(k2, k3);
  assert.match(k2, /^steam-1245620-[0-9a-f]{10}$/);
});

test('createGameManualsManager: importação de imagens, PDF, progresso e remoção segura', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-manuals-'));
  const srcImgs = path.join(dir, 'src-imgs');
  const srcPdf = path.join(dir, 'manual-jogo.pdf');
  const badFile = path.join(dir, 'nao-pdf.txt');
  const outsideFile = path.join(dir, 'keep-me.txt');
  fs.mkdirSync(srcImgs, { recursive: true });
  fs.writeFileSync(path.join(srcImgs, '10.webp'), 'img10');
  fs.writeFileSync(path.join(srcImgs, '2.jpg'), 'img2');
  fs.writeFileSync(path.join(srcImgs, '1.png'), 'img1');
  fs.writeFileSync(path.join(srcImgs, 'readme.txt'), 'ignorar');
  fs.writeFileSync(srcPdf, '%PDF-1.4 sample content');
  fs.writeFileSync(badFile, 'not a pdf');
  fs.writeFileSync(outsideFile, 'safe');

  const dataDir = path.join(dir, 'userdata');
  let rootsInvalidated = 0;
  const mgr = createGameManualsManager({
    dataDir,
    fileUrl: p => 'bsfile://local/' + encodeURIComponent(p),
    invalidateRoots: () => { rootsInvalidated++; }
  });

  try {
    // Sem manual inicialmente
    const emptyRes = await mgr.get('pc:steam-100');
    assert.equal(emptyRes.ok, true);
    assert.equal(emptyRes.custom, null);
    assert.equal(emptyRes.progress, null);

    // Importa pasta de imagens em ordem natural (1, 2, 10) e ignora .txt
    const imgRes = await mgr.importLocal({ gameId: 'pc:steam-100', mode: 'folder', sourcePath: srcImgs });
    assert.equal(imgRes.ok, true);
    assert.equal(imgRes.custom.kind, 'images');
    assert.equal(imgRes.custom.pageCount, 3);
    assert.equal(imgRes.custom.pages.length, 3);
    assert.ok(imgRes.custom.pages[0].endsWith('page-001.png'));
    assert.ok(imgRes.custom.pages[1].endsWith('page-002.jpg'));
    assert.ok(imgRes.custom.pages[2].endsWith('page-003.webp'));
    assert.equal(rootsInvalidated, 1);

    // Salva progresso com clamp
    const p1 = await mgr.setProgress({ gameId: 'pc:steam-100', page: 99, total: 3 });
    assert.equal(p1.progress.page, 2);
    assert.equal(p1.progress.total, 3);

    // Nova instância lê progresso persistido
    const mgr2 = createGameManualsManager({ dataDir, fileUrl: p => 'bsfile://local/' + encodeURIComponent(p) });
    const loaded = await mgr2.get('pc:steam-100');
    assert.equal(loaded.progress.page, 2);
    assert.equal(loaded.custom.pages.length, 3);

    // Recusa arquivo que não é PDF
    await assert.rejects(() => mgr.importLocal({ gameId: 'ps2:x', mode: 'pdf', sourcePath: badFile }), /\.pdf/);

    // Importa PDF válido em outro jogo
    const pdfRes = await mgr.importLocal({ gameId: 'ps2:x', mode: 'pdf', sourcePath: srcPdf });
    assert.equal(pdfRes.ok, true);
    assert.equal(pdfRes.custom.kind, 'pdf');
    assert.ok(pdfRes.custom.pdfUrl.includes('manual.pdf'));

    // Remove manual local de pc:steam-100 sem afetar ps2:x nem arquivos externos
    const rmRes = await mgr.removeLocal('pc:steam-100');
    assert.equal(rmRes.custom, null);
    assert.equal(rmRes.progress, null);
    const other = await mgr.get('ps2:x');
    assert.equal(other.custom.kind, 'pdf');
    assert.equal(fs.readFileSync(outsideFile, 'utf8'), 'safe');
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('console-manual: paginação (simples e dupla), clamp e prioridade de fontes', () => {
  assert.equal(consoleManual.clampPage(-3, 5), 0);
  assert.equal(consoleManual.clampPage(10, 5), 4);
  assert.equal(consoleManual.clampPage(2, 0), 0);

  // Modo 1 página
  assert.equal(consoleManual.stepPage(0, 1, 6, false), 1);
  assert.equal(consoleManual.stepPage(1, 1, 6, false), 2);
  assert.equal(consoleManual.stepPage(2, -1, 6, false), 1);

  // Modo página dupla: capa (0) -> 1-2 (1) -> 3-4 (3) -> 5 (5) e volta
  assert.equal(consoleManual.stepPage(0, 1, 6, true), 1);
  assert.equal(consoleManual.stepPage(1, 1, 6, true), 3);
  assert.equal(consoleManual.stepPage(3, 1, 6, true), 5);
  assert.equal(consoleManual.stepPage(5, 1, 6, true), 5);
  assert.equal(consoleManual.stepPage(5, -1, 6, true), 3);
  assert.equal(consoleManual.stepPage(3, -1, 6, true), 1);
  assert.equal(consoleManual.stepPage(1, -1, 6, true), 0);

  // Prioridade: custom > upstream
  const up = ['a.jpg', 'b.jpg'];
  assert.equal(consoleManual.mergeManualSources(up, null).sourceLabel, 'Manual da biblioteca');
  const mergedPdf = consoleManual.mergeManualSources(up, { kind: 'pdf', pdfUrl: 'bsfile://x/m.pdf', pageCount: 12 });
  assert.equal(mergedPdf.kind, 'pdf');
  assert.equal(mergedPdf.isCustom, true);
  assert.equal(consoleManual.mergeManualSources([], null), null);

  // naturalCompare ordena páginas numericamente
  assert.deepEqual(['10.jpg', '2.jpg', '1.jpg'].sort(naturalCompare), ['1.jpg', '2.jpg', '10.jpg']);
});

test('console-game inclui aba Manual por último e cicla corretamente', () => {
  assert.equal(consoleGame.TABS[consoleGame.TABS.length - 1].id, 'manual');
  assert.equal(consoleGame.cycleTab('saves', 1), 'mods');
  assert.equal(consoleGame.cycleTab('mods', 1), 'about');
  assert.equal(consoleGame.cycleTab('about', 1), 'manual');
  assert.equal(consoleGame.cycleTab('manual', 1), 'overview');
});

// [FORK] Renderiza a janela real com IPC simulado. Nenhuma gravação ou pasta real é acionada.
'use strict';
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const viewport = process.argv.includes('--1080p') ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.setDefaultTimeout(2800);
    await page.addInitScript(() => {
      const videoRec = { recordFps: 60, replayActive: false, replayEnabled: false };
      window.guideNotes = [{ id: 'l1', titulo: 'Build de gelo', texto: 'Anel azul e espada curta.', link: '', imagens: [], em: '2026-12-15T18:00:00Z' }];
      window.home = {
        onOpen: (f) => (window.startGuide = f),
        onButton: (f) => (window.press = f),
        onToast() {},
        act() {},
        achList: async () => ({
          total: 1,
          earned: 0,
          achievements: [{ title: 'Primeiro voo', desc: 'Conclua a primeira etapa.', earned: false }],
        }),
        guide: {
          getState: async () => ({ videoRec, pads: [{ name: 'Controle Xbox', player: 1, slot: 0 }] }),
          toggleReplayBuffer: async (enabled) => ({
            ok: true,
            state: Object.assign(videoRec, { replayActive: enabled, replayEnabled: enabled }),
          }),
          recordFps: async (fps) => Object.assign(videoRec, { recordFps: fps }),
          captureFolders: async (index) =>
            index === undefined ? ['Capturas', 'Vídeos'] : (window.folder = index),
          padSample: async () => ({ battery: 2, buttons: [], axes: [0, 0, 0, 0] }),
          rumble: async (slot) => {
            window.rumbled = slot;
            return { ok: true };
          },
          notes: async () => ({ notes: window.guideNotes || [], lastSync: '' }),
          notesSync: async () => {
            window.notesSynced = (window.notesSynced || 0) + 1;
            window.guideNotes = [
              { id: 'w1', titulo: 'Rota do chefe', texto: 'Desça pela ponte quebrada.\nUse gelo na segunda fase.', link: 'https://guia.exemplo/chefe', imagens: [], em: '2026-12-16T20:10:00Z' },
              ...(window.guideNotes || []),
            ];
            return { ok: true, recebidas: 1, enviadas: 0, recusados: [], notes: window.guideNotes, lastSync: '2026-12-16T21:40:00Z' };
          },
        },
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../../renderer/home.html')).href);
    const tab = (id) => page.locator('[data-tab="' + id + '"]').click();
    const click = (label) => page.locator('#bladeBody').getByText(label, { exact: true }).first().click();
    const snap = async (name) => {
      if (!process.argv[2] || process.argv[2].startsWith('--')) return;
      fs.mkdirSync(process.argv[2], { recursive: true });
      await page.waitForTimeout(180);
      await page.screenshot({
        path: path.join(process.argv[2], name + '.jpg'),
        quality: 93,
        clip: { x: 0, y: 0, width: name === 'conquistas' ? 1280 : 460, height: 720 },
      });
    };
    for (const inGame of [false, true]) {
      await page.evaluate((inGame) => {
        document.body.style.background = '#353d48';
        window.startGuide({
          title: 'Horizonte',
          system: 'PC',
          inGame,
          paused: true,
          reduceMotion: true,
          ach: inGame,
        });
      }, inGame);
      await page.locator('.gtab').first().waitFor();
      for (const id of ['home', 'music', 'captures', 'pads', 'perf', 'profile', 'settings']) {
        assert.equal(await page.locator('.gtab.active').getAttribute('data-tab'), id);
        assert.equal(await page.locator('.vol-row').count(), ['home', 'music'].includes(id) ? 1 : 0);
        assert.equal(
          await page.locator('.blade-title').evaluate((e) => getComputedStyle(e).fontSize),
          '15px',
        );
        assert.equal(await page.locator('.guide-tabs-bar').evaluate((e) => e.scrollWidth - e.clientWidth), 0);
        if (id === 'home')
          assert.doesNotMatch(await page.locator('#bladeBody').innerText(), /Bluetooth|Discord/);
        await page.keyboard.press('PageDown');
      }
    }
    console.log('14 estados, título de 15 px, barra sem transbordamento e volume nas duas abas.');
    await click('Ver conquistas');
    const context = await page.locator('#gameContext').boundingBox();
    const panel = await page.locator('#guideShell').boundingBox();
    assert.ok(context && panel && context.x + context.width <= panel.x, 'Conquistas fica ao lado do jogo');
    await page.locator('.in-ach #gameContext').waitFor();
    await snap('conquistas');
    await page.keyboard.press('Escape');
    await tab('home');
    await click('Anotações');
    await page.getByText('Build de gelo').first().waitFor();
    await snap('anotacoes');
    await click('Sincronizar agora');
    await page.getByText('Rota do chefe').first().waitFor();
    assert.equal(await page.evaluate(() => window.notesSynced), 1);
    await click('Rota do chefe');
    await page.locator('.g-note-text').waitFor();
    assert.match(await page.locator('.g-note-text').innerText(), /ponte quebrada/);
    await snap('anotacao');
    await page.keyboard.press('Escape');
    await page.getByText('Sincronizar agora').first().waitFor();
    await page.keyboard.press('Escape');
    console.log('Anotações: lista, Sincronizar agora e leitura passaram.');
    await tab('captures');
    assert.equal(await page.locator('.g-tile-state').count(), 0);
    await snap('capturas');
    await click('Salvar últimos 30 s');
    await click('Ativar buffer');
    assert.equal(await page.locator('.cut').count(), 0);
    await click('Acessar pastas');
    await click('Vídeos');
    assert.equal(await page.evaluate(() => window.folder), 1);
    await tab('settings');
    await click('Taxa de quadros');
    await page.getByText('30 fps', { exact: true }).first().waitFor();
    await click('Buffer de 30 s');
    await tab('captures');
    assert.equal(await page.locator('.cut').count(), 1);
    await tab('pads');
    await click('Controle 1');
    await page.getByText('Carga média').waitFor();
    await click('Testar vibração');
    assert.equal(await page.evaluate(() => window.rumbled), 0);
    await click('Dispositivo');
    await click('Teclado');
    for (const name of [
      'Xbox',
      'DualSense',
      'Joy-Con esquerdo',
      'Joy-Con direito',
      'Modo portátil',
      'Joy-Con em par',
      'Pro Controller',
    ]) {
      await click('Tipo de controle');
      await click(name);
      assert.equal(await page.locator('.pad-caption strong').innerText(), name);
      assert.ok(
        await page.locator('canvas').evaluate((e) =>
          e
            .getContext('2d')
            .getImageData(0, 0, e.width, e.height)
            .data.some((v) => v),
        ),
      );
    }
    await click('Dispositivo');
    await click('Automático');
    await page.getByText('Carga média').waitFor();
    await snap('controle');
    await click('Dispositivo');
    await click('Teclado');
    await click('Testar botões');
    await page.keyboard.down('k');
    await page.waitForFunction(() => document.querySelector('#press')?.textContent === 'A');
    await page.keyboard.up('k');
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    console.log(
      'Conquistas, buffer, pastas, fps, slot de vibração, sete modelos e teste de entrada passaram.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

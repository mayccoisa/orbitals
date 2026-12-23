// [FORK] (ALLY-MODO-CONTROLE fatia 3) Guia com o modo dos analógicos do ROG Ally.
// Renderiza a janela real (renderer/home.html) com IPC simulado: nada fala com o chip.
// Uso: node scripts/regressao/guia-ally.cjs [pasta-dos-prints]
'use strict';
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    page.setDefaultTimeout(2800);
    await page.addInitScript(() => {
      window.allyCalls = [];
      window.allyState = { supported: true, detected: true, available: true, model: 'ROG Ally X', tested: true, mode: 'controle', applied: 'controle', autoTarget: 'controle' };
      window.home = {
        onOpen: f => (window.startGuide = f),
        onButton: f => (window.press = f),
        onToast() {}, act() {},
        achList: async () => ({ total: 0, earned: 0, achievements: [] }),
        guide: {
          getState: async () => ({ videoRec: { recordFps: 60 }, pads: [], ally: window.allyState }),
          notes: async () => ({ notes: [], lastSync: '' }),
          allySetMode: async mode => {
            window.allyCalls.push(mode);
            await new Promise(r => setTimeout(r, 120)); // o chip leva um tempo
            const applied = mode === 'auto' ? 'controle' : mode;
            window.allyState = { ...window.allyState, mode, applied };
            return { ok: true, state: window.allyState };
          }
        }
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../../renderer/home.html')).href);
    const body = page.locator('#bladeBody');
    const click = label => body.getByText(label, { exact: true }).first().click();
    const snap = async name => {
      const dir = process.argv[2];
      if (!dir) return;
      fs.mkdirSync(dir, { recursive: true });
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(dir, name + '.png'), clip: { x: 0, y: 0, width: 460, height: 720 } });
    };
    // linha sem texto cortado nem transbordando (Trava 1: efeito real no DOM)
    const semCorte = async () => body.locator('.g-item').evaluateAll(els => els
      .filter(e => e.scrollWidth > e.clientWidth + 1)
      .map(e => e.innerText.slice(0, 40)));
    const open = async inGame => {
      await page.evaluate(g => { document.body.style.background = '#353d48'; window.startGuide({ title: 'Horizonte', system: 'PC', inGame: g, paused: true, reduceMotion: true }); }, inGame);
      await page.locator('.gtab').first().waitFor();
      await body.getByText('Modo de controle', { exact: true }).first().waitFor();
    };
    const tile = () => body.locator('.g-tile', { hasText: 'Modo de controle' });

    // 1. bloco no estilo do Centro de comando do Ally, na fileira de FPS e Teclado, fora e dentro do jogo
    for (const inGame of [false, true]) {
      await open(inGame);
      assert.equal(await tile().count(), 1, 'um bloco só na aba Início');
      assert.equal(await tile().locator('.g-tile-state').innerText(), 'Controle');
      assert.equal(await tile().evaluate(e => e.classList.contains('is-on')), false, 'apagado no modo controle');
      const grid = await tile().evaluate(e => getComputedStyle(e.parentElement).gridTemplateColumns.split(' ').length);
      assert.equal(grid, 4, 'quatro blocos lado a lado');
      assert.deepEqual(await semCorte(), []);
      await snap(inGame ? '1-inicio-em-jogo' : '1-inicio');
    }
    console.log('Bloco "Modo de controle" na fileira de blocos do Início, fora e dentro do jogo, sem texto cortado.');

    // 1b. A no bloco alterna Controle → Desktop → Automático; no Desktop o bloco acende
    await tile().click();
    await page.waitForFunction(() => window.allyCalls.length === 1);
    await tile().locator('.g-tile-state', { hasText: 'Desktop' }).waitFor();
    assert.equal(await tile().evaluate(e => e.classList.contains('is-on')), true, 'aceso no modo desktop');
    await snap('1b-bloco-desktop');
    await tile().click();
    await page.waitForFunction(() => window.allyCalls.length === 2);
    await tile().locator('.g-tile-state', { hasText: 'Auto · controle' }).waitFor();
    await tile().click();
    await page.waitForFunction(() => window.allyCalls.length === 3);
    await tile().locator('.g-tile-state', { hasText: /^Controle$/ }).waitFor(); // exato: "Auto · controle" também contém "controle"
    assert.deepEqual(await page.evaluate(() => window.allyCalls), ['desktop', 'auto', 'controle']);
    await page.evaluate(() => { window.allyCalls = []; });
    console.log('A no bloco alterna Controle, Desktop e Automático; aceso só no Desktop.');

    // 2. tela dos três modos (pela aba Controles): o ativo tem selo "Ativo"
    await page.locator('[data-tab="pads"]').click();
    await click('Analógicos');
    await body.getByText('Como os analógicos e botões funcionam').waitFor();
    const ativo = async () => body.locator('.g-item', { has: page.locator('.g-badge.conn') }).locator('.g-lbl').innerText();
    assert.equal(await ativo(), 'Controle');
    assert.deepEqual(await semCorte(), []);
    await snap('2-modos');

    // 3. escolher Desktop: manda uma vez, o selo muda; o anel de foco continua visível
    await click('Desktop');
    await page.waitForFunction(() => window.allyCalls.length === 1);
    await page.waitForFunction(() => [...document.querySelectorAll('#bladeBody .g-item')].some(e => e.querySelector('.g-badge.conn') && /Desktop/.test(e.innerText)));
    assert.deepEqual(await page.evaluate(() => window.allyCalls), ['desktop']);
    assert.equal(await ativo(), 'Desktop');
    assert.equal(await body.locator('.g-item.sel').count(), 1, 'um item com foco');
    // 3b. (21/12) no Desktop aparece o aviso de que LB, RB e o Guia param, e ele cabe na coluna
    const hint = page.locator('#allyDesktopHint');
    await hint.waitFor();
    assert.match(await hint.innerText(), /LB vira Tab, RB vira clique/);
    const hb = await hint.evaluate(e => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return { dentro: r.left >= p.left - 1 && r.right <= p.right + 1, corta: e.scrollWidth > e.clientWidth + 1 }; });
    assert.ok(hb.dentro && !hb.corta, 'aviso do Desktop dentro da coluna, sem corte: ' + JSON.stringify(hb));
    await snap('3-desktop');

    // 4. escolher o modo já marcado manda de novo ao chip: o Command Center pode ter trocado por fora (22/12/2026)
    await click('Desktop');
    await page.waitForFunction(() => window.allyCalls.length === 2);
    await page.waitForTimeout(300); // o Guia ignora clique com uma troca em andamento

    // 5. Automático mostra o modo de agora
    await click('Automático');
    await page.waitForFunction(() => window.allyCalls.length === 3);
    await body.getByText(/agora: controle/).first().waitFor();
    assert.equal(await page.locator('#allyDesktopHint').count(), 0, 'aviso do Desktop some fora dele');
    await snap('4-automatico');

    // 6. B (Esc) volta para a aba Controles, com a linha dizendo Automático
    await page.keyboard.press('Escape');
    await body.locator('.g-item', { hasText: 'Analógicos' }).getByText(/Automático · agora: controle/).waitFor();
    await snap('5-controles');
    console.log('Tela dos modos: Desktop e Automático trocam o selo, modo repetido vai de novo ao chip, B volta para Controles.');

    // 7. sem Ally o bloco e a linha somem
    await page.evaluate(() => { window.allyState = null; });
    await open(false).catch(() => {}); // não acha o bloco: esperado
    await page.locator('.gtab').first().waitFor();
    await page.waitForTimeout(250);
    assert.equal(await body.getByText('Modo de controle', { exact: true }).count(), 0, 'sem Ally, sem bloco');
    console.log('Sem Ally, nenhum atalho aparece.');

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

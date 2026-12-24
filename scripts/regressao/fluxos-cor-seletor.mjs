// Cor do seletor (docs/COR-DO-SELETOR-PLAN.md): escolha com prévia, gravação no perfil e o anel desenhado de verdade,
// lido por getComputedStyle e pelos pixels do print (o anel do Desktop saía recortado com o estilo certo).
import { ate, inicio, nav } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';

const TURQUESA = 'rgb(31, 214, 198)', FAIXA = 'rgb(13, 14, 17)';
const TOCA = ['renderer/fork/util/anel', 'renderer/fork/theme/console-settings', 'renderer/fork/theme/console.css', 'renderer/fork/theme/console-b.css', 'renderer/fork/desktop/desktop-settings', 'renderer/fork/layouts/desktop-shell', 'main/fork/profiles'];
const gravada = page => page.evaluate(`boxshelf.fork.profilesList().then(l => (l.accounts.find(a => a.id === l.active) || {}).ringColor || '')`);
// o tema raro sorteado na abertura tem cor própria (D6): sai antes, senão o caso mede a cor dele
const usar = (page, id) => page.evaluate(`(() => { if (window.FORK_LUCKY_THEME) FORK_LUCKY_THEME.deactivate(); return FORK_ANEL.salvar('${id}'); })()`);
const cor = page => page.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--fk-anel-tom').trim()`);
const anelDe = (page, sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const c = getComputedStyle(e); return { cor: c.outlineColor, traco: c.outlineStyle + ' ' + c.outlineWidth, vao: c.outlineOffset, sombra: c.boxShadow }; })()`);
const certo = (a, c) => (!a ? 'elemento em foco não encontrado' : a.cor === c && a.traco === 'solid 3px' && a.vao === '3px' && a.sombra.includes(FAIXA) && a.sombra.includes('7px') ? null : 'anel fora do padrão: ' + JSON.stringify(a));

// Quantos dos quatro lados do anel têm mesmo a cor na tela: um ponto no meio de cada lado, no print
async function ladosPintados(page, sel, rgb) {
  const q = await page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  return page.evaluate(async ({ png, q, rgb }) => {
    const bin = Uint8Array.from(atob(png), c => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bin], { type: 'image/png' }));
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); c.drawImage(bmp, 0, 0);
    const alvo = rgb.match(/\d+/g).map(Number);
    const tem = (x, y, dx, dy) => { for (let i = 2; i <= 7; i++) { const p = c.getImageData(Math.round(x + dx * i), Math.round(y + dy * i), 1, 1).data; if (alvo.every((v, k) => Math.abs(v - p[k]) < 24)) return true; } return false; };
    return { cima: tem(q.x + q.w / 2, q.y, 0, -1), baixo: tem(q.x + q.w / 2, q.y + q.h, 0, 1), esquerda: tem(q.x, q.y + q.h / 2, -1, 0), direita: tem(q.x + q.w, q.y + q.h / 2, 1, 0) };
  }, { png, q, rgb });
}
const faltando = l => Object.keys(l).filter(k => !l[k]);

async function linhaDoConsole(page) {
  await page.evaluate(`FORK_CONSOLE_SETTINGS.open({ category: 'appearance' })`);
  if (!(await ate(page, `!!document.querySelector('.fkcs-row[data-cfg="ringColor"]')`, 6000))) return 'Configurações do Console sem a linha Cor do seletor';
  await page.waitForTimeout(700); // o retrato do estado chega e redesenha as linhas
  for (let i = 0; i < 6 && !(await page.evaluate(`!!document.querySelector('.fkcs-row[data-cfg="ringColor"].fk-pad-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(120); }
  return (await page.evaluate(`!!document.querySelector('.fkcs-row[data-cfg="ringColor"].fk-pad-focus')`)) ? null : 'a seta não chegou na linha Cor do seletor';
}

// O Guia é outra janela: abre pelo mesmo pedido do controle e a cor vem do perfil, no aviso de abrir
async function guiaNaCor(page, app, id, rgb, nome) {
  await usar(page, id);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => /renderer[\\/]index\.html/.test(x.webContents.getURL())).webContents.send('shelf:menuRequest'));
  if (!(await ate(page, `BS_FORK_BRIDGE.isGuideBlocked()`, 4000))) return 'o Guia não abriu';
  let guia = null;
  for (let i = 0; i < 25 && !guia; i++) { guia = app.windows().find(w => /home\.html/.test(w.url())); if (!guia) await page.waitForTimeout(200); }
  if (!guia) return 'a janela do Guia não apareceu';
  try {
    if (!(await ate(guia, `!!document.querySelector('body.open .g-item.sel')`, 5000))) return 'o Guia abriu sem item em foco';
    await guia.waitForTimeout(600);
    const erros = [];
    // o foco anda por todas as linhas da aba: cada uma precisa do contorno na cor, inteiro na tela e sem mudar de traço
    for (let i = 0; i < 6; i++) {
      const a = await anelDe(guia, '.g-item.sel');
      if (!a || a.cor !== rgb || a.traco !== 'solid 2px' || a.vao !== '2px') { erros.push(`passo ${i}: ${JSON.stringify(a)}`); break; }
      const f = faltando(await ladosPintados(guia, '.g-item.sel', rgb)); if (f.length) erros.push(`passo ${i} sem o anel em: ${f.join(', ')}`);
      if (!i && process.env.TMP_PRINT_COR) await guia.screenshot({ path: process.env.TMP_PRINT_COR + nome + '.png' });
      await guia.keyboard.press('ArrowDown'); await guia.waitForTimeout(220);
    }
    return erros.join(' · ') || null;
  } finally { await guia.keyboard.press('Escape'); await ate(page, `!BS_FORK_BRIDGE.isGuideBlocked()`, 4000); await page.waitForTimeout(500); }
}
const casoGuia = (id, tema) => ({
  id, tema, toca: ['renderer/fork/util/anel', 'renderer/fork/guide/compact', 'renderer/home', 'main/homemenu', 'main/fork/profiles'],
  descricao: 'Guia: o item em foco usa o tom do perfil ativo, muda na abertura seguinte e volta ao branco',
  async rodar(page, { app }) {
    try { return (await guiaNaCor(page, app, 'turquesa', TURQUESA, `guia-${tema}`)) || (await guiaNaCor(page, app, 'branco', 'rgb(255, 255, 255)', `guia-${tema}-branco`)); }
    finally { await usar(page, 'branco'); }
  }
});

export const FLUXOS_COR_SELETOR = [
  casoGuia('cor-seletor-guia-console', 'console'),
  casoGuia('cor-seletor-guia-desktop', 'padrao'),
  {
    id: 'cor-seletor-console-previa-e-gravar', tema: 'console', toca: TOCA,
    descricao: 'Configurações do Console: a lista de tons mostra a prévia ao andar, B devolve a cor e A grava no perfil',
    async rodar(page) {
      await usar(page, 'branco');
      let m = await linhaDoConsole(page); if (m) return m;
      try {
        await page.keyboard.press('Enter');
        if (!(await ate(page, `document.querySelectorAll('.fkcs-picker-opt .fk-tom').length === 11`, 3000))) return 'a lista não abriu com onze tons';
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); }
        await page.waitForTimeout(300);
        const p = await page.evaluate(`(() => { const o = document.querySelector('.fkcs-picker-opt.fk-pad-focus'), v = document.querySelectorAll('.fk-anel-prova svg'); const l = document.querySelector('.fkcs-picker-list'); return { nome: o.querySelector('.fkcs-picker-label').textContent, borda: getComputedStyle(o).borderColor, prova: [...v].map(e => getComputedStyle(e).outlineColor), vaza: document.querySelector('.fkcs-picker').scrollWidth - document.querySelector('.fkcs-picker').clientWidth, lista: l.scrollHeight >= l.clientHeight }; })()`);
        if (p.borda !== TURQUESA || p.prova.length !== 2 || p.prova.some(c => c !== TURQUESA) || p.vaza > 0) return 'a prévia não pintou a tela: ' + JSON.stringify(p);
        if (await gravada(page) !== 'branco') return 'a prévia gravou a cor sem confirmar';
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'console-escolha.png' });
        await page.keyboard.press('Escape'); await page.waitForTimeout(250);
        if (await cor(page) !== '#FFFFFF') return 'B não devolveu a cor anterior: ' + await cor(page);
        if (!(await page.evaluate(`!document.querySelector('.fkcs-picker') && !!document.querySelector('.fkcs-row[data-cfg="ringColor"].fk-pad-focus')`))) return 'B fechou mais do que a lista';
        await page.keyboard.press('Enter'); await page.waitForTimeout(250);
        for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); }
        await page.keyboard.press('Enter');
        if (!(await ate(page, `boxshelf.fork.profilesList().then(l => l.accounts.find(a => a.id === l.active).ringColor === 'turquesa')`, 3000))) return 'A não gravou no perfil: ' + await gravada(page);
        const linha = await page.evaluate(`(() => { const r = document.querySelector('.fkcs-row[data-cfg="ringColor"]'); return r.querySelector('.fkcs-sel-val').textContent + '|' + getComputedStyle(r.querySelector('.fk-tom')).backgroundColor; })()`);
        if (!/^(Turquesa|Turquoise)\|rgb\(31, 214, 198\)$/.test(linha)) return 'a linha não mostra a cor escolhida: ' + linha;
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'console-linha.png' });
        return null;
      } finally { await page.evaluate(`FORK_MODAL.closeAll()`); await usar(page, 'branco'); }
    }
  },
  {
    id: 'cor-seletor-console-anel-nas-telas', tema: 'console', toca: TOCA,
    descricao: 'Console: capa da Biblioteca, barra, Início e página do jogo usam o tom do perfil, com o anel inteiro na tela',
    async rodar(page) {
      await usar(page, 'turquesa');
      try {
        let m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
        for (let i = 0; i < 10 && !(await page.evaluate(`!!document.querySelector('.fkl-tile.fx-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); }
        await page.waitForTimeout(500);
        const capa = '.fkl-tile.fx-focus .fkl-cover';
        m = certo(await anelDe(page, capa), TURQUESA); if (m) return 'capa: ' + m;
        let f = faltando(await ladosPintados(page, capa, TURQUESA)); if (f.length) return 'capa da Biblioteca sem o anel em: ' + f.join(', ');
        const cartao = await anelDe(page, '.fkl-tile.fx-focus');
        if (/solid/.test(cartao.traco) || cartao.sombra !== 'none') return 'o anel apareceu duas vezes, na capa e no cartão: ' + JSON.stringify(cartao);
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'console-biblioteca.png' });
        for (let i = 0; i < 4 && !(await page.evaluate(`!!document.querySelector('.fkc-bar .fx-focus')`)); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
        const barra = await page.evaluate(`(() => { const e = document.querySelector('.fkc-bar .fx-focus'); return e ? getComputedStyle(e).boxShadow : ''; })()`);
        if (!barra.includes(TURQUESA)) return 'barra superior sem o tom: ' + barra;
        await page.evaluate(`FORK_CONSOLE.goSection('home')`);
        for (let i = 0; i < 8 && !(await page.evaluate(`!!document.querySelector('.fkh-tile.fx-focus')`)); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(350); }
        await page.waitForTimeout(900);
        m = certo(await anelDe(page, '.fkh-tile.fx-focus'), TURQUESA); if (m) return 'Início: ' + m;
        f = faltando(await ladosPintados(page, '.fkh-tile.fx-focus', TURQUESA)); if (f.length) return 'capa do Início sem o anel em: ' + f.join(', ');
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'console-inicio.png' });
        await page.keyboard.press('Enter'); await page.waitForTimeout(1800);
        m = certo(await anelDe(page, '.fkc .fx-focus'), TURQUESA); if (m) return 'página do jogo: ' + m;
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'console-pagina.png' });
        await page.evaluate(`window.FORK_LUCKY_THEME.activate('matrix', { banner: false, sound: false })`);
        await ate(page, `!!getComputedStyle(document.documentElement).getPropertyValue('--fk-lucky-focus').trim()`, 4000);
        const raro = await anelDe(page, '.fkc .fx-focus');
        const dele = await page.evaluate(`(() => { const d = document.createElement('i'); d.style.color = 'var(--fk-lucky-focus)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })()`);
        await page.evaluate(`window.FORK_LUCKY_THEME.deactivate()`);
        if (raro.cor !== dele || raro.cor === TURQUESA) return 'o tema raro não usa a própria cor: ' + raro.cor;
        return null;
      } finally { await page.keyboard.press('Escape'); await page.waitForTimeout(400); await usar(page, 'branco'); await page.evaluate(`FORK_CONSOLE.goSection('home')`); }
    }
  },
  {
    id: 'cor-seletor-desktop', tema: 'padrao', toca: TOCA,
    descricao: 'Desktop: a amostra troca a cor sem perder o foco, grava no perfil e o anel da capa sai inteiro',
    async rodar(page) {
      let m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')); if (m) return m;
      if (!(await ate(page, `!!document.querySelector('.fkds-nav-btn')`))) return 'Configurações sem menu de seções';
      await usar(page, 'branco');
      await page.locator('.fkds-nav-btn[data-ds-sec="appearance"]').click();
      if (!(await ate(page, `document.querySelectorAll('.fk-tons [data-anel]').length === 11`, 5000))) return 'Aparência sem as onze amostras';
      try {
        // o caminho do controle: menu de seções, painel, linha das amostras e a cor, um passo de cada vez até chegar
        const passo = `(() => {
          const f = document.querySelector('.fk-pad-focus'), linha = document.querySelector('.fk-tons'), alvo = linha.querySelector('[data-anel="turquesa"]');
          if (f === alvo) return '';
          if (!f || !f.closest('.fkds-wrap')) return 'ArrowRight';
          const r = f.getBoundingClientRect(), q = alvo.getBoundingClientRect();
          if (f.dataset.dsSec) return f.dataset.dsSec === 'appearance' ? 'ArrowRight' : r.top < document.querySelector('[data-ds-sec="appearance"]').getBoundingClientRect().top ? 'ArrowDown' : 'ArrowUp';
          if (f.dataset.anel) return r.left < q.left ? 'ArrowRight' : 'ArrowLeft';
          return r.top < q.top ? 'ArrowDown' : 'ArrowUp';
        })()`, naAmostra = `(document.querySelector('.fk-pad-focus') || {}).dataset?.anel`;
        // o app redesenha as Configurações sozinho enquanto os dados chegam e o foco recomeça: por isso o caminho é refeito se preciso
        const ir = async () => { for (let i = 0, k; i < 60 && (k = await page.evaluate(passo)); i++) { await page.keyboard.press(k); await page.waitForTimeout(150); } };
        await ir();
        if ((await page.evaluate(naAmostra)) !== 'turquesa') return 'o controle não chegou na amostra Turquesa: ' + await page.evaluate(`(document.querySelector('.fk-pad-focus') || {}).outerHTML`);
        await page.evaluate(`(() => { window.__relida = 0; boxshelf.fork.onActivityChanged(x => { if (x && x.profile) window.__relida++; }); })()`);
        await page.keyboard.press('Enter');
        if (!(await ate(page, `boxshelf.fork.profilesList().then(l => l.accounts.find(a => a.id === l.active).ringColor === 'turquesa')`, 3000))) return 'a amostra não gravou no perfil: ' + await gravada(page);
        await page.waitForTimeout(400);
        if (await page.evaluate(`window.__relida`)) return 'escolher a cor mandou reler a atividade, o que remonta a tela e perde o foco';
        await ir();
        const e = await page.evaluate(`(() => { const a = document.querySelector('.fk-pad-focus') || document.body, r = a.getBoundingClientRect(); return { foco: a.dataset.anel || a.tagName, marcada: [...document.querySelectorAll('.fk-tons [aria-checked="true"]')].map(x => x.dataset.anel).join(), nome: document.querySelector('.fk-tons b').textContent, alvo: Math.round(Math.min(r.width, r.height)), vaza: document.querySelector('.fk-tons').scrollWidth - document.querySelector('.fk-tons').clientWidth }; })()`);
        if (e.foco !== 'turquesa' || e.marcada !== 'turquesa' || !/^(Turquesa|Turquoise)$/.test(e.nome) || e.alvo < 28 || e.vaza > 0) return 'amostras fora do esperado: ' + JSON.stringify(e);
        m = certo(await anelDe(page, '.fk-tons .fk-pad-focus'), TURQUESA); if (m) return 'amostra em foco: ' + m;
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'desktop-ajustes.png' });
        m = await nav(page, 'platforms'); if (m) return m;
        if (!(await ate(page, `!!document.querySelector('#forkHub [data-fkdl-tab="all"]')`, 15000))) return 'Biblioteca sem a aba Todos os jogos';
        await page.evaluate(`document.querySelector('#forkHub [data-fkdl-tab="all"]').click()`);
        if (!(await ate(page, `document.querySelectorAll('.fkdl-grid .rc-card').length > 5`, 8000))) return 'grade não montou';
        await page.waitForTimeout(1500);
        const capa = '.fkdl-grid .rc-card:focus-visible .rc-card-art';
        // primeira capa (canto da grade) e uma do meio: o recorte do cartão ou da lista não pode comer nenhum lado
        for (const n of [0, 2]) {
          await page.keyboard.press('Shift');
          await page.evaluate(`(() => { const c = document.querySelectorAll('.fkdl-grid .rc-card')[${n}]; c.setAttribute('tabindex', '0'); c.focus(); })()`);
          await page.waitForTimeout(350);
          m = certo(await anelDe(page, capa), TURQUESA); if (m) return `capa ${n}: ` + m;
          const f = faltando(await ladosPintados(page, capa, TURQUESA)); if (f.length) return `capa ${n} da Biblioteca do Desktop sem o anel em: ` + f.join(', ');
        }
        if (process.env.TMP_PRINT_COR) await page.screenshot({ path: process.env.TMP_PRINT_COR + 'desktop-biblioteca.png' });
        return null;
      } finally { await usar(page, 'branco'); await nav(page, 'home').catch(() => {}); }
    }
  }
];

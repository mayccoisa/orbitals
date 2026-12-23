// Arte de fundo do jogo selecionado adaptada à tela (dono, 22/12/2026: "não estão adaptando a resolução do dispositivo").
// Mede a caixa que a arte ocupa no Início e na página do jogo, em três proporções de tela e três formatos de arte.
import { ate } from './fluxos.mjs';

export const TELAS = [[1280, 720, '16x9'], [1280, 800, '16x10'], [1376, 576, '21x9']];
// arte desenhada na hora com círculo no centro: panorama da Steam (3,1:1), foto 16:9 e capa em pé (2:3)
export const ARTES = { panorama: [1920, 620], foto: [1920, 1080], capa: [600, 900] };
export const DESENHAR = `(() => { const o = {}; for (const [k, [w, h]] of Object.entries(${JSON.stringify(ARTES)})) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#c2410c'); g.addColorStop(1, '#0e7490'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 4; for (let i = 0; i < w; i += 100) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i < h; i += 100) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
  x.fillStyle = '#fde047'; x.beginPath(); x.arc(w / 2, h / 2, Math.min(w, h) * .3, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = '600 ' + Math.round(Math.min(w, h) * .12) + 'px sans-serif'; x.textAlign = 'center'; x.fillText(k, w / 2, h / 2); o[k] = c.toDataURL('image/jpeg', .85); } return o; })()`;

// o que aparece de fato: tamanho desenhado da arte, quanto dos lados sai da tela e, na capa, se ela cabe inteira
const MEDE = sel => `(() => { const el = document.querySelector('${sel}'); if (!el) return { erro: 'sem ${sel}' }; const b = el.getBoundingClientRect(), n = p => { const c = getComputedStyle(el, p); return { w: parseFloat(c.width), h: parseFloat(c.height), bg: c.backgroundImage.slice(0, 30) }; };
  return { cw: b.width, ch: b.height, capa: el.classList.contains('is-capa'), r: Number(getComputedStyle(el).getPropertyValue('--arte-r')), antes: n('::before'), depois: n('::after') }; })()`;
function julga(m, k) {
  if (m.erro) return m.erro;
  if (m.capa !== (k === 'capa')) return `tratou ${k} como ${m.capa ? 'capa' : 'paisagem'}`;
  const a = m.capa ? m.depois : m.antes;
  if (!/^url/.test(a.bg)) return 'sem imagem: ' + JSON.stringify(m);
  if (Math.abs(a.w / a.h - m.r) > 0.03) return `imagem esticada: ${a.w}x${a.h}, proporção ${m.r}`;
  if (m.capa) return a.h <= m.ch * 1.35 && a.w <= m.cw * 0.585 ? null : `capa ampliada: ${a.w}x${a.h} em ${m.cw}x${m.ch}`;
  if (a.w < m.cw - 1) return `sobra faixa vazia do lado: ${a.w} de ${m.cw}`;
  return 1 - m.cw / a.w <= 0.285 ? null : `corta ${Math.round((1 - m.cw / a.w) * 100)}% dos lados`;
}

async function umaTela(page, k, foto) {
  if (!(await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && BS_FORK_BRIDGE.getShelves().some(x => (x.games || []).length))`, 30000))) return 'o Console não montou com a biblioteca';
  await page.evaluate(`__poeArte('${k}')`);
  await new Promise(r => setTimeout(r, foto ? 1100 : 600));
  // com o PC ocupado a imagem demora a abrir: espera ela entrar antes de medir
  if (!(await ate(page, `(l => !!l && /^url/.test(l.style.getPropertyValue('--arte')))(document.querySelector('.fkh-bg-layer.on'))`, 6000))) return 'fundo não entrou: ' + JSON.stringify(await page.evaluate(`({ secao: FORK_CONSOLE.getSection(), jogos: document.querySelectorAll('.fkh-tile[data-row]').length, camadas: [...document.querySelectorAll('.fkh-bg-layer')].map(l => [l.className, (l._fkArte || '').length]), jogo: !!document.querySelector('.fkg'), topo: [...document.querySelectorAll('.fk-modal-backdrop')].length })`));
  let m = julga(await page.evaluate(MEDE('.fkh-bg-layer.on')), k);
  if (foto) await page.screenshot({ path: `${foto}-inicio.png` });
  if (m) return `Início: ${m}`;
  await page.evaluate(`document.querySelector('.fkh-tile[data-row]').click()`);
  if (!(await ate(page, `!!document.querySelector('.fkg-art.fk-arte')`))) return 'a página do jogo não abriu';
  await new Promise(r => setTimeout(r, foto ? 800 : 200));
  m = julga(await page.evaluate(MEDE('.fkg-art')), k);
  if (foto) await page.screenshot({ path: `${foto}-jogo.png` });
  await page.evaluate(`FORK_CONSOLE_GAME.close()`);
  return m ? `página do jogo: ${m}` : null;
}

export const FLUXOS_FUNDO = [{
  id: 'fluxo-con-fundo-adapta', tema: 'console',
  toca: ['renderer/fork/theme/console-home', 'renderer/fork/theme/console-game', 'renderer/fork/util/arte-fundo', 'renderer/fork/theme/default-covers'],
  descricao: 'Arte de fundo do jogo selecionado ajustada à tela, no Início e na página do jogo, em 16:9, 16:10 e ultralarga',
  rodar: async (page, { telas }) => {
    const volta = await page.evaluate(`(() => { window.__fundoAntes = new Map(); window.__artes = ${DESENHAR};
      // a varredura pode trocar os jogos por objetos novos no meio: põe a arte nos que estão valendo agora
      window.__poeArte = k => { for (const x of BS_FORK_BRIDGE.getShelves()) for (const g of x.games || []) { if (!__fundoAntes.has(g)) __fundoAntes.set(g, [g.art, g.info]); g.art = Object.assign({}, __fundoAntes.get(g)[0], { hero: k === 'capa' ? '' : __artes[k], front: __artes.capa, madeFromIcon: false }); g.info = Object.assign({}, g.info, { bg: '', shots: [] }); } FORK_CONSOLE.goSection('home'); FORK_CONSOLE.refreshLibrary(); };
      return BS_FORK_BRIDGE.getShelves().length; })()`);
    if (!volta) return 'biblioteca vazia';
    try {
      for (const [w, h, nome] of TELAS) {
        await page.setViewportSize({ width: w, height: h });
        if (!(await ate(page, `innerWidth === ${w} && innerHeight === ${h}`, 3000))) return `a tela não ficou em ${w}x${h}`;
        for (const k of Object.keys(ARTES)) {
          let m = '';
          for (let vez = 0; vez < 2; vez++) {
            m = await umaTela(page, k, telas && `${telas}/fundo-${nome}-${k}`);
            if (!m) break;
          }
          if (m) return `${nome}, ${k}: ${m}`;
        }
      }
      return null;
    } finally {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.evaluate(`(() => { for (const [g, [art, info]] of __fundoAntes) { g.art = art; g.info = info; } __fundoAntes = null; if (FORK_CONSOLE_GAME.isOpen()) FORK_CONSOLE_GAME.close(); FORK_CONSOLE.refreshLibrary(); })()`);
    }
  }
}];

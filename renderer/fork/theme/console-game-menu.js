'use strict';
// [FORK] Opções do jogo no perfil do Console (docs/CONSOLE-AJUSTES-PLAN.md, ajuste 1): X no perfil abre um painel
// lateral à direita com status, renomear, capa, ícone e imagem de fundo. Reaproveita as pontes que o Details e o
// Desktop já usam (game:status, game:rename, pccover:options/use/own): nenhum IPC novo, nada escrito na pasta do jogo.
// Não faz: abrir pasta, emulador nem Art Studio (ficam no Desktop). O painel é uma camada do focus-engine do perfil
// (pushLayer); B fecha só ele e devolve o foco a quem o abriu. O status abre o dropdown de console-status-menu.js.
// Medidas: docs/CONSOLE-ESCALA-TIPOGRAFIA.md, unidade min(largura/1920, altura/1080) com piso, só neste painel.
(function (root) {
  const app = () => root.boxshelf || {};
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Ações que valem para o jogo (pura, testada): capa e nome só para jogos de PC (Jogos Locais, PC, Custom, Recomp),
  // que o main reconhece por id; status vale para todo jogo com id.
  function actionsFor(game, has) {
    const g = game || {};
    const out = [];
    if (!g.id) return out;
    if (has.status) out.push('status');
    const pc = g.kind === 'steam';
    if (pc && has.rename) out.push('rename');
    if (pc && has.coverSearch) out.push('cover-search');
    if (pc && has.coverOwn) out.push('cover-own');
    if (pc && has.picker) out.push('icon-search', 'hero-search'); // ícone e fundo só com o picker de busca de imagens
    if (g.installed !== false && has.openGameFolder && g.source !== 'web') out.push('folder');
    if (g.source === 'web' && has.web) out.push('web-url', 'web-remove');
    if (String(g.source || '') === 'local') {
      if (has.localPickUpdater) out.push('pick-updater');
      if (g.hasUpdater && has.localClearUpdater) out.push('clear-updater');
      if (has.localSetPlatform) out.push('toggle-fangame');
    }
    if (has.uninstall) out.push('uninstall');
    return out;
  }
  function statusOf(cfg, id) {
    const o = cfg && cfg.games && cfg.games[String(id)];
    return (o && typeof o.status === 'string') ? o.status : '';
  }

  // lucide 0.4x, viewBox 24, stroke 2; os ícones de status vêm de game-status.js
  const PATHS = {
    'pencil-line': '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/><path d="m15 5 3 3"/>',
    'book-image': '<path d="m20 13.7-2.1-2.1a2 2 0 0 0-2.8 0L9.7 17"/><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/><circle cx="10" cy="8" r="2"/>',
    'app-window': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>',
    wallpaper: '<circle cx="8" cy="9" r="2"/><path d="m9 17 6.1-6.1a2 2 0 0 1 2.81.01L22 15V5a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    'hard-drive': '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>',
    'refresh-cw': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    'circle-x': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    'folder-open': '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>'
  };
  const icon = name => {
    if (PATHS[name]) return `<svg class="fkgm-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
    return root.FORK_GAME_STATUS ? root.FORK_GAME_STATUS.svg(name, 'fkgm-ic') : '';
  };
  const glyph = b => (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph) ? root.FORK_CONSOLE.glyph(b) : `<span class="fkgm-gl">${b === 'ok' ? 'A' : b === 'back' ? 'B' : b.toUpperCase()}</span>`;

  // o estilo mora aqui e entra no primeiro open: custo zero para quem nunca abre as opções (orcamento-performance)
  const CSS = ".fkgm { --fku: min(calc(100vw / 1920), calc(100vh / 1080)); --fkgm-r: max(11px, calc(15 * var(--fku))); --fkgm-line: rgba(243,239,232,.09); position: fixed; inset: 0; z-index: 61; }"
    + ".fkc:has(.fkgm) > .fkc-foot { visibility: hidden; }" // o painel tem rodapé próprio; o global fica por cima (z 45) e é escondido
    + ".fkgm-backdrop { position: absolute; inset: 0; background: rgba(6,7,9,.7); backdrop-filter: blur(4px); }"
    + ".fkgm-panel { position: absolute; top: 0; right: 0; bottom: 0; width: max(420px, calc(620 * var(--fku))); max-width: 100%; display: flex; flex-direction: column; background: rgba(19,20,25,.95); border-left: 1px solid var(--fkgm-line); backdrop-filter: blur(30px); box-sizing: border-box; color: var(--fkc-ink); }"
    + ".fkgm-panel.full { left: 0; width: 100%; border-left: 0; background: rgba(12,12,16,.8); }"
    + ".fkgm-panel.full .fkgm-view { padding: max(28px, calc(96 * var(--fku))) max(24px, calc(48 * var(--fku))) max(16px, calc(24 * var(--fku))); gap: max(12px, calc(16 * var(--fku))); }"
    + ".fkgm-panel.full .fkgm-foot { justify-content: flex-end; }"
    + ".fkgm-panel.full .fkgm-msg { text-align: center; }"
    + ".fkgm-panel.wide { width: min(100%, max(720px, calc(1000 * var(--fku)))); }"
    + ".fkgm-sh { display: flex; gap: max(14px, calc(20 * var(--fku))); align-items: center; padding: max(26px, calc(40 * var(--fku))) max(22px, calc(36 * var(--fku))) max(20px, calc(28 * var(--fku))); border-bottom: 1px solid var(--fkgm-line); }"
    + ".fkgm-thumb { position: relative; overflow: hidden; flex: none; width: max(64px, calc(92 * var(--fku))); aspect-ratio: 3 / 4; border-radius: calc(var(--fkgm-r) * .7); background: var(--fkc-surface); }"
    + ".fkgm-thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }.fkgm-thumb .fk-defcover-t { display: none; }"
    + ".fkgm-name { margin: 0; font-size: max(21px, calc(30 * var(--fku))); font-weight: 600; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: normal; word-break: normal; }"
    + ".fkgm-plat { display: flex; align-items: center; gap: 10px; margin: max(6px, calc(8 * var(--fku))) 0 0; font-size: max(15px, calc(19 * var(--fku))); font-weight: 500; color: var(--fkc-ink-2); }"
    + ".fkgm-scroll { flex: 1; min-height: 0; overflow: hidden auto; scrollbar-width: none; scroll-padding: 16px; padding: max(14px, calc(22 * var(--fku))) max(14px, calc(24 * var(--fku))); display: flex; flex-direction: column; gap: max(6px, calc(8 * var(--fku))); }"
    + ".fkgm-scroll > * { flex: none; }" // menu maior que a tela do Ally: rola com o foco em vez de espremer
    + ".fkgm-sec { margin: 0; padding: max(12px, calc(18 * var(--fku))) max(10px, calc(14 * var(--fku))) max(6px, calc(8 * var(--fku))); font-size: max(15px, calc(19 * var(--fku))); font-weight: 500; color: var(--fkc-ink-2); }"
    + ".fkgm-anchor { position: relative; display: block; }.fkgm-anchor .fksm { top: 0; }" // o dropdown abre sobre a linha e cabe na altura até 1280x800
    + ".fkgm-oi { appearance: none; border: 0; background: transparent; color: var(--fkc-ink); font: inherit; width: 100%; box-sizing: border-box; display: flex; align-items: center; gap: max(14px, calc(18 * var(--fku))); min-height: max(62px, calc(88 * var(--fku))); padding: max(8px, calc(12 * var(--fku))) max(14px, calc(18 * var(--fku))); border-radius: var(--fkgm-r); text-align: start; cursor: pointer; }"
    + ".fkgm-oi:hover { background: rgba(243,239,232,.08); }"
    + ".fkgm-oi.fx-focus { background: var(--fkc-sel-bg); color: var(--fkc-sel-ink); outline: var(--fk-anel-linha); outline-offset: var(--fk-anel-vao); box-shadow: var(--fk-anel-faixa); }"
    + ".fkgm-ib { display: flex; align-items: center; justify-content: center; flex: none; width: max(42px, calc(56 * var(--fku))); aspect-ratio: 1; border-radius: calc(var(--fkgm-r) * .8); background: rgba(243,239,232,.08); }"
    + ".fkgm-oi.fx-focus .fkgm-ib { background: rgba(20,21,26,.1); }"
    + ".fkgm-ic { width: max(20px, calc(28 * var(--fku))); height: max(20px, calc(28 * var(--fku))); flex: none; }"
    + ".fkgm-tx { min-width: 0; display: grid; }"
    + ".fkgm-t { font-size: max(17px, calc(24 * var(--fku))); font-weight: 500; line-height: 1.2; }"
    + ".fkgm-s { font-size: max(15px, calc(17 * var(--fku))); font-weight: 400; color: var(--fkc-ink-2); margin-top: 3px; line-height: 1.3; }"
    + ".fkgm-oi.fx-focus .fkgm-s, .fkgm-oi.fx-focus .fkgm-end { color: #4a4a50; }"
    + ".fkgm-end { margin-inline-start: auto; display: flex; align-items: center; gap: 8px; font-size: max(15px, calc(19 * var(--fku))); font-weight: 500; color: var(--fkc-ink-2); white-space: nowrap; }"
    + ".fkgm-end .fkgm-ic { width: max(18px, calc(24 * var(--fku))); height: max(18px, calc(24 * var(--fku))); }"
    + ".fkgm-foot { display: flex; align-items: center; gap: max(22px, calc(40 * var(--fku))); height: max(62px, calc(88 * var(--fku))); padding: 0 max(22px, calc(36 * var(--fku))); border-top: 1px solid var(--fkgm-line); flex: none; }"
    + ".fkgm-h { display: flex; align-items: center; gap: max(8px, calc(12 * var(--fku))); font-size: max(16px, calc(22 * var(--fku))); font-weight: 500; white-space: nowrap; }"
    + ".fkgm-msg { margin: 0; padding: 0 max(10px, calc(14 * var(--fku))); color: var(--fkc-ink); font-size: max(15px, calc(19 * var(--fku))); }"
    // telas internas (renomear, capas, picker): mesmo estilo de antes, dentro do painel; a próxima rodada redesenha
    + ".fkgm-view { flex: 1; min-height: 0; overflow: auto; padding: calc(28 * var(--fkc-u)); display: grid; align-content: start; gap: calc(16 * var(--fkc-u)); box-sizing: border-box; }"
    + ".fkgm-head { display: grid; gap: calc(4 * var(--fkc-u)); }.fkgm-title { margin: 0; font-size: var(--fkc-h2, 1.5rem); font-weight: 600; color: var(--fkc-ink); }.fkgm-sub { margin: 0; color: var(--fkc-ink-2); font-size: var(--fkc-body); }.fkgm-row { justify-content: flex-start; }.fkgm-input { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--fkc-body); color: var(--fkc-ink); background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: calc(10 * var(--fkc-u)); padding: calc(12 * var(--fkc-u)) calc(16 * var(--fkc-u)); }.fkgm-osk { grid-template-columns: repeat(10, minmax(0, 1fr)); }.fkgm-save { background: var(--fkc-sel-bg); color: var(--fkc-sel-ink); }.fkgm-covers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: calc(12 * var(--fkc-u)); }.fkgm-cover { appearance: none; border: 0; padding: calc(6 * var(--fkc-u)); border-radius: calc(12 * var(--fkc-u)); background: rgba(255,255,255,.04); color: var(--fkc-ink); font: inherit; font-size: var(--fkc-label); display: grid; gap: calc(6 * var(--fkc-u)); cursor: pointer; text-align: start; }.fkgm-cover img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: calc(8 * var(--fkc-u)); }.fkgm-cover span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.fkgm-cover.fx-focus, .fkgm-cover:hover { background: var(--fkc-sel-bg); color: var(--fkc-sel-ink); }";
  function ensureCss() {
    if (root.document.getElementById('fkgm-css')) return;
    const s = root.document.createElement('style');
    s.id = 'fkgm-css';
    s.textContent = CSS;
    root.document.head.appendChild(s);
  }

  let m = null; // { el, h, opener, view }

  // linha do painel: ícone, título, linha de apoio e, quando houver, o valor à direita
  const row = (act, ico, title, sub, end, extra) => `<button type="button" class="fkgm-oi" data-gm-act="${act}" data-fx data-fx-group="game-menu" data-fx-id="gm-${act}"${extra || ''} data-fx-hints="ok:${t('Abrir')};back:${t('Fechar')}"><span class="fkgm-ib">${icon(ico)}</span><span class="fkgm-tx"><span class="fkgm-t">${esc(title)}</span><span class="fkgm-s">${esc(sub)}</span></span>${end || ''}</button>`;
  const foot = pairs => `<footer class="fkgm-foot" aria-hidden="true">${pairs.map(([b, lb]) => `<span class="fkgm-h">${glyph(b)}${esc(lb)}</span>`).join('')}</footer>`;
  const msg = () => '<p class="fkgm-msg" data-gm-msg role="status" hidden></p>';

  function has(g) {
    const f = app().fork || {}, u = root.FORK_STEAM_UNINSTALL;
    return {
      uninstall: !!(u && g && u.can(g)),
      status: !!app().gameStatus, rename: !!app().renameGame, coverSearch: !!(app().pcCoverOptions && app().pcCoverUse), coverOwn: !!app().pcCoverOwn, picker: !!coverPicker,
      openGameFolder: !!f.openGameFolder, web: !!root.FORK_WEB_GAMES, localPickUpdater: !!f.localPickUpdater, localClearUpdater: !!f.localClearUpdater, localSetPlatform: !!f.localSetPlatform
    };
  }
  function statusEnd(h) {
    const S = root.FORK_GAME_STATUS;
    const v = S ? S.normalize(statusOf(h.ctx.getConfig && h.ctx.getConfig(), h.game.id)) : '';
    return `<span class="fkgm-end" data-gm-stv>${esc(S ? S.label(v) : '')}${icon('chevron-right')}</span>`;
  }
  function headHtml(h) {
    const g = h.game;
    const D = root.FORK_DEFAULT_COVERS;
    const cover = D && D.coverOf ? D.coverOf(g, h.ctx) : '';
    const thumb = `<span class="fkgm-thumb" aria-hidden="true">${D ? D.html(g.title) : ''}${cover ? `<img src="${esc(cover)}" alt="" onerror="this.remove()">` : ''}</span>`;
    const name = esc(g.title).split('.').join('.<wbr>'); // nome de pasta quebra nos pontos, nunca no meio da palavra
    return `<header class="fkgm-sh">${thumb}<div style="min-width:0"><h2 class="fkgm-name" id="fkgm-name">${name}</h2>${h.plat ? `<p class="fkgm-plat">${icon('hard-drive')}${esc(h.plat)}</p>` : ''}</div></header>`;
  }

  function mainHtml(h) {
    const acts = actionsFor(h.game, has(h.game));
    const rows = [];
    if (acts.includes('status') && root.FORK_CONSOLE_STATUS_MENU) {
      rows.push(`<p class="fkgm-sec">${t('Status')}</p>`);
      rows.push(`<span class="fkgm-anchor" data-gm-anchor>${row('status', 'list-checks', t('Status do jogo'), t('Como está a sua relação com este jogo'), statusEnd(h), ' aria-haspopup="menu"')}</span>`);
    }
    if (acts.some(a => a !== 'status')) rows.push(`<p class="fkgm-sec">${t('Personalizar')}</p>`);
    if (acts.includes('rename')) rows.push(row('rename', 'pencil-line', t('Renomear jogo'), t('Trocar o nome que aparece na biblioteca')));
    const coverSub = acts.includes('cover-search') && acts.includes('cover-own') ? t('Buscar na internet ou escolher um arquivo') : (acts.includes('cover-search') ? t('Buscar na internet') : t('Escolher um arquivo'));
    if (acts.includes('cover-search') || acts.includes('cover-own')) rows.push(row('cover', 'book-image', t('Capa'), coverSub));
    if (acts.includes('icon-search')) rows.push(row('icon-search', 'app-window', t('Ícone'), t('Imagem pequena usada nas listas')));
    if (acts.includes('hero-search')) rows.push(row('hero-search', 'wallpaper', t('Imagem de fundo'), t('A arte que fica atrás desta tela')));
    if (acts.includes('folder')) rows.push(row('folder', 'folder-open', t('Abrir pasta do jogo'), t('Mostrar os arquivos locais deste jogo no Explorer')));
    if (acts.includes('pick-updater')) rows.push(row('pick-updater', 'refresh-cw', h.game.hasUpdater ? t('Trocar arquivo de atualização') : t('Selecionar arquivo de atualização'), t('Escolher o executável ou script que atualiza este jogo')));
    if (acts.includes('clear-updater')) rows.push(row('clear-updater', 'circle-x', t('Remover arquivo de atualização'), t('Desvincular o atualizador deste jogo')));
    if (acts.includes('toggle-fangame')) {
      const isFan = h.game.platform === 'fangames' || (h.shelf && h.shelf.id === 'fangames');
      rows.push(row('toggle-fangame', isFan ? 'hard-drive' : 'heart', isFan ? t('Mover para Jogos Locais') : t('Mover para Fan Games'), isFan ? t('Voltar este jogo para a plataforma Jogos Locais') : t('Colocar este jogo na plataforma Fan Games')));
    }
    const rm = root.FORK_RECOMP && root.FORK_RECOMP.menu ? root.FORK_RECOMP.menu(h.game) : null;
    if (rm) rows.push(row('recomp-now', 'refresh-cw', rm.now.title, rm.now.sub), row('recomp-auto', 'list-checks', rm.auto.title, rm.auto.sub));
    if (acts.includes('web-url')) rows.push(row('web-url', 'app-window', t('Trocar endereço'), t('Usar outro endereço para este jogo')), row('web-remove', 'trash', t('Remover da Biblioteca'), t('Apagar o endereço guardado')));
    if (acts.includes('uninstall')) rows.push(row('uninstall', 'trash', t('Desinstalar da Steam'), t('Liberar espaço; o jogo continua na sua conta')));
    if (!rows.length) rows.push(`<p class="fkgm-sec">${t('Este jogo não tem opções aqui.')}</p>`);
    return `${headHtml(h)}<div class="fkgm-scroll">${rows.join('')}${msg()}</div>${foot([['ok', t('Abrir')], ['back', t('Fechar')]])}`;
  }

  // Capa: as duas escolhas que antes eram Buscar capa e Trocar capa
  function coverMenuHtml(h) {
    const acts = actionsFor(h.game, has(h.game));
    const rows = [`<p class="fkgm-sec">${t('Capa')}</p>`];
    if (acts.includes('cover-search')) rows.push(row('cover-search', 'search', t('Buscar na internet'), t('Ver capas encontradas para este jogo')));
    if (acts.includes('cover-own')) rows.push(row('cover-own', 'folder-open', t('Escolher um arquivo'), t('Usar uma imagem JPG, PNG ou WebP do computador')));
    return `${headHtml(h)}<div class="fkgm-scroll">${rows.join('')}${msg()}</div>${foot([['ok', t('Abrir')], ['back', t('Voltar')]])}`;
  }

  // Renomear: teclado na tela em tela cheia (console-osk.js), com a sugestão do nome limpo do arquivo
  function renameHtml(h) {
    const osk = root.FORK_CONSOLE_OSK;
    const plat = h.plat ? h.plat + ' · ' : '';
    return `<div class="fkgm-view">${osk.html({ idp: 'gm-k', title: t('Renomear jogo'), sub: plat + t('o nome muda só no Orbitals, o arquivo continua igual'), label: t('Nome do jogo'), action: t('Salvar nome') })}${msg()}</div>${foot(osk.FOOT(t('Salvar')))}`;
  }
  function renameSuggestion(g) {
    const gt = root.FORK_GAME_TITLE;
    return gt ? gt.cleanTitle(g.fileTitle || g.title) : '';
  }

  function coversHtml(h, list) {
    const items = list.map((o, i) => `<button type="button" class="fkgm-cover" data-gm-cover="${esc(o.key)}" data-fx data-fx-group="game-menu" data-fx-id="gm-c-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Usar esta capa')};back:${t('Voltar')}" aria-label="${esc(o.label || t('Capa'))}"><img src="${esc(o.thumb)}" alt="" loading="lazy" decoding="async"><span>${esc(o.label || '')}</span></button>`).join('');
    return `<div class="fkgm-view"><header class="fkgm-head"><h2 class="fkgm-title">${t('Escolher capa')}</h2><p class="fkgm-sub">${t({ one: '1 opção encontrada para {jogo}', other: '{n} opções encontradas para {jogo}' }, { n: list.length, jogo: esc(h.game.title) })}</p></header>
      <div class="fkgm-covers">${items}</div>${msg()}</div>`;
  }

  function say(text) {
    const p = m && m.el.querySelector('[data-gm-msg]');
    if (!p) return;
    p.hidden = !text;
    p.textContent = text || '';
  }

  // focusId: o item que recebe o foco ao voltar (ex.: Capa ao sair do submenu)
  function show(view, html, focusId) {
    if (!m) return;
    m.view = view;
    const panel = m.el.querySelector('.fkgm-panel');
    const full = view === 'rename' || view === 'picker'; // teclado e escolha de imagem ocupam a tela
    panel.classList.toggle('wide', view !== 'main' && view !== 'cover' && !full);
    panel.classList.toggle('full', full);
    m.osk = null;
    panel.innerHTML = html;
    wire();
    const first = (focusId && panel.querySelector(`[data-fx-id="${focusId}"]`)) || panel.querySelector('[data-fx-default]') || panel.querySelector('[data-fx]');
    if (first) m.h.engine.focus(first, 'restore');
  }
  const showMain = focusId => show('main', mainHtml(m.h), focusId);

  function refreshLibrary() {
    const b = root.BS_FORK_BRIDGE;
    if (b && b.rescanLibrary) b.rescanLibrary().catch(e => console.warn('[fork:console-game-menu] reler biblioteca:', e && e.message));
  }

  // status: o dropdown ancorado na linha; ao escolher, a linha e o botão do topo do perfil mostram o valor novo
  function openStatus(rowEl) {
    const sm = root.FORK_CONSOLE_STATUS_MENU;
    const anchor = rowEl && rowEl.closest('[data-gm-anchor]');
    if (!sm || !anchor || !m) return;
    const h = m.h;
    sm.open({ anchor, game: h.game, ctx: h.ctx, engine: h.engine, opener: rowEl, onChange: v => {
      const end = m && m.el.querySelector('[data-gm-stv]');
      if (end) end.outerHTML = statusEnd(h);
      if (h.onStatus) h.onStatus(v);
    } });
  }

  async function saveName(raw) {
    const h = m.h;
    const clean = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    try {
      await app().renameGame({ id: h.game.id, title: clean });
      h.game.title = clean || h.game.fileTitle || h.game.title;
      if (h.onRenamed) h.onRenamed(h.game.title);
      refreshLibrary();
      showMain('gm-rename');
      say(t('Nome salvo.'));
    } catch (e) {
      console.warn('[fork:console-game-menu] renomear:', e && e.message);
      say(t('Não foi possível renomear. Tente de novo.'));
    }
  }

  async function searchCovers() {
    const h = m.h;
    say(t('Buscando capas online…'));
    try {
      const r = await app().pcCoverOptions(h.game.id);
      if (!m) return;
      const list = (r && Array.isArray(r.list) ? r.list : []).filter(o => o && o.key && o.key !== 'current' && /^(bsfile|https):/i.test(String(o.thumb || ''))).slice(0, 24);
      if (!list.length) { say(t('Nenhuma capa encontrada online. Escolha um arquivo.')); return; }
      show('covers', coversHtml(h, list));
    } catch (e) {
      console.warn('[fork:console-game-menu] buscar capa:', e && e.message);
      say(t('A busca de capa falhou. Confira a internet e tente de novo.'));
    }
  }

  async function useCover(key) {
    const h = m.h;
    try {
      await app().pcCoverUse(h.game.id, key);
      refreshLibrary();
      showMain('gm-cover');
      say(t('Capa trocada.'));
    } catch (e) {
      console.warn('[fork:console-game-menu] usar capa:', e && e.message);
      say(t('Não foi possível usar esta capa. Escolha outra.'));
    }
  }

  async function ownCover() {
    const h = m.h;
    try {
      const r = await app().pcCoverOwn(h.game.id);
      if (!m || !r || r.canceled) return;
      refreshLibrary();
      say(r.ok ? t('Capa trocada.') : t('A imagem não foi aceita. Use JPG, PNG ou WebP.'));
    } catch (e) {
      console.warn('[fork:console-game-menu] imagem própria:', e && e.message);
      say(t('Não foi possível usar esta imagem.'));
    }
  }

  // Ponto de extensão das capas (CONSOLE-AJUSTES-PLAN, D6): toda troca de capa do Console passa por aqui.
  // kind 'search' = buscar online, 'own' = escolher imagem. O stub usa o que já existe (pccover:options/use e o
  // seletor de arquivo); a fatia da busca de imagens troca o picker por setCoverPicker(fn) sem mexer no menu.
  let coverPicker = null;
  function setCoverPicker(fn) { coverPicker = typeof fn === 'function' ? fn : null; }
  function openCoverPicker(game, kind) {
    // o picker desenha dentro do painel (view 'picker'); B volta às opções; setAction recebe X e Y
    if (coverPicker) {
      const r = coverPicker(game, kind, { done: (text) => { refreshLibrary(); say(text || t('Capa trocada.')); }, say,
        show: (html, pairs) => show('picker', `<div class="fkgm-view">${html}</div>${pairs ? foot(pairs) : ''}`), foot, panel: () => m && m.el.querySelector('.fkgm-panel'), engine: m && m.h.engine,
        setAction: fn => { if (m) m.pickerAction = typeof fn === 'function' ? fn : null; }, back: () => m && showMain() });
      if (r !== false) return r;
    }
    return kind === 'own' ? ownCover() : searchCovers();
  }

  function openRename() {
    const g = m.h.game;
    show('rename', renameHtml(m.h));
    const box = m.el.querySelector('[data-osk]');
    if (box) m.osk = root.FORK_CONSOLE_OSK.mount(box, { value: g.title, suggestion: renameSuggestion(g), placeholder: g.fileTitle || '', onSubmit: v => saveName(v) });
  }

  function onRow(b) {
    const a = b.getAttribute('data-gm-act');
    const acts = actionsFor(m.h.game, has(m.h.game));
    if (a === 'status') openStatus(b);
    else if (a === 'rename') openRename();
    else if (a === 'cover') {
      // com uma escolha só, vai direto; com as duas, abre o submenu
      if (acts.includes('cover-search') && acts.includes('cover-own')) show('cover', coverMenuHtml(m.h));
      else openCoverPicker(m.h.game, acts.includes('cover-search') ? 'search' : 'own');
    }
    else if (a === 'cover-search') openCoverPicker(m.h.game, 'search');
    else if (a === 'cover-own') openCoverPicker(m.h.game, 'own');
    else if (a === 'icon-search') openCoverPicker(m.h.game, 'icon');
    else if (a === 'hero-search') openCoverPicker(m.h.game, 'hero');
    else if (a === 'web-url') root.FORK_WEB_GAMES.editUrl(m.h.game);
    else if (a === 'web-remove') { const h = m.h; root.FORK_WEB_GAMES.remove(h.game).then(r => { if (r && r.ok) { close(); if (h.onGone) h.onGone(); } }); }
    else if (a === 'uninstall') root.FORK_STEAM_UNINSTALL.open(m.h.game);
    else if (a === 'folder') {
      const f = app().fork;
      if (f && f.openGameFolder) {
        f.openGameFolder({ id: m.h.game.id, systemId: (m.h.shelf && m.h.shelf.id) || m.h.platId || '', file: m.h.game.file || '' })
          .then(res => { if (!res || !res.ok) say((res && res.error) || t('Pasta local deste jogo não encontrada.')); })
          .catch(e => { console.warn('[fork:console-game-menu] abrir pasta:', e && e.message); say(t('Não foi possível abrir a pasta.')); });
      }
    }
    else if (a === 'recomp-now' || a === 'recomp-auto') {
      root.FORK_RECOMP.menuRun(m.h.game, a).then(txt => { if (!m) return; showMain('gm-' + a); say(txt); });
    }
    else if (a === 'pick-updater') {
      const f = app().fork;
      if (f && f.localPickUpdater) {
        f.localPickUpdater(m.h.game.id).then(res => {
          if (res && res.ok) {
            m.h.game.hasUpdater = true;
            m.h.game.updaterName = String(res.updaterPath || '').split(/[\\/]/).pop() || '';
            refreshLibrary();
            showMain('gm-pick-updater');
            say(t('Arquivo de atualização vinculado.'));
          } else if (res && !res.canceled) {
            say((res && res.error) || t('Não foi possível vincular o arquivo.'));
          }
        }).catch(e => { console.warn('[fork:console-game-menu] pick-updater:', e && e.message); say(t('Não foi possível vincular o arquivo.')); });
      }
    }
    else if (a === 'clear-updater') {
      const f = app().fork;
      if (f && f.localClearUpdater) {
        f.localClearUpdater(m.h.game.id).then(res => {
          if (res && res.ok) {
            m.h.game.hasUpdater = false;
            m.h.game.updaterName = '';
            refreshLibrary();
            showMain('gm-pick-updater');
            say(t('Arquivo de atualização removido.'));
          }
        }).catch(e => console.warn('[fork:console-game-menu] clear-updater:', e && e.message));
      }
    }
    else if (a === 'toggle-fangame') {
      const f = app().fork;
      if (f && f.localSetPlatform) {
        const isFan = m.h.game.platform === 'fangames' || (m.h.shelf && m.h.shelf.id === 'fangames');
        const nextPlat = isFan ? 'local' : 'fangames';
        f.localSetPlatform(m.h.game.id, nextPlat).then(res => {
          if (res && res.ok) {
            m.h.game.platform = nextPlat;
            refreshLibrary();
            showMain('gm-toggle-fangame');
            say(nextPlat === 'fangames' ? t('Jogo movido para Fan Games.') : t('Jogo movido para Jogos Locais.'));
          }
        }).catch(e => console.warn('[fork:console-game-menu] toggle-fangame:', e && e.message));
      }
    }
  }

  function wire() {
    const p = m.el.querySelector('.fkgm-panel');
    p.querySelectorAll('[data-gm-act]').forEach(b => b.addEventListener('click', () => onRow(b)));
    p.querySelectorAll('[data-gm-cover]').forEach(b => b.addEventListener('click', () => useCover(b.getAttribute('data-gm-cover'))));
  }

  const BACK_FOCUS = { rename: 'gm-rename', cover: 'gm-cover', covers: 'gm-cover' };
  function onAction(act) {
    if (!m) return false;
    if (act === 'back') {
      if (m.view !== 'main') { m.pickerAction = null; showMain(BACK_FOCUS[m.view]); return true; }
      close(); return true;
    }
    if (m.view === 'picker' && m.pickerAction && m.pickerAction(act)) return true;
    if (m.view === 'rename' && m.osk && m.osk.onAction(act)) return true;
    if (act === 'lb' || act === 'rb' || act === 'lt' || act === 'rt' || act === 'x' || act === 'y' || act === 'view' || act === 'menu') return true;
    return false;
  }

  // h: { game, ctx, engine, mountEl, plat, onRenamed, onStatus }
  function open(h) {
    if (!h || !h.game || !h.engine || !h.mountEl) return false;
    if (m) close(true);
    ensureCss();
    const el = root.document.createElement('div');
    el.className = 'fkgm';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'fkgm-name');
    el.setAttribute('data-fx-hints', 'back:' + t('Fechar'));
    el.innerHTML = '<div class="fkgm-backdrop" data-gm-close></div><aside class="fkgm-panel" aria-label="' + t('Opções do jogo') + '"></aside>';
    m = { el, h, opener: h.engine.focused(), view: 'main' };
    el.querySelector('[data-gm-close]').addEventListener('click', () => close());
    h.mountEl.appendChild(el);
    h.engine.pushLayer(el, onAction, 'game-menu');
    showMain();
    if (h.ctx.playSfx) h.ctx.playSfx('open');
    return true;
  }

  function close(silent) {
    if (!m) return;
    const cur = m;
    m = null;
    if (root.FORK_CONSOLE_STATUS_MENU && root.FORK_CONSOLE_STATUS_MENU.isOpen()) root.FORK_CONSOLE_STATUS_MENU.close(true);
    cur.h.engine.popLayer(cur.el);
    cur.el.remove();
    if (cur.opener && cur.opener.isConnected) cur.h.engine.focus(cur.opener, 'restore');
    if (!silent && cur.h.ctx.playSfx) cur.h.ctx.playSfx('back');
  }

  // o botão Opções do cabeçalho do perfil (console-game.js só o posiciona)
  const buttonHtml = (ic = (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS.tag) || '') => `<button type="button" class="fkc-btn" data-gmenu aria-label="${t('Opções do jogo')}" aria-haspopup="dialog" data-fx data-fx-group="game-actions" data-fx-id="game-menu-hdr" data-fx-hints="ok:${t('Opções do jogo')};lbrb:${t('Trocar de aba')};back:${t('Fechar')}">${ic || ''}<span>${t('Opções')}</span></button>`;
  // ligações do perfil do jogo (console-game.js), aqui para o perfil ficar dentro do orçamento de tamanho:
  // openFor abre o painel sobre o perfil aberto (st = { game, ctx, engine, el, shelf }), mantém o título em dia ao
  // renomear e o botão Status do topo em dia ao trocar o status; profileClosed redesenha a grade por baixo quando o
  // perfil fecha depois de uma arte nova (CONSOLE-AJUSTES 4)
  function openFor(st) {
    if (!st || !st.game || !st.game.id) return false;
    const sh = st.shelf;
    return open({ game: st.game, shelf: sh, ctx: st.ctx, engine: st.engine, mountEl: st.el, plat: (sh && (sh.name || sh.title || sh.id)) || '',
      onGone: () => root.FORK_CONSOLE_GAME.close(),
      onRenamed: nt => { const h = st.el.querySelector('#fkg-title'); if (h) h.textContent = nt; },
      onStatus: v => {
        const b = st.el.querySelector('[data-gstatus]');
        const sm = root.FORK_CONSOLE_STATUS_MENU, S = root.FORK_GAME_STATUS;
        if (b && sm && S) { b.innerHTML = sm.buttonInner(v); b.setAttribute('aria-label', t('Status do jogo: {status}', { status: S.label(v) })); }
      } });
  }
  function profileClosed() { if (root.FORK_CONSOLE && root.FORK_CONSOLE.refreshIfDirty) root.FORK_CONSOLE.refreshIfDirty(); }
  const api = { buttonHtml, open, openFor, profileClosed, close, actionsFor, statusOf, openCoverPicker, setCoverPicker, isOpen: () => !!m };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_GAME_MENU = api;
})(typeof window !== 'undefined' ? window : globalThis);

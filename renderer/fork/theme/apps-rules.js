'use strict';
// [FORK] Regras da seção Apps do Console, sem tela nem disco (docs/APPS-CONSOLE-PLAN.md).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js

  // kind: 'web' abre dentro da tela; 'browser' é o início do Navegador; 'music' é a central de música e Discord; 'files'
  // são os Arquivos. corner: o Y deixa o vídeo no canto da tela. tv: a página já entende o controle. win: depende do motor do Edge, que só existe no Windows.
  const BUILT_IN = [
    { id: 'youtube', kind: 'web', tv: true, corner: true, name: 'YouTube', text: t('O YouTube de TV, controlado pelo controle.') },
    { id: 'ytmusic', kind: 'web', name: 'YouTube Music', text: t('Suas músicas e playlists em tela cheia.') },
    { id: 'netflix', kind: 'web', win: true, name: 'Netflix', text: t('Séries e filmes da sua conta Netflix.') },
    { id: 'prime', kind: 'web', win: true, name: 'Prime Video', text: t('Séries e filmes da sua conta Amazon Prime.') },
    { id: 'disney', kind: 'web', win: true, name: 'Disney+', text: t('Séries e filmes da sua conta Disney+.') },
    { id: 'crunchyroll', kind: 'web', win: true, name: 'Crunchyroll', text: t('Animes da sua conta Crunchyroll.') },
    { id: 'stremio', kind: 'web', corner: true, name: 'Stremio', text: t('Filmes e séries com o Stremio deste PC.') },
    { id: 'browser', kind: 'browser', win: true, name: t('Navegador'), text: t('Abra qualquer site e guarde os seus favoritos.') },
    { id: 'music', kind: 'music', name: t('Música'), text: t('Controle o player de música que toca enquanto você joga.') },
    { id: 'discord', kind: 'music', tab: 'discord', name: 'Discord', text: t('Converse com seus amigos sem sair do Orbitals.') },
    { id: 'files', kind: 'files', name: t('Arquivos'), text: t('Veja, abra e organize os arquivos deste PC.') }
  ];

  /** Os apps de vídeo que o Orbitals achou no PC. O Stremio já tem o quadro dele: o programa vira opção do X. */
  function installedApps(shelves) {
    const out = [];
    for (const shelf of Array.isArray(shelves) ? shelves : []) {
      for (const g of (shelf && shelf.games) || []) if (g && g.kind === 'app' && g.appId && !out.some(x => x.appId === g.appId)) out.push({ id: 'app-' + g.appId, appId: g.appId, kind: 'program', name: g.title || g.appId, text: t('Abre o programa instalado neste PC.'), icon: (g.art && g.art.icon) || '', game: g, shelf });
    }
    return out;
  }
  function tiles(shelves, os = 'windows') {
    return [...BUILT_IN.filter(a => !a.win || os === 'windows'), ...installedApps(shelves).filter(a => a.appId !== 'stremio')];
  }

  /** O que fazer com um botão enquanto a página está aberta: { key }, { close }, { menu } ou nada. */
  function webAction(act, app) {
    if (act === 'view') return { close: true };
    if (act === 'y' && app && app.corner) return { corner: true };
    if (act === 'x') return app && app.kind === 'browser' ? { menu: true } : { key: 'playpause' };
    if (act === 'lt' || act === 'rt') return app && app.tv ? {} : { key: act === 'lt' ? 'pgup' : 'pgdn' };
    return ['up', 'down', 'left', 'right', 'ok', 'back'].includes(act) ? { key: act } : {};
  }

  // Zona morta de 18%, fino perto do centro e a tela inteira em ~0,9 s na ponta.
  const lean = m => (m < 0.18 ? 0 : Math.pow((Math.min(1, m) - 0.18) / 0.82, 1.7));
  const std = pad => (pad && pad.mapping === 'standard' && pad.axes) || [];
  /** Esquerdo move o ponteiro (x, y) e direito rola (scroll), em telas por segundo. */
  function mouseSticks(pad) {
    const ax = std(pad), x = Number(ax[0]) || 0, y = Number(ax[1]) || 0, m = Math.hypot(x, y), v = m ? lean(m) * 1.1 / m : 0, r = Number(ax[3]) || 0;
    return { x: x * v, y: y * v * 16 / 9, scroll: Math.sign(r) * lean(Math.abs(r)) * 2 };
  }
  /** Toque curto em L3 + R3: devolve true na soltura. Segurar não conta (é o atalho de fechar). st: { at } entre leituras. */
  function mouseTap(pad, st, now) {
    const b = (pad && pad.buttons) || [], on = i => !!(b[i] && b[i].pressed);
    if (on(10) && on(11)) { if (!st.at) st.at = now; return false; }
    if (!st.at || on(10) || on(11)) return false;
    const held = now - st.at;
    st.at = 0;
    return held < 600;
  }

  const api = { BUILT_IN, installedApps, tiles, webAction, mouseSticks, mouseTap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_APPS_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);

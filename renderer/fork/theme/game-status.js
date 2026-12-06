'use strict';
// [FORK] Status do jogo: os 8 valores do Playnite e da web (playnite-hub src/lib/status.ts), gravados em inglês em
// cfg.games[id].status. Fonte única de valor, rótulo e ícone para o renderer (perfil, dropdown, painel de opções) e
// para o main (config, IPC game:status, hub-sync). Ícones: paths do lucide em SVG inline, o app roda offline.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js (rótulo traduz; value fica)
  const LIST = [
    { value: 'Not Played', label: t('Não joguei'), icon: 'circle-dashed' },
    { value: 'Plan to Play', label: t('Na fila'), icon: 'list-checks' },
    { value: 'Playing', label: t('Jogando'), icon: 'circle-play' },
    { value: 'On Hold', label: t('Em espera'), icon: 'circle-pause' },
    { value: 'Played', label: t('Jogado'), icon: 'flag' },
    { value: 'Beaten', label: t('Zerado'), icon: 'trophy' },
    { value: 'Completed', label: '100%', icon: 'sparkles' },
    { value: 'Abandoned', label: t('Abandonado'), icon: 'ban' }
  ];
  const NONE_LABEL = t('Sem status');
  const VALUES = LIST.map(s => s.value);

  // Valores antigos do app (beta.12) e nomes que o Playnite e outras fontes usam, sempre para o valor em inglês.
  // 'abandoned' era rotulado "Pausado" no app, por isso vira On Hold; 'notstarted' nunca foi gravado (era o vazio).
  const ALIAS = {
    playing: 'Playing', finished: 'Beaten', abandoned: 'On Hold', notstarted: '',
    'not played': 'Not Played', 'plan to play': 'Plan to Play', 'on hold': 'On Hold', played: 'Played',
    beaten: 'Beaten', completed: 'Completed', '100%': 'Completed', mastered: 'Completed',
    backlog: 'Plan to Play', plan: 'Plan to Play', planned: 'Plan to Play',
    dropped: 'Abandoned', shelved: 'On Hold', paused: 'On Hold',
    jogando: 'Playing', zerado: 'Beaten', platinado: 'Completed', 'na fila': 'Plan to Play', pausado: 'On Hold',
    'em espera': 'On Hold', abandonado: 'Abandoned', jogado: 'Played', 'não joguei': 'Not Played'
  };
  function normalize(v) {
    if (typeof v !== 'string') return '';
    const tv = v.trim(); if (!tv) return '';
    if (VALUES.includes(tv)) return tv;
    const k = tv.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ALIAS, k)) return ALIAS[k];
    const hit = VALUES.find(x => x.toLowerCase() === k);
    return hit || '';
  }
  function info(v) { return LIST.find(s => s.value === normalize(v)) || null; }
  function label(v) { const i = info(v); return i ? i.label : NONE_LABEL; }

  // lucide 0.4x, viewBox 24, stroke 2, sem preenchimento
  const PATHS = {
    'circle-dashed': '<path d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
    'list-checks': '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    'circle-play': '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
    'circle-pause': '<circle cx="12" cy="12" r="10"/><line x1="10" x2="10" y1="15" y2="9"/><line x1="14" x2="14" y1="15" y2="9"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    'circle-off': '<path d="m2 2 20 20"/><path d="M8.35 2.69A10 10 0 0 1 21.3 15.65"/><path d="M19.08 19.08A10 10 0 1 1 4.92 4.92"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    'sliders-horizontal': '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'
  };
  function svg(name, cls) {
    const p = PATHS[name]; if (!p) return '';
    return `<svg class="${cls || 'fk-ico'}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${p}</svg>`;
  }
  function iconFor(v, cls) { const i = info(v); return svg(i ? i.icon : 'circle-off', cls); }

  const api = { LIST, VALUES, NONE_LABEL, normalize, info, label, svg, iconFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GAME_STATUS = api;
})(typeof window !== 'undefined' ? window : globalThis);

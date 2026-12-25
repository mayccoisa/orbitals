'use strict';
// [FORK] Bloco "Apps" da tela de Atividade (docs/YOUTUBE-NO-CANTO-PLAN.md, D4): o tempo de cada app, fora das horas de jogo.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const NAMES = { youtube: 'YouTube', ytmusic: 'YouTube Music', netflix: 'Netflix', prime: 'Prime Video', disney: 'Disney+', crunchyroll: 'Crunchyroll', stremio: 'Stremio', nuvio: 'Nuvio' };
  const S = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    ytmusic: S('<circle cx="12" cy="12" r="9"/><path d="m10.5 9 5 3-5 3z"/>'),
    browser: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9z"/>'),
    video: S('<rect x="3" y="5" width="18" height="13" rx="3"/><path d="m10.5 9 4 2.5-4 2.5zM9 21h6"/>')
  };
  const name = id => (id === 'browser' ? t('Navegador') : Object.prototype.hasOwnProperty.call(NAMES, id) ? NAMES[id] : id);

  function html(usage, { fmtDuration, esc }) {
    const apps = (usage && usage.apps) || [];
    if (!apps.length) return '';
    const top = apps[0].totalSec || 1;
    return `<section class="fk-ov-card fk-apps-use">
      <div class="fk-card-head"><h3 class="fk-act-h">${ICONS.video}<span>${t('Apps')}</span></h3><span class="fk-apps-note">${t('Este tempo não entra nas horas de jogo.')}</span></div>
      <ul class="fk-apps-list">${apps.slice(0, 9).map(a => `<li class="fk-apps-row" data-app-use="${esc(a.id)}">
        <span class="fk-apps-ico">${ICONS[a.id] || ICONS.video}</span>
        <span class="fk-apps-name">${esc(name(a.id))}<small>${esc(t('{tempo} em 2 semanas', { tempo: fmtDuration(a.recentSec) }))}</small></span>
        <span class="fk-apps-bar" aria-hidden="true"><i style="width:${Math.max(2, Math.round(a.totalSec / top * 100))}%"></i></span>
        <b class="fk-apps-time">${esc(fmtDuration(a.totalSec))}</b>
      </li>`).join('')}</ul>
    </section>`;
  }
  const api = { html, name };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_APPS_USAGE = api;
})(typeof window !== 'undefined' ? window : globalThis);

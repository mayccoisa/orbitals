'use strict';
// [FORK] Dropdown de idioma com bandeiras SVG para Configurações Desktop.
// Carregado sob demanda junto com desktop-settings-native.js (orcamento-performance).
window.FORK_DESKTOP_SETTINGS_LANG = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const t = (k, p) => (window.FORK_I18N ? window.FORK_I18N.t(k, p) : k);
  const FLAGS = {
    pt: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#009b3a"/><polygon points="12,2.2 21.2,8 12,13.8 2.8,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.2" fill="#002776"/><path d="M9.1 7.6a4.4 4.4 0 0 1 5.8 1.2" fill="none" stroke="#fff" stroke-width="0.9"/></svg>',
    en: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#b22234"/><path d="M0 2.3h24M0 4.8h24M0 7.3h24M0 9.8h24M0 12.3h24M0 14.8h24" stroke="#fff" stroke-width="1.25"/><rect width="10.5" height="8.6" rx="1" fill="#3c3b6e"/><circle cx="2.5" cy="2.3" r="0.6" fill="#fff"/><circle cx="5.2" cy="2.3" r="0.6" fill="#fff"/><circle cx="7.9" cy="2.3" r="0.6" fill="#fff"/><circle cx="3.8" cy="4.3" r="0.6" fill="#fff"/><circle cx="6.5" cy="4.3" r="0.6" fill="#fff"/><circle cx="2.5" cy="6.3" r="0.6" fill="#fff"/><circle cx="5.2" cy="6.3" r="0.6" fill="#fff"/><circle cx="7.9" cy="6.3" r="0.6" fill="#fff"/></svg>',
    es: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#aa151b"/><rect y="4" width="24" height="8" fill="#f1bf00"/></svg>',
    fr: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" rx="2" fill="#002395"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" rx="2" fill="#ed2939"/></svg>',
    de: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="5.4" fill="#111"/><rect y="5.4" width="24" height="5.3" fill="#dd0000"/><rect y="10.7" width="24" height="5.3" fill="#ffce00"/></svg>',
    it: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ce2b37"/></svg>',
    ja: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#fff"/><circle cx="12" cy="8" r="4.2" fill="#bc002d"/></svg>'
  };
  const flagOf = id => FLAGS[String(id || '').slice(0, 2).toLowerCase()] || '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#2a2d33"/><circle cx="12" cy="8" r="4.5" fill="none" stroke="#f3efe8" stroke-width="1.4"/></svg>';

  function html({ langs, lang, open, label, chev }) {
    const cur = langs.find(l => l.id === lang) || langs[0] || { id: 'pt', name: 'Português (Brasil)' };
    return `
      <div class="fkds-lang-dd${open ? ' is-open' : ''}" data-cfg="idioma">
        <button type="button" class="fkds-lang-btn" data-ds-lang-toggle="1" aria-haspopup="listbox" aria-expanded="${open}" aria-label="${esc(label)}">
          ${flagOf(cur.id)}
          <span class="fkds-lang-name">${esc(cur.name)}</span>
          <span class="fkds-lang-chev">${chev || ''}</span>
        </button>
        ${open ? `
          <div class="fkds-lang-menu" role="listbox" aria-label="${esc(label)}">
            ${langs.map(l => `
              <button type="button" role="option" aria-selected="${l.id === lang}" class="fkds-lang-opt${l.id === lang ? ' active' : ''}" lang="${l.id}" data-ds-lang="${l.id}">
                ${flagOf(l.id)}
                <span class="fkds-lang-name">${esc(l.name)}</span>
                ${l.id === lang ? '<svg class="fkds-lang-chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>' : ''}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function injectCloseActionRow(hostEl) {
    const langRow = hostEl && hostEl.querySelector('.fkds-lang-dd');
    if (!langRow || hostEl.querySelector('#fkdsCloseActionRow')) return;
    const card = langRow.closest('.fkds-card, .fkds-group') || (langRow.closest('.fkds-row') && langRow.closest('.fkds-row').parentNode);
    if (!card) return;
    const row = document.createElement('div');
    row.className = 'fkds-row';
    row.id = 'fkdsCloseActionRow';
    row.innerHTML = `
      <div class="fkds-row-main">
        <div class="fkds-row-title">${esc(t('Ao fechar a janela (X)'))}</div>
        <div class="fkds-row-sub">${esc(t('Escolha se o botão X minimiza o Orbitals para a bandeja ou encerra o aplicativo.'))}</div>
      </div>
      <div class="fkds-row-acts">
        <select id="fkdsCloseActionSel" data-cfg="app.closeAction" class="rcd-sv-select" aria-label="${esc(t('Ao fechar a janela (X)'))}">
          <option value="ask">${esc(t('Perguntar na primeira vez'))}</option>
          <option value="tray">${esc(t('Minimizar para a bandeja'))}</option>
          <option value="quit">${esc(t('Sair do Orbitals'))}</option>
        </select>
      </div>
    `;
    card.appendChild(row);
    const sel = row.querySelector('#fkdsCloseActionSel');
    if (window.boxshelf && typeof window.boxshelf.getConfig === 'function') {
      window.boxshelf.getConfig().then(res => {
        const cfg = (res && res.config) || res || {};
        const cur = (cfg.ui && cfg.ui.closeAction) || 'ask';
        if (sel) sel.value = ['ask', 'tray', 'quit'].includes(cur) ? cur : 'ask';
      }).catch(() => {});
    }
    if (sel) {
      sel.addEventListener('change', async () => {
        if (!window.boxshelf || typeof window.boxshelf.getConfig !== 'function' || typeof window.boxshelf.saveConfig !== 'function') return;
        try {
          const res = await window.boxshelf.getConfig();
          const cfg = (res && res.config) || res || {};
          cfg.ui = Object.assign({}, cfg.ui, { closeAction: sel.value });
          await window.boxshelf.saveConfig(cfg);
          const live = window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getConfig && window.BS_FORK_BRIDGE.getConfig(); // senão a próxima preferência salva volta a escolha antiga
          if (live && live.ui) live.ui.closeAction = sel.value;
        } catch (e) { console.warn('[fork:settings] closeAction save failed:', e); }
      });
    }
  }

  function bind(hostEl, isOpen, setOpen, render) {
    injectCloseActionRow(hostEl);
    hostEl.querySelectorAll('[data-ds-lang-toggle]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      setOpen(!isOpen());
      render();
    }));
    hostEl.querySelectorAll('[data-ds-lang]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      setOpen(false);
      if (window.FORK_I18N) window.FORK_I18N.set(b.dataset.dsLang);
    }));
    if (isOpen()) {
      const onClose = e => {
        if (e.type === 'keydown' && e.key !== 'Escape') return;
        if (e.type === 'click' && e.target && e.target.closest && e.target.closest('.fkds-lang-dd')) return;
        if (e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
        document.removeEventListener('click', onClose);
        document.removeEventListener('keydown', onClose, true);
        if (isOpen()) { setOpen(false); render(); }
      };
      document.addEventListener('click', onClose);
      document.addEventListener('keydown', onClose, true);
    }
  }

  const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    general: ico('<line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2"/>'),
    folders: ico('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>'),
    updates: ico('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>'),
    ingame: ico('<circle cx="12" cy="12" r="9"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/>'),
    appearance: ico('<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" stroke="none"/>'),
    accounts: ico('<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
    changelog: ico('<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h4"/>'),
    about: ico('<circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/>'),
    trophy: ico('<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M16 6h3a3 3 0 0 1-3 3M8 6H5a3 3 0 0 0 3 3"/><path d="M12 13v4M8 20h8"/>'),
    pad: ico('<rect x="2" y="7" width="20" height="10" rx="5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".8" fill="currentColor"/><circle cx="18" cy="13" r=".8" fill="currentColor"/>'),
    saves: ico('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v5h6V3M9 14h6"/>'),
    chev: ico('<polyline points="6 9 12 15 18 9"/>'),
    tv: ico('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>')
  };

  return { ICONS, flagOf, html, bind };
})();

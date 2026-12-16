'use strict';
// [FORK] Configurações do Modo Desktop (docs/CONFIG-DESKTOP-PLAN.md).
// 2 colunas centralizadas: sub-navegação vertical (8 seções) + cards agrupados, switches Aurora,
// gerenciamento direto de pastas locais e acordeão real do CHANGELOG.md.

window.FORK_DESKTOP_SETTINGS = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k).replace(/\{(\w+)\}/g, (m, x) => p && p[x] != null ? p[x] : m); // [FORK] idioma: util/i18n.js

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

  const SECTIONS = [
    { id: 'general', label: t('Geral'), icon: ICONS.general },
    { id: 'library', label: t('Biblioteca'), icon: ICONS.folders },
    { id: 'achievements', label: t('Conquistas'), icon: ICONS.trophy },
    { id: 'profiles', label: t('Perfis e conta'), icon: ICONS.accounts },
    { id: 'appearance', label: t('Aparência e som'), icon: ICONS.appearance },
    { id: 'pad', label: t('Controle'), icon: ICONS.pad },
    { id: 'ingame', label: t('Enquanto joga'), icon: ICONS.ingame },
    { id: 'saves', label: t('Saves e capturas'), icon: ICONS.saves },
    { id: 'updates', label: t('Atualizações e downloads'), icon: ICONS.updates },
    { id: 'changelog', label: t('Registro de alterações'), icon: ICONS.changelog, divider: true },
    { id: 'about', label: t('Sobre'), icon: ICONS.about }
  ];

  let hostEl = null;
  let ctx = null;
  let activeSec = 'general';
  let langMenuOpen = false;
  let statusMsg = '';
  let changelogLimit = 10;
  let openVersions = new Set();
  let snap = {
    loaded: false,
    local: null,
    updater: null,
    changelog: null,
    consoleBoot: null,
    captures: null,
    perf: null,
    discord: null,
    hubSync: null,
    steamDl: null
  };

  function fmtDateBrLong(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    const d = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : new Date(s);
    if (Number.isNaN(d.getTime())) return s;
    return d.toLocaleDateString(window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtNote(raw) {
    return esc(String(raw || ''))
      .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#f8fafc;font-weight:600">$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="fk-upd-code">$1</code>');
  }

  function swHtml(id, checked, label, disabled = false) {
    return `<button type="button" class="fkds-switch" role="switch" aria-checked="${checked ? 'true' : 'false'}" aria-label="${esc(label)}" data-ds-sw="${esc(id)}"${disabled ? ' disabled' : ''}></button>`;
  }

  let nativeLoad = null;
  function loadNative() {
    if (window.FORK_DESKTOP_SETTINGS_NATIVE) return Promise.resolve();
    if (!nativeLoad) {
      nativeLoad = new Promise((resolve, reject) => {
        const js = document.createElement('script');
        js.src = 'fork/desktop/desktop-settings-native.js';
        js.onload = resolve;
        js.onerror = () => { nativeLoad = null; reject(new Error('desktop-settings-native.js')); };
        document.head.appendChild(js);
      });
    }
    return nativeLoad;
  }
  const nat = () => window.FORK_DESKTOP_SETTINGS_NATIVE || null;

  async function loadAll() {
    const f = api();
    if (!f) return;
    await loadNative().then(() => nat() && nat().load()).catch(e => console.warn('[fork:desktop-settings]', e.message));
    const safe = p => Promise.resolve(p).catch(() => null);
    const [local, updater, changelog, consoleBoot, captures, discord, hubSync, steamDl, shortcuts] = await Promise.all([
      f.localState ? safe(f.localState()) : null,
      f.updaterState ? safe(f.updaterState()) : null,
      f.updaterChangelog ? safe(f.updaterChangelog()) : null,
      f.consoleBootState ? safe(f.consoleBootState()) : null,
      f.capturesGetConfig ? safe(f.capturesGetConfig()) : null,
      f.discordState ? safe(f.discordState()) : null,
      f.hubSyncStatus ? safe(f.hubSyncStatus()) : null,
      f.steamDownloadsState ? safe(f.steamDownloadsState({ force: true })) : null,
      f.shortcutsState ? safe(f.shortcutsState()) : null
    ]);
    snap = { loaded: true, local, updater, changelog, consoleBoot, captures, discord, hubSync, steamDl, shortcuts };
    if (changelog && Array.isArray(changelog.entries) && changelog.entries.length && !openVersions.size) {
      openVersions.add(changelog.entries[0].version);
    }
    render();
  }

  const LANG_FLAGS = {
    pt: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#009b3a"/><polygon points="12,2.2 21.2,8 12,13.8 2.8,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.2" fill="#002776"/><path d="M9.1 7.6a4.4 4.4 0 0 1 5.8 1.2" fill="none" stroke="#fff" stroke-width="0.9"/></svg>',
    en: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#b22234"/><path d="M0 2.3h24M0 4.8h24M0 7.3h24M0 9.8h24M0 12.3h24M0 14.8h24" stroke="#fff" stroke-width="1.25"/><rect width="10.5" height="8.6" rx="1" fill="#3c3b6e"/><circle cx="2.5" cy="2.3" r="0.6" fill="#fff"/><circle cx="5.2" cy="2.3" r="0.6" fill="#fff"/><circle cx="7.9" cy="2.3" r="0.6" fill="#fff"/><circle cx="3.8" cy="4.3" r="0.6" fill="#fff"/><circle cx="6.5" cy="4.3" r="0.6" fill="#fff"/><circle cx="2.5" cy="6.3" r="0.6" fill="#fff"/><circle cx="5.2" cy="6.3" r="0.6" fill="#fff"/><circle cx="7.9" cy="6.3" r="0.6" fill="#fff"/></svg>',
    es: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#aa151b"/><rect y="4" width="24" height="8" fill="#f1bf00"/></svg>',
    fr: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" rx="2" fill="#002395"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" rx="2" fill="#ed2939"/></svg>',
    de: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="5.4" fill="#111"/><rect y="5.4" width="24" height="5.3" fill="#dd0000"/><rect y="10.7" width="24" height="5.3" fill="#ffce00"/></svg>',
    it: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ce2b37"/></svg>',
    ja: '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#fff"/><circle cx="12" cy="8" r="4.2" fill="#bc002d"/></svg>'
  };
  const flagOf = id => LANG_FLAGS[String(id || '').slice(0, 2).toLowerCase()] || '<svg class="fkds-flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" rx="2" fill="#2a2d33"/><circle cx="12" cy="8" r="4.5" fill="none" stroke="#f3efe8" stroke-width="1.4"/></svg>';

  function renderGeneral() {
    const cb = snap.consoleBoot || {};
    const cfg = (bridge() && bridge().getConfig && bridge().getConfig()) || {};
    const ui = cfg.ui || {};
    const startMode = ui.startModeFromDesktop === 'console' ? 'console' : 'desktop'; // [FORK] abertura pela área de trabalho
    const langs = window.FORK_I18N ? window.FORK_I18N.langs() : [{ id: 'pt', name: 'Português (Brasil)' }];
    const lang = window.FORK_I18N ? window.FORK_I18N.current() : 'pt';
    const curLang = langs.find(l => l.id === lang) || langs[0] || { id: 'pt', name: 'Português (Brasil)' };
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head"><div><h2>${t('Idioma')}</h2><p class="fkds-sec-desc">${t('Vale para este aparelho, no Modo Desktop e no Modo Console.')}</p></div></div>
        <div class="fkds-card fkds-card-ov">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Idioma do Orbitals')}</div>
              <div class="fkds-row-sub">${t('O Orbitals recarrega no idioma escolhido')}</div>
            </div>
            <div class="fkds-row-acts">
              <div class="fkds-lang-dd${langMenuOpen ? ' is-open' : ''}" data-cfg="idioma">
                <button type="button" class="fkds-lang-btn" data-ds-lang-toggle="1" aria-haspopup="listbox" aria-expanded="${langMenuOpen}" aria-label="${t('Idioma do Orbitals')}">
                  ${flagOf(curLang.id)}
                  <span class="fkds-lang-name">${esc(curLang.name)}</span>
                  <span class="fkds-lang-chev">${ICONS.chev}</span>
                </button>
                ${langMenuOpen ? `
                  <div class="fkds-lang-menu" role="listbox" aria-label="${t('Idioma do Orbitals')}">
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
            </div>
          </div>
        </div>
      </div>
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Inicialização e modo')}</h2>
            <p class="fkds-sec-desc">${t('Escolha como o Orbitals Game inicia no seu PC e como alternar para a experiência de TV com controle.')}</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Abrir o Orbitals em')}</div>
              <div class="fkds-row-sub">${t('Define se o aplicativo abre em <b>Modo Console</b> (tela cheia para controle) ou <b>Modo Desktop</b> (janela para mouse e teclado).')}</div>
            </div>
            <div class="fkds-row-acts">
              <div class="fkds-seg" role="group" aria-label="${t('Abrir o Orbitals em')}">
                <button type="button" class="fkds-seg-btn${startMode === 'console' ? ' active' : ''}" aria-pressed="${startMode === 'console'}" data-ds-startmode="console">Console</button>
                <button type="button" class="fkds-seg-btn${startMode === 'desktop' ? ' active' : ''}" aria-pressed="${startMode === 'desktop'}" data-ds-startmode="desktop">Desktop</button>
              </div>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Modo Console (tela cheia para TV e controle)')}</div>
              <div class="fkds-row-sub">${t('Alterna a interface para navegação em tela cheia 100% pelo controle.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="enterConsole">${ICONS.tv}${t('Abrir Modo Console')}</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Iniciar o Windows como console')}</div>
              <div class="fkds-row-sub">${t('Abre o Orbitals Game automaticamente em tela cheia assim que o PC liga.')}</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('consoleBoot', !!(cb && cb.config && cb.config.shellBootEnabled), t('Iniciar o Windows como console'))}
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Refazer a configuração inicial')}</div>
              <div class="fkds-row-sub">${t('Abre o assistente de novo, sem apagar nada.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="redoOnboarding">${t('Refazer')}</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Conheça o Orbitals')}</div>
              <div class="fkds-row-sub">${t('Resumo visual do que cada parte do aplicativo faz.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openTour">${t('Ver resumo')}</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Complete sua configuração')}</div>
              <div class="fkds-row-sub">${t('Veja o checklist do que ainda pode ser conectado ou configurado.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openChecklist">${t('Ver checklist')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderAdvancedLink() {
    return `<div class="fkds-adv"><button type="button" class="fkds-adv-link" data-ds-act="openUpstream">${t('Ajustes avançados')}</button><span>${t('Núcleos e argumentos dos emuladores, BIOS, serviços de capas e ajustes técnicos, no painel completo.')}</span></div>`;
  }

  // [FORK] Criar atalhos (docs/APP-INSTALADO-PLAN.md): mesma linha do Console (cfg app.shortcuts)
  function shortcutsRowHtml(sc) {
    const on = !!(sc && sc.available);
    const both = on && !!(sc.has && sc.has.desktop && sc.has.startMenu);
    const sub = !on ? t('Disponível no app instalado') : both ? t('Já estão na Área de Trabalho e no Menu Iniciar') : t('Cria na Área de Trabalho e no Menu Iniciar, com o nome e o ícone do Orbitals');
    return `<div class="fkds-row"><div class="fkds-row-main"><div class="fkds-row-title">${t('Atalhos do Orbitals')}</div><div class="fkds-row-sub">${sub}</div></div>
      <div class="fkds-row-acts"><button type="button" class="fkds-btn" data-ds-act="createShortcuts" data-cfg="app.shortcuts"${on ? '' : ' disabled'}>${t('Criar atalhos')}</button></div></div>`;
  }

  function renderUpdates() {
    const u = snap.updater || (window.FORK_UPDATER && window.FORK_UPDATER.getState()) || {};
    const uCfg = u.config || {};
    const curVer = u.currentVersion || '1.0.0';
    const hasUpd = !!u.hasUpdate;

    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Atualizações do Orbitals Game')}</h2>
            <p class="fkds-sec-desc">${t('Receba correções e novos recursos com backup automático das suas configurações.')}</p>
          </div>
          <button type="button" class="fkds-btn ${hasUpd ? 'primary' : ''}" data-ds-act="checkUpdates">${hasUpd ? t('Atualizar para v{v}', { v: esc(u.latestVersion) }) : t('Procurar atualizações')}</button>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Versão atual')} <span class="fkds-pill installed">v${esc(curVer)}</span></div>
              <div class="fkds-row-sub">${hasUpd ? t('Nova versão v{v} disponível para instalação.', { v: esc(u.latestVersion) }) : t('Você está usando a versão mais recente verificada.')}</div>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Verificar atualizações ao abrir o Orbitals')}</div>
              <div class="fkds-row-sub">${t('Consulta novas releases em segundo plano logo após carregar sua biblioteca.')}</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('checkOnStartup', uCfg.checkOnStartup !== false, t('Verificar atualizações ao abrir'))}
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Participar das versões Nightling')}</div>
              <div class="fkds-row-sub">${t('Receba as melhorias antes de todo mundo. Essas versões são mais novas e podem ter mais falhas. Desligar só vale a partir da próxima versão estável.')}${/-nightling/i.test(curVer) ? ' ' + t('Você está em uma versão Nightling.') : ''}</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('nightling', uCfg.nightling === true, t('Participar das versões Nightling'))}
            </div>
          </div>
          ${shortcutsRowHtml(snap.shortcuts)}
        </div>
      </div>

      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Downloads da Steam')}</h2>
            <p class="fkds-sec-desc">${t('Acompanhe atualizações pendentes, fila de downloads e sincronize novos jogos da sua conta Steam.')}</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Gerenciador de Downloads Steam')}</div>
              <div class="fkds-row-sub">${t('Veja a fila em tempo real, atualize manifests e sincronize sua biblioteca Steam.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="refreshSteam" data-cfg="steam.downloads.refresh">${t('Atualizar jogos')}</button>
              <button type="button" class="fkds-btn" data-ds-act="openSteamDownloads" data-cfg="steam.downloads.open">${t('Abrir Downloads')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderInGame() {
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Enquanto joga')}</h2>
            <p class="fkds-sec-desc">${t('O Guia que abre por cima do jogo. Capturas ficam em Saves e capturas.')}</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">${t('Guia Rápido (Home / G)')}</div>
              <div class="fkds-row-sub">${t('Overlay por cima do jogo com pausar, música, capturas, volume e sair com segurança.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openGuide">${t('Testar Guia')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderChangelog() {
    const cl = snap.changelog || {};
    const entries = Array.isArray(cl.entries) ? cl.entries : [];
    const curVer = cl.currentVersion || (snap.updater && snap.updater.currentVersion) || '';
    const latestVer = cl.latestVersion || (entries[0] && entries[0].version) || '';
    const shown = entries.slice(0, changelogLimit);

    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Registro de alterações')}</h2>
            <p class="fkds-sec-desc">${t('Cada versão do Orbitals Game e o que mudou nela.')}</p>
          </div>
          <button type="button" class="fkds-btn" data-ds-act="checkUpdates">${t('Procurar atualizações')}</button>
        </div>
        <div class="fkds-card">
          ${shown.length ? shown.map(e => {
            const isOpen = openVersions.has(e.version);
            const isLatest = latestVer && e.version === latestVer;
            const isInstalled = curVer && e.version === curVer;
            return `
              <div class="fkds-cl-item${isOpen ? ' open' : ''}">
                <button type="button" class="fkds-cl-head" data-ds-cl="${esc(e.version)}" aria-expanded="${isOpen ? 'true' : 'false'}">
                  <span class="fkds-cl-left">
                    ${(isLatest || isInstalled) ? `
                      <span class="fkds-cl-badges">
                        ${isLatest ? `<span class="fkds-pill latest">${t('Última versão')}</span>` : ''}
                        ${isInstalled ? `<span class="fkds-pill installed">${t('Instalado')}</span>` : ''}
                      </span>
                    ` : ''}
                    <span class="fkds-cl-ver">Orbitals Game v${esc(e.version)}</span>
                  </span>
                  <span class="fkds-cl-right">
                    <span>${esc(fmtDateBrLong(e.date))}</span>
                    <span class="fkds-cl-chev">${ICONS.chev}</span>
                  </span>
                </button>
                ${isOpen ? `
                  <div class="fkds-cl-body${window.FORK_RELEASE_NOTES ? ' fk-rn-host' : ''}">
                    ${window.FORK_RELEASE_NOTES ? window.FORK_RELEASE_NOTES.buildSectionsHtml(e.sections, { esc, version: e.version }) : (e.sections || []).map(sec => `
                      <div>
                        ${sec.heading ? `<h4>${esc(sec.heading)}</h4>` : ''}
                        <ul>${(sec.items || []).map(it => `<li>${fmtNote(it)}</li>`).join('')}</ul>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('') : `
            <div class="fkds-row">
              <div class="fkds-row-main">
                <div class="fkds-row-title">${t('Carregando histórico de versões…')}</div>
              </div>
            </div>
          `}
        </div>
        ${entries.length > changelogLimit ? `
          <div class="fkds-cl-more-wrap">
            <button type="button" class="fkds-btn" data-ds-act="moreChangelog">${t('Mostrar mais')}</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderAbout() {
    const curVer = (snap.updater && snap.updater.currentVersion) || (snap.changelog && snap.changelog.currentVersion) || '1.0.0';
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>${t('Sobre o Orbitals Game')}</h2>
            <p class="fkds-sec-desc">${t('Central unificada para jogos de PC, emuladores, conquistas, capturas e saves.')}</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Orbitals Game <span class="fkds-pill installed">v${esc(curVer)}</span></div>
              <div class="fkds-row-sub">${t('Interface Desktop e Modo Console com foco nativo para controle.')}</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="checkUpdates">${t('Verificar atualização')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPane() {
    if (nat() && nat().has(activeSec)) return nat().render(activeSec, Object.assign({}, snap, { lojas: ctx }));
    if (!['general', 'updates', 'ingame', 'changelog', 'about'].includes(activeSec)) return `<div class="fkds-sec"><p class="fkds-sec-desc">${t('Carregando…')}</p></div>`;
    switch (activeSec) {
      case 'general': return renderGeneral() + renderAdvancedLink();
      case 'updates': return renderUpdates();
      case 'ingame': return renderInGame();
      case 'changelog': return renderChangelog();
      case 'about': return renderAbout();
      default: return renderGeneral();
    }
  }

  function render() {
    if (!hostEl) return;
    hostEl.innerHTML = `
      <div class="fkds-wrap">
        <h1 class="fkds-page-title">${t('Configurações')}</h1>
        <div class="fkds-grid">
          <nav class="fkds-nav" aria-label="${t('Categorias de configurações')}">
            ${SECTIONS.map(s => (s.divider ? '<div class="fkds-nav-sep" role="separator"></div>' : '') + `
              <button type="button" class="fkds-nav-btn${activeSec === s.id ? ' active' : ''}" data-ds-sec="${s.id}">
                ${s.icon}
                <span>${esc(s.label)}</span>
              </button>
            `).join('')}
          </nav>
          <div class="fkds-pane">
            ${statusMsg ? `<div class="fkds-banner">${esc(statusMsg)}</div>` : ''}
            ${renderPane()}
          </div>
        </div>
      </div>
    `;
    bindEvents();
    if (nat() && nat().has(activeSec)) {
      const env = Object.assign({}, snap, {
        set: (k, v) => { snap[k] = v; },
        lojas: ctx,
        openTool: id => { if (ctx && ctx.openTool) ctx.openTool(id); },
        openAdvanced: page => openUpstreamPage(page),
        openAchNotify
      });
      nat().bind(hostEl, env, msg => { if (msg) statusMsg = msg; render(); });
    }
  }

  function openUpstreamPage(page) {
    if (window.FORK_HUB && window.FORK_HUB.openSettings) window.FORK_HUB.openSettings({ ...(page ? { page } : {}), forceUpstream: true });
    else if (ctx && ctx.openSettings) ctx.openSettings();
  }

  // Notificações de conquista: a mesma tela nativa do Console (console-ach-notify), carregada só quando abre.
  let achNotifyLoad = null;
  function openAchNotify() {
    const show = () => { if (window.FORK_CONSOLE_ACH_NOTIFY) window.FORK_CONSOLE_ACH_NOTIFY.open(); };
    if (window.FORK_CONSOLE_ACH_NOTIFY) { show(); return; }
    if (!achNotifyLoad) {
      achNotifyLoad = new Promise((resolve, reject) => {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'fork/theme/console-ach-notify.css';
        document.head.appendChild(css);
        const js = document.createElement('script');
        js.src = 'fork/theme/console-ach-notify.js';
        js.onload = resolve;
        js.onerror = () => { achNotifyLoad = null; reject(new Error('console-ach-notify.js')); };
        document.head.appendChild(js);
      });
    }
    achNotifyLoad.then(show).catch(e => console.warn('[fork:desktop-settings]', e.message));
  }

  function bindEvents() {
    if (!hostEl) return;
    const f = api();

    hostEl.querySelectorAll('[data-ds-sec]').forEach(b => {
      b.addEventListener('click', () => {
        activeSec = b.dataset.dsSec;
        statusMsg = '';
        render();
      });
    });

    hostEl.querySelectorAll('[data-ds-cl]').forEach(b => {
      b.addEventListener('click', () => {
        const v = b.dataset.dsCl;
        if (openVersions.has(v)) openVersions.delete(v);
        else openVersions.add(v);
        render();
      });
    });

    hostEl.querySelectorAll('[data-ds-rm-folder]').forEach(b => {
      b.addEventListener('click', async () => {
        if (!f || !f.localRemoveFolder) return;
        const r = await f.localRemoveFolder(b.dataset.dsRmFolder);
        if (r && r.state) snap.local = r.state;
        statusMsg = t('Pasta removida do monitoramento.');
        render();
      });
    });

    hostEl.querySelectorAll('[data-ds-sw]').forEach(sw => {
      sw.addEventListener('click', async () => {
        if (!f) return;
        const id = sw.dataset.dsSw;
        const next = sw.getAttribute('aria-checked') !== 'true';
        sw.disabled = true;
        try {
          if (id === 'consoleBoot' && f.consoleBootSaveConfig) {
            const r = await f.consoleBootSaveConfig({ shellBootEnabled: next });
            if (r) snap.consoleBoot = r;
            statusMsg = next ? t('Iniciar como console ativado.') : t('Iniciar como console desativado.');
          } else if (id === 'tagDrive' && f.localSetConfig) {
            const r = await f.localSetConfig({ tagDriveAsFeature: next });
            if (r && r.state) snap.local = r.state;
            statusMsg = t('Preferência de marcação de HD salva.');
          } else if (id === 'checkOnStartup' && f.updaterSaveConfig) {
            const r = await f.updaterSaveConfig({ checkOnStartup: next });
            if (snap.updater && r && r.config) snap.updater.config = r.config;
            statusMsg = t('Preferência de verificação automática salva.');
          } else if (id === 'nightling' && f.updaterSaveConfig) {
            const r = await f.updaterSaveConfig({ nightling: next });
            if (snap.updater && r && r.config) snap.updater.config = r.config;
            statusMsg = t('Preferência das versões Nightling salva.');
          } else if (id === 'organizeOnStartup' && f.capturesSaveConfig) {
            const r = await f.capturesSaveConfig({ organizeOnStartup: next });
            if (r) snap.captures = r;
            statusMsg = t('Preferência de capturas salva.');
          } else if (id === 'discordEnabled' && f.discordSetConfig) {
            const r = await f.discordSetConfig({ enabled: next });
            if (r) snap.discord = r;
            statusMsg = t('Configuração do Discord salva.');
          }
        } catch (e) {
          statusMsg = (e && e.message) || t('Não foi possível salvar a alteração.');
        } finally {
          render();
        }
      });
    });

    hostEl.querySelectorAll('[data-ds-lang-toggle]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      langMenuOpen = !langMenuOpen;
      render();
    }));
    hostEl.querySelectorAll('[data-ds-lang]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      langMenuOpen = false;
      if (window.FORK_I18N) window.FORK_I18N.set(b.dataset.dsLang);
    }));
    if (langMenuOpen) {
      const onClose = e => {
        if (e.type === 'keydown' && e.key !== 'Escape') return;
        if (e.type === 'click' && e.target && e.target.closest && e.target.closest('.fkds-lang-dd')) return;
        if (e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
        document.removeEventListener('click', onClose);
        document.removeEventListener('keydown', onClose, true);
        if (langMenuOpen) { langMenuOpen = false; render(); }
      };
      document.addEventListener('click', onClose);
      document.addEventListener('keydown', onClose, true);
    }

    hostEl.querySelectorAll('[data-ds-startmode]').forEach(b => {
      b.addEventListener('click', () => {
        const next = b.dataset.dsStartmode === 'desktop' ? 'desktop' : 'console';
        if (bridge() && bridge().saveStartMode) bridge().saveStartMode(next);
        statusMsg = next === 'desktop'
          ? t('Na próxima abertura, o Orbitals vai iniciar em Modo Desktop.')
          : t('Na próxima abertura, o Orbitals vai iniciar em Modo Console.');
        render();
      });
    });

    hostEl.querySelectorAll('[data-ds-act]').forEach(b => {
      b.addEventListener('click', async () => {
        const act = b.dataset.dsAct;
        if (act === 'enterConsole') {
          if (window.FORK_HUB && window.FORK_HUB.setTheme) window.FORK_HUB.setTheme('console');
        } else if (act === 'openUpstream') {
          if (ctx && ctx.openSettings) ctx.openSettings();
        } else if (act === 'redoOnboarding') {
          const f = window.boxshelf && window.boxshelf.fork;
          if (f && f.onboardingRestart) await f.onboardingRestart();
          if (window.FORK_HUB && window.FORK_HUB.startOnboarding) window.FORK_HUB.startOnboarding();
        } else if (act === 'openTour') {
          if (window.FORK_ONBOARDING_TOUR) { window.FORK_ONBOARDING_TOUR.openModal(); }
          else {
            const s = document.createElement('script');
            s.src = 'fork/onboarding/onboarding-tour.js';
            s.onload = () => { if (window.FORK_ONBOARDING_TOUR) window.FORK_ONBOARDING_TOUR.openModal(); };
            document.head.appendChild(s);
          }
        } else if (act === 'openChecklist') {
          if (window.FORK_HUB && window.FORK_HUB.openOnboardingChecklist) {
            window.FORK_HUB.openOnboardingChecklist({ openSettings: sec => { if (sec) { activeSec = sec; render(); } } });
          }
        } else if (act === 'openShelf3d') {
          if (window.FORK_HUB && window.FORK_HUB.setLayout) window.FORK_HUB.setLayout('shelf3d');
        } else if (act === 'openGuide') {
          if (ctx && ctx.openGuide) ctx.openGuide();
        } else if (act === 'openLocalModal') {
          if (ctx && ctx.openTool) ctx.openTool('local');
        } else if (act === 'addLocalFolder' && f && f.localAddFolder) {
          const r = await f.localAddFolder();
          if (r && r.ok && r.state) {
            snap.local = r.state;
            statusMsg = t('Pasta adicionada ao monitoramento.');
          } else if (r && r.error) {
            statusMsg = r.error;
          }
          render();
        } else if (act === 'addManualExe' && f && f.localPickAndAddExe) {
          const r = await f.localPickAndAddExe();
          if (r && r.ok) {
            if (r.state) snap.local = r.state;
            statusMsg = r.alreadyExists ? t('"{titulo}" já estava na biblioteca.', { titulo: r.game.title }) : t('"{titulo}" adicionado a Jogos Locais!', { titulo: r.game.title });
            if (bridge() && bridge().rescanLibrary) bridge().rescanLibrary().catch(() => {});
          } else if (r && r.error) {
            statusMsg = r.error;
          }
          render();
        } else if (act === 'scanLocalFolder') {
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('scan');
          else { statusMsg = t('Gerenciador de jogos locais indisponível no momento.'); render(); }
        } else if (act === 'checkUpdates') {
          if (window.FORK_UPDATER) {
            const cur = window.FORK_UPDATER.getState();
            window.FORK_UPDATER.openModal({ checkNow: !(cur && cur.hasUpdate) });
          } else if (f && f.updaterCheck) {
            b.disabled = true;
            b.textContent = t('Procurando…');
            try {
              const r = await f.updaterCheck({ force: true });
              statusMsg = (r && r.hasUpdate) ? t('Versão nova disponível: v{v}.', { v: r.latestVersion }) : ((r && r.error) ? t('Não deu para procurar: {erro}', { erro: r.error }) : t('Você já está na última versão.'));
            } finally { render(); }
          } else {
            statusMsg = t('Verificação de atualizações indisponível aqui.');
            render();
          }
        } else if (act === 'createShortcuts') {
          if (!f || !f.shortcutsCreate || !(snap.shortcuts && snap.shortcuts.available)) {
            statusMsg = t('Disponível apenas na versão instalada em pasta.');
            render();
            return;
          }
          b.disabled = true;
          b.textContent = t('Criando os atalhos…');
          try {
            const r = await f.shortcutsCreate();
            statusMsg = (r && r.msg) || t('Atalhos criados na Área de Trabalho e no Menu Iniciar.');
            if (f.shortcutsState) snap.shortcuts = await f.shortcutsState();
          } catch (e) {
            console.warn('[fork:desktop-settings] shortcuts:', e && e.message);
            statusMsg = t('Não deu para criar os atalhos. Veja o log do app.');
          } finally {
            render();
          }
        } else if (act === 'refreshSteam') {
          b.disabled = true;
          b.textContent = t('Atualizando…');
          try {
            if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads) {
              await window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads();
            } else {
              if (f && f.steamDownloadsState) await f.steamDownloadsState({ force: true }).catch(() => null);
              if (f && f.steamDownloadsRefreshOwned) await f.steamDownloadsRefreshOwned({ force: true }).catch(() => null);
              if (bridge() && bridge().rescanLibrary) await bridge().rescanLibrary().catch(() => null);
            }
            statusMsg = t('Biblioteca Steam atualizada.');
          } catch (e) {
            statusMsg = (e && e.message) || t('Não deu para atualizar os jogos da Steam.');
          } finally {
            render();
          }
        } else if (act === 'openSteamDownloads') {
          if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.openPage) window.FORK_STEAM_DOWNLOADS.openPage();
          else { statusMsg = t('Downloads da Steam indisponível no momento.'); render(); }
        } else if (act === 'openMusic') {
          if (window.FORK_MUSIC_HUB && window.FORK_MUSIC_HUB.openPage) window.FORK_MUSIC_HUB.openPage();
          else { statusMsg = t('Atalho de música indisponível no momento.'); render(); }
        } else if (act === 'openCloud') {
          if (ctx && ctx.openTool) ctx.openTool('cloud');
        } else if (act === 'moreChangelog') {
          changelogLimit += 12;
          render();
        }
      });
    });
  }

  function mount(host, context, opts = {}) {
    hostEl = host;
    ctx = context;
    const ALIAS = { folders: 'library', accounts: 'profiles' };
    if (opts && ALIAS[opts.section]) opts = Object.assign({}, opts, { section: ALIAS[opts.section] });
    if (opts && opts.section && SECTIONS.some(s => s.id === opts.section)) activeSec = opts.section;
    statusMsg = '';
    render();
    loadAll();
  }

  function unmount() {
    hostEl = null;
  }

  return { mount, unmount };
})();

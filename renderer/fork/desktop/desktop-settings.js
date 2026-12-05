'use strict';
// [FORK] Configurações do Modo Desktop (docs/CONFIG-DESKTOP-PLAN.md).
// 2 colunas centralizadas: sub-navegação vertical (8 seções) + cards agrupados, switches Aurora,
// gerenciamento direto de pastas locais e acordeão real do CHANGELOG.md.

window.FORK_DESKTOP_SETTINGS = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bridge = () => window.BS_FORK_BRIDGE || null;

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
    chev: ico('<polyline points="6 9 12 15 18 9"/>'),
    tv: ico('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>')
  };

  const SECTIONS = [
    { id: 'general', label: 'Geral', icon: ICONS.general },
    { id: 'folders', label: 'Jogos e pastas', icon: ICONS.folders },
    { id: 'updates', label: 'Atualizações e downloads', icon: ICONS.updates },
    { id: 'ingame', label: 'Enquanto joga', icon: ICONS.ingame },
    { id: 'appearance', label: 'Aparência', icon: ICONS.appearance },
    { id: 'accounts', label: 'Contas e integrações', icon: ICONS.accounts },
    { id: 'changelog', label: 'Registro de alterações', icon: ICONS.changelog },
    { id: 'about', label: 'Sobre', icon: ICONS.about }
  ];

  let hostEl = null;
  let ctx = null;
  let activeSec = 'general';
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
    return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtNote(raw) {
    return esc(String(raw || ''))
      .replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#f8fafc;font-weight:600">$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="fk-upd-code">$1</code>');
  }

  function swHtml(id, checked, label, disabled = false) {
    return `<button type="button" class="fkds-switch" role="switch" aria-checked="${checked ? 'true' : 'false'}" aria-label="${esc(label)}" data-ds-sw="${esc(id)}"${disabled ? ' disabled' : ''}></button>`;
  }

  async function loadAll() {
    const f = api();
    if (!f) return;
    const safe = p => Promise.resolve(p).catch(() => null);
    const [local, updater, changelog, consoleBoot, captures, discord, hubSync, steamDl] = await Promise.all([
      f.localState ? safe(f.localState()) : null,
      f.updaterState ? safe(f.updaterState()) : null,
      f.updaterChangelog ? safe(f.updaterChangelog()) : null,
      f.consoleBootState ? safe(f.consoleBootState()) : null,
      f.capturesConfigGet ? safe(f.capturesConfigGet()) : null,
      f.discordState ? safe(f.discordState()) : null,
      f.hubSyncStatus ? safe(f.hubSyncStatus()) : null,
      f.steamDownloadsState ? safe(f.steamDownloadsState({ force: false })) : null
    ]);
    snap = { loaded: true, local, updater, changelog, consoleBoot, captures, discord, hubSync, steamDl };
    if (changelog && Array.isArray(changelog.entries) && changelog.entries.length && !openVersions.size) {
      openVersions.add(changelog.entries[0].version);
    }
    render();
  }

  function renderGeneral() {
    const cb = snap.consoleBoot || {};
    const cfg = (bridge() && bridge().getConfig && bridge().getConfig()) || {};
    const ui = cfg.ui || {};
    const startMode = ui.startMode === 'desktop' ? 'desktop' : 'console';
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Inicialização e modo</h2>
            <p class="fkds-sec-desc">Escolha como o Orbitals Game inicia no seu PC e como alternar para a experiência de TV com controle.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Abrir o Orbitals em</div>
              <div class="fkds-row-sub">Define se o aplicativo abre em <b>Modo Console</b> (tela cheia para controle) ou <b>Modo Desktop</b> (janela para mouse e teclado).</div>
            </div>
            <div class="fkds-row-acts">
              <div class="fkds-seg" role="group" aria-label="Abrir o Orbitals em">
                <button type="button" class="fkds-seg-btn${startMode === 'console' ? ' active' : ''}" aria-pressed="${startMode === 'console'}" data-ds-startmode="console">Console</button>
                <button type="button" class="fkds-seg-btn${startMode === 'desktop' ? ' active' : ''}" aria-pressed="${startMode === 'desktop'}" data-ds-startmode="desktop">Desktop</button>
              </div>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Modo Console (tela cheia para TV e controle)</div>
              <div class="fkds-row-sub">Alterna a interface para navegação em tela cheia 100% pelo controle.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="enterConsole">${ICONS.tv}Abrir Modo Console</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Iniciar o Windows como console</div>
              <div class="fkds-row-sub">Abre o Orbitals Game automaticamente em tela cheia assim que o PC liga.</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('consoleBoot', !!(cb && cb.enabled), 'Iniciar o Windows como console')}
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Efeitos sonoros da interface</div>
              <div class="fkds-row-sub">Sons sutis ao navegar, abrir telas e confirmar ações.</div>
            </div>
            <div class="fkds-row-acts">
              <span class="fkds-pill muted">${ui.sound === false ? 'Desligado' : 'Ligado'}</span>
              <button type="button" class="fkds-btn" data-ds-act="openUpstream">Ajustar no sistema</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderFolders() {
    const loc = snap.local || {};
    const pastas = Array.isArray(loc.pastas) ? loc.pastas : [];
    const gamesCount = Number(loc.gamesCount) || 0;
    const tagDrive = !!loc.tagDriveAsFeature;

    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Jogos Locais e pastas monitoradas</h2>
            <p class="fkds-sec-desc">Mostre ao Orbitals onde ficam seus jogos de PC fora das lojas. Novos jogos copiados nessas pastas são detectados automaticamente.</p>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="fkds-btn" data-ds-act="addManualExe">Adicionar .exe…</button>
            <button type="button" class="fkds-btn" data-ds-act="openLocalModal">Gerenciador completo</button>
          </div>
        </div>
        <div class="fkds-card">
          ${pastas.length ? pastas.map((p, idx) => `
            <div class="fkds-row">
              <div class="fkds-row-main">
                <div class="fkds-row-title">${esc(p)} ${idx === 0 ? '<span class="fkds-pill installed">Padrão</span>' : ''}</div>
                <div class="fkds-row-sub">Monitorada automaticamente · ${gamesCount} ${gamesCount === 1 ? 'jogo local na biblioteca' : 'jogos locais na biblioteca'}</div>
              </div>
              <div class="fkds-row-acts">
                <button type="button" class="fkds-btn danger" data-ds-rm-folder="${esc(p)}">Remover</button>
              </div>
            </div>
          `).join('') : `
            <div class="fkds-row">
              <div class="fkds-row-main">
                <div class="fkds-row-title">Nenhuma pasta monitorada ainda</div>
                <div class="fkds-row-sub">Adicione uma pasta de jogos de PC ou selecione um executável (.exe) individual.</div>
              </div>
            </div>
          `}
          <div class="fkds-dashed-row">
            <button type="button" class="fkds-dashed-btn" data-ds-act="addLocalFolder">+ Adicionar uma pasta</button>
            <button type="button" class="fkds-btn" data-ds-act="scanLocalFolder">Escanear pasta avulsa…</button>
          </div>
        </div>
      </div>

      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Organização e emuladores</h2>
            <p class="fkds-sec-desc">Ajustes de identificação de disco e acesso rápido à configuração de emuladores e ROMs.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Marcar letra do HD nos jogos locais</div>
              <div class="fkds-row-sub">Adiciona o selo da unidade (ex.: HD D:, HD F:) para facilitar filtros por disco.</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('tagDrive', tagDrive, 'Marcar letra do HD nos jogos locais')}
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Emuladores, ROMs e Prateleira 3D</div>
              <div class="fkds-row-sub">Abre o painel original de sistemas, caminhos de ROMs, núcleos de emuladores e BIOS.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openUpstream">Configurar emuladores</button>
            </div>
          </div>
        </div>
      </div>
    `;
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
            <h2>Atualizações do Orbitals Game</h2>
            <p class="fkds-sec-desc">Receba correções e novos recursos com backup automático das suas configurações.</p>
          </div>
          <button type="button" class="fkds-btn ${hasUpd ? 'primary' : ''}" data-ds-act="checkUpdates">${hasUpd ? `Atualizar para v${esc(u.latestVersion)}` : 'Procurar atualizações'}</button>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Versão atual <span class="fkds-pill installed">v${esc(curVer)}</span></div>
              <div class="fkds-row-sub">${hasUpd ? `Nova versão v${esc(u.latestVersion)} disponível para instalação.` : 'Você está usando a versão mais recente verificada.'}</div>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Verificar atualizações ao abrir o Orbitals</div>
              <div class="fkds-row-sub">Consulta novas releases em segundo plano logo após carregar sua biblioteca.</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('checkOnStartup', uCfg.checkOnStartup !== false, 'Verificar atualizações ao abrir')}
            </div>
          </div>
        </div>
      </div>

      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Downloads da Steam</h2>
            <p class="fkds-sec-desc">Acompanhe atualizações pendentes, fila de downloads e sincronize novos jogos da sua conta Steam.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Gerenciador de Downloads Steam</div>
              <div class="fkds-row-sub">Veja a fila em tempo real, atualize manifests e sincronize sua biblioteca Steam.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="refreshSteam">Atualizar jogos</button>
              <button type="button" class="fkds-btn" data-ds-act="openSteamDownloads">Abrir Downloads</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderInGame() {
    const cap = snap.captures || {};
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Enquanto joga</h2>
            <p class="fkds-sec-desc">Atalhos do Guia, organização de capturas e ferramentas que acompanham sua sessão.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Guia Rápido (Home / G)</div>
              <div class="fkds-row-sub">Overlay por cima do jogo com pausar, música, capturas, volume e sair com segurança.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openGuide">Testar Guia</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Organizar capturas ao iniciar</div>
              <div class="fkds-row-sub">Separa prints e vídeos automaticamente por jogo nas suas pastas de captura.</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('organizeOnStartup', !!cap.organizeOnStartup, 'Organizar capturas ao iniciar')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderAppearance() {
    const cfg = (bridge() && bridge().getConfig && bridge().getConfig()) || {};
    const ui = cfg.ui || {};
    const lib3d = ui.lib3d !== false;
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Aparência e interface</h2>
            <p class="fkds-sec-desc">Personalize o modo visual e os efeitos da biblioteca no Desktop e no Console.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Modo atual <span class="fkds-pill installed">Desktop</span></div>
              <div class="fkds-row-sub">Otimizado para mouse, teclado e janelas do Windows. Você pode ir para o Modo Console a qualquer momento.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn primary" data-ds-act="enterConsole">Ir para Modo Console</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Capas 3D na Biblioteca (Modo Console)</div>
              <div class="fkds-row-sub">Exibe a estante de capas em perspectiva 3D na biblioteca do Console.</div>
            </div>
            <div class="fkds-row-acts">
              <span class="fkds-pill muted">${lib3d ? 'Ativado' : 'Desativado'}</span>
              <button type="button" class="fkds-btn" data-ds-act="openUpstream">Alterar</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Prateleira 3D física</div>
              <div class="fkds-row-sub">Abre a prateleira 3D de caixas físicas do Orbitals Game com museu e manuais.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openShelf3d">Abrir Prateleira 3D</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderAccounts() {
    const dc = snap.discord || {};
    const hub = snap.hubSync || {};
    return `
      <div class="fkds-sec">
        <div class="fkds-sec-head">
          <div>
            <h2>Contas e integrações</h2>
            <p class="fkds-sec-desc">Conecte música, Discord Rich Presence, nuvem e conquistas ao seu Orbitals Game.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Discord Rich Presence ${dc.connected ? '<span class="fkds-pill latest">Conectado</span>' : '<span class="fkds-pill muted">Desconectado</span>'}</div>
              <div class="fkds-row-sub">Mostra o jogo atual no seu perfil do Discord enquanto você joga.</div>
            </div>
            <div class="fkds-row-acts">
              ${swHtml('discordEnabled', dc.enabled !== false, 'Discord Rich Presence')}
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">YouTube Music e Spotify</div>
              <div class="fkds-row-sub">Controle músicas, fila e playlists direto do Orbitals e do Guia.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openMusic">Abrir Música</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Nuvem & Sync (Meu Hub) ${hub.connected ? '<span class="fkds-pill latest">Conectado</span>' : ''}</div>
              <div class="fkds-row-sub">Sincronize horas jogadas, conquistas e histórico entre dispositivos.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openCloud">Configurar Nuvem</button>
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
            <h2>Registro de alterações</h2>
            <p class="fkds-sec-desc">Cada versão do Orbitals Game e o que mudou nela.</p>
          </div>
          <button type="button" class="fkds-btn" data-ds-act="checkUpdates">Procurar atualizações</button>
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
                        ${isLatest ? '<span class="fkds-pill latest">Última versão</span>' : ''}
                        ${isInstalled ? '<span class="fkds-pill installed">Instalado</span>' : ''}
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
                <div class="fkds-row-title">Carregando histórico de versões…</div>
              </div>
            </div>
          `}
        </div>
        ${entries.length > changelogLimit ? `
          <div class="fkds-cl-more-wrap">
            <button type="button" class="fkds-btn" data-ds-act="moreChangelog">Mostrar mais</button>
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
            <h2>Sobre o Orbitals Game</h2>
            <p class="fkds-sec-desc">Central unificada para jogos de PC, emuladores, conquistas, capturas e saves.</p>
          </div>
        </div>
        <div class="fkds-card">
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Orbitals Game <span class="fkds-pill installed">v${esc(curVer)}</span></div>
              <div class="fkds-row-sub">Interface Desktop e Modo Console com foco nativo para controle.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="checkUpdates">Verificar atualização</button>
            </div>
          </div>
          <div class="fkds-row">
            <div class="fkds-row-main">
              <div class="fkds-row-title">Configurações avançadas do sistema (emuladores e Orbitals Game)</div>
              <div class="fkds-row-sub">Acesso direto ao painel completo de emuladores, ROMs, RetroAchievements e controles do sistema.</div>
            </div>
            <div class="fkds-row-acts">
              <button type="button" class="fkds-btn" data-ds-act="openUpstream">Abrir painel avançado</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPane() {
    switch (activeSec) {
      case 'folders': return renderFolders();
      case 'updates': return renderUpdates();
      case 'ingame': return renderInGame();
      case 'appearance': return renderAppearance();
      case 'accounts': return renderAccounts();
      case 'changelog': return renderChangelog();
      case 'about': return renderAbout();
      default: return renderGeneral();
    }
  }

  function render() {
    if (!hostEl) return;
    hostEl.innerHTML = `
      <div class="fkds-wrap">
        <h1 class="fkds-page-title">Configurações</h1>
        <div class="fkds-grid">
          <nav class="fkds-nav" aria-label="Categorias de configurações">
            ${SECTIONS.map(s => `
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
        statusMsg = 'Pasta removida do monitoramento.';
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
          if (id === 'consoleBoot' && f.consoleBootToggle) {
            const r = await f.consoleBootToggle({ enabled: next });
            if (r) snap.consoleBoot = r;
            statusMsg = next ? 'Iniciar como console ativado.' : 'Iniciar como console desativado.';
          } else if (id === 'tagDrive' && f.localSetConfig) {
            const r = await f.localSetConfig({ tagDriveAsFeature: next });
            if (r && r.state) snap.local = r.state;
            statusMsg = 'Preferência de marcação de HD salva.';
          } else if (id === 'checkOnStartup' && f.updaterSaveConfig) {
            const r = await f.updaterSaveConfig({ checkOnStartup: next });
            if (snap.updater && r && r.config) snap.updater.config = r.config;
            statusMsg = 'Preferência de verificação automática salva.';
          } else if (id === 'organizeOnStartup' && f.capturesConfigSet) {
            const r = await f.capturesConfigSet({ organizeOnStartup: next });
            if (r) snap.captures = r;
            statusMsg = 'Preferência de capturas salva.';
          } else if (id === 'discordEnabled' && f.discordSetConfig) {
            const r = await f.discordSetConfig({ enabled: next });
            if (r) snap.discord = r;
            statusMsg = 'Configuração do Discord salva.';
          }
        } catch (e) {
          statusMsg = (e && e.message) || 'Não foi possível salvar a alteração.';
        } finally {
          render();
        }
      });
    });

    hostEl.querySelectorAll('[data-ds-startmode]').forEach(b => {
      b.addEventListener('click', () => {
        const next = b.dataset.dsStartmode === 'desktop' ? 'desktop' : 'console';
        if (bridge() && bridge().saveStartMode) bridge().saveStartMode(next);
        statusMsg = next === 'desktop'
          ? 'Na próxima abertura, o Orbitals vai iniciar em Modo Desktop.'
          : 'Na próxima abertura, o Orbitals vai iniciar em Modo Console.';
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
            statusMsg = 'Pasta adicionada ao monitoramento.';
          } else if (r && r.error) {
            statusMsg = r.error;
          }
          render();
        } else if (act === 'addManualExe' && f && f.localPickAndAddExe) {
          const r = await f.localPickAndAddExe();
          if (r && r.ok) {
            if (r.state) snap.local = r.state;
            statusMsg = r.alreadyExists ? `"${r.game.title}" já estava na biblioteca.` : `"${r.game.title}" adicionado a Jogos Locais!`;
            if (bridge() && bridge().rescanLibrary) bridge().rescanLibrary().catch(() => {});
          } else if (r && r.error) {
            statusMsg = r.error;
          }
          render();
        } else if (act === 'scanLocalFolder') {
          if (window.FORK_LOCAL_LIB && window.FORK_LOCAL_LIB.openModal) window.FORK_LOCAL_LIB.openModal('scan');
        } else if (act === 'checkUpdates') {
          if (window.FORK_UPDATER) {
            const cur = window.FORK_UPDATER.getState();
            window.FORK_UPDATER.openModal({ checkNow: !(cur && cur.hasUpdate) });
          }
        } else if (act === 'refreshSteam') {
          b.disabled = true;
          b.textContent = 'Atualizando…';
          try {
            if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads) {
              await window.FORK_STEAM_DOWNLOADS.refreshLibraryAndDownloads();
            }
            statusMsg = 'Biblioteca Steam atualizada.';
          } finally {
            render();
          }
        } else if (act === 'openSteamDownloads') {
          if (window.FORK_STEAM_DOWNLOADS && window.FORK_STEAM_DOWNLOADS.openPage) window.FORK_STEAM_DOWNLOADS.openPage();
        } else if (act === 'openMusic') {
          if (window.FORK_MUSIC_HUB && window.FORK_MUSIC_HUB.openPage) window.FORK_MUSIC_HUB.openPage();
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

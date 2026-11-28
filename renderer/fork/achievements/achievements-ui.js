'use strict';

(() => {
  const esc = window.FORK_ESC;
  const safe = value => esc(window.FORK_SAFE_URL(value));
  const api = () => window.boxshelf && window.boxshelf.fork;
  const trophy = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/></svg>';
  const TIER_META = {
    platinum: { label: 'Platina', sub: '100% concluído' },
    gold: { label: 'Ouro', sub: 'Ultrarrara (<10%)' },
    silver: { label: 'Prata', sub: 'Rara (10–30%)' },
    bronze: { label: 'Bronze', sub: 'Comum (≥30%)' }
  };
  function tierIcon(tier) {
    if (tier === 'platinum') return '<svg class="oa-tier-ico is-platinum" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 5.2L20 8l-4 3.9.9 5.5L12 14.8 7.1 17.4 8 11.9 4 8l5.4-.8z"/><path d="M8 20h8v2H8z" opacity=".85"/></svg>';
    return `<svg class="oa-tier-ico is-${esc(tier)}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12v5a6 6 0 0 1-12 0V3zm12 2h3v2.5A3.5 3.5 0 0 1 17.5 11H17V5zM6 5H3v2.5A3.5 3.5 0 0 0 6.5 11H7V5h-1zm5 10h2v4h3v2H8v-2h3v-4z"/></svg>`;
  }
  function tierOf(a) {
    if (!a) return 'bronze';
    if (a.categoryType && String(a.categoryType).toLowerCase() === 'platinum') return 'platinum';
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) return r < 10 ? 'gold' : r < 30 ? 'silver' : 'bronze';
    const pts = Number(a.points) || 0;
    return pts >= 50 ? 'gold' : pts >= 20 ? 'silver' : 'bronze';
  }
  let mounted = null;
  let settingsHost = null;

  function date(value) { return value ? new Date(value).toLocaleDateString('pt-BR') : ''; }
  function select(name, label, entries, selected) {
    return `<label class="oa-field"><span>${label}</span><select data-filter="${name}">${entries.map(([value, text]) => `<option value="${esc(value)}" ${String(selected || '') === String(value) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  }
  function completed(game, settings) { return game.complete && settings.highlightCompleted ? ' oa-completed' : ''; }

  function createView(host, { gameId = '', settingsOnly = false, close = null } = {}) {
    const state = { gameId, settingsOnly, page: 0, search: '', status: '', sort: '', provider: '', category: '', rareOnly: false, tier: '', syncProgress: null };
    let request = 0, stopped = false, debounce = null, lastData = null, subscription = null, syncSub = null, syncClearT = null;
    function alive() { return !stopped && host.isConnected; }
    function focusRestore(key) {
      if (!key) return;
      const control = [...host.querySelectorAll('[data-filter],[data-setting],[data-provider],[data-game],[data-scope]')].find(el => el.dataset.filter === key || el.dataset.setting === key || el.dataset.provider === key || el.dataset.game === key || (el.dataset.scope && `scope-${el.dataset.scope}` === key));
      if (control) { control.focus(); if (control.tagName === 'INPUT' && control.type === 'search') control.setSelectionRange(control.value.length, control.value.length); }
    }
    function stop() { stopped = true; request++; clearTimeout(debounce); if (subscription) subscription(); subscription = null; }
    async function refresh(focusKey = '') {
      if (!alive()) { stop(); return; }
      if (!focusKey) { const focused = host.contains(document.activeElement) ? document.activeElement : host.querySelector('.fk-pad-focus'); if (focused && focused.dataset) focusKey = focused.dataset.filter || focused.dataset.setting || focused.dataset.provider || focused.dataset.game || (focused.dataset.scope ? `scope-${focused.dataset.scope}` : ''); }
      const current = ++request;
      try {
        const data = state.gameId ? await api().achievementsGame(state.gameId, state) : await api().achievementsList(state);
        if (!alive() || current !== request) return;
        lastData = data;
        paint(data);
        focusRestore(focusKey);
      } catch (error) { if (alive() && current === request) { host.innerHTML = `<div class="oa-empty" role="alert"><h2>Não foi possível carregar as conquistas</h2><p>${esc(error.message)}</p><button class="fk-btn" data-retry>Tentar novamente</button></div>`; host.querySelector('[data-retry]').onclick = () => refresh(); } }
    }
    function pager(count, pageSize) {
      const pages = Math.max(1, Math.ceil(count / pageSize));
      return `<div class="oa-pager"><span>${count} ${state.gameId ? 'conquistas' : 'jogos'} · Página ${state.page + 1} de ${pages}</span><button class="fk-btn" data-page="-1" ${state.page === 0 ? 'disabled' : ''}>Anterior</button><button class="fk-btn" data-page="1" ${state.page + 1 >= pages ? 'disabled' : ''}>Próxima</button></div>`;
    }
    function settingsMarkup(settings, providers = []) {
      const toggles = [
        ['revealSecrets', 'Revelar conquistas secretas', 'Mostra o nome e a descrição antes de desbloquear.'],
        ['highlightCompleted', 'Destacar jogos concluídos', 'Realça os jogos com todas as conquistas desbloqueadas.'],
        ['tracking', 'Acompanhar durante o jogo', 'Consulta as fontes conectadas enquanto você joga.'],
        ['toastEnabled', 'Avisar ao desbloquear', 'Mostra a animação sempre por cima do jogo, sem tirar o foco.'],
        ['toastSound', 'Som das conquistas', 'Toca som personalizado ou estilo Xbox ao desbloquear.'],
        ['screenshotOnAchievement', 'Print automático ao desbloquear conquista', 'Salva uma captura de tela na hora que uma conquista abrir.'],
        ['clipOnAchievement', 'Clipe dos últimos 30s ao desbloquear conquista', 'Ativa o Replay Buffer e salva os 30s anteriores à conquista em MP4.']
      ];
      const visibility = [['toastDescription', 'Mostrar descrição'], ['toastGameName', 'Mostrar nome do jogo'], ['toastRarity', 'Mostrar raridade']];
      const preview = { title: 'DRAGON BALL: Sparking! ZERO', name: 'Um novo desafio', description: 'Vença uma batalha e avance na sua jornada.', rarity: 4.8, settings: { ...settings, toastSound: false } };
      const previewUrl = new URL('fork/achievements/toast.html', document.baseURI).href + '#' + encodeURIComponent(JSON.stringify(preview));
      const ts = settings.tierStyles || {};
      const tiers = [
        ['common', 'Comum', 'unlock'],
        ['uncommon', 'Incomum', 'uncommon'],
        ['rare', 'Rara (<10%)', 'rare'],
        ['ultra', 'Ultrarrara (<5%)', 'ultra'],
        ['complete', 'Platina (100%)', 'complete']
      ];
      return `<div class="oa-settings">
        <section><div class="oa-settings-title"><div><h2>Aparência e som</h2><p>Personalize a notificação sobre o jogo, com suporte estilo Playnite Achievements por raridade.</p></div></div>
          <div class="oa-toast-preview"><iframe style="height:${Math.round(184 * settings.toastScale / 100)}px;max-width:${Math.round(658 * settings.toastScale / 100)}px" src="${esc(previewUrl)}" title="Prévia da notificação de conquista" tabindex="-1" inert></iframe></div>
          <div class="oa-filters">${select('toastStyle', 'Layout padrão', [['playnite', 'Playnite Detalhado'], ['xbox', 'Xbox'], ['glass', 'Console Glass'], ['compact', 'Compacto']], settings.toastStyle)}
            ${select('toastSoundPack', 'Tema sonoro', [['xbox', 'Estilo Xbox'], ['orbital', 'Orbitals Clássico']], settings.toastSoundPack || 'xbox')}
            ${select('toastPosition', 'Posição', [['bottom-right', 'Inferior direita'], ['bottom-left', 'Inferior esquerda'], ['top-right', 'Superior direita'], ['top-left', 'Superior esquerda']], settings.toastPosition)}
            <label class="oa-field"><span>Volume (%)</span><input type="range" min="0" max="100" step="5" data-setting="toastVolume" value="${settings.toastVolume}"></label>
            <label class="oa-field"><span>Tamanho (%)</span><input type="number" min="75" max="150" step="5" data-setting="toastScale" value="${settings.toastScale}"></label>
            <label class="oa-field"><span>Cor padrão</span><input type="color" data-setting="toastAccent" value="${esc(settings.toastAccent)}"></label>
            <label class="oa-field"><span>Duração (segundos)</span><input type="number" min="3" max="15" data-setting="toastSeconds" value="${settings.toastSeconds}"></label>
          </div><div class="oa-provider-list">${visibility.map(([key,label]) => `<label><input type="checkbox" data-setting="${key}" ${settings[key] ? 'checked' : ''}>${label}</label>`).join('')}</div>
          <h3>Personalização por raridade (Playnite style)</h3>
          <div class="oa-tier-custom">
            ${tiers.map(([tk, lbl, prevType]) => {
              const tc = ts[tk] || {};
              return `<div class="oa-tier-row">
                <strong>${lbl}</strong>
                <label class="oa-field"><span>Cor</span><input type="color" data-tier-key="${tk}" data-tier-prop="accent" value="${esc(tc.accent || settings.toastAccent || '#35d4b0')}"></label>
                <label class="oa-field"><span>Layout</span><select data-tier-key="${tk}" data-tier-prop="style"><option value="">Padrão</option><option value="playnite"${tc.style === 'playnite' ? ' selected' : ''}>Playnite</option><option value="xbox"${tc.style === 'xbox' ? ' selected' : ''}>Xbox</option><option value="glass"${tc.style === 'glass' ? ' selected' : ''}>Glass</option><option value="compact"${tc.style === 'compact' ? ' selected' : ''}>Compacto</option></select></label>
                <div class="oa-tier-acts">
                  <button type="button" class="fk-btn" data-pick-sound="${tk}">${tc.customSound ? 'Som customizado ✓' : 'Escolher som (.wav/.mp3)'}</button>
                  ${tc.customSound ? `<button type="button" class="fk-btn" data-clear-sound="${tk}">Limpar</button>` : ''}
                  <button type="button" class="fk-btn" data-preview="${prevType}">Testar</button>
                </div>
              </div>`;
            }).join('')}
          </div>
        </section>
        <section><h2>Exibição, capturas automáticas e acompanhamento</h2>${toggles.map(([key,title,description]) => `<label class="oa-setting"><span><b>${title}</b><small>${description}</small></span><input type="checkbox" data-setting="${key}" ${settings[key] ? 'checked' : ''}></label>`).join('')}<label class="oa-field"><span>Intervalo de consulta (segundos)</span><input type="number" min="10" max="120" data-setting="pollSeconds" value="${settings.pollSeconds}"></label></section>
        <section><h2>Fontes de conquistas</h2><p>As conquistas ficam no banco do Orbitals. O histórico de outro launcher pode ser importado opcionalmente.</p><div class="oa-provider-list">${providers.map(provider => `<label><input type="checkbox" data-provider="${esc(provider)}" ${!settings.providers.length || settings.providers.includes(provider) ? 'checked' : ''}> ${esc(provider)}</label>`).join('')}</div><p class="oa-muted">Configure a Steam na biblioteca para consultar suas conquistas. Outras fontes exibem a data da última atualização.</p><div class="oa-actions"><button class="fk-btn primary" data-sync>Sincronizar da biblioteca</button><button class="fk-btn" data-import="pick">Importar histórico de outro launcher</button></div></section>
      </div>`;
    }
    function paint(data) {
      const settings = data && data.settings || lastData && lastData.settings || {};
      if (state.gameId && !data) {
        host.innerHTML = `<section class="oa-view"><header class="oa-heading"><h1>Conquistas</h1>${close ? '<button class="fk-btn" data-close>Voltar</button>' : ''}</header><div class="oa-empty">${trophy}<h2>Este jogo ainda não tem dados de conquistas</h2><p>Sincronize uma fonte conectada à biblioteca do Orbitals ou importe um histórico existente.</p><div class="oa-actions"><button class="fk-btn primary" data-refresh>Consultar fonte</button><button class="fk-btn" data-import="auto">Importar histórico</button></div></div><p role="status" class="oa-status"></p></section>`;
        bind(); return;
      }
      const syncIco = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M21 21v-5h-5"/></svg>';
      const gearIco = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      const settingsButton = `${!state.gameId ? `<button type="button" class="fk-btn oa-ico-btn${state.syncProgress && state.syncProgress.active ? ' is-spinning' : ''}" data-sync title="Sincronizar conquistas" aria-label="Sincronizar conquistas">${syncIco}</button>` : ''}<button type="button" class="fk-btn oa-ico-btn" data-settings title="${state.settingsOnly ? 'Ver conquistas' : 'Configurações de conquistas'}" aria-label="${state.settingsOnly ? 'Ver conquistas' : 'Configurações de conquistas'}">${state.settingsOnly ? trophy : gearIco}</button>`;
      const heading = state.gameId ? data.title : state.settingsOnly ? 'Configurações de conquistas' : 'Conquistas';
      let content;
      if (state.settingsOnly) content = settingsMarkup(settings, data.providers || []);
      else if (state.gameId) {
        const isComplete = data.complete && settings.highlightCompleted;
        const gt = data.tiers || { platinum: isComplete ? 1 : 0, gold: 0, silver: 0, bronze: 0, totalGold: 0, totalSilver: 0, totalBronze: 0 };
        const heroTiers = `<div class="oa-hero-tiers">${data.complete ? `<span class="oa-tier-mini is-platinum">${tierIcon('platinum')}Platina</span>` : ''}<span class="oa-tier-mini is-gold">${tierIcon('gold')}Ouro ${gt.gold || 0}${gt.totalGold ? `/${gt.totalGold}` : ''}</span><span class="oa-tier-mini is-silver">${tierIcon('silver')}Prata ${gt.silver || 0}${gt.totalSilver ? `/${gt.totalSilver}` : ''}</span><span class="oa-tier-mini is-bronze">${tierIcon('bronze')}Bronze ${gt.bronze || 0}${gt.totalBronze ? `/${gt.totalBronze}` : ''}</span></div>`;
        content = `<section class="oa-game-hero${completed(data, settings)}">${data.cover ? `<img class="oa-cover" src="${safe(data.cover)}" alt="" decoding="async">` : `<span class="oa-cover oa-fallback">${trophy}</span>`}<div><span class="oa-eyebrow">${esc(data.provider)}</span><h2>Progresso de conquistas${isComplete ? `<span class="oa-completion">${tierIcon('platinum')}100% concluído</span>` : ''}</h2><p>${data.earned} de ${data.total} conquistas desbloqueadas</p>${heroTiers}<progress max="100" value="${data.percent}" aria-label="${data.percent}% das conquistas desbloqueadas"></progress><small>Última sincronização: ${date(data.updatedAt) || 'Ainda não informada'}</small></div><strong class="oa-percent">${data.percent}<span>%</span></strong></section><div class="oa-filters"><label class="oa-field oa-search"><span>Buscar conquista</span><input type="search" data-filter="search" value="${esc(state.search)}" placeholder="Nome ou descrição"></label>${select('tier', 'Raridade', [['', 'Todas'], ['gold', 'Ouro (<10%)'], ['silver', 'Prata (10–30%)'], ['bronze', 'Bronze (≥30%)']], state.tier)}${select('status', 'Estado', [['', 'Todas'], ['unlocked', 'Desbloqueadas'], ['locked', 'Bloqueadas'], ['secret', 'Secretas']], state.status)}${select('sort', 'Ordenar por', [['', 'Desbloqueio recente'], ['name', 'Nome'], ['rarity', 'Mais raras']], state.sort)}${select('category', 'Categoria', [['', 'Todas'], ...data.categories.map(c => [c, c])], state.category)}<label class="oa-checkbox"><input type="checkbox" data-filter="rareOnly" ${state.rareOnly ? 'checked' : ''}> Só raras</label></div><div class="oa-achievements">${data.achievements.map(a => {
          const t = tierOf(a);
          const pctLabel = a.rarity != null ? `${Number(a.rarity).toLocaleString('pt-BR')}%` : '';
          const rareBar = a.rarity != null ? Math.max(4, Math.min(100, Number(a.rarity))) : null;
          return `<article class="oa-achievement ${a.unlocked ? 'is-unlocked' : 'is-locked'} is-${t}" data-tier="${t}"><div class="oa-ach-icon is-${t}">${a.icon ? `<img src="${safe(a.icon)}" alt="" loading="lazy" decoding="async">` : tierIcon(t)}</div><div class="oa-ach-copy"><div class="oa-ach-head"><h3>${esc(a.name)}</h3><span class="oa-tier-badge is-${t}">${tierIcon(t)}<span>${TIER_META[t].label}</span>${pctLabel ? `<small>· ${pctLabel}</small>` : ''}</span></div><p>${esc(a.description)}</p><div class="oa-ach-meta"><span>${a.unlocked ? 'Desbloqueada' : 'Bloqueada'}${a.unlockedAt ? ` · ${date(a.unlockedAt)}` : ''}</span>${a.rarity != null ? `<span>${a.rarity.toLocaleString('pt-BR')}% dos jogadores</span>` : ''}${a.points != null ? `<span>${a.points} pontos</span>` : ''}</div>${rareBar != null ? `<div class="oa-rarity-meter is-${t}" aria-hidden="true"><span style="width:${rareBar}%"></span></div>` : ''}${!a.unlocked && a.target > 0 ? `<progress max="${a.target}" value="${Math.min(a.progress, a.target)}" aria-label="Progresso: ${a.progress} de ${a.target}"></progress><small>${a.progress} / ${a.target}</small>` : ''}</div>${a.unlocked ? `<span class="oa-check is-${t}" aria-label="Desbloqueada">${tierIcon(t)}</span>` : ''}</article>`;
        }).join('') || '<div class="oa-empty">Nenhuma conquista corresponde aos filtros.</div>'}</div>${pager(data.count, 40)}`;
      } else {
        const s = data.summary;
        const tSum = s.tiers || { platinum: s.completed || 0, gold: 0, silver: 0, bronze: 0 };
        const cabinet = `<div class="oa-rarity-cabinet" aria-label="Troféus por raridade">${['platinum', 'gold', 'silver', 'bronze'].map(tier => `<div class="oa-tier-card is-${tier}"><span class="oa-tier-glyph">${tierIcon(tier)}</span><div><strong>${Number(tSum[tier] || 0).toLocaleString('pt-BR')}</strong><span>${TIER_META[tier].label}</span><small>${TIER_META[tier].sub}</small></div></div>`).join('')}</div>`;
        content = `<div class="oa-workspace"><aside class="oa-sidebar" aria-label="Biblioteca de conquistas"><h2>Biblioteca</h2><nav aria-label="Filtrar jogos por progresso">${[['all','Todos os jogos'],['progress','Em progresso'],['completed','100% concluídos']].map(([value,label]) => `<button type="button" data-scope="${value}" aria-pressed="${(state.status || 'all') === value}">${label}</button>`).join('')}</nav><div class="oa-summary"><div><strong>${s.earned.toLocaleString('pt-BR')}</strong><span>Conquistas desbloqueadas</span></div><div><strong>${s.completed}</strong><span>Jogos 100% concluídos</span></div><div><strong>${s.games}</strong><span>Jogos com conquistas</span></div></div></aside><div class="oa-main">${cabinet}<div class="oa-filters"><label class="oa-field oa-search"><span>Buscar jogo</span><input type="search" data-filter="search" value="${esc(state.search)}" placeholder="Nome do jogo"></label>${select('provider', 'Plataforma', [['', 'Todas'], ...data.providers.map(p => [p, p])], state.provider)}${select('sort', 'Ordenar por', [['', 'Última conquista'], ['recent', 'Sincronização recente'], ['progress', 'Maior progresso'], ['name', 'Nome']], state.sort)}</div><div class="oa-games">${data.items.map(g => {
          const gt = g.tiers || { platinum: g.complete ? 1 : 0, gold: 0, silver: 0, bronze: g.earned || 0 };
          const pills = `<span class="oa-game-tiers">${gt.platinum || g.complete ? `<span class="oa-tier-mini is-platinum">${tierIcon('platinum')}Platina</span>` : ''}<span class="oa-tier-mini is-gold">${tierIcon('gold')}${gt.gold || 0}</span><span class="oa-tier-mini is-silver">${tierIcon('silver')}${gt.silver || 0}</span><span class="oa-tier-mini is-bronze">${tierIcon('bronze')}${gt.bronze || 0}</span></span>`;
          return `<button class="oa-game${completed(g, settings)}" data-game="${esc(g.key)}">${g.cover ? `<img class="oa-cover" src="${safe(g.cover)}" alt="" loading="lazy" decoding="async">` : `<span class="oa-cover oa-fallback">${trophy}</span>`}<span class="oa-game-copy"><span class="oa-eyebrow">${esc(g.provider)}</span><strong>${esc(g.title)}</strong><span>${g.total ? `${g.earned} / ${g.total} conquistas` : 'Dados de conquistas indisponíveis'}</span>${pills}</span><span class="oa-game-result">${g.total ? `<b>${g.percent}%</b><progress max="100" value="${g.percent}" aria-label="${g.percent}% concluído"></progress>` : '<span class="oa-muted">Sem dados</span>'}${g.complete && settings.highlightCompleted ? `<span class="oa-completion">${tierIcon('platinum')}Concluído</span>` : ''}</span></button>`;
        }).join('') || `<div class="oa-empty">${trophy}<h2>${s.games ? 'Nenhum jogo corresponde aos filtros' : 'Nenhum jogo com conquistas'}</h2><p>${s.games ? 'Ajuste os filtros para ver outros jogos.' : 'Conecte suas fontes na biblioteca e atualize as conquistas do Orbitals.'}</p>${!s.games ? '<button class="fk-btn primary" data-sync>Sincronizar da biblioteca</button>' : ''}</div>`}</div>${pager(data.count, 18)}</div></div>`;
      }
      const syncBanner = state.syncProgress && state.syncProgress.total > 0
        ? `<div class="oa-sync-banner" role="status" aria-live="polite"><span class="oa-sync-text">${state.syncProgress.done}/${state.syncProgress.total} jogos analisados · ${state.syncProgress.foundNew} ${state.syncProgress.foundNew === 1 ? 'conquista nova detectada' : 'conquistas novas detectadas'}</span><div class="oa-sync-bar"><span style="width:${Math.min(100, Math.round((state.syncProgress.done / Math.max(1, state.syncProgress.total)) * 100))}%"></span></div></div>`
        : '';
      host.innerHTML = `<section class="oa-view"><header class="oa-heading"><div><span class="oa-eyebrow">Orbitals Game</span><h1>${esc(heading)}</h1></div><div class="oa-actions">${state.gameId && !state.settingsOnly ? '<button type="button" class="fk-btn" data-refresh>Atualizar</button>' : ''}${settingsButton}${close ? '<button type="button" class="fk-btn" data-close>Voltar</button>' : ''}</div></header>${syncBanner}<div class="oa-content">${content}</div><p class="oa-status" role="status" aria-live="polite"></p></section>`;
      bind();
    }
    function message(text) { const status = host.querySelector('.oa-status'); if (status) status.textContent = text; }
    async function action(fn, text) {
      const active = document.activeElement;
      const focusKey = active && active.dataset && (active.dataset.filter || active.dataset.setting || active.dataset.provider);
      message(text);
      try { const result = await fn(); if (!alive()) return; if (result && result.canceled) { message('Seleção cancelada.'); return; } await refresh(focusKey); if (result && result.imported != null) message(`${result.imported} jogos e ${result.achievements} conquistas importados.`); }
      catch (error) { if (alive()) message(error.message); }
    }
    function bind() {
      host.querySelectorAll('[data-close]').forEach(button => { button.onclick = close; });
      host.querySelectorAll('[data-settings]').forEach(button => { button.onclick = () => { state.settingsOnly = !state.settingsOnly; refresh(); }; });
      host.querySelectorAll('[data-game]').forEach(button => { button.onclick = () => openGame(button.dataset.game); });
      host.querySelectorAll('[data-scope]').forEach(button => { button.onclick = () => { state.status = button.dataset.scope === 'all' ? '' : button.dataset.scope; state.page = 0; refresh(`scope-${button.dataset.scope}`); }; });
      host.querySelectorAll('[data-page]').forEach(button => { button.onclick = () => { state.page += Number(button.dataset.page); refresh(); }; });
      host.querySelectorAll('[data-filter]').forEach(control => {
        const key = control.dataset.filter;
        const event = control.type === 'search' ? 'input' : 'change';
        control.addEventListener(event, () => {
          if (['toastPosition','toastStyle'].includes(key)) { action(() => api().achievementsSaveSettings({ [key]: control.value }), 'Salvando…'); return; }
          state[key] = control.type === 'checkbox' ? control.checked : control.value; state.page = 0;
          clearTimeout(debounce); debounce = setTimeout(() => refresh(key), event === 'input' ? 220 : 0);
        });
      });
      host.querySelectorAll('[data-setting]').forEach(control => { control.onchange = () => action(() => api().achievementsSaveSettings({ [control.dataset.setting]: control.type === 'checkbox' ? control.checked : ['number','range'].includes(control.type) ? Number(control.value) : control.value }), 'Salvando…'); });
      host.querySelectorAll('[data-tier-key]').forEach(control => {
        control.onchange = () => {
          const tk = control.dataset.tierKey;
          const prop = control.dataset.tierProp;
          const cur = (lastData && lastData.settings && lastData.settings.tierStyles) || {};
          const next = { ...cur, [tk]: { ...(cur[tk] || {}), [prop]: control.value } };
          action(() => api().achievementsSaveSettings({ tierStyles: next }), 'Salvando estilo…');
        };
      });
      host.querySelectorAll('[data-pick-sound]').forEach(btn => {
        btn.onclick = () => {
          const tk = btn.dataset.pickSound;
          if (!api().achievementsPickSound) return;
          action(() => api().achievementsPickSound(tk), 'Selecionando som…');
        };
      });
      host.querySelectorAll('[data-clear-sound]').forEach(btn => {
        btn.onclick = () => {
          const tk = btn.dataset.clearSound;
          const cur = (lastData && lastData.settings && lastData.settings.tierStyles) || {};
          const entry = { ...(cur[tk] || {}) };
          delete entry.customSound;
          action(() => api().achievementsSaveSettings({ tierStyles: { ...cur, [tk]: entry } }), 'Removendo som…');
        };
      });
      host.querySelectorAll('[data-provider]').forEach(control => { control.onchange = () => {
        const checked = [...host.querySelectorAll('[data-provider]:checked')].map(input => input.dataset.provider);
        if (!checked.length) { control.checked = true; message('Mantenha pelo menos uma fonte selecionada.'); return; }
        action(() => api().achievementsSaveSettings({ providers: checked }), 'Salvando…');
      }; });
      host.querySelectorAll('[data-sync]').forEach(button => {
        button.onclick = () => {
          if (!api().achievementsSyncLibrary) return;
          state.syncProgress = { done: 0, total: (lastData && lastData.summary && lastData.summary.games) || 1, foundNew: 0, active: true };
          updateSyncBanner();
          api().achievementsSyncLibrary().then(res => {
            if (!alive()) return;
            if (res && typeof res.requested === 'number') {
              state.syncProgress = { done: res.requested, total: res.requested, foundNew: Number(res.foundNew) || 0, active: false };
              updateSyncBanner();
            }
            refresh();
          }).catch(() => {
            if (!alive()) return;
            state.syncProgress = null;
            updateSyncBanner();
          });
        };
      });
      host.querySelectorAll('[data-import]').forEach(button => { button.onclick = () => action(() => api().achievementsImport({ pickFile: button.dataset.import === 'pick' }), 'Importando seu histórico…'); });
      host.querySelectorAll('[data-refresh]').forEach(button => { button.onclick = () => action(() => api().achievementsRefresh(state.gameId), 'Consultando a fonte de conquistas…'); });
      host.querySelectorAll('[data-preview]').forEach(button => { button.onclick = () => action(() => api().achievementsPreview(button.dataset.preview), 'Exibindo prévia…'); });
    }
    function updateSyncBanner() {
      const view = host.querySelector('.oa-view');
      if (!view) return;
      const syncBtn = view.querySelector('[data-sync]');
      if (syncBtn) syncBtn.classList.toggle('is-spinning', !!(state.syncProgress && state.syncProgress.active));
      let banner = view.querySelector('.oa-sync-banner');
      const sp = state.syncProgress;
      if (!sp || !sp.total) {
        if (banner) banner.remove();
        return;
      }
      const txt = `${sp.done}/${sp.total} jogos analisados · ${sp.foundNew} ${sp.foundNew === 1 ? 'conquista nova detectada' : 'conquistas novas detectadas'}`;
      const pct = Math.min(100, Math.round((sp.done / Math.max(1, sp.total)) * 100));
      if (!banner) {
        banner = document.createElement('div');
        banner.className = 'oa-sync-banner';
        banner.setAttribute('role', 'status');
        banner.setAttribute('aria-live', 'polite');
        banner.innerHTML = `<span class="oa-sync-text"></span><div class="oa-sync-bar"><span></span></div>`;
        const head = view.querySelector('.oa-heading');
        if (head && head.nextSibling) view.insertBefore(banner, head.nextSibling);
        else view.prepend(banner);
      }
      const tEl = banner.querySelector('.oa-sync-text');
      const bEl = banner.querySelector('.oa-sync-bar > span');
      if (tEl) tEl.textContent = txt;
      if (bEl) bEl.style.width = `${pct}%`;
      clearTimeout(syncClearT);
      if (!sp.active) {
        syncClearT = setTimeout(() => {
          if (!alive()) return;
          state.syncProgress = null;
          const b = host.querySelector('.oa-sync-banner');
          if (b) b.remove();
        }, 6500);
      }
    }

    host.innerHTML = '<div class="oa-empty" role="status">Carregando conquistas…</div>';
    refresh();
    if (api().onAchievementsChanged) subscription = api().onAchievementsChanged(() => { if (!alive()) stop(); else refresh(); });
    if (api().onAchievementsSyncProgress) syncSub = api().onAchievementsSyncProgress(prog => {
      if (!alive()) { stop(); return; }
      state.syncProgress = prog;
      updateSyncBanner();
      if (prog && !prog.active) refresh();
    });
    const origStop = stop;
    return {
      stop: () => {
        clearTimeout(syncClearT);
        if (syncSub) { try { syncSub(); } catch {} syncSub = null; }
        origStop();
      },
      refresh
    };
  }

  function openGame(gameId) {
    let view = null;
    const back = window.FORK_MODAL.open({ ariaLabel: 'Conquistas do jogo', className: 'oa-game-modal', html: '<div class="fk-modal oa-modal"><div class="fk-modal-body oa-modal-host"></div></div>', onClose: () => { if (view) view.stop(); } });
    view = createView(back.querySelector('.oa-modal-host'), { gameId, close: () => back._fkClose() });
  }
  function renderInto(container) { if (mounted) mounted.stop(); mounted = createView(container); }
  function stop() { if (mounted) mounted.stop(); mounted = null; }
  document.addEventListener('error', event => {
    const image = event.target;
    if (!image || image.tagName !== 'IMG' || !image.closest('.oa-view')) return;
    const placeholder = document.createElement('span'); placeholder.className = image.className + ' oa-fallback'; placeholder.innerHTML = trophy; image.replaceWith(placeholder);
  }, true);
  window.FORK_ACHIEVEMENTS = { renderInto, openGame, stop, trophy };
  window.BS_SETPAGES = window.BS_SETPAGES || {};
  window.BS_SETPAGES.achievements = {
    render(container) { settingsHost = container; if (!container._oaView) container._oaView = createView(container, { settingsOnly: true }); },
    hide() { if (settingsHost && settingsHost._oaView) { settingsHost._oaView.stop(); settingsHost._oaView = null; } settingsHost = null; },
    input(action, repeat, context) {
      if (action === 'b') return 'out';
      const host = document.querySelector('.oa-settings');
      if (!host) return;
      const controls = [...host.querySelectorAll('button,input,select')].filter(el => !el.disabled);
      let index = controls.indexOf(document.activeElement);
      if (['left', 'right'].includes(action) && index >= 0 && controls[index].tagName === 'SELECT') { const control = controls[index]; control.selectedIndex = Math.max(0, Math.min(control.options.length - 1, control.selectedIndex + (action === 'right' ? 1 : -1))); control.dispatchEvent(new Event('change', { bubbles: true })); return; }
      if (['up', 'left', 'down', 'right'].includes(action)) { index = Math.max(0, index + (['down', 'right'].includes(action) ? 1 : -1)); const target = controls[index % controls.length]; if (target) { target.focus(); if (context && context.play) context.play('tick'); } }
      else if (action === 'a' && controls[index]) { const control = controls[index]; if (control.tagName !== 'SELECT' && control.type !== 'number') control.click(); }
    },
    hints: () => [['lr', '↑ ↓', 'Navegar'], ['a', 'Enter', 'Selecionar'], ['b', 'Esc', 'Voltar', 'b']]
  };
})();

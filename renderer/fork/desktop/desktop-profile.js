'use strict';
// [FORK] Página Perfil do Modo Desktop e o topo do menu lateral (avatar, nome, nível).
// Carregada sob demanda pelo recomp-hub.js (ensureDesktopProfile). Os números saem do
// modelo do perfil do Console (FORK_CONSOLE_PROFILE.profileModel); as contas, do FORK_ACCOUNTS.
(function () {
  const esc = s => window.FORK_ESC(s);
  const P = () => window.FORK_CONSOLE_PROFILE;
  const fork = () => (window.boxshelf && window.boxshelf.fork) || null;
  const ICO = {
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.8.2 1.6 1 2.6 2 3C11 8.5 11 6 12 3z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    pad: '<rect x="2" y="7" width="20" height="10" rx="3"/><path d="M7 12h4M9 10v4"/><circle cx="16" cy="12" r="1"/>',
    trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 14v6m-4 1h8"/>',
    camera: '<path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>',
    bars: '<path d="M4 19V5M4 19h16M8 15v-4M13 15V8M18 15v-6"/>',
    vault: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
  };
  const ico = n => `<svg class="dpf-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;
  // [FORK] idioma (util/i18n.js); sem o núcleo (testes no node), devolve o pt com os {param} preenchidos
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => p && p[x] != null ? p[x] : m);
  const loc = () => (window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const num = n => Number(n || 0).toLocaleString(loc());
  const dayLetter = d => d.toLocaleDateString(loc(), { weekday: 'narrow' });

  let me = null; // { name, avatar, lvl } do perfil atual, para o topo do menu
  let rerender = null;
  let st = null;
  let readyP = null;

  function add(tag, attrs) {
    return new Promise((ok, no) => {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      n.onload = ok;
      n.onerror = () => no(new Error('Falha ao carregar ' + (attrs.src || attrs.href)));
      document.head.appendChild(n);
    });
  }

  async function fetchData() {
    const api = fork();
    const bs = window.boxshelf;
    const call = (ok, fn) => (ok ? fn().catch(() => null) : Promise.resolve(null));
    const [summary, rich, ach, caps, timeline, vault, ra, accounts] = await Promise.all([
      call(api && api.activitySummary, () => api.activitySummary()),
      call(api && api.activityRich, () => api.activityRich({ days: 30 })),
      call(api && api.achievementsList, () => api.achievementsList({ page: 0 })),
      call(api && api.capturesGallery, () => api.capturesGallery({ pageSize: 4 })),
      call(api && api.activityTimeline, () => api.activityTimeline({ range: '7d' })),
      call(api && api.saveVaultList, () => api.saveVaultList({ force: false })),
      call(bs && bs.raProfile, () => bs.raProfile()),
      call(api && api.profilesList, () => api.profilesList())
    ]);
    return { summary, rich, ach, caps, timeline, vault, ra, accounts };
  }

  function setMe(m) {
    me = { name: m.displayName, avatar: m.avatarSrc, lvl: t('Nível {n} · {titulo}', { n: m.rank.level, titulo: m.rank.title }) };
  }

  // Topo do menu: só nome e nível, a partir do mesmo modelo da página.
  async function refreshTop() {
    const bs = window.boxshelf;
    let cfg = null;
    try { cfg = bs && bs.getConfig ? (await bs.getConfig()).config : null; } catch { cfg = null; }
    const data = await fetchData();
    const fakeCtx = { getConfig: () => cfg, getShelves: () => [], getSummary: () => null };
    setMe(P().profileModel(data, fakeCtx, P().indexEntries(fakeCtx)));
  }

  let profilesHooked = false;
  let desktopAutoChecked = false;
  function ready(render) {
    rerender = render;
    if (readyP) return readyP;
    const deps = [];
    if (!window.FORK_CONSOLE_PROFILE) deps.push(add('script', { src: 'fork/theme/console-profile.js' }));
    if (!window.FORK_ACCOUNTS) deps.push(add('script', { src: 'fork/accounts/accounts-ui.js' }));
    readyP = Promise.all([add('link', { rel: 'stylesheet', href: 'fork/desktop/desktop-profile.css' }), ...deps])
      .then(async () => {
        if (!desktopAutoChecked && !window.FORK_ACCOUNT_CHOSEN && window.FORK_ACCOUNTS && window.FORK_ACCOUNTS.ensureAutoLogin) {
          desktopAutoChecked = true;
          await window.FORK_ACCOUNTS.ensureAutoLogin().catch(() => {});
        }
        if (!profilesHooked) {
          const f = fork();
          if (f && f.onProfilesChanged) {
            profilesHooked = true;
            f.onProfilesChanged(() => {
              refreshTop().then(() => { paintTop(); if (st) reload(); }).catch(() => {});
            });
          }
        }
        await refreshTop().catch(e => console.warn('[fork:desktop-profile] topo:', e.message));
      })
      .then(() => { if (rerender) rerender(); return api; })
      .catch(e => { readyP = null; console.warn('[fork:desktop-profile] load failed:', e.message); throw e; });
    return readyP;
  }

  function topHtml(active) {
    if (!me) return `<button type="button" class="rc-me" data-nav="profile"><span class="rc-me-t"><span class="rc-me-n">${t('Perfil')}</span></span></button>`;
    return `<button type="button" class="rc-me ${active ? 'active' : ''}" data-nav="profile" aria-label="${esc(t('Abrir perfil de {nome}', { nome: me.name }))}">
      <img class="rc-me-av" src="${esc(me.avatar)}" alt="" onerror="this.style.visibility='hidden'">
      <span class="rc-me-t"><span class="rc-me-n">${esc(me.name)}</span><span class="rc-me-l">${esc(me.lvl)}</span></span>
    </button>`;
  }

  // Atualiza o topo do menu no lugar (o render do hub remontaria esta página).
  function paintTop() {
    const b = document.querySelector('.rc-side .rc-me');
    if (!b) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = topHtml(b.classList.contains('active'));
    const n = tmp.firstElementChild;
    b.innerHTML = n.innerHTML;
    if (n.hasAttribute('aria-label')) b.setAttribute('aria-label', n.getAttribute('aria-label'));
  }

  const nav = id => { const b = document.querySelector(`.rc-side [data-nav="${id}"]`); if (b) b.click(); };

  function accountsHtml(acc) {
    if (!acc || !Array.isArray(acc.accounts) || !acc.accounts.length) return '';
    const rows = acc.accounts.map(a => {
      const cur = a.id === acc.active;
      return `<li class="dpf-acc">
        <img src="${esc(a.avatar)}" alt="" onerror="this.style.visibility='hidden'">
        <span class="dpf-acc-t"><span class="dpf-acc-n">${esc(a.name)}</span>${cur && me ? `<span class="dpf-acc-s">${esc(me.lvl.split(' · ')[0])}</span>` : ''}</span>
        ${cur ? `<span class="dpf-acc-tag">${t('Conta atual')}</span>` : `<button type="button" class="dpf-btn" data-dpf="switch">${ico('swap')}${t('Trocar')}</button>`}
      </li>`;
    }).join('');
    const addRow = acc.accounts.length < 8 ? `<li><button type="button" class="dpf-acc-add" data-dpf="add"><span class="dpf-acc-plus">${ico('plus')}</span>${t('Adicionar conta')}</button></li>` : '';
    return `<section class="dpf-card dpf-accs"><h2 class="dpf-cap">${t('Perfis neste aparelho')}</h2><ul>${rows}${addRow}</ul></section>`;
  }

  function render(data) {
    if (!st) return;
    const { host, ctx } = st;
    const p = P();
    const idx = p.indexEntries(ctx);
    const m = p.profileModel(data, ctx, idx);
    setMe(m);
    const fmt = p.fmtDuration;
    const s = m.summary;
    const sub = [m.ra && m.ra.points ? t('{pts} pts no RetroAchievements', { pts: num(m.ra.points) }) : '', t({ one: '{qtd} jogo', other: '{qtd} jogos' }, { n: idx.totalGames, qtd: num(idx.totalGames) }), t({ one: '{qtd} plataforma', other: '{qtd} plataformas' }, { n: idx.totalPlatforms, qtd: num(idx.totalPlatforms) })].filter(Boolean).join(' · ');
    const kpi = (icon, label, val, foot) => `<div class="dpf-kpi">${ico(icon)}<span><span class="dpf-cap">${label}</span><span class="dpf-kpi-v">${esc(val)}</span><span class="dpf-foot">${esc(foot)}</span></span></div>`;
    const tiers = [['platinum', m.platCount, t('Platina')], ['gold', m.goldCount, t('Ouro')], ['silver', m.silverCount, t('Prata')], ['bronze', m.bronzeCount, t('Bronze')]]
      .map(([tier, n, l]) => `<span class="dpf-tier">${p.tierTrophy(tier)}<span class="dpf-tier-n">${num(n)}</span><span class="dpf-foot">${l}</span></span>`).join('');
    const capN = Number(m.caps.totalFiltered || (m.caps.items && m.caps.items.length) || 0);
    const thumbs = (m.caps.items || []).slice(0, 3).filter(c => c && (c.thumbUrl || c.url))
      .map(c => `<img src="${esc(c.thumbUrl || c.url)}" alt="" loading="lazy" onerror="this.remove()">`).join('');
    const tl = m.timeline.slice(-7);
    const bars = tl.length ? `<div class="dpf-bars" aria-hidden="true">${tl.map((b, i) => {
      const pct = Math.max(8, Math.round(((b.totalSec || 0) / m.maxBucket) * 100));
      const d = b.key ? new Date(`${b.key}T12:00:00`) : null;
      return `<span class="dpf-bar"><span class="dpf-bar-f${i === tl.length - 1 ? ' is-today' : ''}" style="height:${pct}%"></span><span class="dpf-foot">${d && !isNaN(d) ? dayLetter(d) : ''}</span></span>`;
    }).join('')}</div>` : '';
    const open = [];
    const tops = m.topStats.slice(0, 6).map(e => {
      open.push(e);
      const cov = p.coverOf(e.game, ctx);
      return `<li><button type="button" class="dpf-top" data-dpf-game="${open.length - 1}"><span class="dpf-top-c">${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="dpf-top-n">${esc(e.game.title)}</span></span><span class="dpf-foot">${esc(fmt(e.stat.totalSec))}</span></button></li>`;
    }).join('');
    const sess = m.recentSessions.slice(0, 4).map(x => {
      const g = x.ref && x.ref.game;
      const sh = x.ref && x.ref.shelf;
      const art = g ? p.realArtOf(g) || p.coverOf(g, ctx) : '';
      const stamp = p.fmtSessionStamp(x.startedAt, x.endedAt);
      const plat = (sh && (sh.name || sh.title)) || String(x.systemId || '').toUpperCase();
      if (x.ref) open.push(x.ref);
      const tag = x.ref ? `button type="button" data-dpf-game="${open.length - 1}"` : 'div';
      return `<li><${tag} class="dpf-sess"><span class="dpf-sess-th">${art ? `<img src="${esc(art)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>
        <span class="dpf-sess-t"><span class="dpf-sess-n">${esc(g ? g.title : x.title)}</span><span class="dpf-foot">${esc([plat, stamp].filter(Boolean).join(' · '))}</span></span>
        <span class="dpf-sess-d">${esc(fmt(x.durationSec || 0))}</span></${x.ref ? 'button' : 'div'}></li>`;
    }).join('');

    const style = m.profileStyle || 'classic';
    const styleBtns = ['classic', 'showcase', 'collector'].map(id => {
      const lbl = id === 'showcase' ? t('Vitrine') : id === 'collector' ? t('Colecionador') : t('Clássico');
      return `<button type="button" class="dpf-style-pill${style === id ? ' is-on' : ''}" data-dpf-style="${id}" aria-pressed="${style === id ? 'true' : 'false'}">${esc(lbl)}</button>`;
    }).join('');
    const heroBgStyle = style === 'showcase' && m.heroBg ? ` style="--dpf-hero-img:url(&quot;${esc(m.heroBg)}&quot;)"` : '';
    const achPct = m.achSum.total > 0 ? Math.min(100, Math.round((m.achSum.earned / m.achSum.total) * 100)) : 0;
    const collectorBanner = style === 'collector'
      ? `<section class="dpf-card dpf-collector-bar">
          <div class="dpf-tiers">${tiers}</div>
          <div class="dpf-collector-prog">
            <span class="dpf-foot">${esc(t('{earned} de {total} conquistas ({pct}%)', { earned: num(m.achSum.earned), total: num(m.achSum.total), pct: achPct }))}</span>
            <span class="dpf-prog-track"><span style="width:${achPct}%"></span></span>
          </div>
        </section>`
      : '';

    host.innerHTML = `<div class="dpf" data-profile-style="${esc(style)}">
      <div class="dpf-row1">
        <section class="dpf-card dpf-id"${heroBgStyle}>
          <img class="dpf-av" src="${esc(m.avatarSrc)}" alt="" onerror="this.style.visibility='hidden'">
          <div class="dpf-id-t">
            <div class="dpf-badges"><span class="dpf-badge">${ico('star')}${esc(t('Nível {n} · {titulo}', { n: m.rank.level, titulo: m.rank.title }))}</span>${s.streakDays > 0 ? `<span class="dpf-badge">${ico('flame')}${t({ one: '{n} dia seguido', other: '{n} dias seguidos' }, { n: s.streakDays })}</span>` : ''}</div>
            <h1 class="dpf-name">${esc(m.displayName)}</h1>
            <p class="dpf-sub">${esc(sub)}</p>
            <div class="dpf-actions">
              <button type="button" class="dpf-btn" data-dpf="name">${ico('pen')}${t('Editar nome')}</button>
              <button type="button" class="dpf-btn" data-dpf="avatar">${ico('image')}${t('Trocar avatar')}</button>
              <div class="dpf-style-group" role="group" aria-label="${esc(t('Modelo de perfil'))}">${styleBtns}</div>
            </div>
          </div>
        </section>
        ${accountsHtml(data.accounts)}
      </div>
      ${collectorBanner}
      <section class="dpf-card dpf-kpis">
        ${kpi('clock', t('Tempo jogado'), fmt(s.totalSec || 0), s.last30Sec ? t('{tempo} nos últimos 30 dias', { tempo: fmt(s.last30Sec) }) : t('Histórico acumulado'))}
        ${kpi('pulse', t('Sessões'), num(s.totalSessions), t({ one: '{qtd} dia ativo', other: '{qtd} dias ativos' }, { n: s.activeDays, qtd: num(s.activeDays) }))}
        ${kpi('pad', t('Plataforma favorita'), m.favPlatName, m.favPlat ? t('{tempo} jogados', { tempo: fmt(m.favPlat.totalSec || 0) }) : t('Baseado em horas jogadas'))}
        ${kpi('star', t('Jogo favorito'), m.favGameName, m.favGameHours ? t('{tempo} jogados', { tempo: m.favGameHours }) : t('Baseado em horas jogadas'))}
      </section>
      <div class="dpf-row3">
        <button type="button" class="dpf-card dpf-tile" data-dpf-go="achievements"><span class="dpf-tile-h">${ico('trophy')}${t('Conquistas')}</span><span class="dpf-big">${num(m.achSum.earned)} <span>${t({ one: 'desbloqueada', other: 'desbloqueadas' }, { n: m.achSum.earned })}</span></span><span class="dpf-tiers">${tiers}</span></button>
        <button type="button" class="dpf-card dpf-tile" data-dpf-go="captures"><span class="dpf-tile-h">${ico('camera')}${t('Capturas')}</span><span class="dpf-big">${num(capN)} <span>${t({ one: 'registro', other: 'registros' }, { n: capN })}</span></span>${thumbs ? `<span class="dpf-thumbs">${thumbs}</span>` : ''}</button>
        <button type="button" class="dpf-card dpf-tile" data-dpf-go="activity"><span class="dpf-tile-h">${ico('bars')}${t('Últimos 7 dias')}</span><span class="dpf-big">${esc(fmt(m.weekTotal || s.last7Sec || 0))}</span>${bars}</button>
        <div class="dpf-card dpf-tile"><span class="dpf-tile-h">${ico('vault')}${t('Cofre de saves')}</span><span class="dpf-big">${num(m.vaultCount)} <span>${t({ one: 'jogo protegido', other: 'jogos protegidos' }, { n: m.vaultCount })}</span></span>${m.vaultSnaps ? `<span class="dpf-foot">${t({ one: '{qtd} cópia guardada', other: '{qtd} cópias guardadas' }, { n: m.vaultSnaps, qtd: num(m.vaultSnaps) })}</span>` : ''}</div>
      </div>
      <div class="dpf-row4">
        <section><div class="dpf-h2"><h2>${t('Mais jogados em {ano}', { ano: esc(m.curYear) })}</h2><button type="button" class="dpf-link" data-dpf-go="activity">${t('Ver atividade')}</button></div>
          ${tops ? `<ul class="dpf-tops">${tops}</ul>` : `<p class="dpf-empty">${data.rich ? t('Nada jogado em {ano} ainda.', { ano: esc(m.curYear) }) : t('Carregando…')}</p>`}</section>
        <section><div class="dpf-h2"><h2>${t('Últimas sessões')}</h2><button type="button" class="dpf-link" data-dpf-go="activity">${t('Ver todas')}</button></div>
          ${sess ? `<ul class="dpf-card dpf-sesss">${sess}</ul>` : `<p class="dpf-empty">${data.rich ? t('Nenhuma sessão recente. Jogue pelo Orbitals para ver suas sessões aqui.') : t('Carregando…')}</p>`}</section>
      </div>
    </div>`;
    // capa e sessão abrem a página do jogo; o Voltar dela traz de volta ao Perfil (state.gameFrom)
    host.querySelectorAll('[data-dpf-game]').forEach(b => b.addEventListener('click', () => {
      const e = open[+b.getAttribute('data-dpf-game')];
      if (e && ctx.openDetails) ctx.openDetails(e.game, e.shelf);
    }));
    host.querySelectorAll('[data-dpf-go]').forEach(b => b.addEventListener('click', () => nav(b.getAttribute('data-dpf-go'))));
    host.querySelectorAll('[data-dpf]').forEach(b => b.addEventListener('click', () => act(b.getAttribute('data-dpf'), b)));
    host.querySelectorAll('[data-dpf-style]').forEach(b => b.addEventListener('click', async () => {
      const next = b.getAttribute('data-dpf-style');
      if (!next) return;
      if (st && st.data && st.data.accounts && Array.isArray(st.data.accounts.accounts)) {
        const cur = st.data.accounts.accounts.find(a => a && a.id === st.data.accounts.active);
        if (cur) cur.profileStyle = next;
      }
      await save({ profileStyle: next });
    }));
  }

  async function reload() {
    if (!st) return;
    const tok = st.tok = Symbol('dpf');
    const data = await fetchData();
    if (!st || st.tok !== tok) return;
    st.data = data;
    render(data);
    paintTop();
  }

  // Mesmo salvamento do Console (persistProfile grava config e a conta ativa).
  async function save(patch) {
    await P().persistProfile(patch, st && st.ctx);
    await refreshTop().catch(() => {});
    if (rerender) rerender();
  }

  function act(a, trigger) {
    if (a === 'switch' || a === 'add') {
      if (!window.FORK_ACCOUNTS) return;
      window.FORK_ACCOUNTS.openPicker({
        getConfig: () => st && st.ctx && st.ctx.getConfig && st.ctx.getConfig(),
        onSwitched: () => { refreshTop().catch(() => {}).then(() => { if (rerender) rerender(); }); }
      });
      return;
    }
    if (!window.FORK_MODAL || !st) return;
    const cfg = (st.ctx.getConfig && st.ctx.getConfig()) || {};
    const ra = st.data && st.data.ra;
    let back = null;
    const done = () => { // foco volta ao gatilho (ou ao mesmo botão, se a página remontou)
      if (back) back._fkClose();
      const el = trigger && trigger.isConnected ? trigger : document.querySelector(`.dpf [data-dpf="${a}"]`);
      if (el) el.focus();
    };
    if (a === 'name') {
      const cur = P().resolveDisplayName(cfg, ra);
      back = window.FORK_MODAL.open({ className: 'dpf-modal-back', ariaLabel: t('Editar nome'), html: `<form class="dpf-modal" role="document">
        <h2>${t('Editar nome')}</h2><label class="dpf-cap" for="dpfName">${t('Nome do perfil')}</label>
        <input id="dpfName" class="dpf-input" maxlength="24" autocomplete="off" value="${esc(cur === 'Seu Perfil' ? '' : cur)}">
        <p class="dpf-err" role="alert"></p>
        <div class="dpf-modal-a"><button type="button" class="dpf-btn" data-x>${t('Cancelar')}</button><button type="submit" class="dpf-btn dpf-pri">${t('Salvar nome')}</button></div></form>` });
      const inp = back.querySelector('#dpfName');
      back.querySelector('[data-x]').addEventListener('click', done);
      back.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!v) { back.querySelector('.dpf-err').textContent = t('Digite um nome com pelo menos 1 letra.'); inp.focus(); return; }
        await save({ profileName: v.slice(0, 24) });
        done();
      });
      setTimeout(() => { inp.focus(); inp.select(); }, 0);
      return;
    }
    if (a === 'avatar') {
      const cur = P().resolveAvatar(cfg, ra);
      const grid = P().avatarList().map((src, i) => `<button type="button" class="dpf-av-opt${src === cur ? ' is-cur' : ''}" data-av="${esc(src)}" aria-label="${t('Avatar {n}', { n: i + 1 })}"${src === cur ? ' aria-current="true"' : ''}><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('');
      back = window.FORK_MODAL.open({ className: 'dpf-modal-back', ariaLabel: t('Trocar avatar'), html: `<section class="dpf-modal dpf-modal-av" role="document">
        <h2>${t('Trocar avatar')}</h2><div class="dpf-av-grid">${grid}</div>
        <div class="dpf-modal-a"><button type="button" class="dpf-btn" data-x>${t('Cancelar')}</button></div></section>` });
      back.querySelector('[data-x]').addEventListener('click', done);
      back.querySelectorAll('[data-av]').forEach(b => b.addEventListener('click', async () => { await save({ profileAvatar: b.getAttribute('data-av') }); done(); }));
      const first = back.querySelector('.dpf-av-opt.is-cur') || back.querySelector('.dpf-av-opt');
      if (first) setTimeout(() => first.focus(), 0);
    }
  }

  function mount(host, ctx, render0) {
    if (render0) rerender = render0;
    const keep = st && st.host === host ? st.data : null;
    st = { host, ctx, data: keep };
    render(keep || {});
    reload();
  }

  function unmount() {
    if (!st) return;
    st.tok = null;
    st = null;
  }

  const api = { ready, topHtml, paintTop, mount, unmount, refreshTop, me: () => me };
  window.FORK_DESKTOP_PROFILE = api;
})();

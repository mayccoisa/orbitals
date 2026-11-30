'use strict';
// [FORK] Onboarding (docs/ONBOARDING-PLAN.md, slices 1 and 2): the first setup of a new install. It runs in a window, with
// mouse and keyboard (D1); the controller works too. Steps: Boas-vindas, Você, Outras contas, Jogos e emuladores (what this
// PC has, found by main's detect, the same search the classic wizard ran), Lojas de PC and Pronto, which saves setupDone
// and goes into the Console in full screen (D2). Loaded on demand by
// FORK_HUB.startOnboarding (layouts/manager.js); the step it is on is saved in onboarding.json (main/fork/onboarding.js).
window.FORK_ONBOARDING = (() => {
  const esc = window.FORK_ESC;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bs = () => window.boxshelf || null;
  const AVATARS = Array.from({ length: 62 }, (_, i) => `fork/avatars/avatar-${String(i + 1).padStart(2, '0')}.png`);
  const STEPS = [
    ['welcome', 'Boas-vindas'],
    ['you', 'Você'],
    ['accounts', 'Outras contas'],
    ['games', 'Jogos e emuladores'],
    ['stores', 'Lojas de PC'],
    ['done', 'Pronto']
  ];
  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
    mouse: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
  };

  let back = null, step = 'welcome', busy = false;
  let me = { id: '', name: '', avatar: AVATARS[0] };
  // the consoles as this onboarding left them: { [id]: { enabled, emulator, romDirs, touched } }, and the stores
  let games = null, consoles = [], showAll = false, stores = null;
  const STORES = [['steam', 'Steam'], ['epic', 'Epic Games'], ['gog', 'GOG'], ['xbox', 'Xbox (PC)'], ['ea', 'EA app'], ['ubisoft', 'Ubisoft Connect']];

  function css() {
    if (document.getElementById('fkOnbCss')) return;
    const st = document.createElement('style');
    st.id = 'fkOnbCss';
    st.textContent = `
.fko-backdrop { z-index: 9850; background: #0b0c10; display: block; }
.fko { --ink: #f3efe8; --ink2: #b9b4ab; --surface: #17191e; --surface2: #20232a; --line: rgba(243, 239, 232, .12);
  --sel-bg: #f3efe8; --sel-ink: #14151a; --warn: #ffb4a8;
  position: fixed; inset: 0; display: grid; grid-template-columns: minmax(220px, 280px) 1fr; color: var(--ink);
  font-family: var(--fkc-font, "Segoe UI", system-ui, sans-serif); font-size: 15px; line-height: 1.5; }
.fko-side { background: #101116; border-right: 1px solid var(--line); padding: 32px 24px; display: flex; flex-direction: column; gap: 28px; }
.fko-brand { font-size: 18px; font-weight: 600; letter-spacing: -.01em; }
.fko-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.fko-steps li { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 12px; color: var(--ink2); font-weight: 500; }
.fko-steps li .n { width: 24px; height: 24px; border-radius: 999px; display: grid; place-items: center; font-size: 12px; background: var(--surface2); flex: none; }
.fko-steps li .n svg { width: 14px; height: 14px; }
.fko-steps li.on { background: var(--surface2); color: var(--ink); }
.fko-steps li.ok .n { background: var(--sel-bg); color: var(--sel-ink); }
.fko-main { display: grid; grid-template-rows: 1fr auto; min-height: 0; }
.fko-body { overflow: auto; padding: 56px 64px 32px; }
.fko-inner { max-width: 760px; }
.fko h1 { font-size: 32px; font-weight: 600; margin: 0 0 8px; letter-spacing: -.01em; }
.fko .lead { color: var(--ink2); font-size: 16px; margin: 0 0 28px; }
.fko-note { display: flex; gap: 14px; align-items: flex-start; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin: 0 0 28px; }
.fko-note svg { width: 28px; height: 28px; flex: none; color: var(--ink2); }
.fko-note b { font-weight: 600; display: block; margin-bottom: 2px; }
.fko-note span { color: var(--ink2); }
.fko-list { display: grid; gap: 10px; margin: 0 0 28px; padding: 0; list-style: none; }
.fko-list li { display: flex; gap: 12px; align-items: center; color: var(--ink2); }
.fko-list li .n { width: 24px; height: 24px; border-radius: 999px; display: grid; place-items: center; font-size: 12px; background: var(--surface2); color: var(--ink); flex: none; }
.fko-label { display: block; font-weight: 500; margin: 0 0 8px; }
.fko-input { width: 100%; max-width: 420px; box-sizing: border-box; font: inherit; font-size: 16px; color: var(--ink); background: var(--surface);
  border: 1px solid var(--line); border-radius: 12px; padding: 10px 14px; }
.fko-input:focus { outline: 2px solid #fff; outline-offset: 2px; }
.fko-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.fko-av { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 10px; margin: 24px 0 0; max-width: 760px; }
.fko-av button { padding: 4px; border-radius: 999px; border: 2px solid transparent; background: none; cursor: pointer; }
.fko-av img { width: 100%; aspect-ratio: 1; border-radius: 999px; display: block; object-fit: cover; background: var(--surface2); }
.fko-av button[aria-pressed="true"] { border-color: var(--sel-bg); }
.fko-av button:hover { background: var(--surface2); }
.fko-me { display: flex; align-items: center; gap: 16px; margin: 0 0 24px; }
.fko-me img { width: 72px; height: 72px; border-radius: 999px; object-fit: cover; background: var(--surface2); }
.fko-acc { display: grid; gap: 8px; margin: 0 0 24px; padding: 0; list-style: none; max-width: 520px; }
.fko-acc li { display: flex; align-items: center; gap: 12px; padding: 10px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
.fko-acc img { width: 40px; height: 40px; border-radius: 999px; object-fit: cover; }
.fko-acc .tag { margin-left: auto; color: var(--ink2); font-size: 13px; }
.fko-btn { font: inherit; font-weight: 500; font-size: 15px; min-height: 40px; padding: 8px 20px; border-radius: 14px; border: 1px solid var(--line);
  background: var(--surface2); color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: background-color .12s, color .12s; }
.fko-btn svg { width: 18px; height: 18px; }
.fko-btn:hover { background: #2a2e37; }
.fko-btn.primary { background: var(--sel-bg); color: var(--sel-ink); border-color: transparent; }
.fko-btn.primary:hover { background: #fff; }
.fko-btn[disabled] { opacity: .5; cursor: default; }
.fko-btn.fx-focus, .fko-btn.fk-pad-focus, .fko-av button.fx-focus, .fko-av button.fk-pad-focus, .fko-btn:focus-visible, .fko-av button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.fko-foot { display: flex; align-items: center; gap: 12px; padding: 18px 64px; border-top: 1px solid var(--line); background: #0e0f14; }
.fko-foot .grow { flex: 1; }
.fko-msg { color: var(--warn); min-height: 1.5em; margin: 12px 0 0; }
.fko-sum { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; margin: 0 0 28px; }
.fko-sum div { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; }
.fko-sum b { display: block; font-size: 28px; font-weight: 600; }
.fko-sum span { color: var(--ink2); }
.fko[aria-busy="true"] .fko-btn { opacity: .6; }
.fko-cons { display: grid; gap: 8px; margin: 0 0 16px; padding: 0; list-style: none; }
.fko-cons li { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: center; padding: 10px 14px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
.fko-cons li.off { opacity: .62; }
.fko-cons .nm { font-weight: 500; }
.fko-cons .st { color: var(--ink2); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fko-cons .st.ok { color: #9fe3c4; }
.fko-cons .acts { display: flex; gap: 8px; }
.fko-cons .fko-btn { min-height: 32px; padding: 4px 12px; font-size: 13px; border-radius: 10px; }
.fko .fko-tg, .fko .fko-tg:focus { width: 40px; height: 24px; border-radius: 999px; border: 0; background: var(--surface2); position: relative; cursor: pointer; padding: 0; flex: none; transition: background-color .12s; }
.fko .fko-tg::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 999px; background: var(--ink2); transition: transform .12s, background-color .12s; }
.fko .fko-tg[aria-checked="true"], .fko .fko-tg[aria-checked="true"]:focus { background: var(--sel-bg); }
.fko .fko-tg[aria-checked="true"]::after { transform: translateX(16px); background: var(--sel-ink); }
.fko .fko-tg:hover { background: #2a2e37; }
.fko .fko-tg[aria-checked="true"]:hover { background: #fff; }
.fko .fko-tg.fx-focus, .fko .fko-tg.fk-pad-focus, .fko .fko-tg:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.fko-wait { color: var(--ink2); padding: 24px 0; }
.fko-link { background: none; border: 0; color: var(--ink); text-decoration: underline; font: inherit; cursor: pointer; padding: 6px 0; }
@media (max-width: 860px) { .fko { grid-template-columns: 1fr; } .fko-side { display: none; } .fko-body { padding: 32px 24px; } .fko-foot { padding: 14px 24px; } }`;
    document.head.appendChild(st);
  }

  const idx = id => STEPS.findIndex(s => s[0] === id);
  const fx = (group, id, hints) => `data-fx data-fx-group="${group}" data-fx-id="${id}"${hints ? ` data-fx-hints="${hints}"` : ''}`;
  const $ = sel => back && back.querySelector(sel);
  const say = t => { const m = $('.fko-msg'); if (m) m.textContent = t || ''; };

  function side() {
    const cur = idx(step);
    return `<aside class="fko-side"><div class="fko-brand">Orbitals</div><ol class="fko-steps">${STEPS.map(([id, label], i) =>
      `<li class="${i === cur ? 'on' : ''}${i < cur ? ' ok' : ''}"${i === cur ? ' aria-current="step"' : ''}><span class="n">${i < cur ? ICON.check : i + 1}</span>${esc(label)}</li>`).join('')}</ol></aside>`;
  }

  function foot({ backLabel = 'Voltar', next = 'Continuar', nextId = 'next', noBack = false, extra = '' } = {}) {
    return `<footer class="fko-foot">${noBack ? '' : `<button type="button" class="fko-btn" data-onb="back" ${fx('onb-foot', 'onb-back', 'ok:Voltar')}>${esc(backLabel)}</button>`}
      <span class="grow"></span>${extra}<button type="button" class="fko-btn primary" data-onb="${nextId}" ${fx('onb-foot', 'onb-next', 'ok:' + next)} data-fx-default>${esc(next)}</button></footer>`;
  }

  // ---------- the steps ----------
  const pages = {
    welcome: () => ({
      body: `<h1>Bem-vindo ao Orbitals</h1>
        <p class="lead">Em poucos minutos sua biblioteca fica pronta para jogar no sofá, com o controle.</p>
        <div class="fko-note">${ICON.mouse}<div><b>Recomendamos mouse e teclado agora</b><span>Vamos escolher pastas e digitar nomes, e com o mouse é bem mais rápido. É rapidinho: no fim, tudo fica pronto para o controle.</span></div></div>
        <ol class="fko-list">
          <li><span class="n">1</span>Seu nome e seu avatar</li>
          <li><span class="n">2</span>Quem mais joga na casa (se quiser)</li>
          <li><span class="n">3</span>Onde estão seus jogos e emuladores</li>
        </ol>`,
      foot: foot({ noBack: true, next: 'Começar' })
    }),
    you: () => ({
      body: `<h1>Como quer ser chamado?</h1>
        <p class="lead">Esse nome e esse avatar aparecem no seu perfil e na tela de quem vai jogar.</p>
        <div class="fko-me"><img data-onb-me src="${esc(me.avatar)}" alt=""><div style="flex:1">
          <label class="fko-label" for="fkoName">Seu nome</label>
          <input id="fkoName" class="fko-input" maxlength="32" autocomplete="off" placeholder="Por exemplo, Maycon" value="${esc(me.name)}" ${fx('onb-form', 'onb-name')}>
        </div></div>
        <span class="fko-label">Escolha um avatar</span>
        <div class="fko-av" role="group" aria-label="Avatares">${AVATARS.map((src, i) =>
          `<button type="button" data-av="${esc(src)}" aria-pressed="${src === me.avatar}" aria-label="Avatar ${i + 1}" ${fx('onb-av', 'onb-av-' + i, 'ok:Escolher avatar')}><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),
    accounts: list => ({
      body: `<h1>Mais alguém joga aqui?</h1>
        <p class="lead">Cada conta tem suas horas, capturas, saves e favoritos. Os jogos são de todos. Se só você joga, é só continuar.</p>
        <ul class="fko-acc">${list.accounts.map(a => `<li><img src="${esc(a.avatar)}" alt=""><span>${esc(a.name)}</span><span class="tag">${a.id === list.active ? 'Você' : ''}</span></li>`).join('')}</ul>
        ${list.accounts.length < 8 ? `<label class="fko-label" for="fkoAcc">Nome de outra pessoa</label>
        <div class="fko-row"><input id="fkoAcc" class="fko-input" maxlength="32" autocomplete="off" placeholder="Por exemplo, Mariana" ${fx('onb-form', 'onb-acc-name')}>
          <button type="button" class="fko-btn" data-onb="add" ${fx('onb-form', 'onb-acc-add', 'ok:Adicionar conta')}>${ICON.plus}Adicionar</button></div>` : '<p class="lead">Chegou ao máximo de 8 contas.</p>'}
        <p class="lead" style="margin-top:16px;font-size:14px">O avatar de cada um dá para trocar depois, no perfil da conta.</p>
        <p class="fko-msg" role="status"></p>`,
      foot: foot({ next: list.accounts.length > 1 ? 'Continuar' : 'Só eu jogo, continuar' })
    }),
    games: () => {
      const found = consoles.filter(c => hasSomething(c.id));
      const rest = consoles.filter(c => !hasSomething(c.id));
      const list = showAll ? found.concat(rest) : found;
      const lead = found.length
        ? `Encontramos ${found.length === 1 ? '1 console' : found.length + ' consoles'} neste PC. Ligue os que você quer na biblioteca e aponte o que faltar.`
        : 'Não encontramos emuladores neste PC. Aponte o emulador e a pasta de jogos de cada console que você tem.';
      const toggle = showAll ? 'Mostrar só os encontrados' : `Mostrar todos os consoles (${consoles.length})`;
      return {
        body: `<h1>Seus jogos e emuladores</h1>
          <p class="lead">${lead}</p>
          <div class="fko-note">${ICON.mouse}<div><b>Ainda não tem um emulador?</b><span>Em breve o Orbitals baixa os emuladores para você, da fonte oficial. Por enquanto, aponte os que já estão no PC. Dá para mudar tudo depois em Configurações.</span></div></div>
          <ul class="fko-cons">${list.map(conRow).join('')}</ul>
          ${rest.length ? `<button type="button" class="fko-link" data-onb="all" ${fx('onb-form', 'onb-all', 'ok:' + toggle)}>${toggle}</button>` : ''}
          <p class="fko-msg" role="status"></p>`,
        foot: foot({ extra: `<button type="button" class="fko-btn" data-onb="redetect" ${fx('onb-foot', 'onb-redetect', 'ok:Procurar de novo')}>Procurar de novo</button>` })
      };
    },
    stores: () => ({
      body: `<h1>Jogos de PC</h1>
        <p class="lead">Os jogos instalados por estas lojas entram na biblioteca sozinhos. Desligue as que você não usa.</p>
        <ul class="fko-cons">${STORES.map(([id, label]) => `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!stores[id]}" aria-label="${esc(label)}" data-store="${id}" ${fx('onb-stores', 'onb-st-' + id, 'ok:Ligar ou desligar')}></button>
          <div><div class="nm">${esc(label)}</div>${id === 'steam' ? `<div class="st${stores.steamPath ? ' ok' : ''}">${stores.steamPath ? 'Encontrada em ' + esc(stores.steamPath) : 'Não encontrada neste PC'}</div>` : ''}</div><span></span></li>`).join('')}</ul>
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),
    done: sum => ({
      body: `<h1>Tudo pronto, ${esc(me.name || 'jogador')}</h1>
        <p class="lead">Agora o Orbitals vai para a tela cheia. Pegue o controle.</p>
        <div class="fko-sum">
          <div><b>${sum.accounts}</b><span>${sum.accounts === 1 ? 'conta' : 'contas'}</span></div>
          <div><b>${sum.consoles}</b><span>${sum.consoles === 1 ? 'console com emulador' : 'consoles com emulador'}</span></div>
          <div><b>${sum.games}</b><span>${sum.games === 1 ? 'jogo encontrado' : 'jogos encontrados'}</span></div>
        </div>
        <p class="lead" style="font-size:14px">Tudo isso dá para mudar depois em Configurações. Para voltar à janela, use Modo Desktop no Guia.</p>
        <p class="fko-msg" role="status"></p>`,
      foot: foot({ noBack: true, next: 'Ir para o Console', nextId: 'finish' })
    })
  };

  const hasSomething = id => { const g = games[id]; return !!(g && (g.emulator || g.romDirs.length)); };
  const shortPath = p => { const parts = String(p || '').split(/[\\/]/).filter(Boolean); return parts.length > 3 ? '…\\' + parts.slice(-2).join('\\') : String(p || ''); };
  function conRow(c) {
    const g = games[c.id];
    const emu = esc(c.emulatorName || 'emulador');
    const st = g.emulator ? `${emu} em ${esc(shortPath(g.emulator))}` : `Sem emulador (${emu})`;
    const dirs = g.romDirs.length ? ` · ${g.romDirs.length === 1 ? '1 pasta de jogos' : g.romDirs.length + ' pastas de jogos'}` : ' · sem pasta de jogos';
    return `<li class="${g.enabled ? '' : 'off'}"><button type="button" class="fko-tg" role="switch" aria-checked="${g.enabled}" aria-label="${esc(c.name)} na biblioteca" data-con="${esc(c.id)}" ${fx('onb-cons', 'onb-con-' + c.id, 'ok:Ligar ou desligar')}></button>
      <div style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="st${g.emulator ? ' ok' : ''}" title="${esc(g.emulator || '')}">${st}${dirs}</div></div>
      <div class="acts"><button type="button" class="fko-btn" data-emu="${esc(c.id)}" ${fx('onb-cons', 'onb-emu-' + c.id, 'ok:Apontar emulador')}>${g.emulator ? 'Trocar emulador' : 'Apontar emulador'}</button>
      <button type="button" class="fko-btn" data-dir="${esc(c.id)}" ${fx('onb-cons', 'onb-dir-' + c.id, 'ok:Adicionar pasta')}>Pasta de jogos</button></div></li>`;
  }
  // what this PC has: main's detect (emulators, game folders, Steam, media apps), applied only where nothing is set yet
  async function detectGames() {
    const b = bs();
    const res = await b.getConfig();
    const cfg = res.config;
    consoles = (res.consoles || []).filter(c => cfg.systems && cfg.systems[c.id]);
    const det = await b.detect().catch(e => { console.warn('[fork:onboarding] busca falhou:', e.message); return null; });
    const prev = games || {};
    games = {};
    for (const c of consoles) {
      const sc = cfg.systems[c.id], d = det && det.systems && det.systems[c.id];
      const g = prev[c.id] || { emulator: sc.emulator || '', romDirs: (sc.romDirs || []).slice(), enabled: false, touched: false };
      if (!g.emulator && d && d.emulator) g.emulator = d.emulator;
      if (!g.romDirs.length && d && d.romDirs && d.romDirs.length) g.romDirs = d.romDirs.slice();
      if (!g.touched) g.enabled = !!(g.emulator || g.romDirs.length);
      games[c.id] = g;
    }
    if (!stores) {
      stores = { steam: !cfg.steam || cfg.steam.enabled !== false };
      for (const [id] of STORES.slice(1)) stores[id] = !cfg.pc || cfg.pc[id] !== false;
    }
    stores.steamPath = (cfg.steam && cfg.steam.path) || (det && det.steam && det.steam.path) || '';
    stores.apps = (det && det.apps) || {};
  }
  async function saveGames() {
    const b = bs();
    const cfg = (await b.getConfig()).config;
    for (const [id, g] of Object.entries(games)) {
      const sc = cfg.systems[id];
      if (!sc) continue;
      sc.enabled = !!g.enabled;
      if (g.emulator) sc.emulator = g.emulator;
      sc.romDirs = g.romDirs.slice();
    }
    await b.saveConfig(cfg);
  }
  // the stores, the media apps found, box art downloads (on, as the classic wizard suggests) and setupDone
  async function saveStores() {
    const b = bs();
    const cfg = (await b.getConfig()).config;
    cfg.steam = cfg.steam || {};
    cfg.steam.enabled = !!stores.steam;
    if (!cfg.steam.path && stores.steamPath) cfg.steam.path = stores.steamPath;
    cfg.pc = cfg.pc || {};
    for (const [id] of STORES.slice(1)) cfg.pc[id] = !!stores[id];
    for (const [id, a] of Object.entries(stores.apps || {})) if (cfg.apps && cfg.apps[id] && !cfg.apps[id].path && a && a.path) cfg.apps[id].path = a.path;
    cfg.ui = cfg.ui || {};
    cfg.ui.autoCovers = true;
    cfg.setupDone = true;
    await b.saveConfig(cfg);
    // the shelves are built again with what was just set up (the refresh the classic wizard does when it closes)
    busyView('Montando sua biblioteca…');
    const t0 = performance.now();
    if (window.Shelf && window.Shelf.refresh) await window.Shelf.refresh(true);
    console.log(`[fork:onboarding] biblioteca montada em ${Math.round(performance.now() - t0)} ms`);
  }

  // ---------- data ----------
  async function loadMe() {
    const f = api();
    const list = await f.profilesList();
    const acc = list.accounts.find(a => a.id === list.active) || list.accounts[0];
    me = { id: acc.id, name: /^Jogador \d$/.test(acc.name) ? '' : acc.name, avatar: acc.avatar || AVATARS[0] };
    return list;
  }
  // the name and avatar also live in the config the rest of the app reads (ui.profileName / ui.profileAvatar)
  async function saveMe() {
    const name = ($('#fkoName') && $('#fkoName').value || '').trim().slice(0, 32);
    if (!name) throw new Error('Digite um nome para continuar.');
    me.name = name;
    await api().profilesUpdate({ id: me.id, name, avatar: me.avatar });
    const b = bs();
    if (b && b.getConfig && b.saveConfig) {
      const res = await b.getConfig();
      if (res && res.config) { res.config.ui = res.config.ui || {}; Object.assign(res.config.ui, { profileName: name, profileAvatar: me.avatar }); await b.saveConfig(res.config); }
    }
    const cached = window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getConfig && window.BS_FORK_BRIDGE.getConfig();
    if (cached) { cached.ui = cached.ui || {}; Object.assign(cached.ui, { profileName: name, profileAvatar: me.avatar }); }
  }
  async function summary() {
    const list = await api().profilesList();
    const b = bs();
    const res = b && b.getConfig ? await b.getConfig() : null;
    const systems = (res && res.config && res.config.systems) || {};
    const consoles = Object.values(systems).filter(s => s && s.enabled && s.emulator).length;
    const shelves = (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getShelves && window.BS_FORK_BRIDGE.getShelves()) || [];
    const ids = new Set();
    for (const sh of shelves) for (const g of (sh && sh.games) || []) if (g && g.id != null) ids.add(g.id);
    return { accounts: list.accounts.length, consoles, games: ids.size };
  }

  // ---------- render and actions ----------
  function busyView(text) {
    const box = $('.fko');
    if (box) box.innerHTML = `${side()}<div class="fko-main"><div class="fko-body"><div class="fko-inner"><h1>Um instante</h1><p class="fko-wait" role="status">${esc(text)}</p></div></div></div>`;
  }
  async function show(id) {
    step = id;
    const f = api();
    f.onboardingStep(id).catch(e => console.warn('[fork:onboarding] etapa não salva:', e.message));
    let page;
    if (id === 'you') { await loadMe(); page = pages.you(); }
    else if (id === 'accounts') page = pages.accounts(await f.profilesList());
    else if (id === 'games' || id === 'stores') {
      if (!games) { busyView('Procurando emuladores e jogos neste PC…'); await detectGames(); }
      page = pages[id]();
    }
    else if (id === 'done') { if (!me.id) await loadMe(); page = pages.done(await summary()); }
    else page = pages[id]();
    const box = $('.fko');
    box.innerHTML = `${side()}<div class="fko-main"><div class="fko-body"><div class="fko-inner">${page.body}</div></div>${page.foot}</div>`;
    wire();
    const first = id === 'you' ? $('#fkoName') : id === 'accounts' ? $('#fkoAcc') : null;
    if (first) first.focus();
    else {
      const def = $('[data-fx-default]');
      if (def) def.classList.add('fk-pad-focus');
      if (window.FORK_HUB && typeof window.FORK_HUB.ensureInitialFocus === 'function') window.FORK_HUB.ensureInitialFocus(back);
    }
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    const box = $('.fko');
    if (box) box.setAttribute('aria-busy', 'true');
    say('');
    try { await fn(); } catch (e) { say(e.message || 'Algo deu errado. Tente de novo.'); console.warn('[fork:onboarding]', e.message); }
    finally { busy = false; const b = $('.fko'); if (b) b.removeAttribute('aria-busy'); }
  }

  function prev() {
    const i = idx(step);
    if (i > 0 && step !== 'done') run(() => show(STEPS[i - 1][0]));
    return true;
  }

  async function next() {
    if (step === 'welcome') return show('you');
    if (step === 'you') { await saveMe(); return show('accounts'); }
    if (step === 'accounts') return show('games');
    if (step === 'games') { await saveGames(); return show('stores'); }
    if (step === 'stores') { await saveStores(); return show('done'); }
  }
  async function pickEmu(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'file', title: `Emulador de ${c ? c.name : id}` });
    if (!p) return;
    Object.assign(games[id], { emulator: p, enabled: true, touched: true });
    await show('games');
  }
  async function pickDir(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'folder', title: `Pasta de jogos de ${c ? c.name : id}` });
    if (!p) return;
    const g = games[id];
    if (!g.romDirs.some(d => d.toLowerCase() === p.toLowerCase())) g.romDirs.push(p);
    Object.assign(g, { enabled: true, touched: true });
    await show('games');
  }

  async function addAccount() {
    const input = $('#fkoAcc');
    const name = (input && input.value || '').trim();
    if (!name) throw new Error('Digite o nome da pessoa.');
    await api().profilesAdd({ name });
    await show('accounts');
  }

  async function finish() {
    await api().onboardingFinish();
    close();
    const hub = window.FORK_HUB;
    if (hub && hub.getTheme && hub.setTheme && hub.getTheme() !== 'console') hub.setTheme('console');
    const b = bs();
    if (b && b.winMode) await b.winMode('full').catch(e => console.warn('[fork:onboarding] tela cheia falhou:', e.message));
  }

  function wire() {
    back.querySelectorAll('[data-onb]').forEach(btn => btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-onb');
      if (act === 'back') { prev(); return; }
      if (act === 'next') run(next);
      else if (act === 'add') run(addAccount);
      else if (act === 'all') { showAll = !showAll; run(() => show('games')); }
      else if (act === 'redetect') run(async () => { busyView('Procurando de novo…'); await detectGames(); await show('games'); });
      else if (act === 'finish') run(finish);
    }));
    back.querySelectorAll('[data-con]').forEach(btn => btn.addEventListener('click', () => {
      const g = games[btn.getAttribute('data-con')];
      g.enabled = !g.enabled;
      g.touched = true;
      btn.setAttribute('aria-checked', String(g.enabled));
      btn.closest('li').classList.toggle('off', !g.enabled);
    }));
    back.querySelectorAll('[data-store]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-store');
      stores[id] = !stores[id];
      btn.setAttribute('aria-checked', String(stores[id]));
    }));
    back.querySelectorAll('[data-emu]').forEach(btn => btn.addEventListener('click', () => run(() => pickEmu(btn.getAttribute('data-emu')))));
    back.querySelectorAll('[data-dir]').forEach(btn => btn.addEventListener('click', () => run(() => pickDir(btn.getAttribute('data-dir')))));
    back.querySelectorAll('[data-av]').forEach(btn => btn.addEventListener('click', () => {
      me.avatar = btn.getAttribute('data-av');
      back.querySelectorAll('[data-av]').forEach(o => o.setAttribute('aria-pressed', String(o === btn)));
      const img = $('[data-onb-me]');
      if (img) img.src = me.avatar;
    }));
    const enter = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(fn); } }); };
    enter('#fkoName', next);
    back.querySelectorAll('.fko-input').forEach(i => i.addEventListener('input', () => say('')));
    enter('#fkoAcc', addAccount);
  }

  function close() { if (back) back._fkClose(); }

  async function reopen(id) {
    if (back && back.isConnected) return show(id);
    css();
    back = window.FORK_MODAL.open({ className: 'fko-backdrop', ariaLabel: 'Configuração inicial do Orbitals', html: '<section class="fko" role="document"></section>', onAction: act => (act === 'back' ? prev() : false), onClose: () => { back = null; } });
    // D1: the first setup happens in a window, with the Windows taskbar
    const b = bs();
    if (b && b.winMode && window.bsPlatform && window.bsPlatform.has && window.bsPlatform.has('winMode')) {
      b.winMode('max').catch(e => console.warn('[fork:onboarding] janela não abriu:', e.message));
    }
    await show(id);
  }

  // st = onboarding status from main: { show, step }. Returns true when it took the screen.
  async function open(st) {
    if (!window.FORK_MODAL || !api() || !api().profilesList) return false;
    window.FORK_ACCOUNT_CHOSEN = true; // whoever sets Orbitals up is the one playing now: no "Quem vai jogar?" in this run
    let id = st && STEPS.some(s => s[0] === st.step) ? st.step : 'welcome';
    if (st && st.setupDone && id !== 'done') id = 'done'; // the games were saved already (setupDone comes with Lojas de PC)
    await reopen(id);
    return true;
  }

  return { open, close };
})();

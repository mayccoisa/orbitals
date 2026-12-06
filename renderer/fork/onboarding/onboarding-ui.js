'use strict';
// [FORK] Onboarding (docs/ONBOARDING-PLAN.md, slices 1 to 5): the first setup of a new install. It runs in a window, with
// mouse and keyboard (D1); the controller works too. Steps: Boas-vindas, Você, Outras contas, Jogos e emuladores (what this
// PC has, found by main's detect, the same search the classic wizard ran, and the missing emulators downloaded from their
// official source by main/fork/emu-download.js), Lojas de PC and Pronto, which saves setupDone
// and goes into the Console in full screen (D2). Loaded on demand by
// FORK_HUB.startOnboarding (layouts/manager.js); the step it is on is saved in onboarding.json (main/fork/onboarding.js).
window.FORK_ONBOARDING = (() => {
  const esc = window.FORK_ESC;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bs = () => window.boxshelf || null;
  const AVATARS = Array.from({ length: 64 }, (_, i) => `fork/avatars/avatar-${String(i + 1).padStart(2, '0')}.png`);
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const STEPS = [
    ['welcome', t('Boas-vindas')],
    ['you', t('Você')],
    ['accounts', t('Outras contas')],
    ['games', t('Jogos e emuladores')],
    ['stores', t('Lojas de PC')],
    ['recomp', t('Recompilações')],
    ['features', t('Funcionalidades')],
    ['done', t('Pronto')]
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
  // slice 3 (D4): emulators downloaded from their official source. dl = main's list ({ supported, root, items }),
  // bySys = console id → emulator to download, jobs = emulator id → { stage, pct, err }, queue = what waits its turn
  let dl = null, bySys = {}, jobs = {}, queue = [], offProgress = null, gotRetro = false;
  // slice 4: RecompLauncher (D6) and what Orbitals does by itself (D8, D9). bootAsk = "Iniciar como console" waiting for
  // its confirmation; feats.bootWas = how it was, so only a real change touches Windows' sign-in
  let recompSt = null, feats = null, bootAsk = false;
  const FEATS = [
    ['vault', t('Backup automático de saves'), t('Ao fechar um jogo, guarda uma cópia dos saves dele no Cofre. Cada cópia ocupa o tamanho dos saves, em geral poucos MB.')],
    ['ach', t('Conquistas com aviso'), t('Acompanha suas conquistas e mostra um aviso quando você ganha uma. Quase não ocupa espaço.')],
    ['cap', t('Captura automática'), t('Tira um print a cada 30 minutos de jogo e guarda na galeria de Capturas. Cada print ocupa uns 2 MB.')],
    ['discord', t('Status no Discord'), t('Mostra no Discord o jogo que você está jogando, com o Discord aberto no PC.')],
    ['boost', t('Desempenho durante o jogo'), t('Liga o plano de energia de alto desempenho enquanto você joga e volta ao normal quando o jogo fecha.')]
  ];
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
.fko-body { overflow: auto; padding: 56px 48px 32px; display: flex; flex-direction: column; align-items: center; }
.fko-inner { width: 100%; max-width: 760px; margin: 0 auto; }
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
.fko-lang { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 28px; }
.fko-lang .lbl { color: var(--ink2); margin-right: 4px; }
.fko-btn[aria-pressed="true"], .fko-btn[aria-pressed="true"]:hover { background: var(--sel-bg); color: var(--sel-ink); border-color: var(--sel-bg); }
.fko-btn.primary { background: var(--sel-bg); color: var(--sel-ink); border-color: transparent; }
.fko-btn.primary:hover { background: #fff; }
.fko-btn[disabled] { opacity: .5; cursor: default; }
.fko-btn.fx-focus, .fko-btn.fk-pad-focus, .fko-av button.fx-focus, .fko-av button.fk-pad-focus, .fko-btn:focus-visible, .fko-av button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.fko-foot { display: flex; align-items: center; gap: 12px; padding: 18px max(48px, calc((100% - 760px) / 2)); border-top: 1px solid var(--line); background: #0e0f14; }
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
.fko-cons .st.err { color: var(--warn); }
.fko-dl { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px 18px; margin: 0 0 16px; }
.fko-dl .grow { flex: 1; min-width: 220px; }
.fko-dl .st { color: var(--ink2); font-size: 13px; overflow-wrap: anywhere; }
.fko-boot { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin: 8px 0 0; }
.fko-boot .fko-row { margin-top: 12px; }
.fko-sec { font-weight: 600; margin: 24px 0 8px; }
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

  function foot({ backLabel = t('Voltar'), next = t('Continuar'), nextId = 'next', noBack = false, extra = '' } = {}) {
    return `<footer class="fko-foot">${noBack ? '' : `<button type="button" class="fko-btn" data-onb="back" ${fx('onb-foot', 'onb-back', t('ok:Voltar'))}>${esc(backLabel)}</button>`}
      <span class="grow"></span>${extra}<button type="button" class="fko-btn primary" data-onb="${nextId}" ${fx('onb-foot', 'onb-next', 'ok:' + next)} data-fx-default>${esc(next)}</button></footer>`;
  }

  // Idioma no primeiro passo (M4): já vem marcado o detectado do Windows; trocar recarrega e o assistente volta aqui
  function langPick() {
    const I = window.FORK_I18N; if (!I) return '';
    return `<div class="fko-lang" role="group" aria-label="${esc(t('Idioma'))}"><span class="lbl">${esc(t('Idioma'))}</span>${I.langs().map(l =>
      `<button type="button" class="fko-btn" lang="${l.id}" data-lang="${l.id}" aria-pressed="${l.id === I.current()}" ${fx('onb-lang', 'onb-lang-' + l.id, 'ok:' + l.name)}>${esc(l.name)}</button>`).join('')}</div>`;
  }

  // ---------- the steps ----------
  const pages = {
    welcome: () => ({
      body: `<h1>${esc(t('Bem-vindo ao Orbitals'))}</h1>
        <p class="lead">${esc(t('Em poucos minutos sua biblioteca fica pronta para jogar no sofá, com o controle.'))}</p>
        ${langPick()}
        <div class="fko-note">${ICON.mouse}<div><b>${esc(t('Recomendamos mouse e teclado agora'))}</b><span>${esc(t('Vamos escolher pastas e digitar nomes, e com o mouse é bem mais rápido. É rapidinho: no fim, tudo fica pronto para o controle.'))}</span></div></div>
        <ol class="fko-list">
          <li><span class="n">1</span>${esc(t('Seu nome e seu avatar'))}</li>
          <li><span class="n">2</span>${esc(t('Quem mais joga na casa (se quiser)'))}</li>
          <li><span class="n">3</span>${esc(t('Onde estão seus jogos e emuladores'))}</li>
          <li><span class="n">4</span>${esc(t('O que o Orbitals faz por você enquanto joga'))}</li>
        </ol>`,
      foot: foot({ noBack: true, next: t('Começar') })
    }),
    you: () => ({
      body: `<h1>${t('Como quer ser chamado?')}</h1>
        <p class="lead">${t('Esse nome e esse avatar aparecem no seu perfil e na tela de quem vai jogar.')}</p>
        <div class="fko-me"><img data-onb-me src="${esc(me.avatar)}" alt=""><div style="flex:1">
          <label class="fko-label" for="fkoName">${t('Seu nome')}</label>
          <input id="fkoName" class="fko-input" maxlength="32" autocomplete="off" placeholder="${esc(t('Por exemplo, Maycon'))}" value="${esc(me.name)}" ${fx('onb-form', 'onb-name')}>
        </div></div>
        <span class="fko-label">${t('Escolha um avatar')}</span>
        <div class="fko-av" role="group" aria-label="${t('Avatares')}">${AVATARS.map((src, i) =>
          `<button type="button" data-av="${esc(src)}" aria-pressed="${src === me.avatar}" aria-label="Avatar ${i + 1}" ${fx('onb-av', 'onb-av-' + i, t('ok:Escolher avatar'))}><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),
    accounts: list => ({
      body: `<h1>${t('Mais alguém joga aqui?')}</h1>
        <p class="lead">${t('Cada conta tem suas horas, capturas, saves e favoritos. Os jogos são de todos. Se só você joga, é só continuar.')}</p>
        <ul class="fko-acc">${list.accounts.map(a => `<li><img src="${esc(a.avatar)}" alt=""><span>${esc(a.name)}</span><span class="tag">${a.id === list.active ? t('Você') : ''}</span></li>`).join('')}</ul>
        ${list.accounts.length < 8 ? `<label class="fko-label" for="fkoAcc">${t('Nome de outra pessoa')}</label>
        <div class="fko-row"><input id="fkoAcc" class="fko-input" maxlength="32" autocomplete="off" placeholder="${t('Por exemplo, Mariana')}" ${fx('onb-form', 'onb-acc-name')}>
          <button type="button" class="fko-btn" data-onb="add" ${fx('onb-form', 'onb-acc-add', t('ok:Adicionar conta'))}>${ICON.plus}${t('Adicionar')}</button></div>` : `<p class="lead">${t('Chegou ao máximo de 8 contas.')}</p>`}
        <p class="lead" style="margin-top:16px;font-size:14px">${t('O avatar de cada um dá para trocar depois, no perfil da conta.')}</p>
        <p class="fko-msg" role="status"></p>`,
      foot: foot({ next: list.accounts.length > 1 ? t('Continuar') : t('Só eu jogo, continuar') })
    }),
    games: () => {
      const found = consoles.filter(c => hasSomething(c.id));
      // the consoles with an emulator of their own to download are always listed (D4); the retro ones wait for "Mostrar todos"
      const main = consoles.filter(c => !hasSomething(c.id) && canGet(c.id) && bySys[c.id] !== 'retroarch');
      const rest = consoles.filter(c => !hasSomething(c.id) && !main.includes(c));
      const list = showAll ? found.concat(main, rest) : found.concat(main);
      const can = dl && dl.supported;
      const lead = found.length
        ? (can ? t({ one: 'Encontramos 1 console neste PC. Ligue os que você quer e baixe o emulador dos que faltam.', other: 'Encontramos {n} consoles neste PC. Ligue os que você quer e baixe o emulador dos que faltam.' }, { n: found.length }) : t({ one: 'Encontramos 1 console neste PC. Ligue os que você quer e aponte o que faltar.', other: 'Encontramos {n} consoles neste PC. Ligue os que você quer e aponte o que faltar.' }, { n: found.length }))
        : can ? t('Ligue os consoles que você tem e o Orbitals baixa os emuladores para você.') : t('Não encontramos emuladores neste PC. Aponte o emulador e a pasta de jogos de cada console que você tem.');
      const toggle = showAll ? t('Mostrar menos consoles') : t('Mostrar todos os consoles ({n})', { n: consoles.length });
      const missing = wanted().length;
      return {
        body: `<h1>${t('Seus jogos e emuladores')}</h1>
          <p class="lead">${lead}</p>
          ${can ? `<div class="fko-dl"><div class="grow"><b>${t('Baixar para mim')}</b><div class="st">${t('Da fonte oficial de cada emulador, para')} <span data-onb-root>${esc(dl.root)}</span></div></div>
            <button type="button" class="fko-btn" data-onb="root" ${fx('onb-dl', 'onb-root', t('ok:Trocar pasta'))}>${t('Trocar pasta')}</button>
            <button type="button" class="fko-btn primary" data-onb="getall" ${missing ? '' : 'disabled'} ${fx('onb-dl', 'onb-getall', t('ok:Baixar emuladores'))}>${missing ? t({ one: 'Baixar 1 emulador', other: 'Baixar {n} emuladores' }, { n: missing }) : t('Nada para baixar')}</button></div>
          <p class="lead" style="font-size:14px">${t('PS2, PS3 e Switch também pedem arquivos do seu próprio console (BIOS e firmware). O Orbitals não baixa esses arquivos.')}</p>`
          : `<div class="fko-note">${ICON.mouse}<div><b>${t('Aponte os emuladores que já estão no PC')}</b><span>${t('Dá para mudar tudo depois em Configurações.')}</span></div></div>`}
          <ul class="fko-cons">${list.map(conRow).join('')}</ul>
          ${rest.length ? `<button type="button" class="fko-link" data-onb="all" ${fx('onb-form', 'onb-all', 'ok:' + toggle)}>${toggle}</button>` : ''}
          <p class="fko-msg" role="status"></p>`,
        foot: foot({ extra: `<button type="button" class="fko-btn" data-onb="redetect" ${fx('onb-foot', 'onb-redetect', t('ok:Procurar de novo'))}>${t('Procurar de novo')}</button>` })
      };
    },
    stores: () => ({
      body: `<h1>${t('Jogos de PC')}</h1>
        <p class="lead">${t('Os jogos instalados por estas lojas entram na biblioteca sozinhos. Desligue as que você não usa.')}</p>
        <ul class="fko-cons">${STORES.map(([id, label]) => `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!stores[id]}" aria-label="${esc(label)}" data-store="${id}" ${fx('onb-stores', 'onb-st-' + id, t('ok:Ligar ou desligar'))}></button>
          <div><div class="nm">${esc(label)}</div>${id === 'steam' ? `<div class="st${stores.steamPath ? ' ok' : ''}">${stores.steamPath ? t('Encontrada em {p}', { p: esc(stores.steamPath) }) : t('Não encontrada neste PC')}</div>` : ''}</div><span></span></li>`).join('')}</ul>
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),
    recomp: () => {
      const found = !!(recompSt && recompSt.launcher && recompSt.launcher.found);
      return {
        body: `<h1>${t('Recompilações')}</h1>
          <p class="lead">${t('Recompilações são jogos antigos refeitos para rodar direto no PC, sem emulador. O RecompLauncher instala e atualiza esses jogos, e o Orbitals mostra todos na biblioteca.')}</p>
          <ul class="fko-cons"><li><span></span><div><div class="nm">RecompLauncher</div><div class="st${found ? ' ok' : ''}">${found ? t('Encontrado neste PC') + (recompSt.launcher.games ? ' · ' + t({ one: '1 jogo', other: '{n} jogos' }, { n: recompSt.launcher.games }) : '') : t('Ainda não está neste PC')}</div></div>
            <div class="acts">${found ? '' : `<button type="button" class="fko-btn" data-onb="recomp-get" ${fx('onb-recomp', 'onb-recomp-get', t('ok:Abrir a página oficial'))}>${t('Baixar')}</button>`}
            <button type="button" class="fko-btn" data-onb="recomp-have" ${fx('onb-recomp', 'onb-recomp-have', t('ok:Apontar o RecompLauncher'))}>${found ? t('Trocar') : t('Já tenho')}</button></div></li></ul>
          <p class="lead" style="font-size:14px">${found ? t('Os jogos dele já entram na biblioteca.') : t('Baixar abre a página oficial dele no GitHub. Depois de instalado, o Orbitals encontra sozinho. Se você não usa, é só continuar.')}</p>
          <p class="fko-msg" role="status"></p>`,
        foot: foot({ next: found ? t('Continuar') : t('Continuar sem ele') })
      };
    },
    features: () => ({
      body: `<h1>${t('O que o Orbitals faz por você')}</h1>
        <p class="lead">${t('Já vem tudo ligado. Desligue o que não quiser. Dá para mudar depois em Configurações.')}</p>
        <ul class="fko-cons">${FEATS.map(([id, label, text]) => `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!feats[id]}" aria-label="${esc(label)}" data-feat="${id}" ${fx('onb-feats', 'onb-ft-' + id, t('ok:Ligar ou desligar'))}></button>
          <div style="min-width:0"><div class="nm">${esc(label)}</div><div class="st">${esc(text)}</div></div><span></span></li>`).join('')}</ul>
        <div class="fko-sec">${t('Iniciar como console')}</div>
        <ul class="fko-cons"><li><button type="button" class="fko-tg" role="switch" aria-checked="${!!feats.boot}" aria-label="${t('Iniciar como console')}" data-feat="boot" ${fx('onb-feats', 'onb-ft-boot', t('ok:Ligar ou desligar'))}></button>
          <div style="min-width:0"><div class="nm">${t('Ligar o PC direto no Orbitals')}</div><div class="st">${t('O Windows abre no Orbitals em vez da Área de Trabalho, como um console. Para entrar na Área de Trabalho, segure Shift ao entrar no Windows ou escolha Modo Desktop no Guia.')}</div></div><span></span></li></ul>
        ${bootAsk ? `<div class="fko-boot" role="alertdialog" aria-label="${t('Confirmar Iniciar como console')}"><b>${t('Ligar o PC direto no Orbitals?')}</b>
          <div class="st">${t('Vale a partir da próxima vez que você entrar no Windows. Para desfazer, desligue aqui ou em Configurações.')}</div>
          <div class="fko-row"><button type="button" class="fko-btn primary" data-onb="boot-yes" ${fx('onb-boot', 'onb-boot-yes', t('ok:Confirmar'))}>${t('Sim, ligar')}</button><button type="button" class="fko-btn" data-onb="boot-no" ${fx('onb-boot', 'onb-boot-no', t('ok:Cancelar'))}>${t('Agora não')}</button></div></div>` : ''}
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),
    done: sum => ({
      body: `<h1>Tudo pronto, ${esc(me.name || 'jogador')}</h1>
        <p class="lead">${t('Agora o Orbitals vai para a tela cheia. Pegue o controle.')}</p>
        <div class="fko-sum">
          <div><b>${sum.accounts}</b><span>${sum.accounts === 1 ? 'conta' : 'contas'}</span></div>
          <div><b>${sum.consoles}</b><span>${sum.consoles === 1 ? t('console com emulador') : t('consoles com emulador')}</span></div>
          <div><b>${sum.games}</b><span>${sum.games === 1 ? t('jogo encontrado') : t('jogos encontrados')}</span></div>
        </div>
        <p class="lead" style="font-size:14px">${t('Tudo isso dá para mudar depois em Configurações. Para voltar à janela, use Modo Desktop no Guia.')}</p>
        <p class="fko-msg" role="status"></p>`,
      foot: foot({ noBack: true, next: t('Ir para o Console'), nextId: 'finish' })
    })
  };

  const hasSomething = id => { const g = games[id]; return !!(g && (g.emulator || g.romDirs.length)); };
  const shortPath = p => { const parts = String(p || '').split(/[\\/]/).filter(Boolean); return parts.length > 3 ? '…\\' + parts.slice(-2).join('\\') : String(p || ''); };
  const canGet = id => !!(dl && dl.supported && bySys[id]);
  const srcName = src => ((dl && dl.items.find(i => i.id === src)) || {}).name || 'emulador';
  const STAGE = { resolve: t('Procurando a versão mais nova…'), extract: t('Extraindo…'), wait: t('Na fila para baixar') };
  function rowStatus(c) {
    const g = games[c.id], emu = esc(c.emulatorName || 'emulador');
    const dirs = g.romDirs.length ? ` · ${t({ one: '1 pasta de jogos', other: '{n} pastas de jogos' }, { n: g.romDirs.length })}` : ' · ' + t('sem pasta de jogos');
    const job = bySys[c.id] && jobs[bySys[c.id]];
    if (!g.emulator && job) {
      if (job.err) return { cls: ' err', text: esc(job.err) };
      return { cls: '', text: job.stage === 'download' ? t('Baixando {x}', { x: esc(srcName(bySys[c.id])) }) + (job.pct ? ` · ${job.pct}%` : '…') : STAGE[job.stage] || t('Baixando…') };
    }
    return { cls: g.emulator ? ' ok' : '', text: (g.emulator ? t('{emu} em {p}', { emu, p: esc(shortPath(g.emulator)) }) : t('Sem emulador ({emu})', { emu })) + dirs };
  }
  // the consoles switched on with no emulator yet that can get one: one download per emulator (Dolphin serves GameCube and Wii)
  function wanted() {
    const out = [];
    for (const c of consoles) {
      const g = games[c.id], src = bySys[c.id];
      if (g && g.enabled && !g.emulator && canGet(c.id) && !(jobs[src] && !jobs[src].err) && !out.includes(src)) out.push(src);
    }
    return out;
  }
  function paintRows(src) {
    for (const c of consoles) {
      if (bySys[c.id] !== src) continue;
      const el = $(`[data-st="${c.id}"]`);
      if (!el) continue;
      const st = rowStatus(c);
      el.className = 'st' + st.cls;
      el.innerHTML = st.text;
    }
  }
  async function loadDl() {
    if (dl) return;
    const f = api();
    if (!f || !f.emuDlList) { dl = { supported: false, root: '', items: [] }; return; }
    dl = await f.emuDlList().catch(e => { console.warn('[fork:onboarding] lista de emuladores falhou:', e.message); return { supported: false, root: '', items: [] }; });
    bySys = {};
    for (const it of dl.items) for (const id of it.systems) bySys[id] = it.id;
    if (f.onEmuDlProgress && !offProgress) offProgress = f.onEmuDlProgress(p => {
      if (!p || !jobs[p.id] || jobs[p.id].err || p.stage === 'error' || p.stage === 'done') return;
      Object.assign(jobs[p.id], { stage: p.stage, pct: p.pct || 0 });
      paintRows(p.id);
    });
  }
  // one download at a time; the page stays usable meanwhile and each row shows how its emulator is doing
  function enqueue(src, sysId) {
    if (jobs[src] && !jobs[src].err) return;
    jobs[src] = { stage: 'wait', pct: 0, err: '', want: new Set([...(jobs[src] && jobs[src].want) || [], sysId].filter(Boolean)) };
    queue.push(src);
    if (queue.length === 1) pump();
  }
  async function pump() {
    while (queue.length) {
      const src = queue[0];
      try {
        const r = await api().emuDlGet(src);
        // the downloaded program goes to every console it serves that has none yet; the ones asked for are switched on
        for (const id of r.systems) {
          const g = games[id];
          if (!g || g.emulator) continue;
          if (src !== 'retroarch' || jobs[src].want.has(id) || g.enabled) g.emulator = r.exe;
          if (jobs[src].want.has(id)) Object.assign(g, { enabled: true, touched: true });
        }
        if (src === 'retroarch') gotRetro = true;
        delete jobs[src];
      } catch (e) {
        jobs[src].err = (e && e.message ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : t('O download falhou.'));
        console.warn('[fork:onboarding] download', src, 'falhou:', e && e.message);
      }
      queue.shift();
      if (step === 'games' && !busy) await show('games').catch(e => console.warn('[fork:onboarding] tela não atualizou:', e.message));
      else if (step === 'games') paintRows(src);
    }
  }
  function getOne(id) {
    const g = games[id];
    Object.assign(g, { enabled: true, touched: true });
    enqueue(bySys[id], id);
    return show('games');
  }
  function getAll() {
    for (const src of wanted()) enqueue(src, '');
    // the consoles that asked for it count as asked for (RetroArch only takes the switched-on retro consoles)
    for (const c of consoles) { const src = bySys[c.id]; if (jobs[src] && games[c.id].enabled && !games[c.id].emulator) jobs[src].want.add(c.id); }
    return show('games');
  }
  async function chooseRoot() {
    const r = await api().emuDlChooseRoot();
    if (r && !r.canceled) { dl.root = r.root; const el = $('[data-onb-root]'); if (el) el.textContent = r.root; }
  }
  function conRow(c) {
    const g = games[c.id];
    const emu = esc(c.emulatorName || 'emulador');
    const st = rowStatus(c);
    const src = bySys[c.id], job = src && jobs[src];
    const get = !g.emulator && canGet(c.id) ? `<button type="button" class="fko-btn" data-get="${esc(c.id)}" ${job && !job.err ? 'disabled' : ''} ${fx('onb-cons', 'onb-get-' + c.id, t('ok:Baixar emulador'))}>${job && job.err ? t('Tentar de novo') : esc(t('Baixar {nome}', { nome: srcName(src) }))}</button>` : '';
    return `<li class="${g.enabled ? '' : 'off'}"><button type="button" class="fko-tg" role="switch" aria-checked="${g.enabled}" aria-label="${t('{x} na biblioteca', { x: esc(c.name) })}" data-con="${esc(c.id)}" ${fx('onb-cons', 'onb-con-' + c.id, t('ok:Ligar ou desligar'))}></button>
      <div style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="st${st.cls}" data-st="${esc(c.id)}" title="${esc(g.emulator || '')}">${st.text}</div></div>
      <div class="acts">${get}<button type="button" class="fko-btn" data-emu="${esc(c.id)}" ${fx('onb-cons', 'onb-emu-' + c.id, t('ok:Apontar emulador'))}>${g.emulator ? t('Trocar emulador') : get ? t('Já tenho') : t('Apontar emulador')}</button>
      <button type="button" class="fko-btn" data-dir="${esc(c.id)}" ${fx('onb-cons', 'onb-dir-' + c.id, t('ok:Adicionar pasta'))}>${t('Pasta de jogos')}</button></div></li>`;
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
    if (queue.length) throw new Error(t('Espere os downloads terminarem para continuar.'));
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
    await afterDownloads();
  }
  // RetroArch needs each retro console's core (main/racores.js, the same Settings uses), and "Configurar para mim" runs
  // on the emulators (main/emusetup.js: a freshly downloaded one is set up the first time it opens)
  async function afterDownloads() {
    const b = bs(), took = Object.values(games).some(g => dl && dl.root && g.enabled && g.emulator && g.emulator.toLowerCase().startsWith(dl.root.toLowerCase()));
    if (!took) return;
    const fails = [];
    if (gotRetro && b.getCore) {
      for (const c of consoles) {
        const g = games[c.id];
        if (bySys[c.id] !== 'retroarch' || !g.enabled || !/retroarch\.exe$/i.test(g.emulator || '')) continue;
        busyView(t('Baixando o núcleo do RetroArch para {x}…', { x: c.name }));
        await b.getCore(c.id).catch(e => { fails.push(c.name); console.warn('[fork:onboarding] núcleo', c.id, 'falhou:', e.message); });
      }
    }
    if (b.emuSetupAuto) {
      busyView(t('Configurando os emuladores…'));
      const r = await b.emuSetupAuto().catch(e => { console.warn('[fork:onboarding] configurar para mim falhou:', e.message); return null; });
      if (r) console.log('[fork:onboarding] configurar para mim:', JSON.stringify({ agora: r.done, depois: r.later, mantidos: r.left }));
    }
    if (fails.length) console.warn('[fork:onboarding] sem núcleo:', fails.join(', '));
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
    busyView(t('Montando sua biblioteca…'));
    const t0 = performance.now();
    if (window.Shelf && window.Shelf.refresh) await window.Shelf.refresh(true);
    console.log(`[fork:onboarding] biblioteca montada em ${Math.round(performance.now() - t0)} ms`);
  }

  async function loadRecomp() {
    recompSt = await api().recompState().catch(e => { console.warn('[fork:onboarding] recompilações:', e.message); return null; });
  }
  async function pickRecomp() {
    const r = await api().recompPickLauncher();
    if (r && !r.canceled) { await loadRecomp(); await show('recomp'); }
  }
  // D8: new installs come with everything on; "Refazer" starts from how things are now. Iniciar como console starts off (D9)
  async function loadFeats() {
    if (feats) return;
    const f = api();
    const safe = p => (p ? p.catch(e => { console.warn('[fork:onboarding] estado:', e.message); return null; }) : Promise.resolve(null));
    const [cap, dc, cb] = await Promise.all([safe(f.capturesGetConfig && f.capturesGetConfig()), safe(f.discordState && f.discordState()), safe(f.consoleBootState && f.consoleBootState())]);
    const cbc = (cb && cb.config) || {};
    const st = await f.onboardingStatus().catch(() => ({}));
    feats = st && st.redo
      ? { vault: true, ach: true, cap: !!(cap && cap.autoCaptureEnabled), discord: !!(dc && dc.enabled), boost: cbc.gameBoostEnabled !== false, boot: !!cbc.shellBootEnabled }
      : { vault: true, ach: true, cap: true, discord: true, boost: true, boot: !!cbc.shellBootEnabled };
    feats.bootWas = feats.boot;
  }
  async function saveFeats() {
    const f = api(), fails = [];
    const tryIt = (name, p) => (p ? p.catch(e => { fails.push(name); console.warn('[fork:onboarding]', name, e.message); }) : null);
    const cb = { gameBoostEnabled: !!feats.boost, highPerfPowerPlan: !!feats.boost };
    if (feats.boot !== feats.bootWas) cb.shellBootEnabled = !!feats.boot; // only a real change touches Windows' sign-in
    await Promise.all([
      tryIt('conquistas', f.achievementsSaveSettings && f.achievementsSaveSettings({ tracking: !!feats.ach, toastEnabled: !!feats.ach })),
      tryIt('captura automática', f.capturesSaveConfig && f.capturesSaveConfig({ autoCaptureEnabled: !!feats.cap })),
      tryIt('Discord', f.discordSetConfig && f.discordSetConfig({ enabled: !!feats.discord })),
      tryIt('desempenho e início', f.consoleBootSaveConfig && f.consoleBootSaveConfig(cb))
    ]);
    if (fails.length) throw new Error(t('Não deu para salvar: {x}. Tente de novo.', { x: fails.join(', ') }));
    feats.bootWas = feats.boot;
    // the save backup scans every game's saves: it runs behind, the onboarding does not wait for it
    if (feats.vault && f.saveVaultAutoAllDetected) f.saveVaultAutoAllDetected()
      .then(r => console.log('[fork:onboarding] backup automático ligado em', r && r.enabled, 'jogos'))
      .catch(e => console.warn('[fork:onboarding] backup automático:', e.message));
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
    if (!name) throw new Error(t('Digite um nome para continuar.'));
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
    if (box) box.innerHTML = `${side()}<div class="fko-main"><div class="fko-body"><div class="fko-inner"><h1>${t('Um instante')}</h1><p class="fko-wait" role="status">${esc(text)}</p></div></div></div>`;
  }
  async function show(id) {
    step = id;
    const f = api();
    f.onboardingStep(id).catch(e => console.warn('[fork:onboarding] etapa não salva:', e.message));
    let page;
    if (id === 'you') { await loadMe(); page = pages.you(); }
    else if (id === 'accounts') page = pages.accounts(await f.profilesList());
    else if (id === 'games' || id === 'stores') {
      if (!games) { busyView(t('Procurando emuladores e jogos neste PC…')); await detectGames(); }
      await loadDl();
      page = pages[id]();
    }
    else if (id === 'recomp') { if (!recompSt) { busyView(t('Procurando o RecompLauncher…')); await loadRecomp(); } page = pages.recomp(); }
    else if (id === 'features') { await loadFeats(); page = pages.features(); }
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
    try { await fn(); } catch (e) { say(e.message || t('Algo deu errado. Tente de novo.')); console.warn('[fork:onboarding]', e.message); }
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
    if (step === 'stores') { await saveStores(); return show('recomp'); }
    if (step === 'recomp') return show('features');
    if (step === 'features') { if (bootAsk) throw new Error('Confirme ou cancele o Iniciar como console.'); await saveFeats(); return show('done'); }
  }
  async function pickEmu(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'file', title: t('Emulador de {x}', { x: c ? c.name : id }) });
    if (!p) return;
    Object.assign(games[id], { emulator: p, enabled: true, touched: true });
    await show('games');
  }
  async function pickDir(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'folder', title: t('Pasta de jogos de {x}', { x: c ? c.name : id }) });
    if (!p) return;
    const g = games[id];
    if (!g.romDirs.some(d => d.toLowerCase() === p.toLowerCase())) g.romDirs.push(p);
    Object.assign(g, { enabled: true, touched: true });
    await show('games');
  }

  async function addAccount() {
    const input = $('#fkoAcc');
    const name = (input && input.value || '').trim();
    if (!name) throw new Error(t('Digite o nome da pessoa.'));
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
      else if (act === 'redetect') run(async () => { busyView(t('Procurando de novo…')); await detectGames(); await show('games'); });
      else if (act === 'finish') run(finish);
      else if (act === 'recomp-get') run(() => api().recompDownloadPage());
      else if (act === 'recomp-have') run(pickRecomp);
      else if (act === 'boot-yes') { feats.boot = true; bootAsk = false; run(() => show('features')); }
      else if (act === 'boot-no') { bootAsk = false; run(() => show('features')); }
      else if (act === 'root') run(chooseRoot);
      else if (act === 'getall') run(getAll);
    }));
    back.querySelectorAll('[data-con]').forEach(btn => btn.addEventListener('click', () => {
      const g = games[btn.getAttribute('data-con')];
      g.enabled = !g.enabled;
      g.touched = true;
      btn.setAttribute('aria-checked', String(g.enabled));
      btn.closest('li').classList.toggle('off', !g.enabled);
      const all = $('[data-onb="getall"]'), n = wanted().length;
      if (all) { all.disabled = !n; all.textContent = n ? t({ one: 'Baixar 1 emulador', other: 'Baixar {n} emuladores' }, { n }) : t('Nada para baixar'); }
    }));
    back.querySelectorAll('[data-feat]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-feat');
      // D9: turning "Iniciar como console" on asks first; off is at once
      if (id === 'boot' && !feats.boot) { bootAsk = true; run(() => show('features')); return; }
      feats[id] = !feats[id];
      if (id === 'boot') bootAsk = false;
      btn.setAttribute('aria-checked', String(!!feats[id]));
    }));
    back.querySelectorAll('[data-store]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-store');
      stores[id] = !stores[id];
      btn.setAttribute('aria-checked', String(stores[id]));
    }));
    back.querySelectorAll('[data-lang]').forEach(btn => btn.addEventListener('click', () => { if (window.FORK_I18N) window.FORK_I18N.set(btn.getAttribute('data-lang')); }));
    back.querySelectorAll('[data-get]').forEach(btn => btn.addEventListener('click', () => run(() => getOne(btn.getAttribute('data-get')))));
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

  function close() { if (back) back._fkClose(); if (offProgress) { offProgress(); offProgress = null; } }

  async function reopen(id) {
    if (back && back.isConnected) return show(id);
    css();
    back = window.FORK_MODAL.open({ className: 'fko-backdrop', ariaLabel: t('Configuração inicial do Orbitals'), html: '<section class="fko" role="document"></section>', onAction: act => (act === 'back' ? prev() : false), onClose: () => { back = null; } });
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
    // the games were saved already (setupDone comes with Lojas de PC): a restart midway goes on from Recompilações. "Refazer"
    // (st.redo) walks every step again, filled in
    if (st && st.setupDone && !st.redo && idx(id) < idx('recomp')) id = 'recomp';
    await reopen(id);
    return true;
  }

  return { open, close };
})();

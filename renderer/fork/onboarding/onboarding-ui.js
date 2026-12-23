'use strict';
// [FORK] Onboarding v2 (docs/ONBOARDING-V2-PLAN.md, slices 1 & 2): the first setup of a new install. It runs in a window,
// with mouse and keyboard (controller works too). Steps: Boas-vindas (idioma + Modo Console/Desktop), Você e a casa
// (perfil + outras contas), Jogos de PC (lojas + pastas locais + RecompLauncher), Consoles e emuladores (detect + official
// downloads), Contas e Nuvem (Orbitals Hub, Steam Web API, RetroAchievements), Controle e Extras (botões, Guia R3, saves,
// conquistas + estilo, capturas + pasta, Discord, Game Boost, Iniciar como console, Atalhos) e Pronto (abre no modo
// escolhido). Loaded on demand by FORK_HUB.startOnboarding; state lives in onboarding.json (main/fork/onboarding.js).
window.FORK_ONBOARDING = (() => {
  const esc = window.FORK_ESC;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bs = () => window.boxshelf || null;
  const AVATARS = Array.from({ length: 64 }, (_, i) => `fork/avatars/avatar-${String(i + 1).padStart(2, '0')}.png`);
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const STEPS = [
    ['welcome', t('Boas-vindas')],
    ['you', t('Você')],
    ['pc', t('Jogos de PC')],
    ['consoles', t('Consoles')],
    ['accounts', t('Contas e Nuvem')],
    ['extras', t('Controle e Extras')],
    ['tour', t('Conheça o Orbitals')],
    ['done', t('Pronto')]
  ];
  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
    mouse: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    tv: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    desk: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10M12 16v4"/></svg>'
  };

  let back = null, step = 'welcome', busy = false;
  let startMode = 'desktop'; // 'desktop' | 'console'. Desktop é o padrão (dono, 14/12/2026)
  let me = { id: '', name: '', avatar: AVATARS[0] }, accList = { accounts: [], active: '' };
  // PC & consoles state
  let games = null, consoles = [], showAll = false, stores = null, localSt = null, recompSt = null;
  // official emulator downloads
  let dl = null, bySys = {}, jobs = {}, queue = [], offProgress = null, gotRetro = false;
  // accounts & cloud (slice 2)
  let cloudSt = null, steamSt = null, raSt = null, accMsg = { steam: '', ra: '' };
  // controller, features, shortcuts & console boot (slice 2)
  let feats = null, bootAsk = false, shortcutsSt = null, shortcutsDone = false;

  const STORES = [['steam', 'Steam'], ['epic', 'Epic Games'], ['gog', 'GOG'], ['xbox', 'Xbox (PC)'], ['ea', 'EA app'], ['ubisoft', 'Ubisoft Connect']];
  const PAD_BUTTONS = [['auto', t('Do meu controle')], ['xbox', 'Xbox (A B X Y)'], ['ps', t('PlayStation (formas)')], ['nintendo', 'Nintendo (B A Y X)']];
  const TOAST_STYLES = [['card', t('Cartão')], ['xbox', 'Xbox'], ['glass', t('Vidro')], ['compact', t('Compacto')]];
  const FEATS = [
    ['vault', t('Backup automático de saves'), t('Ao fechar um jogo, guarda uma cópia dos saves dele no Memory Card. Cada cópia ocupa poucos MB.')],
    ['ach', t('Conquistas com aviso'), t('Acompanha suas conquistas e mostra um aviso por cima do jogo quando você ganha uma.')],
    ['cap', t('Captura automática'), t('Tira um print a cada 30 minutos de jogo e guarda na galeria de Capturas (uns 2 MB por print).')],
    ['discord', t('Status no Discord'), t('Mostra no Discord o jogo que você está jogando, com o Discord aberto no PC.')],
    ['boost', t('Desempenho durante o jogo'), t('Liga o plano de energia de alto desempenho enquanto você joga e volta ao normal ao fechar.')]
  ];

  function css() {
    if (document.getElementById('fkOnbCss')) return;
    const lk = document.createElement('link');
    lk.id = 'fkOnbCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/onboarding/onboarding.css';
    document.head.appendChild(lk);
  }

  const idx = id => STEPS.findIndex(s => s[0] === id);
  const fx = (group, id, hints) => `data-fx data-fx-group="${group}" data-fx-id="${id}"${hints ? ` data-fx-hints="${hints}"` : ''}`;
  const $ = sel => back && back.querySelector(sel);
  const say = msg => { const m = $('.fko-msg'); if (m) m.textContent = msg || ''; };
  const safe = p => (p ? Promise.resolve(p).catch(e => { console.warn('[fork:onboarding]', e && e.message); return null; }) : Promise.resolve(null));

  function side() {
    const cur = idx(step);
    return `<aside class="fko-side"><div class="fko-brand">Orbitals</div><ol class="fko-steps">${STEPS.map(([, label], i) =>
      `<li class="${i === cur ? 'on' : ''}${i < cur ? ' ok' : ''}"${i === cur ? ' aria-current="step"' : ''}><span class="n">${i < cur ? ICON.check : i + 1}</span>${esc(label)}</li>`).join('')}</ol></aside>`;
  }

  function foot({ backLabel = t('Voltar'), next = t('Continuar'), nextId = 'next', noBack = false, extra = '' } = {}) {
    return `<footer class="fko-foot">${noBack ? '' : `<button type="button" class="fko-btn" data-onb="back" ${fx('onb-foot', 'onb-back', t('ok:Voltar'))}>${esc(backLabel)}</button>`}
      <span class="grow"></span>${extra}<button type="button" class="fko-btn primary" data-onb="${nextId}" ${fx('onb-foot', 'onb-next', 'ok:' + next)} data-fx-default>${esc(next)}</button></footer>`;
  }

  function langPick() {
    const I = window.FORK_I18N; if (!I) return '';
    return `<div class="fko-lang" role="group" aria-label="${esc(t('Idioma'))}"><span class="lbl">${esc(t('Idioma'))}</span>${I.langs().map(l =>
      `<button type="button" class="fko-btn" lang="${l.id}" data-lang="${l.id}" aria-pressed="${l.id === I.current()}" ${fx('onb-lang', 'onb-lang-' + l.id, 'ok:' + l.name)}>${esc(l.name)}</button>`).join('')}</div>`;
  }

  // ---------- the steps ----------
  const pages = {
    welcome: () => ({
      body: `<h1>${esc(t('Bem-vindo ao Orbitals'))}</h1>
        <p class="lead">${esc(t('Em poucos minutos sua biblioteca, suas contas e seu controle ficam prontos.'))}</p>
        ${langPick()}
        <span class="fko-label">${esc(t('Como você prefere abrir o Orbitals?'))}</span>
        <div class="fko-modes" role="group" aria-label="${esc(t('Modo de abertura'))}">
          <button type="button" class="fko-mode" data-mode="console" aria-pressed="${startMode === 'console'}" ${fx('onb-mode', 'onb-mode-console', t('ok:Escolher Modo Console'))}>
            ${ICON.tv}<div><b>${esc(t('Modo Console'))}</b><span>${esc(t('Tela cheia pensada para TV, portátil e controle.'))}</span></div>
          </button>
          <button type="button" class="fko-mode" data-mode="desktop" aria-pressed="${startMode === 'desktop'}" ${fx('onb-mode', 'onb-mode-desktop', t('ok:Escolher Modo Desktop'))}>
            ${ICON.desk}<div><b>${esc(t('Modo Desktop'))}</b><span>${esc(t('Janela pensada para monitor, mouse e teclado.'))}</span></div>
          </button>
        </div>
        <div class="fko-note">${ICON.mouse}<div><b>${esc(t('Recomendamos mouse e teclado agora'))}</b><span>${esc(t('Vamos escolher pastas e digitar nomes, e com o mouse é bem mais rápido. Você pode trocar de modo quando quiser.'))}</span></div></div>
        <ol class="fko-list">
          <li><span class="n">1</span>${esc(t('Seu perfil e quem mais joga na casa'))}</li>
          <li><span class="n">2</span>${esc(t('Jogos de PC, pastas locais, recompilações e emuladores'))}</li>
          <li><span class="n">3</span>${esc(t('Contas opcionais: Nuvem, Steam e RetroAchievements'))}</li>
          <li><span class="n">4</span>${esc(t('Controle, saves, capturas e o que o Orbitals faz enquanto você joga'))}</li>
        </ol>`,
      foot: foot({ noBack: true, next: t('Começar') })
    }),

    you: () => ({
      body: `<h1>${t('Quem vai jogar?')}</h1>
        <p class="lead">${t('Esse nome e esse avatar aparecem no seu perfil. Se mais alguém joga neste PC, você também pode adicionar abaixo.')}</p>
        <div class="fko-me"><img data-onb-me src="${esc(me.avatar)}" alt=""><div style="flex:1">
          <label class="fko-label" for="fkoName">${t('Seu nome')}</label>
          <input id="fkoName" class="fko-input" maxlength="32" autocomplete="off" placeholder="${esc(t('Por exemplo, Maycon'))}" value="${esc(me.name)}" ${fx('onb-form', 'onb-name')}>
        </div></div>
        <span class="fko-label">${t('Escolha um avatar')}</span>
        <div class="fko-av" role="group" aria-label="${t('Avatares')}">${AVATARS.map((src, i) =>
          `<button type="button" data-av="${esc(src)}" aria-pressed="${src === me.avatar}" aria-label="Avatar ${i + 1}" ${fx('onb-av', 'onb-av-' + i, t('ok:Escolher avatar'))}><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
        <div class="fko-sec">${t('Mais alguém joga aqui? (opcional)')}</div>
        <p class="fko-sub">${t('Cada conta tem suas horas, capturas, saves e favoritos. Os jogos são de todos.')}</p>
        ${accList.accounts.length > 1 ? `<ul class="fko-acc">${accList.accounts.map(a => `<li><img src="${esc(a.avatar)}" alt=""><span>${esc(a.name)}</span><span class="tag">${a.id === accList.active ? t('Você') : ''}</span></li>`).join('')}</ul>` : ''}
        ${accList.accounts.length < 8 ? `<div class="fko-row"><input id="fkoAcc" class="fko-input" maxlength="32" autocomplete="off" placeholder="${t('Nome de outra pessoa (ex.: Mariana)')}" ${fx('onb-form', 'onb-acc-name')}>
          <button type="button" class="fko-btn" data-onb="add" ${fx('onb-form', 'onb-acc-add', t('ok:Adicionar conta'))}>${ICON.plus}${t('Adicionar')}</button></div>` : `<p class="fko-sub">${t('Chegou ao máximo de 8 contas.')}</p>`}
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),

    pc: () => {
      const pastas = (localSt && Array.isArray(localSt.pastas)) ? localSt.pastas : [];
      const rFound = !!(recompSt && recompSt.launcher && recompSt.launcher.found);
      return {
        body: `<h1>${t('Jogos de PC')}</h1>
          <p class="lead">${t('Os jogos das suas lojas entram sozinhos. Você também pode apontar pastas de jogos locais e o RecompLauncher.')}</p>
          <div class="fko-sec">${t('Lojas de PC')}</div>
          <ul class="fko-cons">${STORES.map(([id, label]) => `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!stores[id]}" aria-label="${esc(label)}" data-store="${id}" ${fx('onb-stores', 'onb-st-' + id, t('ok:Ligar ou desligar'))}></button>
            <div style="min-width:0"><div class="nm">${esc(label)}</div>${id === 'steam' ? `<div class="st${stores.steamPath ? ' ok' : ''}">${stores.steamPath ? t('Encontrada em {p}', { p: esc(stores.steamPath) }) : t('Não encontrada neste PC')}</div>` : contaSt(id)}</div>${contaBtn(id)}</li>`).join('')}</ul>
          <div class="fko-sec">${t('Jogos locais (fora das lojas)')}</div>
          <p class="fko-sub">${t('Pastas onde ficam jogos instalados por fora. Jogo novo copiado ali aparece sozinho na biblioteca.')}</p>
          <ul class="fko-cons">${pastas.length ? pastas.map(p => `<li><span></span><div style="min-width:0"><div class="nm">${esc(shortPath(p))}</div><div class="st ok">${t('Pasta monitorada')}</div></div><span></span></li>`).join('')
            : `<li><span></span><div style="min-width:0"><div class="nm">${t('Nenhuma pasta local ainda')}</div><div class="st">${t('Opcional: dá para adicionar depois em Configurações.')}</div></div><div class="acts"><button type="button" class="fko-btn" data-onb="local-add" ${fx('onb-local', 'onb-local-add', t('ok:Adicionar pasta'))}>${ICON.plus}${t('Adicionar pasta')}</button></div></li>`}</ul>
          ${pastas.length ? `<div class="fko-row" style="margin-bottom:14px"><button type="button" class="fko-btn" data-onb="local-add" ${fx('onb-local', 'onb-local-add', t('ok:Adicionar pasta'))}>${ICON.plus}${t('Adicionar outra pasta')}</button></div>` : ''}
          <div class="fko-sec">${t('Recompilações (RecompLauncher)')}</div>
          <p class="fko-sub">${t('Jogos clássicos recompilados para rodar direto no PC, sem emulador.')}</p>
          <ul class="fko-cons"><li><span></span><div style="min-width:0"><div class="nm">RecompLauncher</div><div class="st${rFound ? ' ok' : ''}">${rFound ? t('Encontrado neste PC') + (recompSt.launcher.games ? ' · ' + t({ one: '1 jogo', other: '{n} jogos' }, { n: recompSt.launcher.games }) : '') : t('Ainda não está neste PC')}</div></div>
            <div class="acts">${rFound ? '' : `<button type="button" class="fko-btn" data-onb="recomp-get" ${fx('onb-recomp', 'onb-recomp-get', t('ok:Abrir a página oficial'))}>${t('Baixar')}</button>`}
            <button type="button" class="fko-btn" data-onb="recomp-have" ${fx('onb-recomp', 'onb-recomp-have', t('ok:Apontar o RecompLauncher'))}>${rFound ? t('Trocar') : t('Já tenho')}</button></div></li></ul>
          <p class="fko-msg" role="status"></p>`,
        foot: foot()
      };
    },

    consoles: () => {
      const found = consoles.filter(c => hasSomething(c.id));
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
        body: `<h1>${t('Consoles e emuladores')}</h1>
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

    accounts: () => {
      const hubOk = !!(cloudSt && cloudSt.hasKey);
      const sd = (steamSt && steamSt.config) || {};
      const steamOk = !!(sd.steamId && sd.hasApiKey);
      const ra = raSt || {};
      const raOk = !!(ra.user && ra.key);
      const anyConnected = hubOk || steamOk || raOk;
      return {
        body: `<h1>${t('Contas e Nuvem')}</h1>
          <p class="lead">${t('Tudo aqui é opcional e pode ser configurado depois pelo checklist ou em Configurações.')}</p>
          <div class="fko-card">
            <div class="fko-card-head"><b>${t('Orbitals Hub (Nuvem)')}</b><span class="fko-pill${hubOk ? ' ok' : ''}">${hubOk ? t('Conectado') : t('Opcional')}</span></div>
            <p class="fko-sub">${t('Sincroniza suas sessões e seu progresso entre este PC, portáteis e o painel web usando um código de 6 dígitos ou e-mail.')}</p>
            <div class="fko-row"><button type="button" class="fko-btn" data-onb="cloud-login" ${fx('onb-acc', 'onb-cloud', t('ok:Entrar na conta'))}>${hubOk ? t('Trocar conta ou aparelho') : t('Entrar na conta')}</button></div>
          </div>
          <div class="fko-card">
            <div class="fko-card-head"><b>${t('Conta Steam (Web API)')}</b><span class="fko-pill${steamOk ? ' ok' : ''}">${steamOk ? t('Conectado') : t('Opcional')}</span></div>
            <p class="fko-sub">${t('Libera jogos não instalados na Biblioteca, lista de amigos online no Guia e sincronização de conquistas.')}</p>
            <div class="fko-fields">
              <div><label class="fko-label" for="fkoSteamId">SteamID64</label><input id="fkoSteamId" class="fko-input" value="${esc(sd.steamId || '')}" placeholder="76561198000000000" ${fx('onb-acc', 'onb-steam-id')}></div>
              <div><label class="fko-label" for="fkoSteamKey">${t('Chave da Web API')}</label><input id="fkoSteamKey" type="password" class="fko-input" value="" placeholder="${sd.hasApiKey ? '•••••••• ' + t('salva') : t('Cole a chave')}" ${fx('onb-acc', 'onb-steam-key')}></div>
            </div>
            <div class="fko-row">
              <button type="button" class="fko-btn" data-onb="steam-save" ${fx('onb-acc', 'onb-steam-save', t('ok:Salvar conta Steam'))}>${t('Salvar')}</button>
              <button type="button" class="fko-btn" data-onb="steam-test" ${fx('onb-acc', 'onb-steam-test', t('ok:Testar conexão Steam'))}>${t('Testar conexão')}</button>
              ${accMsg.steam ? `<span class="fko-sub" style="margin:0">${esc(accMsg.steam)}</span>` : ''}
            </div>
          </div>
          <div class="fko-card">
            <div class="fko-card-head"><b>RetroAchievements</b><span class="fko-pill${raOk ? ' ok' : ''}">${raOk ? t('Conectado') : t('Opcional')}</span></div>
            <p class="fko-sub">${t('Traz suas conquistas de jogos retrô e emuladores. Os avisos durante o jogo também pedem login no próprio emulador.')}</p>
            <div class="fko-fields">
              <div><label class="fko-label" for="fkoRaUser">${t('Usuário')}</label><input id="fkoRaUser" class="fko-input" value="${esc(ra.user || '')}" placeholder="${t('Seu usuário')}" ${fx('onb-acc', 'onb-ra-user')}></div>
              <div><label class="fko-label" for="fkoRaKey">${t('Chave da Web API')}</label><input id="fkoRaKey" type="password" class="fko-input" value="" placeholder="${ra.key ? '•••••••• ' + t('salva') : t('Cole a chave')}" ${fx('onb-acc', 'onb-ra-key')}></div>
            </div>
            <div class="fko-row">
              <button type="button" class="fko-btn" data-onb="ra-save" ${fx('onb-acc', 'onb-ra-save', t('ok:Salvar RetroAchievements'))}>${t('Salvar')}</button>
              <button type="button" class="fko-btn" data-onb="ra-test" ${fx('onb-acc', 'onb-ra-test', t('ok:Testar RetroAchievements'))}>${t('Testar conexão')}</button>
              ${accMsg.ra ? `<span class="fko-sub" style="margin:0">${esc(accMsg.ra)}</span>` : ''}
            </div>
          </div>
          <p class="fko-msg" role="status"></p>`,
        foot: foot({ next: anyConnected ? t('Continuar') : t('Pular por enquanto') })
      };
    },

    extras: () => ({
      body: `<h1>${t('Controle e Extras')}</h1>
        <p class="lead">${t('Ajuste seu controle e escolha o que o Orbitals faz automaticamente. Tudo pode ser mudado depois em Configurações.')}</p>
        <div class="fko-sec">${t('Seu controle')}</div>
        <ul class="fko-cons">
          <li><span></span><div style="min-width:0"><div class="nm">${t('Desenho dos botões')}</div><div class="st">${t('Os símbolos que aparecem nas dicas do Orbitals')}</div></div>
            <div class="acts"><select class="fko-select" data-onb-sel="buttons" aria-label="${t('Desenho dos botões')}">${PAD_BUTTONS.map(([v, l]) => `<option value="${esc(v)}"${v === feats.buttons ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div></li>
          <li><span></span><div style="min-width:0"><div class="nm">${t('Botão que abre o Guia')}</div><div class="st wrap">${t('Escolha o botão do controle (ex.: R3, L3, View, Start+View, LB+RB) e a tecla que abrem o Menu do Guia.')}</div></div>
            <div class="acts"><button type="button" class="fko-btn" data-onb="guide-btn" ${fx('onb-feats', 'onb-guide-btn', t('ok:Configurar botão do Guia'))}>${t('Configurar')}</button></div></li>
        </ul>
        <div class="fko-sec">${t('Enquanto você joga')}</div>
        <ul class="fko-cons">${FEATS.map(([id, label, text]) => `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!feats[id]}" aria-label="${esc(label)}" data-feat="${id}" ${fx('onb-feats', 'onb-ft-' + id, t('ok:Ligar ou desligar'))}></button>
          <div style="min-width:0"><div class="nm">${esc(label)}</div><div class="st wrap">${esc(text)}</div></div>
          ${id === 'ach' ? `<div class="acts"><select class="fko-select" data-onb-sel="toastStyle" aria-label="${t('Estilo do aviso de conquista')}">${TOAST_STYLES.map(([v, l]) => `<option value="${esc(v)}"${v === feats.toastStyle ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` : id === 'cap' ? `<div class="acts"><button type="button" class="fko-btn" data-onb="cap-folder" ${fx('onb-feats', 'onb-cap-folder', t('ok:Escolher pasta de capturas'))}>${feats.capFolder ? esc(shortPath(feats.capFolder)) : t('Pasta das capturas')}</button></div>` : '<span></span>'}</li>`).join('')}</ul>
        <div class="fko-sec">${t('Sistema e Windows')}</div>
        <ul class="fko-cons">
          <li><button type="button" class="fko-tg" role="switch" aria-checked="${!!feats.boot}" aria-label="${t('Iniciar como console')}" data-feat="boot" ${fx('onb-feats', 'onb-ft-boot', t('ok:Ligar ou desligar'))}></button>
            <div style="min-width:0"><div class="nm">${t('Ligar o PC direto no Orbitals')}</div><div class="st wrap">${t('O Windows abre no Orbitals em vez da Área de Trabalho, como um console. Para voltar, segure Shift ao entrar ou use Modo Desktop no Guia.')}</div></div><span></span></li>
          ${shortcutsSt && shortcutsSt.available ? `<li><span></span><div style="min-width:0"><div class="nm">${t('Atalhos do Orbitals')}</div><div class="st${shortcutsDone || (shortcutsSt.has && shortcutsSt.has.desktop && shortcutsSt.has.startMenu) ? ' ok' : ''}">${shortcutsDone || (shortcutsSt.has && shortcutsSt.has.desktop && shortcutsSt.has.startMenu) ? t('Criados na Área de Trabalho e no Menu Iniciar') : t('Cria atalhos na Área de Trabalho e no Menu Iniciar')}</div></div>
            <div class="acts"><button type="button" class="fko-btn" data-onb="shortcuts" ${fx('onb-feats', 'onb-shortcuts', t('ok:Criar atalhos'))}>${t('Criar atalhos')}</button></div></li>` : ''}
        </ul>
        ${bootAsk ? `<div class="fko-boot" role="alertdialog" aria-label="${t('Confirmar Iniciar como console')}"><b>${t('Ligar o PC direto no Orbitals?')}</b>
          <div class="st">${t('Vale a partir da próxima vez que você entrar no Windows. Para desfazer, desligue aqui ou em Configurações.')}</div>
          <div class="fko-row"><button type="button" class="fko-btn primary" data-onb="boot-yes" ${fx('onb-boot', 'onb-boot-yes', t('ok:Confirmar'))}>${t('Sim, ligar')}</button><button type="button" class="fko-btn" data-onb="boot-no" ${fx('onb-boot', 'onb-boot-no', t('ok:Cancelar'))}>${t('Agora não')}</button></div></div>` : ''}
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),

    tour: () => ({
      body: `<h1>${t('Conheça o Orbitals')}</h1>
        <p class="lead">${t('Um resumo rápido do que cada parte faz. Você pode rever isso quando quiser em Configurações.')}</p>
        ${window.FORK_ONBOARDING_TOUR ? window.FORK_ONBOARDING_TOUR.renderCards() : ''}
        <p class="fko-msg" role="status"></p>`,
      foot: foot()
    }),

    done: sum => ({
      body: `<h1>${t('Tudo pronto, {nome}', { nome: esc(me.name || t('jogador')) })}</h1>
        <p class="lead">${startMode === 'console' ? t('Agora o Orbitals vai abrir no Modo Console em tela cheia. Pegue o controle.') : t('Agora o Orbitals vai abrir no Modo Desktop. Você pode ir para o Modo Console quando quiser.')}</p>
        <div class="fko-sum">
          <div><b>${sum.accounts}</b><span>${sum.accounts === 1 ? t('conta') : t('contas')}</span></div>
          <div><b>${sum.consoles}</b><span>${sum.consoles === 1 ? t('console com emulador') : t('consoles com emulador')}</span></div>
          <div><b>${sum.games}</b><span>${sum.games === 1 ? t('jogo encontrado') : t('jogos encontrados')}</span></div>
          <div><b>${sum.connected}</b><span>${sum.connected === 1 ? t('conta conectada') : t('contas conectadas')}</span></div>
        </div>
        <p class="lead" style="font-size:14px">${t('Tudo isso dá para mudar depois em Configurações. O que ficou pendente aparece num checklist rápido no Início.')}</p>
        <p class="fko-msg" role="status"></p>`,
      foot: foot({ noBack: true, next: startMode === 'console' ? t('Ir para o Console') : t('Ir para o Desktop'), nextId: 'finish' })
    })
  };

  // ---------- consoles & downloads helpers ----------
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
      if (step === 'consoles' && !busy) await show('consoles').catch(e => console.warn('[fork:onboarding] tela não atualizou:', e.message));
      else if (step === 'consoles') paintRows(src);
    }
  }

  function getOne(id) {
    Object.assign(games[id], { enabled: true, touched: true });
    enqueue(bySys[id], id);
    return show('consoles');
  }

  function getAll() {
    for (const src of wanted()) enqueue(src, '');
    for (const c of consoles) { const src = bySys[c.id]; if (jobs[src] && games[c.id].enabled && !games[c.id].emulator) jobs[src].want.add(c.id); }
    return show('consoles');
  }

  async function chooseRoot() {
    const r = await api().emuDlChooseRoot();
    if (r && !r.canceled) { dl.root = r.root; const el = $('[data-onb-root]'); if (el) el.textContent = r.root; }
  }

  function conRow(c) {
    const g = games[c.id], st = rowStatus(c), src = bySys[c.id], job = src && jobs[src];
    const get = !g.emulator && canGet(c.id) ? `<button type="button" class="fko-btn" data-get="${esc(c.id)}" ${job && !job.err ? 'disabled' : ''} ${fx('onb-cons', 'onb-get-' + c.id, t('ok:Baixar emulador'))}>${job && job.err ? t('Tentar de novo') : esc(t('Baixar {nome}', { nome: srcName(src) }))}</button>` : '';
    const needDir = g.enabled && g.emulator && !g.romDirs.length;
    const emb = (window.FORK_EMU_HOTKEYS && window.FORK_EMU_HOTKEYS.renderEmblem) ? window.FORK_EMU_HOTKEYS.renderEmblem(c.id, c.name, 'sm') : '';
    return `<li class="${g.enabled ? '' : 'off'}"><button type="button" class="fko-tg" role="switch" aria-checked="${g.enabled}" aria-label="${t('{x} na biblioteca', { x: esc(c.name) })}" data-con="${esc(c.id)}" ${fx('onb-cons', 'onb-con-' + c.id, t('ok:Ligar ou desligar'))}></button>
      <div class="fk-emu-inline-row" style="min-width:0">${emb}<div style="min-width:0"><div class="nm">${esc(c.name)}</div><div class="st${st.cls}" data-st="${esc(c.id)}" title="${esc(g.emulator || '')}">${st.text}</div></div></div>
      <div class="acts">${get}<button type="button" class="fko-btn" data-emu="${esc(c.id)}" ${fx('onb-cons', 'onb-emu-' + c.id, t('ok:Apontar emulador'))}>${g.emulator ? t('Trocar emulador') : get ? t('Já tenho') : t('Apontar emulador')}</button>
      <button type="button" class="fko-btn${needDir ? ' hint-accent' : ''}" data-dir="${esc(c.id)}" ${fx('onb-cons', 'onb-dir-' + c.id, t('ok:Adicionar pasta'))}>${t('Pasta de jogos')}</button></div></li>`;
  }

  // ---------- data load & save ----------
  async function loadStartMode() {
    const b = bs();
    const res = b && b.getConfig ? await safe(b.getConfig()) : null;
    const ui = res && res.config && res.config.ui;
    if (ui && (ui.startModeFromDesktop === 'desktop' || ui.startModeFromDesktop === 'console')) startMode = ui.startModeFromDesktop;
  }

  async function detectPcAndConsoles() {
    const b = bs(), f = api();
    const [res, det, loc, rec, lojas] = await Promise.all([
      b.getConfig(),
      safe(b.detect()),
      safe(f && f.localState && f.localState()),
      safe(f && f.recompState && f.recompState()),
      safe(f && f.lojasState && f.lojasState())
    ]);
    contas = lojas;
    const cfg = res.config;
    localSt = loc;
    recompSt = rec;
    consoles = (res.consoles || []).filter(c => cfg.systems && cfg.systems[c.id]);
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

  // Conta da loja no passo Jogos de PC (IMPORTAR-LOJAS-PLAN D6): opcional, dá para pular
  let contas = null;
  const LC = () => window.FORK_LOJAS_CONTAS;
  const conta = id => (LC() && contas && LC().has(id) ? LC().view(contas, id) : null);
  const contaSt = id => { const v = conta(id); return v ? `<div class="st wrap${v.warn ? ' err' : v.sair ? ' ok' : ''}">${esc(v.sair ? v.sub : t('Entre na conta para ver também o que você não instalou (opcional)'))}</div>` : ''; };
  const contaBtn = id => { const v = conta(id); return v ? `<div class="acts"><button type="button" class="fko-btn" data-conta="${v.act}:${id}" aria-label="${esc(v.btn + ' · ' + v.name)}" ${fx('onb-stores', 'onb-lc-' + id, 'ok:' + v.btn)}>${esc(v.btn)}</button></div>` : '<span></span>'; };
  async function doConta(act, id) {
    say(act === 'entrar' ? t('Termine o login na janela que abriu.') : '');
    const msg = await LC().run(api(), act, id);
    contas = await api().lojasState();
    await show('pc');
    say(msg);
  }

  async function savePc() {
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
    cfg.ui.startModeFromDesktop = startMode;
    cfg.ui.startFullscreen = startMode === 'console';
    cfg.setupDone = true;
    await b.saveConfig(cfg);
  }

  async function saveConsoles() {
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
    busyView(t('Montando sua biblioteca…'), t('Escaneando suas lojas, pastas locais e emuladores. Os jogos vão aparecer em instantes.'));
    const t0 = performance.now();
    if (window.Shelf && window.Shelf.refresh) await window.Shelf.refresh(true);
    console.log(`[fork:onboarding] biblioteca montada em ${Math.round(performance.now() - t0)} ms`);
  }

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

  async function loadAccounts() {
    const f = api(), b = bs();
    const [hub, sd, res] = await Promise.all([
      safe(f && f.hubState && f.hubState()),
      safe(f && f.steamDownloadsState && f.steamDownloadsState({ force: true })),
      safe(b && b.getConfig && b.getConfig())
    ]);
    cloudSt = hub || {};
    steamSt = sd || {};
    raSt = (res && res.config && res.config.ra) || { user: '', key: '', enabled: true };
  }

  function openCloudLogin() {
    const launch = () => {
      if (window.FORK_HUB_LOGIN && window.FORK_HUB_LOGIN.open) {
        window.FORK_HUB_LOGIN.open({ onLinked: () => { run(async () => { await loadAccounts(); await show('accounts'); }); } });
      }
    };
    if (window.FORK_HUB_LOGIN) { launch(); return; }
    const s = document.createElement('script');
    s.src = 'fork/cloud/cloud-login.js';
    s.onload = launch;
    s.onerror = () => say(t('Não foi possível abrir o login da nuvem.'));
    document.head.appendChild(s);
  }

  async function saveOrTestSteam(doTest) {
    const f = api();
    if (!f || !f.steamDownloadsSetConfig) return;
    const steamId = ($('#fkoSteamId') && $('#fkoSteamId').value || '').trim();
    const apiKey = ($('#fkoSteamKey') && $('#fkoSteamKey').value || '').trim();
    const patch = { steamId };
    if (apiKey) patch.apiKey = apiKey;
    const saved = await f.steamDownloadsSetConfig(patch);
    const st = await safe(f.steamDownloadsState && f.steamDownloadsState({ force: true }));
    steamSt = saved && typeof saved === 'object' ? Object.assign({}, st, { config: saved }) : (st || steamSt);
    if (!doTest) { accMsg.steam = t('Conta da Steam salva.'); await show('accounts'); return; }
    accMsg.steam = t('Testando…');
    await show('accounts');
    const r = f.steamDownloadsRefreshOwned ? await f.steamDownloadsRefreshOwned({ force: true }).catch(e => ({ error: e && e.message })) : null;
    accMsg.steam = r && r.error ? t('Não conectou: {erro}', { erro: r.error }) : t('Steam conectada.');
    await show('accounts');
  }

  async function saveOrTestRa(doTest) {
    const b = bs();
    if (!b || !b.getConfig || !b.saveConfig) return;
    const res = await b.getConfig();
    const cfg = res.config;
    cfg.ra = cfg.ra || { user: '', key: '', enabled: true };
    cfg.ra.user = ($('#fkoRaUser') && $('#fkoRaUser').value || '').trim();
    const key = ($('#fkoRaKey') && $('#fkoRaKey').value || '').trim();
    if (key) cfg.ra.key = key;
    cfg.ra.enabled = true;
    await b.saveConfig(cfg);
    raSt = Object.assign({}, cfg.ra);
    if (!doTest) { accMsg.ra = t('Conta do RetroAchievements salva.'); await show('accounts'); return; }
    accMsg.ra = t('Testando…');
    await show('accounts');
    const r = b.testApi ? await b.testApi('ra').catch(e => ({ state: 'fail', msg: e && e.message })) : null;
    accMsg.ra = r && r.state === 'ok' ? t('Conectado') : r && r.state === 'none' ? t('Preencha usuário e chave primeiro') : (r && r.msg ? t('Não conectou: {erro}', { erro: r.msg }) : t('Não conectou'));
    await show('accounts');
  }

  async function loadExtras() {
    if (feats) return;
    const f = api(), b = bs();
    const [cap, dc, cb, gui, ach, res, sc, st] = await Promise.all([
      safe(f.capturesGetConfig && f.capturesGetConfig()),
      safe(f.discordState && f.discordState()),
      safe(f.consoleBootState && f.consoleBootState()),
      safe(f.guideGetConfig && f.guideGetConfig()),
      safe(f.achievementsList && f.achievementsList({ page: 0 })),
      safe(b && b.getConfig && b.getConfig()),
      safe(f.shortcutsState && f.shortcutsState()),
      safe(f.onboardingStatus && f.onboardingStatus())
    ]);
    shortcutsSt = sc;
    const cbc = (cb && cb.config) || {};
    const ui = (res && res.config && res.config.ui) || {};
    const achS = (ach && ach.settings) || {};
    const redo = !!(st && st.redo);
    feats = {
      vault: true,
      ach: redo ? achS.toastEnabled !== false : true,
      toastStyle: achS.toastStyle || 'card',
      cap: redo ? !!(cap && cap.autoCaptureEnabled) : true,
      capFolder: (cap && cap.destinationFolder) || '',
      discord: redo ? !!(dc && dc.enabled) : true,
      boost: redo ? cbc.gameBoostEnabled !== false : true,
      boot: !!cbc.shellBootEnabled,
      bootWas: !!cbc.shellBootEnabled,
      buttons: ui.buttons || 'auto',
      r3Guide: gui ? gui.holdR3ToOpen !== false : true
    };
  }

  async function saveExtras() {
    const f = api(), b = bs(), fails = [];
    const tryIt = (name, p) => (p ? p.catch(e => { fails.push(name); console.warn('[fork:onboarding]', name, e.message); }) : null);
    const cb = { gameBoostEnabled: !!feats.boost, highPerfPowerPlan: !!feats.boost };
    if (feats.boot !== feats.bootWas) cb.shellBootEnabled = !!feats.boot;
    const capPatch = { autoCaptureEnabled: !!feats.cap };
    if (feats.capFolder) capPatch.destinationFolder = feats.capFolder;
    await Promise.all([
      tryIt('conquistas', f.achievementsSaveSettings && f.achievementsSaveSettings({ tracking: !!feats.ach, toastEnabled: !!feats.ach, toastStyle: feats.toastStyle })),
      tryIt('captura automática', f.capturesSaveConfig && f.capturesSaveConfig(capPatch)),
      tryIt('Discord', f.discordSetConfig && f.discordSetConfig({ enabled: !!feats.discord })),
      tryIt('desempenho e início', f.consoleBootSaveConfig && f.consoleBootSaveConfig(cb)),
      tryIt('Guia', f.guideSetConfig && f.guideSetConfig({ holdR3ToOpen: !!feats.r3Guide })),
      tryIt('controle', (async () => {
        if (!b || !b.getConfig || !b.saveConfig) return;
        const res = await b.getConfig();
        if (res && res.config) {
          res.config.ui = res.config.ui || {};
          res.config.ui.buttons = feats.buttons;
          res.config.ui.startModeFromDesktop = startMode;
          res.config.ui.startFullscreen = startMode === 'console';
          await b.saveConfig(res.config);
        }
      })())
    ]);
    if (fails.length) throw new Error(t('Não deu para salvar: {x}. Tente de novo.', { x: fails.join(', ') }));
    feats.bootWas = feats.boot;
    if (feats.vault && f.saveVaultAutoAllDetected) f.saveVaultAutoAllDetected()
      .then(r => console.log('[fork:onboarding] backup automático ligado em', r && r.enabled, 'jogos'))
      .catch(e => console.warn('[fork:onboarding] backup automático:', e.message));
  }

  async function loadMe() {
    const f = api();
    accList = await f.profilesList();
    const acc = accList.accounts.find(a => a.id === accList.active) || accList.accounts[0];
    me = { id: acc.id, name: /^Jogador \d$/.test(acc.name) ? '' : acc.name, avatar: acc.avatar || AVATARS[0] };
    return accList;
  }

  async function saveMe() {
    const name = ($('#fkoName') && $('#fkoName').value || '').trim().slice(0, 32);
    if (!name) throw new Error(t('Digite um nome para continuar.'));
    me.name = name;
    await api().profilesUpdate({ id: me.id, name, avatar: me.avatar });
    const b = bs();
    if (b && b.getConfig && b.saveConfig) {
      const res = await b.getConfig();
      if (res && res.config) {
        res.config.ui = res.config.ui || {};
        Object.assign(res.config.ui, { profileName: name, profileAvatar: me.avatar, startModeFromDesktop: startMode, startFullscreen: startMode === 'console' });
        await b.saveConfig(res.config);
      }
    }
    const cached = window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getConfig && window.BS_FORK_BRIDGE.getConfig();
    if (cached) { cached.ui = cached.ui || {}; Object.assign(cached.ui, { profileName: name, profileAvatar: me.avatar, startModeFromDesktop: startMode, startFullscreen: startMode === 'console' }); }
  }

  async function summary() {
    const f = api(), b = bs();
    const [list, res, hub, sd] = await Promise.all([
      f.profilesList(),
      safe(b && b.getConfig && b.getConfig()),
      safe(f.hubState && f.hubState()),
      safe(f.steamDownloadsState && f.steamDownloadsState({ force: false }))
    ]);
    const systems = (res && res.config && res.config.systems) || {};
    const ra = (res && res.config && res.config.ra) || {};
    const cons = Object.values(systems).filter(s => s && s.enabled && s.emulator).length;
    const shelves = (window.BS_FORK_BRIDGE && window.BS_FORK_BRIDGE.getShelves && window.BS_FORK_BRIDGE.getShelves()) || [];
    const ids = new Set();
    for (const sh of shelves) for (const g of (sh && sh.games) || []) if (g && g.id != null) ids.add(g.id);
    let connected = 0;
    if (hub && hub.hasKey) connected++;
    if (sd && sd.config && sd.config.steamId && sd.config.hasApiKey) connected++;
    if (ra.user && ra.key) connected++;
    return { accounts: list.accounts.length, consoles: cons, games: ids.size, connected };
  }

  // ---------- render and actions ----------
  function busyView(text, sub) {
    const box = $('.fko');
    if (box) box.innerHTML = `${side()}<div class="fko-main"><div class="fko-body"><div class="fko-inner"><div class="fko-loading" role="status" aria-live="polite"><span class="fko-spin" aria-hidden="true"></span><div><h1>${esc(text)}</h1><p class="fko-wait">${esc(sub || t('Aguarde alguns instantes enquanto o Orbitals prepara sua biblioteca.'))}</p><div class="fko-bar" aria-hidden="true"><span></span></div></div></div></div></div></div>`;
  }

  let tourLoad = null;
  function loadTour() {
    if (window.FORK_ONBOARDING_TOUR) return Promise.resolve();
    if (!tourLoad) tourLoad = new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'fork/onboarding/onboarding-tour.js';
      s.onload = resolve;
      s.onerror = () => { tourLoad = null; resolve(); };
      document.head.appendChild(s);
    });
    return tourLoad;
  }

  async function show(id) {
    step = id;
    const f = api();
    f.onboardingStep(id).catch(e => console.warn('[fork:onboarding] etapa não salva:', e.message));
    let page;
    if (id === 'welcome') { await loadStartMode(); page = pages.welcome(); }
    else if (id === 'you') { await loadMe(); page = pages.you(); }
    else if (id === 'pc' || id === 'consoles') {
      if (!games) { busyView(t('Procurando lojas, jogos e emuladores neste PC…')); await detectPcAndConsoles(); }
      if (id === 'consoles') await loadDl();
      page = pages[id]();
    }
    else if (id === 'accounts') { await loadAccounts(); page = pages.accounts(); }
    else if (id === 'extras') { await loadExtras(); page = pages.extras(); }
    else if (id === 'tour') { await loadTour(); page = pages.tour(); }
    else if (id === 'done') { if (!me.id) await loadMe(); page = pages.done(await summary()); }
    else page = pages[id]();
    const box = $('.fko');
    box.innerHTML = `${side()}<div class="fko-main"><div class="fko-body"><div class="fko-inner">${page.body}</div></div>${page.foot}</div>`;
    wire();
    const first = id === 'you' ? $('#fkoName') : null;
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
    if (step === 'you') { await saveMe(); return show('pc'); }
    if (step === 'pc') { await savePc(); return show('consoles'); }
    if (step === 'consoles') { await saveConsoles(); return show('accounts'); }
    if (step === 'accounts') return show('extras');
    if (step === 'extras') { if (bootAsk) throw new Error(t('Confirme ou cancele o Iniciar como console.')); await saveExtras(); return show('tour'); }
    if (step === 'tour') return show('done');
  }

  async function pickEmu(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'file', title: t('Emulador de {x}', { x: c ? c.name : id }) });
    if (!p) return;
    Object.assign(games[id], { emulator: p, enabled: true, touched: true });
    await show('consoles');
  }

  async function pickDir(id) {
    const c = consoles.find(x => x.id === id);
    const p = await bs().pick({ kind: 'folder', title: t('Pasta de jogos de {x}', { x: c ? c.name : id }) });
    if (!p) return;
    const g = games[id];
    if (!g.romDirs.some(d => d.toLowerCase() === p.toLowerCase())) g.romDirs.push(p);
    Object.assign(g, { enabled: true, touched: true });
    await show('consoles');
  }

  async function addLocalFolder() {
    const f = api();
    if (!f || !f.localAddFolder) return;
    const r = await f.localAddFolder();
    if (r && !r.canceled && r.state) { localSt = r.state; await show('pc'); }
  }

  async function pickRecomp() {
    const r = await api().recompPickLauncher();
    if (r && !r.canceled) {
      recompSt = await safe(api().recompState && api().recompState());
      await show('pc');
    }
  }

  async function pickCapFolder() {
    const f = api();
    if (!f || !f.capturesPickFolder) return;
    const r = await f.capturesPickFolder(t('Escolha a pasta das capturas'));
    const folder = typeof r === 'string' ? r : (r && (r.folder || r.path)) || '';
    if (folder) { feats.capFolder = folder; await show('extras'); }
  }

  async function createShortcuts() {
    const f = api();
    if (!f || !f.shortcutsCreate) return;
    await f.shortcutsCreate();
    shortcutsDone = true;
    shortcutsSt = await safe(f.shortcutsState && f.shortcutsState());
    await show('extras');
  }

  async function addAccount() {
    const input = $('#fkoAcc');
    const name = (input && input.value || '').trim();
    if (!name) throw new Error(t('Digite o nome da pessoa.'));
    await api().profilesAdd({ name });
    await show('you');
  }

  async function finish() {
    busyView(t('Abrindo sua biblioteca…'), t('Salvando suas preferências e preparando a tela inicial.'));
    await api().onboardingFinish();
    close();
    const hub = window.FORK_HUB;
    const b = bs();
    if (startMode === 'console') {
      if (hub && hub.getTheme && hub.setTheme && hub.getTheme() !== 'console') hub.setTheme('console');
      if (b && b.winMode) await b.winMode('full').catch(e => console.warn('[fork:onboarding] tela cheia falhou:', e.message));
    } else {
      if (hub && hub.getTheme && hub.setTheme && hub.getTheme() !== 'padrao') hub.setTheme('padrao');
      if (b && b.winMode) await b.winMode('max').catch(e => console.warn('[fork:onboarding] janela falhou:', e.message));
    }
  }

  function wire() {
    back.querySelectorAll('[data-onb]').forEach(btn => btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-onb');
      if (act === 'back') { prev(); return; }
      if (act === 'next') run(next);
      else if (act === 'add') run(addAccount);
      else if (act === 'all') { showAll = !showAll; run(() => show('consoles')); }
      else if (act === 'redetect') run(async () => { busyView(t('Procurando de novo…')); await detectPcAndConsoles(); await show('consoles'); });
      else if (act === 'finish') run(finish);
      else if (act === 'local-add') run(addLocalFolder);
      else if (act === 'recomp-get') run(() => api().recompDownloadPage());
      else if (act === 'recomp-have') run(pickRecomp);
      else if (act === 'cloud-login') openCloudLogin();
      else if (act === 'steam-save') run(() => saveOrTestSteam(false));
      else if (act === 'steam-test') run(() => saveOrTestSteam(true));
      else if (act === 'ra-save') run(() => saveOrTestRa(false));
      else if (act === 'ra-test') run(() => saveOrTestRa(true));
      else if (act === 'cap-folder') run(pickCapFolder);
      else if (act === 'guide-btn') { if (window.FORK_HUB && window.FORK_HUB.openGuideButtonModal) window.FORK_HUB.openGuideButtonModal(); }
      else if (act === 'shortcuts') run(createShortcuts);
      else if (act === 'boot-yes') { feats.boot = true; bootAsk = false; run(() => show('extras')); }
      else if (act === 'boot-no') { bootAsk = false; run(() => show('extras')); }
      else if (act === 'root') run(chooseRoot);
      else if (act === 'getall') run(getAll);
    }));
    back.querySelectorAll('[data-mode]').forEach(btn => btn.addEventListener('click', () => {
      startMode = btn.getAttribute('data-mode') === 'desktop' ? 'desktop' : 'console';
      back.querySelectorAll('[data-mode]').forEach(o => o.setAttribute('aria-pressed', String(o === btn)));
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
      if (id === 'boot' && !feats.boot) { bootAsk = true; run(() => show('extras')); return; }
      feats[id] = !feats[id];
      if (id === 'boot') bootAsk = false;
      btn.setAttribute('aria-checked', String(!!feats[id]));
    }));
    back.querySelectorAll('[data-onb-sel]').forEach(sel => sel.addEventListener('change', () => {
      const k = sel.getAttribute('data-onb-sel');
      if (feats && k) feats[k] = sel.value;
    }));
    back.querySelectorAll('[data-store]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-store');
      stores[id] = !stores[id];
      btn.setAttribute('aria-checked', String(stores[id]));
    }));
    back.querySelectorAll('[data-conta]').forEach(btn => btn.addEventListener('click', () => { const [act, id] = btn.getAttribute('data-conta').split(':'); run(() => doConta(act, id)); }));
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
    enter('#fkoAcc', addAccount);
    back.querySelectorAll('.fko-input').forEach(i => i.addEventListener('input', () => say('')));
  }

  function close() { if (back) back._fkClose(); if (offProgress) { offProgress(); offProgress = null; } }

  async function reopen(id) {
    if (back && back.isConnected) return show(id);
    css();
    back = window.FORK_MODAL.open({ className: 'fko-backdrop', ariaLabel: t('Configuração inicial do Orbitals'), html: '<section class="fko" role="document"></section>', onAction: act => (act === 'back' ? prev() : false), onClose: () => { back = null; } });
    const b = bs();
    if (b && b.winMode && window.bsPlatform && window.bsPlatform.has && window.bsPlatform.has('winMode')) {
      b.winMode('max').catch(e => console.warn('[fork:onboarding] janela não abriu:', e.message));
    }
    await show(id);
  }

  async function open(st) {
    if (!window.FORK_MODAL || !api() || !api().profilesList) return false;
    window.FORK_ACCOUNT_CHOSEN = true;
    let id = st && STEPS.some(s => s[0] === st.step) ? st.step : 'welcome';
    if (st && st.setupDone && !st.redo && idx(id) < idx('accounts')) id = 'accounts';
    await reopen(id);
    return true;
  }

  return { open, close };
})();

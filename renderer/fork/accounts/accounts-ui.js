'use strict';
// [FORK] Multi conta (docs/MULTI-CONTA-PLAN.md, slice 1): "Quem vai jogar?". Loaded on first use by the Console theme
// (console.js, FORK_ACCOUNTS_OPEN): at start, when the house has two or more accounts, and from Trocar conta in the Guia.
// The active account's name and avatar are mirrored into ui.profileName / ui.profileAvatar, which the profile page,
// the avatar in the top bar and the rest of the Console already read.
window.FORK_ACCOUNTS = (() => {
  const esc = window.FORK_ESC;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  let back = null;
  let busy = false;

  function css() {
    if (document.getElementById('fkAccountsCss')) return;
    const st = document.createElement('style');
    st.id = 'fkAccountsCss';
    st.textContent = `
.fk-acc-backdrop { z-index: 9800; background: rgba(9, 10, 13, .94); display: grid; place-items: center; }
.fk-acc { font-family: var(--fkc-font, "Segoe UI", system-ui, sans-serif); color: #f3efe8; text-align: center; padding: 24px; max-width: 100vw; }
.fk-acc h2 { font-size: clamp(28px, 2.6vw, 52px); font-weight: 600; margin: 0 0 8px; letter-spacing: -.01em; }
.fk-acc p { font-size: clamp(14px, 1.05vw, 20px); color: #b9b4ab; margin: 0 0 clamp(24px, 3vw, 56px); }
.fk-acc-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: clamp(16px, 1.6vw, 32px); }
.fk-acc-card { width: clamp(150px, 11vw, 220px); padding: clamp(14px, 1.1vw, 22px); border-radius: 18px; border: 1px solid rgba(243, 239, 232, .14);
  background: #17191e; color: #f3efe8; font: inherit; cursor: pointer; display: grid; justify-items: center; gap: 14px; transition: background .12s, color .12s; }
.fk-acc-card img, .fk-acc-plus { width: clamp(96px, 7.4vw, 148px); aspect-ratio: 1; border-radius: 50%; object-fit: cover; background: #23262e; }
.fk-acc-plus { display: grid; place-items: center; color: #b9b4ab; }
.fk-acc-plus svg { width: 42%; height: 42%; }
.fk-acc-name { font-size: clamp(15px, 1.15vw, 22px); font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fk-acc-tag { font-size: clamp(11px, .8vw, 15px); color: #b9b4ab; min-height: 1.3em; }
.fk-acc-card:hover, .fk-acc-card.fx-focus, .fk-acc-card.fk-pad-focus { background: #f3efe8; color: #14151a; border-color: transparent; outline: none; }
.fk-acc-card:hover .fk-acc-tag, .fk-acc-card.fx-focus .fk-acc-tag, .fk-acc-card.fk-pad-focus .fk-acc-tag { color: #4a4a4a; }
.fk-acc-msg { margin-top: 24px; min-height: 1.4em; font-size: clamp(13px, 1vw, 18px); color: #ffb4a8; }
.fk-acc[aria-busy="true"] .fk-acc-card { opacity: .6; }`;
    document.head.appendChild(st);
  }

  // What is per account but lives in the config the whole app already reads: name, avatar, favorites and hidden games.
  // On a switch the outgoing account keeps its lists and the incoming one's go into the config (in memory and on disk).
  const PER_ACCOUNT = acc => ({ profileName: acc.name, profileAvatar: acc.avatar, favorites: (acc.favorites || []).slice(), hidden: (acc.hidden || []).slice() });
  // De quem são as listas da configuração: da conta com o nome e o avatar que estão nela, senão da ativa. Só trocam a
  // lista guardada quando o nome é o da ativa (ou vazio); em qualquer outro caso somam, para nenhum favorito sumir.
  const activeOf = list => list.accounts.find(a => a.id === list.active);
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 24).toLowerCase(); // como o profiles.js guarda
  function holder(ui, list) {
    const n = norm(ui.profileName), act = activeOf(list), named = n && list.accounts.find(a => norm(a.name) === n);
    const acc = named && named.avatar === ui.profileAvatar ? named : act, own = !n || named === act;
    const pick = k => [...new Set([...(own ? [] : acc[k] || []), ...(Array.isArray(ui[k]) ? ui[k] : [])])];
    return { acc, lists: { favorites: pick('favorites'), hidden: pick('hidden') } };
  }
  const diskUi = async () => ((await window.boxshelf.getConfig()).config || {}).ui;
  const keepLists = h => api().profilesUpdate({ id: h.acc.id, ...h.lists });
  async function mirror(acc) {
    const patch = PER_ACCOUNT(acc), bs = window.boxshelf, b = window.BS_FORK_BRIDGE || {};
    // o app.js grava a cópia dele inteira: sem atualizá-la, a conta anterior voltava
    const mem = b.getConfig && b.getConfig();
    if (mem) Object.assign(mem.ui, patch);
    const { config } = await bs.getConfig();
    Object.assign(config.ui, patch);
    await bs.saveConfig(config);
    // the shelves are prepared again with this account's hidden games (no new scan of the disk)
    if (b.reapplyLibrary) { try { await b.reapplyLibrary(); } catch (e) { console.warn('[fork:contas] biblioteca não refeita:', e.message); } }
  }
  async function switchTo(list, id) {
    const fromId = list.active, ui = fromId !== id && await diskUi();
    if (ui) await keepLists(holder(ui, list));
    const v = await api().profilesSwitch(id);
    const acc = activeOf(v);
    if (acc && fromId !== id) await mirror(acc);
    return acc;
  }
  // A configuração ficou com outra conta: as listas voltam para a dona e a tela mostra a ativa.
  async function repair(list) {
    const acc = activeOf(list), ui = await diskUi();
    const ok = (shown, own) => !shown || shown === own; // vazio = a pessoa nunca escolheu
    if (!ui || (ok(ui.profileName, acc.name) && ok(ui.profileAvatar, acc.avatar))) return false;
    const h = holder(ui, list);
    if (h.acc !== acc) await keepLists(h);
    await mirror(h.acc === acc ? { ...acc, ...h.lists } : acc);
    return true;
  }

  function close() { if (back) back._fkClose(); }

  // who is active, for screens that mix in the house's data (console-home: Steam's own last-played date)
  function remember(list) {
    if (list && list.accounts && list.accounts.length) {
      window.FORK_ACCOUNT = { active: list.active, autoLogin: list.autoLogin || '', first: list.accounts[0].id, count: list.accounts.length };
    }
  }
  { const f = api(); if (f && f.onProfilesChanged) f.onProfilesChanged(remember); }

  function render(list, opts) {
    const cards = list.accounts.map(a => `
      <button type="button" class="fk-acc-card" data-acc="${esc(a.id)}" data-fx data-fx-group="accounts" data-fx-id="acc-${esc(a.id)}"${a.id === list.active ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Jogar com esta conta')};back:${opts.boot ? t('Continuar') : t('Fechar')}">
        <img src="${esc(a.avatar)}" alt="" decoding="async">
        <span class="fk-acc-name">${esc(a.name)}</span>
        <span class="fk-acc-tag">${a.id === list.active ? t('Conta atual') : ''}</span>
      </button>`).join('');
    const add = list.accounts.length < 8 ? `
      <button type="button" class="fk-acc-card" data-acc-add data-fx data-fx-group="accounts" data-fx-id="acc-add" data-fx-hints="ok:${t('Adicionar conta')};back:${opts.boot ? t('Continuar') : t('Fechar')}">
        <span class="fk-acc-plus">${PLUS}</span>
        <span class="fk-acc-name">${t('Adicionar conta')}</span>
        <span class="fk-acc-tag">${t('Nome e avatar no perfil')}</span>
      </button>` : '';
    return `<section class="fk-acc" role="document"><h2>${t('Quem vai jogar?')}</h2><p>${t('Os jogos são de todos. Horas, capturas, saves e favoritos ficam em cada conta.')}</p><div class="fk-acc-grid">${cards}${add}</div><div class="fk-acc-msg" role="status"></div></section>`;
  }

  async function openPicker(opts = {}) {
    const f = api();
    if (!f || !f.profilesList || !window.FORK_MODAL) return false;
    let list;
    try { list = await f.profilesList(); } catch (e) { console.warn('[fork:contas] lista de contas falhou:', e.message); return false; }
    remember(list);
    if (!(opts.boot && list.autoLogin && list.autoLogin !== list.active)) { // a troca automática já faz isto
      try { if (await repair(list) && opts.onSwitched) opts.onSwitched(activeOf(list)); }
      catch (e) { console.warn('[fork:contas] espelho não conferido:', e.message); }
    }
    const notifyReady = () => {
      window.FORK_ACCOUNT_CHOSEN = true;
      window.FORK_BOOT_PROFILE_READY = true;
      try { window.dispatchEvent(new CustomEvent('fk:profile-ready')); } catch { /* fora do browser */ }
      try { if (f.bootProfileReady) f.bootProfileReady().catch(() => {}); } catch (e) { console.warn('[fork:contas] bootProfileReady:', e.message); }
    };
    if (opts.boot) {
      const autoAcc = list.autoLogin ? list.accounts.find(a => a.id === list.autoLogin) : null;
      if (autoAcc) {
        if (list.active !== autoAcc.id) {
          try {
            const acc = await switchTo(list, autoAcc.id);
            if (opts.onSwitched) opts.onSwitched(acc);
          } catch (e) { console.warn('[fork:contas] entrada direta falhou:', e.message); }
        }
        notifyReady();
        return false;
      }
      if (opts.silent) { notifyReady(); return false; }
      if (list.accounts.length < 2) { notifyReady(); return false; } // one account: nothing to ask at start
      if (!opts.why && window.FORK_ACCOUNT_CHOSEN) { notifyReady(); return false; } // [FORK] Onboarding ou troca de modo: mantém o perfil atual sem perguntar de novo
    }
    if (back && back.isConnected) close();
    // D5: uma interação por vez — se outra modal já estiver aberta no boot, aguarda ela fechar antes de abrir "Quem vai jogar?"
    if (opts.boot && window.FORK_MODAL.top()) {
      await new Promise(resolve => {
        const waitClear = () => {
          if (!window.FORK_MODAL.top()) return resolve();
          setTimeout(waitClear, 250);
        };
        setTimeout(waitClear, 250);
      });
    }
    css();
    back = window.FORK_MODAL.open({ className: 'fk-acc-backdrop', ariaLabel: t('Quem vai jogar?'), html: render(list, opts), onClose: () => { back = null; notifyReady(); } });
    const box = back.querySelector('.fk-acc');
    const msg = back.querySelector('.fk-acc-msg');
    const say = x => { if (msg) msg.textContent = x || ''; };
    const run = async fn => {
      if (busy) return;
      busy = true; box.setAttribute('aria-busy', 'true'); say('');
      try { await fn(); } catch (e) { say(e.message || t('Não deu para trocar de conta.')); console.warn('[fork:contas]', e.message); }
      finally { busy = false; if (box.isConnected) box.removeAttribute('aria-busy'); }
    };
    back.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => run(async () => {
      const acc = await switchTo(list, b.getAttribute('data-acc'));
      close();
      if (opts.onSwitched) opts.onSwitched(acc);
    })));
    const addBtn = back.querySelector('[data-acc-add]');
    if (addBtn) addBtn.addEventListener('click', () => run(async () => {
      const added = await f.profilesAdd({});
      const acc = await switchTo(list, added.id);
      close();
      // the new account is named in Personalizar perfil, where the name and avatar already are edited
      if (opts.onSwitched) opts.onSwitched(acc, { added: true });
    }));
    // focus starts on the current account (ensureInitialFocus keeps a card that already has the focus class)
    const cur = back.querySelector('.fk-acc-card[data-fx-default]');
    if (cur) cur.classList.add('fk-pad-focus');
    if (window.FORK_HUB && typeof window.FORK_HUB.ensureInitialFocus === 'function') window.FORK_HUB.ensureInitialFocus(back);
    return true;
  }

  // "Esconder desta conta" on the game page (D1): only in a house with two accounts or more; a second press undoes it
  function hideHtml(g) {
    const a = window.FORK_ACCOUNT;
    if (!g || g.id == null || !a || a.count < 2) return '';
    return `<button type="button" class="fkc-btn fkg-acc-hide" data-acc-hide="${esc(g.id)}" data-fx data-fx-group="game-actions" data-fx-id="game-hide" data-fx-hints="ok:${t('Esconder desta conta')};lbrb:${t('Trocar de aba')};back:${t('Voltar')}"><span>${t('Esconder desta conta')}</span></button>`;
  }
  function wireHide(el) {
    const btn = el && el.querySelector('[data-acc-hide]');
    if (!btn || btn.dataset.wired) return;
    btn.dataset.wired = '1';
    let hidden = false;
    btn.addEventListener('click', async () => {
      const b = window.BS_FORK_BRIDGE, label = btn.querySelector('span');
      if (!b || !b.setHidden || btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      try {
        await b.setHidden(btn.getAttribute('data-acc-hide'), !hidden);
        hidden = !hidden;
        if (label) label.textContent = hidden ? t('Escondido desta conta · apertar mostra de novo') : t('Esconder desta conta');
      } catch (e) { console.warn('[fork:contas] esconder falhou:', e.message); if (label) label.textContent = t('Não deu para esconder'); }
      finally { btn.removeAttribute('aria-busy'); }
    });
  }

  const ensureAutoLogin = (opts = {}) => openPicker({ ...opts, boot: true, silent: true });

  return { openPicker, ensureAutoLogin, close, hideHtml, wireHide, _mirror: mirror };
})();

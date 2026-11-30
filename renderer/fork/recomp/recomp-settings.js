'use strict';
// [FORK] Configurações → Recompilações (docs/RECOMP-LAUNCHER-PLAN.md, slice 3): what Orbitals reads from
// RecompLauncher, the folders where recomps are kept by hand, the new versions found there ("Extrair e trocar") and
// the swaps done ("Desfazer"). Drawn into the settings page host (window.BS_SETPAGES.recomp) with the same rows and
// focus ring as Modo Console & Boost (.cb-*). Every action names a game by id or a swap by index; main does the rest.
(() => {
  const esc = window.FORK_ESC;
  // rows that only inform (full contrast, not a button); here and not in fork.css, which loads at boot
  if (!document.getElementById('rc-settings-css')) {
    const st = document.createElement('style');
    st.id = 'rc-settings-css';
    st.textContent = '.cb-row.rc-info{cursor:default}.cb-row.rc-info:hover{background:#22262e;border-color:rgba(255,255,255,.05);box-shadow:none}.cb-row.rc-banner.is-ok{border-color:rgba(94,234,212,.45)}.cb-row.rc-banner.is-err{border-color:rgba(248,113,113,.55)}';
    document.head.appendChild(st);
  }
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  let host = null, focused = false, focusKey = '', data = null, busy = false, banner = '', bannerTone = 'info';

  const row = (key, title, text, extra = '') => `<button type="button" class="cb-row" data-fkey="${esc(key)}"${extra}><div class="cb-row-txt"><b>${esc(title)}</b><span>${esc(text)}</span></div></button>`;
  const info = (title, text) => `<div class="cb-row rc-info"><div class="cb-row-txt"><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`;
  const when = ms => { try { return new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  function paint() {
    if (!host) return;
    const d = data;
    if (!d) { host.innerHTML = '<div class="cb-section"><div class="cb-sec-head">Recompilações</div><p class="cb-row-txt"><span>Carregando…</span></p></div>'; return; }
    const L = d.launcher;
    const launcher = !L ? info('RecompLauncher', 'Indisponível nesta versão.')
      : !L.games && !L.found ? info('RecompLauncher não encontrado', 'Instale o RecompLauncher para os jogos dele aparecerem em Recompilações com aviso de atualização.')
        : info(`RecompLauncher: ${L.games} jogos`, `${L.updates ? `${L.updates} com atualização · ` : ''}biblioteca em ${L.libraryDir || '?'}${L.pending.length ? ` · aguardando configuração lá: ${L.pending.slice(0, 4).join(', ')}${L.pending.length > 4 ? '…' : ''}` : ''}`);
    const dirs = d.dirs.map(p => row(`dir:${p}`, p, 'Pasta acompanhada. A remove das Recompilações (nada é apagado).', ` data-rc-remove="${esc(p)}"`)).join('');
    const updates = d.manual.filter(g => g.update);
    const ups = updates.map(g => row(`up:${g.id}`, `${g.title}: ${g.version || '?'} → ${g.latest}`, 'Extrair e trocar: a versão nova vai para uma pasta nova ao lado, saves e configurações vão junto, a pasta antiga fica guardada.', ` data-rc-apply="${esc(g.id)}"`)).join('');
    const games = d.manual.filter(g => !g.update).map(g => info(g.title, `${g.version ? 'versão ' + g.version + ' · ' : ''}${g.root}`)).join('');
    const swaps = d.swaps.map(s => s.undone ? info(`${s.title}: ${s.from} → ${s.to} (desfeita)`, when(s.at))
      : row(`undo:${s.index}`, `${s.title}: ${s.from} → ${s.to}`, `${when(s.at)}${s.carried.length ? ' · levados: ' + s.carried.join(', ') : ''} · A desfaz (volta para a pasta antiga).`, ` data-rc-undo="${s.index}"`)).join('');
    host.innerHTML = `<div class="cb-wrap">
      ${banner ? `<div class="cb-row rc-info rc-banner is-${bannerTone}" role="status"><div class="cb-row-txt"><b>${bannerTone === 'err' ? 'Não deu certo' : 'Pronto'}</b><span>${esc(banner)}</span></div></div>` : ''}
      <div class="cb-section"><div class="cb-sec-head">RecompLauncher</div>${launcher}</div>
      <div class="cb-section"><div class="cb-sec-head">Pastas de recompilações</div>${dirs}${row('add', 'Adicionar pasta', 'Escolha uma pasta onde cada jogo fica numa pasta ou num .zip com a versão no nome (ex.: Jogo-0.1.6.zip).', ' data-rc-add="1"')}</div>
      ${ups ? `<div class="cb-section"><div class="cb-sec-head">Versões novas encontradas</div>${ups}</div>` : ''}
      ${games ? `<div class="cb-section"><div class="cb-sec-head">Jogos nas pastas</div>${games}</div>` : ''}
      ${swaps ? `<div class="cb-section"><div class="cb-sec-head">Trocas feitas</div>${swaps}</div>` : ''}</div>`;
    host.querySelectorAll('[data-rc-add]').forEach(b => b.addEventListener('click', () => act(a => a.recompAddDir(), r => (r && r.canceled ? '' : 'Pasta adicionada.'))));
    host.querySelectorAll('[data-rc-remove]').forEach(b => b.addEventListener('click', () => act(a => a.recompRemoveDir(b.dataset.rcRemove), () => 'Pasta removida das Recompilações.')));
    host.querySelectorAll('[data-rc-apply]').forEach(b => b.addEventListener('click', () => act(a => a.recompApplyManual(b.dataset.rcApply), r => `${r.title} agora está na versão ${r.version}. A pasta antiga ficou guardada.`, 'Extraindo a versão nova…')));
    host.querySelectorAll('[data-rc-undo]').forEach(b => b.addEventListener('click', () => act(a => a.recompUndoManual(b.dataset.rcUndo), r => `${r.title} voltou para a versão ${r.version}.`)));
    focusRing(false);
  }

  async function act(fn, okMsg, busyMsg) {
    const a = api();
    if (!a || busy) return;
    busy = true;
    if (busyMsg) { banner = busyMsg; bannerTone = 'info'; paint(); }
    try { const r = await fn(a); const m = okMsg(r); banner = m; bannerTone = 'ok'; }
    catch (e) { banner = e.message; bannerTone = 'err'; }
    busy = false;
    await refresh();
  }

  async function refresh() {
    const a = api();
    if (!a || !a.recompState) return;
    try { data = await a.recompState(); }
    catch (e) { banner = 'Não deu para ler as Recompilações: ' + e.message; bannerTone = 'err'; data = data || { launcher: null, dirs: [], manual: [], swaps: [] }; }
    paint();
  }

  const items = () => (host ? [...host.querySelectorAll('button.cb-row[data-fkey]')] : []);
  function focusRing(scroll) {
    const list = items();
    if (!list.length) return;
    if (!list.some(el => el.dataset.fkey === focusKey)) focusKey = list[0].dataset.fkey;
    for (const el of list) {
      const on = focused && el.dataset.fkey === focusKey;
      el.classList.toggle('fk-pad-focus', on);
      if (on && scroll) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* detached */ } }
    }
  }

  window.BS_SETPAGES = window.BS_SETPAGES || {};
  window.BS_SETPAGES.recomp = {
    render(container, _ctx, isFocused) {
      host = container;
      focused = !!isFocused;
      if (!container._rcOn) { container._rcOn = true; banner = ''; paint(); refresh(); } else focusRing(false);
    },
    input(a, rep, ctx) {
      if (a === 'b') return 'out';
      const list = items();
      const i = Math.max(0, list.findIndex(el => el.dataset.fkey === focusKey));
      if (a === 'up' || a === 'down') {
        const j = Math.max(0, Math.min(list.length - 1, i + (a === 'down' ? 1 : -1)));
        if (list[j] && j !== i) { focusKey = list[j].dataset.fkey; focusRing(true); if (ctx && ctx.play) ctx.play('tick', a === 'down' ? 1 : -1); }
        return;
      }
      if (a === 'left' && !rep) return 'out';
      if (a === 'a' && list[i]) list[i].click();
    },
    hints: () => [['lr', '↑ ↓', 'Navegar'], ['a', 'Enter', 'Selecionar', 'a']], // Settings adds its own Voltar
    hide() { focused = false; if (host) host._rcOn = false; }
  };
})();

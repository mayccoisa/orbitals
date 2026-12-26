'use strict';
// [FORK] Configurações → Recompilações (docs/RECOMP-LAUNCHER-PLAN.md, slice 3): what Orbitals reads from
// RecompLauncher, the folders where recomps are kept by hand, the new versions found there ("Extrair e trocar") and
// the swaps done ("Desfazer"). Drawn into the settings page host (window.BS_SETPAGES.recomp) with the same rows and
// focus ring as Modo Console & Boost (.cb-*). Every action names a game by id or a swap by index; main does the rest.
(() => {
  const esc = window.FORK_ESC;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  // rows that only inform (full contrast, not a button); here and not in fork.css, which loads at boot
  if (!document.getElementById('rc-settings-css')) {
    const st = document.createElement('style');
    st.id = 'rc-settings-css';
    st.textContent = '.cb-row.rc-info{cursor:default}.cb-row.rc-info:hover{background:#22262e;border-color:rgba(255,255,255,.05);box-shadow:none}.cb-row.rc-banner.is-ok{border-color:rgba(94,234,212,.45)}.cb-row.rc-banner.is-err{border-color:rgba(248,113,113,.55)}';
    document.head.appendChild(st);
  }
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  let host = null, focused = false, focusKey = '', data = null, busy = false, banner = '', bannerTone = 'info', unsubProg = null;

  const row = (key, title, text, extra = '') => `<button type="button" class="cb-row" data-fkey="${esc(key)}"${extra}><div class="cb-row-txt"><b>${esc(title)}</b><span>${esc(text)}</span></div></button>`;
  const info = (title, text) => `<div class="cb-row rc-info"><div class="cb-row-txt"><b>${esc(title)}</b><span>${esc(text)}</span></div></div>`;
  const when = ms => { try { return new Date(ms).toLocaleString(window.FORK_I18N && window.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  function paint() {
    if (!host) return;
    const d = data;
    if (!d) { host.innerHTML = '<div class="cb-section"><div class="cb-sec-head">' + t('Recompilações') + '</div><p class="cb-row-txt"><span>' + t('Carregando…') + '</span></p></div>'; return; }
    const L = d.launcher;
    const launcher = !L ? info('RecompLauncher', t('Indisponível nesta versão.'))
      : !L.games && !L.found ? info(t('RecompLauncher não encontrado'), t('Instale o RecompLauncher para os jogos dele aparecerem em Recompilações com aviso de atualização.'))
        : info(t('RecompLauncher: {n} jogos', { n: L.games }), `${L.updates ? t('{n} com atualização', { n: L.updates }) + ' · ' : ''}${t('biblioteca em {pasta}', { pasta: L.libraryDir || '?' })}${L.pending.length ? ' · ' + t('aguardando configuração lá: {jogos}', { jogos: L.pending.slice(0, 4).join(', ') + (L.pending.length > 4 ? '…' : '') }) : ''}`);
    const upd = d.updater || {};
    const updSt = upd.status || {};
    const totalUpdates = (L ? Number(L.updates) || 0 : 0) + d.manual.filter(g => g.update).length;
    const updateAllRow = updSt.running
      ? row('upd-cancel', t('Atualizando ({i}/{tot}): {jogo}', { i: updSt.queueIndex || 1, tot: updSt.queueTotal || 1, jogo: (updSt.current && updSt.current.title) || '…' }), `${updSt.message || ''} · ${t('Clique para cancelar.')}`, ' data-rc-cancel-all="1"')
      : (totalUpdates > 0 ? row('upd-all', t({ one: 'Atualizar 1 recompilação agora', other: 'Atualizar todas as {n} recompilações agora' }, { n: totalUpdates }), t('Baixa e extrai por debaixo dos panos e inicia a compilação em fila quando disponível.'), ' data-rc-update-all="1"') : '');
    const rebuild = (d.rebuild || []).map(g => {
      const need = (g.missing || [])[0];
      return need ? row(`need:${g.id}`, g.title, t('Falta: {arquivo}', { arquivo: need.label || t('arquivo do jogo original') }), ` data-rc-need="${esc(need.id)}" data-rc-game="${esc(g.id)}"`)
        : row(`auto:${g.id}`, `${g.title}: ${g.on ? t('Ativado') : t('Desativado')}`, g.on ? t('Recompila sozinho depois de atualizar') : t('Só atualiza os arquivos'), ` data-rc-auto="${g.on ? 0 : 1}" data-rc-game="${esc(g.id)}"`);
    }).join('');
    const dirs = d.dirs.map(p => row(`dir:${p}`, p, t('Pasta acompanhada. A remove das Recompilações (nada é apagado).'), ` data-rc-remove="${esc(p)}"`)).join('');
    const updates = d.manual.filter(g => g.update);
    const ups = updates.map(g => row(`up:${g.id}`, `${g.title}: ${g.version || '?'} → ${g.latest}`, t('Extrair e trocar: a versão nova vai para uma pasta nova ao lado, saves e configurações vão junto, a pasta antiga fica guardada.'), ` data-rc-apply="${esc(g.id)}"`)).join('');
    const games = d.manual.filter(g => !g.update).map(g => info(g.title, `${g.version ? t('versão {v}', { v: g.version }) + ' · ' : ''}${g.root}`)).join('');
    const swaps = d.swaps.map(s => s.undone ? info(`${s.title}: ${s.from} → ${s.to} (${t('desfeita')})`, when(s.at))
      : row(`undo:${s.index}`, `${s.title}: ${s.from} → ${s.to}`, `${when(s.at)}${s.carried.length ? ' · ' + t('levados: {itens}', { itens: s.carried.join(', ') }) : ''} · ${t('A desfaz (volta para a pasta antiga).')}`, ` data-rc-undo="${s.index}"`)).join('');
    host.innerHTML = `<div class="cb-wrap">
      ${banner ? `<div class="cb-row rc-info rc-banner is-${bannerTone}" role="status"><div class="cb-row-txt"><b>${bannerTone === 'err' ? t('Não deu certo') : t('Pronto')}</b><span>${esc(banner)}</span></div></div>` : ''}
      <div class="cb-section"><div class="cb-sec-head">RecompLauncher</div>${launcher}${updateAllRow}</div>
      ${rebuild ? `<div class="cb-section"><div class="cb-sec-head">${t('Recompilar depois de atualizar')}</div>${rebuild}</div>` : ''}
      <div class="cb-section"><div class="cb-sec-head">${t('Pastas de recompilações')}</div>${dirs}${row('add', t('Adicionar pasta'), t('Escolha uma pasta onde cada jogo fica numa pasta ou num .zip com a versão no nome (ex.: Jogo-0.1.6.zip).'), ' data-rc-add="1"')}</div>
      ${ups ? `<div class="cb-section"><div class="cb-sec-head">${t('Versões novas encontradas')}</div>${ups}</div>` : ''}
      ${games ? `<div class="cb-section"><div class="cb-sec-head">${t('Jogos nas pastas')}</div>${games}</div>` : ''}
      ${swaps ? `<div class="cb-section"><div class="cb-sec-head">${t('Trocas feitas')}</div>${swaps}</div>` : ''}</div>`;
    host.querySelectorAll('[data-rc-update-all]').forEach(b => b.addEventListener('click', () => act(a => queued(a, () => a.recompUpdateAll()), r => r.wait ? t('Na fila. Acompanhe em Biblioteca, Downloads.') : t('{n} atualizada(s), {c} compilada(s){e}.', { n: r.updated || 0, c: r.compiled || 0, e: r.failed ? ', ' + t({ one: '1 com erro', other: '{n} com erro' }, { n: r.failed }) : '' }), t('Atualizando recompilações em segundo plano…'))));
    host.querySelectorAll('[data-rc-cancel-all]').forEach(b => b.addEventListener('click', () => { const a = api(); if (a && a.recompUpdateCancel) a.recompUpdateCancel(); }));
    host.querySelectorAll('[data-rc-auto]').forEach(b => b.addEventListener('click', () => act(a => a.recompSetRebuild(b.dataset.rcGame, b.dataset.rcAuto === '1'), () => t('Preferência salva.'))));
    host.querySelectorAll('[data-rc-need]').forEach(b => b.addEventListener('click', () => act(a => a.recompPickInput(b.dataset.rcGame, b.dataset.rcNeed), r => (r && r.ok ? t('Arquivo guardado.') : ''))));
    host.querySelectorAll('[data-rc-add]').forEach(b => b.addEventListener('click', () => act(a => a.recompAddDir(), r => (r && r.canceled ? '' : t('Pasta adicionada.')))));
    host.querySelectorAll('[data-rc-remove]').forEach(b => b.addEventListener('click', () => act(a => a.recompRemoveDir(b.dataset.rcRemove), () => t('Pasta removida das Recompilações.'))));
    host.querySelectorAll('[data-rc-apply]').forEach(b => b.addEventListener('click', () => act(a => queued(a, () => a.recompApplyManual(b.dataset.rcApply)), r => r.wait ? t('Na fila. Acompanhe em Biblioteca, Downloads.') : t('{jogo} agora está na versão {v}. A pasta antiga ficou guardada.', { jogo: r.title, v: r.version }), t('Extraindo a versão nova…'))));
    host.querySelectorAll('[data-rc-undo]').forEach(b => b.addEventListener('click', () => act(a => a.recompUndoManual(b.dataset.rcUndo), r => t('{jogo} voltou para a versão {v}.', { jogo: r.title, v: r.version }))));
    focusRing(false);
  }

  // com outra recompilação em andamento ou um jogo aberto, o pedido espera a vez: a tela não fica presa até lá
  async function queued(a, ask) {
    const before = await a.recompUpdateStatus(), p = ask();
    p.catch(e => console.warn('[fork:recomp] pedido falhou:', e.message));
    return before.running || (await a.recompUpdateStatus()).held ? { wait: true } : p;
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
    catch (e) { banner = t('Não deu para ler as Recompilações: {erro}', { erro: e.message }); bannerTone = 'err'; data = data || { launcher: null, dirs: [], manual: [], swaps: [] }; }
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
      if (!unsubProg && api() && api().onRecompUpdateProgress) {
        unsubProg = api().onRecompUpdateProgress(st => {
          if (data && data.updater) data.updater.status = st;
          if (host) paint();
        });
      }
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
    hints: () => [['lr', '↑ ↓', t('Navegar')], ['a', 'Enter', t('Selecionar'), 'a']], // Settings adds its own Voltar
    hide() { focused = false; if (host) host._rcOn = false; if (typeof unsubProg === 'function') { unsubProg(); unsubProg = null; } }
  };
})();

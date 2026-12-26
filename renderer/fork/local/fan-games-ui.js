'use strict';
// [FORK] Fan Games na tela (docs/FAN-GAMES-PLAN.md): a janela que pergunta quais jogos mover, igual nos dois modos (visual da
// library-scan.css), e o botão Atualizar da página do jogo quando o atualizador é guiado. Sob demanda (manager.js openTool).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const esc = root.FORK_ESC;
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  let ui = null;

  // a página do jogo é de quem tem atualizador guiado: diz a versão, e o botão já é o da aba Downloads
  function label(g, date) {
    const f = g.fan;
    if (f && f.update) return t('Atualizar para {v}', { v: f.latest });
    if (f) return t('Procurar atualização');
    return date ? t('Atualizar · {data}', { data: date }) : t('Atualizar');
  }
  /**
   * Manda atualizar e acompanha no próprio botão. Devolve a resposta do pedido; quem diz se é guiado é ela (guided), porque
   * a página pode ter sido aberta antes da primeira conferência ou depois de trocarem o arquivo de atualização.
   */
  async function run(id, btn) {
    const f = follow(id, btn); // escuta antes de mandar
    try {
      const res = await api().localRunUpdater(id);
      if (res && res.ok && res.guided) await f.done;
      return res;
    } finally { f.stop(); }
  }
  function follow(id, btn) {
    const span = btn.querySelector('span'), say = x => { if (span) span.textContent = x; };
    let off = () => {};
    const done = new Promise(done => {
      let mine = false;
      off = api().onFanProgress(st => {
        if (!btn.isConnected) { off(); done(); return; }
        const cur = st.current && st.current.id === id, end = st.finished.find(x => x.id === id);
        if (cur) { mine = true; say(st.phase === 'downloading' ? `${t('Baixando')} ${st.pct}%` : st.phase === 'applying' ? t('Trocando os arquivos') : t('Conferindo…')); return; }
        if (st.waiting.some(x => x.id === id)) { mine = true; say(st.held ? t('Espera o jogo aberto fechar') : t('Na fila')); return; }
        if (!mine) return;
        off();
        say(!end ? (st.canceled === id ? t('Atualização cancelada') : t('Já está em dia')) : end.ok ? t('Atualizado para {v}', { v: end.version }) : end.error);
        done(end || null);
      });
    });
    return { done, stop: () => off() };
  }

  function draw() {
    const box = ui.back.querySelector('.fkvb'), n = ui.on.size, cur = box.querySelector('.fk-pad-focus'), key = ui.shown && cur && cur.dataset.fg; // na chegada da lista o foco vai para o Mover, nunca fica no Agora não
    const body = !ui.list ? `<p class="fkvb-empty">${t('Procurando…')}</p>`
      : !ui.list.length ? `<p class="fkvb-empty">${t('Nenhum outro jogo parece ser Fan Game. Para mover um à mão, abra o jogo e use Mover para Fan Games nas opções.')}</p>`
        : `<p class="fkvb-when"><span>${t('Eles saem de Jogos Locais e ganham a plataforma própria. Tempo jogado, capa e conquistas continuam.')}</span></p>
          <div class="fkvb-list">${ui.list.map(g => `<button type="button" class="fkvb-row is-hist fkfg-row" role="checkbox" aria-checked="${ui.on.has(g.id)}" data-fg="g:${esc(g.id)}"><span class="fkfg-box" aria-hidden="true"></span><span class="fkvb-name">${esc(g.title)}</span></button>`).join('')}</div>`;
    box.innerHTML = `<div class="fkvb-head"><h2>${t('Mover para Fan Games')}</h2></div><div class="fkvb-body">${body}</div>
      <div class="fkvb-foot"><span></span><button type="button" class="fk-btn" data-fg="no">${ui.list && ui.list.length ? t('Agora não') : t('Fechar')}</button>${ui.list && ui.list.length ? `<button type="button" class="fk-btn fkvb-go" data-fg="ok"${n ? '' : ' disabled'}><span>${t({ one: 'Mover 1 jogo', other: 'Mover {n} jogos' }, { n })}</span></button>` : ''}</div>`;
    const next = (key && box.querySelector(`[data-fg="${root.CSS.escape(key)}"]:not(:disabled)`)) || box.querySelector('[data-fg="ok"]:not(:disabled)') || box.querySelector('[data-fg="no"]');
    ui.shown = !!ui.list;
    next.classList.add('fk-pad-focus');
    next.focus({ preventScroll: true });
  }

  async function click(e) {
    const b = e.target.closest('[data-fg]');
    if (!b || !ui) return;
    const k = b.dataset.fg, me = ui, warn = err => console.warn('[fork:fan-games]', err.message);
    if (k.startsWith('g:')) {
      const id = k.slice(2);
      if (ui.on.has(id)) ui.on.delete(id); else ui.on.add(id);
      ui.back.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus'));
      b.classList.add('fk-pad-focus');
      draw();
    } else if (k === 'no') {
      const left = (ui.list || []).map(g => g.id);
      if (left.length) api().fanDismiss(left).catch(warn);
      ui.back._fkClose();
    } else {
      const ids = [...ui.on], rest = ui.list.map(g => g.id).filter(id => !me.on.has(id));
      b.disabled = true;
      try {
        await api().fanAccept(ids);
        if (rest.length) await api().fanDismiss(rest);
        me.back._fkClose();
        const again = () => api().fanDownloads(true).catch(warn); // já confere as versões dos que chegaram
        again();
      } catch (err) { warn(err); b.disabled = false; }
    }
  }

  // deep: pedido pela pessoa, nas Configurações; também olha a pasta de cada jogo
  async function open({ deep = false } = {}) {
    const f = api();
    if (!f || !root.FORK_MODAL || (ui && ui.back.isConnected)) return;
    const tv = root.document.body.classList.contains('fkc-console-theme'), opener = root.document.activeElement;
    ui = { list: null, on: new Set() };
    const me = ui;
    ui.back = root.FORK_MODAL.open({
      id: 'fkFanGames', ariaLabel: t('Mover para Fan Games'), html: `<div class="fk-modal fkvb fkfg${tv ? ' is-console' : ''}"></div>`,
      onClose: () => { ui = null; if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); }
    });
    ui.back.querySelector('.fkvb').addEventListener('click', click);
    draw();
    const list = await f.fanSuggestions(deep).catch(e => { console.warn('[fork:fan-games] sugestões:', e.message); return []; });
    if (ui !== me) return;
    ui.list = list;
    ui.on = new Set(list.map(g => g.id));
    draw();
  }

  // Configurações: a seção do Desktop e o que os botões fazem nos dois modos (fanAdd, fanFind, fanRm:<pasta>)
  const section = (loc, { sec, card, row, btn }) => sec(t('Fan Games'), t('Jogos feitos por fãs, com plataforma própria na Biblioteca. O que aparecer nestas pastas já entra nela.'), card(
    (loc.pastasFanGames || []).map(p => row(esc(p), t('Monitorada'), btn('fanRm:' + p, t('Remover'), ' danger'))).join('')
    + row(t('Pasta de Fan Games'), t('Escolha a pasta onde ficam os seus fan games.'), btn('fanAdd', t('Adicionar pasta')))
    + row(t('Procurar fan games nos Jogos locais'), t('Mostra os que parecem ser e você escolhe quais mover.'), btn('fanFind', t('Procurar')))));
  async function act(id, setLocal) {
    if (id === 'fanFind') { root.FORK_HUB.openTool('fan-games', { deep: true }); return ''; }
    const rm = id.startsWith('fanRm:'), r = rm ? await api().localRemoveFanFolder(id.slice(6)) : await api().localAddFanFolder();
    if (!r || r.canceled) return '';
    if (r.state) setLocal(r.state);
    if (r.ok && !rm) root.FORK_HUB.openTool('local-scan'); // mostra o que tem na pasta, para escolher o que entra
    return r.error || (rm ? t('Pasta removida.') : t('Pasta adicionada.'));
  }

  root.FORK_FAN_GAMES = { open, label, run, section, act };
})(typeof window !== 'undefined' ? window : globalThis);

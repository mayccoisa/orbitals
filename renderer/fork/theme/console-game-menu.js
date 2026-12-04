'use strict';
// [FORK] Opções do jogo no perfil do Console (docs/CONSOLE-AJUSTES-PLAN.md, ajuste 1): X no perfil abre uma camada com
// status, renomear, buscar capa online e escolher imagem. Reaproveita as pontes que o Details e o Desktop já usam
// (game:status, game:rename, pccover:options/use/own): nenhum IPC novo, nada escrito na pasta do jogo.
// Não faz: abrir pasta, emulador nem Art Studio (ficam no Desktop). A camada é do focus-engine do perfil (pushLayer),
// B fecha só ela e devolve o foco a quem a abriu.
(function (root) {
  const STATUS = [['', 'Não iniciado'], ['playing', 'Jogando'], ['finished', 'Zerado'], ['abandoned', 'Pausado']];
  const app = () => root.boxshelf || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEYS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL-', 'ZXCVBNM:.\''];

  // Ações que valem para o jogo (pura, testada): capa e nome só para jogos de PC (Jogos Locais, PC, Custom, Recomp),
  // que o main reconhece por id; status vale para todo jogo com id.
  function actionsFor(game, has) {
    const g = game || {};
    const out = [];
    if (!g.id) return out;
    if (has.status) out.push('status');
    const pc = g.kind === 'steam';
    if (pc && has.rename) out.push('rename');
    if (pc && has.coverSearch) out.push('cover-search');
    if (pc && has.coverOwn) out.push('cover-own');
    if (pc && has.picker) out.push('icon-search', 'hero-search'); // ícone e fundo só com o picker de busca de imagens
    return out;
  }
  function statusOf(cfg, id) {
    const o = cfg && cfg.games && cfg.games[String(id)];
    return (o && typeof o.status === 'string') ? o.status : '';
  }

  // o estilo mora aqui e entra no primeiro open: custo zero para quem nunca abre as opções (orcamento-performance)
  const CSS = ".fkgm { position: fixed; inset: 0; z-index: 61; display: grid; place-items: center; padding: calc(36 * var(--fkc-u)) var(--fkc-gutter) calc(84 * var(--fkc-u)); box-sizing: border-box; }.fkgm-backdrop { position: absolute; inset: 0; background: rgba(7, 8, 11, 0.9); }.fkgm-panel { position: relative; width: min(100%, calc(760 * var(--fkc-u))); max-height: 100%; overflow: auto; background: var(--fkc-surface, #16181d); border-radius: calc(16 * var(--fkc-u)); padding: calc(28 * var(--fkc-u)); display: grid; gap: calc(16 * var(--fkc-u)); box-sizing: border-box; }.fkgm-head { display: grid; gap: calc(4 * var(--fkc-u)); }.fkgm-title { margin: 0; font-size: var(--fkc-h2, 1.5rem); font-weight: 600; color: var(--fkc-ink); }.fkgm-sub, .fkgm-sec, .fkgm-msg { margin: 0; color: var(--fkc-muted, rgba(255,255,255,.66)); font-size: var(--fkc-body); }.fkgm-sec { font-size: var(--fkc-label); font-weight: 500; margin-top: calc(8 * var(--fkc-u)); }.fkgm-msg { color: var(--fkc-ink); }.fkgm-body { display: grid; gap: calc(8 * var(--fkc-u)); }.fkgm-status { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: calc(8 * var(--fkc-u)); }.fkgm-row { justify-content: flex-start; }.fkgm-status .fkgm-row { justify-content: center; }.fkgm-input { width: 100%; box-sizing: border-box; font: inherit; font-size: var(--fkc-body); color: var(--fkc-ink); background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: calc(10 * var(--fkc-u)); padding: calc(12 * var(--fkc-u)) calc(16 * var(--fkc-u)); }.fkgm-osk { grid-template-columns: repeat(10, minmax(0, 1fr)); }.fkgm-save { background: var(--fkc-sel-bg); color: var(--fkc-sel-ink); }.fkgm-covers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: calc(12 * var(--fkc-u)); }.fkgm-cover { appearance: none; border: 0; padding: calc(6 * var(--fkc-u)); border-radius: calc(12 * var(--fkc-u)); background: rgba(255,255,255,.04); color: var(--fkc-ink); font: inherit; font-size: var(--fkc-label); display: grid; gap: calc(6 * var(--fkc-u)); cursor: pointer; text-align: start; }.fkgm-cover img { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: calc(8 * var(--fkc-u)); }.fkgm-cover span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.fkgm-cover.fx-focus, .fkgm-cover:hover { background: var(--fkc-sel-bg); color: var(--fkc-sel-ink); }";
  function ensureCss() {
    if (root.document.getElementById('fkgm-css')) return;
    const s = root.document.createElement('style');
    s.id = 'fkgm-css';
    s.textContent = CSS;
    root.document.head.appendChild(s);
  }

  let m = null; // { el, h, opener, view, upper }

  const btn = (attrs, label, hints, cls) => `<button type="button" class="fkc-btn fkgm-row${cls ? ' ' + cls : ''}" ${attrs} data-fx data-fx-group="game-menu" data-fx-hints="${esc(hints)}">${label}</button>`;

  function mainHtml(h) {
    const has = { status: !!app().gameStatus, rename: !!app().renameGame, coverSearch: !!(app().pcCoverOptions && app().pcCoverUse), coverOwn: !!app().pcCoverOwn, picker: !!coverPicker };
    const acts = actionsFor(h.game, has);
    const cur = statusOf(h.ctx.getConfig && h.ctx.getConfig(), h.game.id);
    const rows = [];
    if (acts.includes('status')) {
      rows.push('<p class="fkgm-sec">Status</p><div class="fkgm-status" role="radiogroup" aria-label="Status do jogo">');
      STATUS.forEach(([id, label], i) => rows.push(`<button type="button" role="radio" aria-checked="${cur === id}" class="fkc-btn fkgm-row${cur === id ? ' sel' : ''}" data-gm-st="${id}" data-fx data-fx-group="game-menu" data-fx-id="gm-st-${i}"${cur === id ? ' data-fx-default' : ''} data-fx-hints="ok:Marcar status;back:Fechar">${esc(label)}</button>`));
      rows.push('</div>');
    }
    if (acts.some(a => a !== 'status')) rows.push('<p class="fkgm-sec">Jogo</p>');
    if (acts.includes('rename')) rows.push(btn('data-gm-act="rename" data-fx-id="gm-rename"', 'Renomear jogo', 'ok:Renomear;back:Fechar'));
    if (acts.includes('cover-search')) rows.push(btn('data-gm-act="cover-search" data-fx-id="gm-cover-search"', 'Buscar capa', 'ok:Buscar capa;back:Fechar'));
    if (acts.includes('cover-own')) rows.push(btn('data-gm-act="cover-own" data-fx-id="gm-cover-own"', 'Trocar capa', 'ok:Trocar capa;back:Fechar'));
    if (acts.includes('icon-search')) rows.push(btn('data-gm-act="icon-search" data-fx-id="gm-icon-search"', 'Buscar ícone', 'ok:Buscar ícone;back:Fechar'));
    if (acts.includes('hero-search')) rows.push(btn('data-gm-act="hero-search" data-fx-id="gm-hero-search"', 'Buscar fundo', 'ok:Buscar fundo;back:Fechar'));
    return `<header class="fkgm-head"><h2 class="fkgm-title">Opções do jogo</h2><p class="fkgm-sub">${esc(h.game.title)}</p></header>
      <div class="fkgm-body">${rows.join('')}</div><p class="fkgm-msg" data-gm-msg role="status" hidden></p>`;
  }

  function renameHtml(h) {
    const keys = KEYS.map((row, ri) => row.split('').map((ch, ci) => `<button type="button" class="fkc-skey" data-gm-key="${esc(ch)}" data-fx data-fx-group="game-menu" data-fx-id="gm-k-${ri}-${ci}"${ri === 1 && ci === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:Digitar;x:Apagar;y:Espaço;back:Voltar">${esc(ch)}</button>`).join('')).join('');
    return `<header class="fkgm-head"><h2 class="fkgm-title">Renomear jogo</h2><p class="fkgm-sub">O nome muda só no Orbitals. Vazio volta ao nome original.</p></header>
      <input type="text" class="fkgm-input" data-gm-input maxlength="120" value="${esc(h.game.title)}" aria-label="Nome do jogo" autocomplete="off" spellcheck="false">
      <div class="fkc-search-keys fkgm-osk" role="group" aria-label="Teclado na tela">${keys}
        <button type="button" class="fkc-skey fkc-skey-wide" data-gm-key=" " data-fx data-fx-group="game-menu" data-fx-id="gm-k-space" data-fx-hints="ok:Espaço;back:Voltar">Espaço</button>
        <button type="button" class="fkc-skey fkc-skey-wide" data-gm-key="BACK" data-fx data-fx-group="game-menu" data-fx-id="gm-k-back" data-fx-hints="ok:Apagar;back:Voltar">Apagar</button>
        <button type="button" class="fkc-skey fkc-skey-wide" data-gm-key="CLEAR" data-fx data-fx-group="game-menu" data-fx-id="gm-k-clear" data-fx-hints="ok:Limpar;back:Voltar">Limpar</button>
        <button type="button" class="fkc-skey fkc-skey-wide" data-gm-key="RESET" data-fx data-fx-group="game-menu" data-fx-id="gm-k-reset" data-fx-hints="ok:Voltar ao nome original;back:Voltar">Nome original</button>
        <button type="button" class="fkc-skey fkc-skey-wide fkgm-save" data-gm-key="SAVE" data-fx data-fx-group="game-menu" data-fx-id="gm-k-save" data-fx-hints="ok:Salvar nome;back:Voltar">Salvar</button>
      </div><p class="fkgm-msg" data-gm-msg role="status" hidden></p>`;
  }

  function coversHtml(h, list) {
    const items = list.map((o, i) => `<button type="button" class="fkgm-cover" data-gm-cover="${esc(o.key)}" data-fx data-fx-group="game-menu" data-fx-id="gm-c-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:Usar esta capa;back:Voltar" aria-label="${esc(o.label || 'Capa')}"><img src="${esc(o.thumb)}" alt="" loading="lazy" decoding="async"><span>${esc(o.label || '')}</span></button>`).join('');
    return `<header class="fkgm-head"><h2 class="fkgm-title">Escolher capa</h2><p class="fkgm-sub">${list.length} ${list.length === 1 ? 'opção encontrada' : 'opções encontradas'} para ${esc(h.game.title)}</p></header>
      <div class="fkgm-covers">${items}</div><p class="fkgm-msg" data-gm-msg role="status" hidden></p>`;
  }

  function say(text) {
    const p = m && m.el.querySelector('[data-gm-msg]');
    if (!p) return;
    p.hidden = !text;
    p.textContent = text || '';
  }

  function show(view, html) {
    if (!m) return;
    m.view = view;
    m.el.querySelector('.fkgm-panel').innerHTML = html;
    wire();
    const first = m.el.querySelector('.fkgm-panel [data-fx-default]') || m.el.querySelector('.fkgm-panel [data-fx]');
    if (first) m.h.engine.focus(first, 'restore');
  }

  function refreshLibrary() {
    const b = root.BS_FORK_BRIDGE;
    if (b && b.rescanLibrary) b.rescanLibrary().catch(e => console.warn('[fork:console-game-menu] reler biblioteca:', e && e.message));
  }

  async function setStatus(id) {
    const h = m.h;
    const cfg = h.ctx.getConfig ? h.ctx.getConfig() : null;
    try {
      await app().gameStatus(h.game.id, id);
      if (cfg) { cfg.games = cfg.games || {}; cfg.games[h.game.id] = Object.assign({}, cfg.games[h.game.id], { status: id }); if (!id) delete cfg.games[h.game.id].status; }
      if (!m) return;
      m.el.querySelectorAll('[data-gm-st]').forEach(b => { const on = b.getAttribute('data-gm-st') === id; b.classList.toggle('sel', on); b.setAttribute('aria-checked', String(on)); });
      say('Status salvo.');
    } catch (e) {
      console.warn('[fork:console-game-menu] status:', e && e.message);
      say('Não foi possível salvar o status. Tente de novo.');
    }
  }

  async function saveName(raw) {
    const h = m.h;
    const clean = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    try {
      await app().renameGame({ id: h.game.id, title: clean });
      h.game.title = clean || h.game.fileTitle || h.game.title;
      if (h.onRenamed) h.onRenamed(h.game.title);
      refreshLibrary();
      show('main', mainHtml(h));
      say('Nome salvo.');
    } catch (e) {
      console.warn('[fork:console-game-menu] renomear:', e && e.message);
      say('Não foi possível renomear. Tente de novo.');
    }
  }

  async function searchCovers() {
    const h = m.h;
    say('Buscando capas online…');
    try {
      const r = await app().pcCoverOptions(h.game.id);
      if (!m) return;
      const list = (r && Array.isArray(r.list) ? r.list : []).filter(o => o && o.key && o.key !== 'current' && /^(bsfile|https):/i.test(String(o.thumb || ''))).slice(0, 24);
      if (!list.length) { say('Nenhuma capa encontrada online. Use "Trocar capa".'); return; }
      show('covers', coversHtml(h, list));
    } catch (e) {
      console.warn('[fork:console-game-menu] buscar capa:', e && e.message);
      say('A busca de capa falhou. Confira a internet e tente de novo.');
    }
  }

  async function useCover(key) {
    const h = m.h;
    try {
      await app().pcCoverUse(h.game.id, key);
      refreshLibrary();
      show('main', mainHtml(h));
      say('Capa trocada.');
    } catch (e) {
      console.warn('[fork:console-game-menu] usar capa:', e && e.message);
      say('Não foi possível usar esta capa. Escolha outra.');
    }
  }

  async function ownCover() {
    const h = m.h;
    try {
      const r = await app().pcCoverOwn(h.game.id);
      if (!m || !r || r.canceled) return;
      refreshLibrary();
      say(r.ok ? 'Capa trocada.' : 'A imagem não foi aceita. Use JPG, PNG ou WebP.');
    } catch (e) {
      console.warn('[fork:console-game-menu] imagem própria:', e && e.message);
      say('Não foi possível usar esta imagem.');
    }
  }

  // Ponto de extensão das capas (CONSOLE-AJUSTES-PLAN, D6): toda troca de capa do Console passa por aqui.
  // kind 'search' = buscar online, 'own' = escolher imagem. O stub usa o que já existe (pccover:options/use e o
  // seletor de arquivo); a fatia da busca de imagens troca o picker por setCoverPicker(fn) sem mexer no menu.
  let coverPicker = null;
  function setCoverPicker(fn) { coverPicker = typeof fn === 'function' ? fn : null; }
  function openCoverPicker(game, kind) {
    // o picker desenha dentro do painel do menu (view 'picker'); B volta às opções; setAction recebe X e Y
    if (coverPicker) {
      const r = coverPicker(game, kind, { done: (msg) => { refreshLibrary(); say(msg || 'Capa trocada.'); }, say,
        show: html => show('picker', html), panel: () => m && m.el.querySelector('.fkgm-panel'), engine: m && m.h.engine,
        setAction: fn => { if (m) m.pickerAction = typeof fn === 'function' ? fn : null; }, keys: KEYS, back: () => m && show('main', mainHtml(m.h)) });
      if (r !== false) return r;
    }
    return kind === 'own' ? ownCover() : searchCovers();
  }

  function typeKey(k) {
    const inp = m && m.el.querySelector('[data-gm-input]');
    if (!inp) return;
    if (k === 'SAVE') return saveName(inp.value);
    if (k === 'RESET') return saveName('');
    if (k === 'BACK') inp.value = inp.value.slice(0, -1);
    else if (k === 'CLEAR') inp.value = '';
    else if (inp.value.length < 120) inp.value += k;
    return null;
  }

  function wire() {
    const p = m.el.querySelector('.fkgm-panel');
    p.querySelectorAll('[data-gm-st]').forEach(b => b.addEventListener('click', () => setStatus(b.getAttribute('data-gm-st'))));
    p.querySelectorAll('[data-gm-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.getAttribute('data-gm-act');
      if (a === 'rename') show('rename', renameHtml(m.h));
      else if (a === 'cover-search') openCoverPicker(m.h.game, 'search');
      else if (a === 'cover-own') openCoverPicker(m.h.game, 'own');
      else if (a === 'icon-search') openCoverPicker(m.h.game, 'icon');
      else if (a === 'hero-search') openCoverPicker(m.h.game, 'hero');
    }));
    p.querySelectorAll('[data-gm-key]').forEach(b => b.addEventListener('click', () => typeKey(b.getAttribute('data-gm-key'))));
    p.querySelectorAll('[data-gm-cover]').forEach(b => b.addEventListener('click', () => useCover(b.getAttribute('data-gm-cover'))));
    const form = p.querySelector('[data-gm-input]');
    if (form) form.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveName(form.value); } });
  }

  function onAction(act) {
    if (!m) return false;
    if (act === 'back') {
      if (m.view !== 'main') { m.pickerAction = null; show('main', mainHtml(m.h)); return true; }
      close(); return true;
    }
    if (m.view === 'picker' && m.pickerAction && m.pickerAction(act)) return true;
    if (m.view === 'rename' && (act === 'x' || act === 'y')) { typeKey(act === 'x' ? 'BACK' : ' '); return true; }
    if (act === 'lb' || act === 'rb' || act === 'lt' || act === 'rt' || act === 'x' || act === 'y' || act === 'view') return true;
    return false;
  }

  // h: { game, ctx, engine, mountEl, onRenamed }
  function open(h) {
    if (!h || !h.game || !h.engine || !h.mountEl) return false;
    if (m) close(true);
    ensureCss();
    const el = root.document.createElement('div');
    el.className = 'fkgm';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Opções do jogo');
    el.setAttribute('data-fx-hints', 'back:Fechar');
    el.innerHTML = '<div class="fkgm-backdrop" data-gm-close></div><div class="fkgm-panel"></div>';
    m = { el, h, opener: h.engine.focused(), view: 'main' };
    el.querySelector('[data-gm-close]').addEventListener('click', () => close());
    h.mountEl.appendChild(el);
    h.engine.pushLayer(el, onAction, 'game-menu');
    show('main', mainHtml(h));
    if (h.ctx.playSfx) h.ctx.playSfx('open');
    return true;
  }

  function close(silent) {
    if (!m) return;
    const cur = m;
    m = null;
    cur.h.engine.popLayer(cur.el);
    cur.el.remove();
    if (cur.opener && cur.opener.isConnected) cur.h.engine.focus(cur.opener, 'restore');
    if (!silent && cur.h.ctx.playSfx) cur.h.ctx.playSfx('back');
  }

  // o botão Opções do cabeçalho do perfil (console-game.js só o posiciona)
  const buttonHtml = (icon = (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS.tag) || '') => `<button type="button" class="fkc-btn" data-gmenu aria-label="Opções do jogo" data-fx data-fx-group="game-actions" data-fx-id="game-menu-hdr" data-fx-hints="ok:Opções do jogo;lbrb:Trocar de aba;back:Fechar">${icon || ''}<span>Opções</span></button>`;
  // ligações do perfil do jogo (console-game.js), aqui para o perfil ficar dentro do orçamento de tamanho:
  // openFor abre o menu sobre o perfil aberto (st = { game, ctx, engine, el }) e mantém o título em dia ao renomear;
  // profileClosed redesenha a grade por baixo quando o perfil fecha depois de uma arte nova (CONSOLE-AJUSTES 4)
  function openFor(st) {
    if (!st || !st.game || !st.game.id) return false;
    return open({ game: st.game, ctx: st.ctx, engine: st.engine, mountEl: st.el, onRenamed: t => { const h = st.el.querySelector('#fkg-title'); if (h) h.textContent = t; } });
  }
  function profileClosed() { if (root.FORK_CONSOLE && root.FORK_CONSOLE.refreshIfDirty) root.FORK_CONSOLE.refreshIfDirty(); }
  const api = { buttonHtml, open, openFor, profileClosed, close, actionsFor, statusOf, STATUS, openCoverPicker, setCoverPicker, isOpen: () => !!m };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_GAME_MENU = api;
})(typeof window !== 'undefined' ? window : globalThis);

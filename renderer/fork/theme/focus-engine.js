'use strict';
// [FORK] Motor de foco do tema Console (carregado sob demanda por manager.js).
(function (root) {
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

  function pickSpatial(from, rects, dir, keep) {
    const d = DIRS[dir];
    if (!d || !from) return -1;
    const cx = from.left + from.width / 2;
    const cy = from.top + from.height / 2;
    let best = -1;
    let bestScore = Infinity;
    rects.forEach((r, i) => {
      if (!r || r === from || (keep && !keep(i))) return;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const main = d[0] ? (x - cx) * d[0] : (y - cy) * d[1];
      if (main <= 1) return;
      // desvio lateral medido até a borda do alvo: um painel largo logo abaixo ganha de um botão pequeno mais longe
      const cross = d[0] ? Math.abs(y - cy) : Math.abs(x - cx);
      const gap = Math.max(0, cross - (d[0] ? r.height : r.width) / 2);
      const score = main + gap * 2.2 + cross * 0.1;
      if (score < bestScore) { bestScore = score; best = i; }
    });
    return best;
  }

  function pickMove(from, rects, groups, dir, fromGroup, lockX) {
    const locked = (dir === 'left' || dir === 'right') && lockX && lockX.includes(fromGroup);
    if (locked) return pickSpatial(from, rects, dir, i => groups[i] === fromGroup);
    if (dir === 'up' || dir === 'down') {
      const same = pickSpatial(from, rects, dir, i => groups[i] === fromGroup);
      if (same >= 0) return same;
    }
    // do conteúdo para a barra do topo, só com o B
    return pickSpatial(from, rects, dir, fromGroup === 'bar' ? null : i => groups[i] !== 'bar');
  }

  function cycle(stops, current, delta) {
    if (!stops || !stops.length) return null;
    const i = stops.indexOf(current);
    const n = stops.length;
    return stops[(((i < 0 ? 0 : i) + delta) % n + n) % n];
  }

  function isTopRowInContainer(targetRect, siblingRects) {
    if (!targetRect || !Array.isArray(siblingRects)) return false;
    for (let i = 0; i < siblingRects.length; i++) {
      const r = siblingRects[i];
      if (!r || r === targetRect) continue;
      if (r.top < targetRect.top - 4 && r.bottom <= targetRect.top + 6) return false;
    }
    return true;
  }

  function findScrollContainer(el, limitEl) {
    let cur = el && el.parentElement;
    const win = root.window || root;
    while (cur && cur !== limitEl && cur !== (root.document && root.document.body)) {
      if ((cur.scrollHeight || 0) > (cur.clientHeight || 0) + 1) {
        if (typeof win.getComputedStyle === 'function') {
          const ov = win.getComputedStyle(cur).overflowY;
          if (ov === 'auto' || ov === 'scroll' || ov === 'overlay') return cur;
        } else return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function createEngine(opts) {
    const o = opts || {};
    const memory = new Map();
    const layers = [];
    const listeners = new Set();
    let screen = 'home';
    let focused = null;
    const log = o.log || (() => {});

    const top = () => {
      const modal = o.topModal ? o.topModal() : null;
      if (modal) return { el: modal, id: 'modal', modal: true };
      return layers.length ? layers[layers.length - 1] : null;
    };
    const scopeOf = scope => scope || (top() && top().el) || o.root();
    const itemsWithRects = scope => {
      const nodes = scopeOf(scope).querySelectorAll('[data-fx]');
      const list = [], rects = [];
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (!el || !el.isConnected || el.hasAttribute('data-fx-tab')) continue; // aba só troca por LB/RB, LT/RT ou clique
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) { list.push(el); rects.push(r); }
      }
      return { list, rects };
    };
    const items = scope => itemsWithRects(scope).list;
    const groupOf = el => (el && el.getAttribute('data-fx-group')) || 'default';
    const emit = () => listeners.forEach(fn => { try { fn(context()); } catch (e) { log('[fork:focus] ouvinte falhou', e.message); } });

    function revealElement(el) {
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const scope = (top() && top().el) || (o.root && o.root()) || null;
      const sc = findScrollContainer(el, scope);
      if (!sc || !(sc.scrollTop > 0)) return;
      const elRect = el.getBoundingClientRect();
      const topGap = elRect.top - sc.getBoundingClientRect().top;
      if (topGap < Math.max(180, elRect.height * 1.5)) {
        const nodes = sc.querySelectorAll('[data-fx]');
        let hasAbove = false;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (!n || n === el || !n.isConnected) continue;
          const r = n.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.top < elRect.top - 4 && r.bottom <= elRect.top + 6) { hasAbove = true; break; }
        }
        if (!hasAbove) { sc.scrollTop = 0; return; }
      }
      if (topGap < 24) sc.scrollTop = Math.max(0, sc.scrollTop - (24 - topGap));
    }

    function focus(el, why) {
      if (!el) return false;
      if (focused && focused !== el) focused.classList.remove('fx-focus');
      focused = el;
      el.classList.add('fx-focus');
      memory.set(screen + '|' + groupOf(el), el.getAttribute('data-fx-id') || '');
      try { el.focus({ preventScroll: true }); } catch (e) { log('[fork:focus] focus falhou', e.message); }
      if (why !== 'restore') revealElement(el);
      emit();
      return true;
    }

    function enterGroup(group, scope) {
      const list = items(scope).filter(el => groupOf(el) === group);
      if (!list.length) return false;
      const id = memory.get(screen + '|' + group);
      const remembered = id ? list.find(el => el.getAttribute('data-fx-id') === id) : null;
      return focus(remembered || list.find(el => el.hasAttribute('data-fx-default')) || list[0], 'restore');
    }

    function move(dir) {
      const { list, rects } = itemsWithRects();
      if (!list.length) return false;
      const curIdx = focused ? list.indexOf(focused) : -1;
      if (curIdx < 0) return enterGroup(groupOf(list[0])) || focus(list[0]);
      const idx = pickMove(rects[curIdx], rects, list.map(groupOf), dir, groupOf(focused), o.lockX);
      if (idx < 0) return false;
      const target = list[idx];
      // mudar de grupo devolve o foco que o usuário deixou lá
      if (groupOf(target) !== groupOf(focused)) {
        const g = groupOf(target);
        const id = memory.get(screen + '|' + g);
        const back = id ? list.find(el => groupOf(el) === g && el.getAttribute('data-fx-id') === id) : null;
        // grupo novo sem lembrança: entra pelo item padrão dele (ex.: Abrir jogo, não o botão ao lado)
        const preferred = back || list.find(el => groupOf(el) === g && el.hasAttribute('data-fx-default'));
        return focus(preferred || target);
      }
      return focus(target);
    }

    // Uma ação chega: a camada do topo decide primeiro; o que ela não usar vira foco espacial ou clique.
    function handle(act) {
      const t = top();
      if (t && t.modal) return false; // modal do fork: o roteador do manager cuida (modal-input-isolation)
      if (t && t.onAction && t.onAction(act, focused) === true) return true;
      if (DIRS[act]) return move(act);
      if (act === 'ok' && focused) { focused.click(); return true; }
      return false;
    }

    function pushLayer(el, onAction, id) {
      layers.push({ el, onAction, id: id || 'layer' + layers.length });
      drop();
      move('down');
      emit();
    }
    function popLayer(el) {
      const i = layers.findIndex(l => l.el === el);
      if (i >= 0) layers.splice(i, 1);
      drop();
      emit();
    }

    // Soltar o foco tira também o anel: senão o item da tela anterior fica marcado junto com o novo.
    function drop() { if (focused) focused.classList.remove('fx-focus'); focused = null; }
    function setScreen(id) { screen = id; drop(); emit(); }

    // Rodapé: os comandos que valem para o foco atual (data-fx-hints="ok:Abrir;x:Opções") somados aos da camada.
    function context() {
      const hints = [];
      const add = str => String(str || '').split(';').forEach(p => {
        const [btn, label] = p.split(':');
        if (btn && label && !hints.some(h => h.btn === btn)) hints.push({ btn: btn.trim(), label: label.trim() });
      });
      if (focused) add(focused.getAttribute('data-fx-hints'));
      const t = top();
      if (t && t.el && t.el.getAttribute) add(t.el.getAttribute('data-fx-hints'));
      // camada que fixa a ordem do rodapé (data-fx-hints-order="ok,x,y,lbrb,back"): botões fora da lista vêm depois
      const order = t && t.el && t.el.getAttribute && t.el.getAttribute('data-fx-hints-order');
      if (order) { const o = order.split(','), rank = b => { const i = o.indexOf(b); return i < 0 ? o.length : i; }; hints.sort((a, b) => rank(a.btn) - rank(b.btn)); }
      return { screen, group: groupOf(focused), focusedId: focused && focused.getAttribute('data-fx-id'), hints };
    }

    return {
      handle, move, focus, enterGroup, pushLayer, popLayer, setScreen, context,
      focused: () => focused,
      top,
      onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); },
      reset: () => { if (focused) focused.classList.remove('fx-focus'); focused = null; layers.length = 0; memory.clear(); listeners.clear(); }
    };
  }

  const api = { pickSpatial, pickMove, cycle, isTopRowInContainer, createEngine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_FOCUS = api;
})(typeof window !== 'undefined' ? window : globalThis);

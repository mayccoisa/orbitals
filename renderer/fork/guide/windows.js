'use strict';
// [FORK] Alternador de janelas abertas em carrossel tela cheia (estilo console) no Guia.
// Mostra miniaturas reais (16:9) das janelas abertas lado a lado, com card central em
// destaque, ícone do app, alternância com A/Enter e fechamento com X/Delete.
(function (root) {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function create({ api, changed, showToast, closeGuide }) {
    let list = [];
    let loading = false;
    let selected = null;
    let idx = 0;
    let hostEl = null;

    const clampIdx = () => {
      if (!list.length) { idx = 0; return; }
      if (idx < 0) idx = 0;
      if (idx >= list.length) idx = list.length - 1;
    };

    function current() {
      clampIdx();
      return list[idx] || null;
    }

    async function load() {
      if (!api || !api.listWindows) return [];
      const prevHwnd = (list[idx] && list[idx].hwnd) || '';
      loading = true;
      selected = null;
      changed();
      try {
        const r = await api.listWindows();
        list = Array.isArray(r && r.windows) ? r.windows : [];
        const keep = prevHwnd ? list.findIndex(w => w.hwnd === prevHwnd) : -1;
        idx = keep >= 0 ? keep : 0;
      } catch {
        list = [];
        idx = 0;
      } finally {
        loading = false;
        changed();
      }
      return list;
    }

    async function focus(w) {
      const target = w || current();
      if (!api || !api.focusWindow || !target || !target.hwnd) return;
      try {
        await api.focusWindow(target.hwnd);
        selected = null;
        if (typeof closeGuide === 'function') closeGuide();
      } catch {
        showToast('Não foi possível alternar para a janela');
      }
    }

    async function closeWin(w) {
      const target = w || current();
      if (!api || !api.closeWindow || !target || !target.hwnd) return;
      try {
        await api.closeWindow(target.hwnd);
        showToast('Fechando ' + (target.title || target.processName || 'janela'));
        selected = null;
        setTimeout(() => load(), 450);
      } catch {
        showToast('Não foi possível fechar a janela');
      }
    }

    function metaSub(w) {
      const parts = [];
      if (w && w.processName) parts.push(w.processName);
      parts.push(list.length === 1 ? '1 janela' : `${idx + 1} de ${list.length} janelas`);
      if (w && w.minimized) parts.push('Minimizada');
      return parts.join(' · ');
    }

    function syncDom() {
      if (!hostEl) return false;
      const cards = hostEl.querySelectorAll('.ws-card[data-ws-idx]');
      cards.forEach(card => {
        const i = Number(card.dataset.wsIdx);
        const off = i - idx;
        card.style.setProperty('--ws-off', String(off));
        card.classList.toggle('is-active', off === 0);
        card.classList.toggle('is-near', Math.abs(off) === 1);
        card.classList.toggle('is-far', Math.abs(off) === 2);
        card.classList.toggle('is-hidden', Math.abs(off) > 2);
      });
      const w = current();
      const titleEl = hostEl.querySelector('.ws-meta-title');
      const subEl = hostEl.querySelector('.ws-meta-sub');
      if (titleEl && w) {
        const ico = w.icon ? `<img class="ws-meta-ico" src="${esc(w.icon)}" alt="">` : '';
        titleEl.innerHTML = `${ico}<span>${esc(w.title || w.processName || 'Janela')}</span>`;
      }
      if (subEl && w) subEl.textContent = metaSub(w);
      return true;
    }

    function select(nextIdx) {
      if (!list.length) return false;
      const clamped = Math.max(0, Math.min(list.length - 1, Number(nextIdx) || 0));
      if (clamped === idx) return false;
      idx = clamped;
      if (!syncDom()) changed();
      return true;
    }

    function move(delta) {
      if (!list.length) return false;
      return select(idx + delta);
    }

    function renderCard(w, i) {
      const off = i - idx;
      const cls = ['ws-card'];
      if (off === 0) cls.push('is-active');
      else if (Math.abs(off) === 1) cls.push('is-near');
      else if (Math.abs(off) === 2) cls.push('is-far');
      else cls.push('is-hidden');
      const title = String(w.title || w.processName || 'Janela');
      const badge = w.icon ? `<span class="ws-card-badge"><img src="${esc(w.icon)}" alt=""></span>` : '';
      const media = w.thumbnail
        ? `<img class="ws-shot" src="${esc(w.thumbnail)}" alt="${esc(title)}" draggable="false">${badge}`
        : `<div class="ws-fallback">
             ${w.icon ? `<img class="ws-fallback-ico" src="${esc(w.icon)}" alt="">` : '<div class="ws-fallback-dot"></div>'}
             <div class="ws-fallback-name">${esc(title)}</div>
             ${w.minimized ? '<span class="ws-fallback-pill">Minimizada</span>' : ''}
           </div>`;
      return `<button type="button" class="${cls.join(' ')}" data-ws-idx="${i}" style="--ws-off:${off}" aria-label="${esc(title)}">${media}</button>`;
    }

    function renderFull({ glyph, glyphX }) {
      const g = typeof glyph === 'function' ? glyph : (k => (k === 'ok' ? 'A' : 'B'));
      const gx = typeof glyphX === 'function' ? glyphX : (k => String(k || '').toUpperCase());
      const w = current();

      let stageHtml;
      if (loading && !list.length) {
        stageHtml = '<div class="ws-empty"><div class="ws-empty-title">Capturando janelas abertas…</div><div class="ws-empty-sub">Aguarde um instante</div></div>';
      } else if (!list.length) {
        stageHtml = '<div class="ws-empty"><div class="ws-empty-title">Nenhuma outra janela aberta</div><div class="ws-empty-sub">Abra um jogo ou aplicativo e pressione Atualizar</div></div>';
      } else {
        const ico = w && w.icon ? `<img class="ws-meta-ico" src="${esc(w.icon)}" alt="">` : '';
        stageHtml = `
          <div class="ws-viewport">
            <div class="ws-track">${list.map((item, i) => renderCard(item, i)).join('')}</div>
          </div>
          <div class="ws-meta">
            <div class="ws-meta-title">${ico}<span>${esc((w && (w.title || w.processName)) || 'Janela')}</span></div>
            <div class="ws-meta-sub">${esc(metaSub(w))}</div>
          </div>`;
      }

      return `
        <div class="ws-stage" id="wsStage">
          <div class="ws-center">${stageHtml}</div>
          <div class="ws-bar">
            <div class="ws-bar-side">
              <button type="button" class="ws-hint" data-ws-act="refresh"><b>${esc(gx('y'))}</b><span>${loading ? 'Atualizando…' : 'Atualizar'}</span></button>
              ${w ? `<button type="button" class="ws-hint is-danger" data-ws-act="close"><b>${esc(gx('x'))}</b><span>Fechar janela</span></button>` : ''}
            </div>
            <div class="ws-bar-side">
              <button type="button" class="ws-hint" data-ws-act="back"><b>${esc(g('back'))}</b><span>Voltar</span></button>
              ${w ? `<button type="button" class="ws-hint is-primary" data-ws-act="focus"><b>${esc(g('ok'))}</b><span>Alternar para janela</span></button>` : ''}
            </div>
          </div>
        </div>`;
    }

    function bind(container, { leaveSubView } = {}) {
      hostEl = container || null;
      if (!hostEl) return;
      const stage = hostEl.querySelector('#wsStage');
      if (!stage) return;
      let lastWheel = 0;
      stage.addEventListener('click', e => {
        const card = e.target.closest('[data-ws-idx]');
        if (card) {
          const i = Number(card.dataset.wsIdx);
          if (i === idx) focus(list[i]);
          else select(i);
          return;
        }
        const actBtn = e.target.closest('[data-ws-act]');
        if (!actBtn) return;
        const act = actBtn.dataset.wsAct;
        if (act === 'focus') focus(current());
        else if (act === 'close') closeWin(current());
        else if (act === 'refresh') load();
        else if (act === 'back' && typeof leaveSubView === 'function') leaveSubView();
      });
      stage.addEventListener('wheel', e => {
        const now = Date.now();
        if (now - lastWheel < 160) return;
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(d) < 8) return;
        lastWheel = now;
        move(d > 0 ? 1 : -1);
      }, { passive: true });
    }

    function onPress(btn, { leaveSubView } = {}) {
      if (btn === 'home') { if (typeof closeGuide === 'function') closeGuide(); return; }
      if (btn === 'b') { if (typeof leaveSubView === 'function') leaveSubView(); return; }
      if (btn === 'a') { focus(current()); return; }
      if (btn === 'x') { closeWin(current()); return; }
      if (btn === 'y') { load(); return; }
      if (btn === 'left') { move(-1); return; }
      if (btn === 'right') { move(1); return; }
    }

    return {
      load,
      count: () => list.length,
      current,
      index: () => idx,
      move,
      select,
      focus,
      closeWin,
      renderFull,
      bind,
      onPress,
      rows({ addRow, addSep, addLabel, htmlParts, leaveSubView }) {
        if (selected) {
          const title = String(selected.title || selected.processName || 'Janela').slice(0, 64);
          addRow({ id: 'win-sel-back', icon: 'back', label: 'Voltar para a lista', style: 'boxed', onChoose: () => { selected = null; changed(); } });
          addSep();
          addLabel(title);
          addRow({
            id: 'win-focus:' + selected.hwnd,
            icon: 'desktop',
            thumb: selected.icon || '',
            thumbSq: !!selected.icon,
            label: 'Abrir / Trazer para frente',
            sub: selected.processName || 'Alternar para esta janela',
            style: 'boxed',
            onChoose: () => focus(selected)
          });
          addRow({ id: 'win-close:' + selected.hwnd, icon: 'quit', label: 'Fechar janela', sub: 'Envia pedido de encerramento para o aplicativo', style: 'boxed', onChoose: () => closeWin(selected) });
          return;
        }
        addRow({ id: 'win-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: leaveSubView });
        addRow({ id: 'win-refresh', icon: 'restart', label: 'Atualizar lista', style: 'boxed', onChoose: () => load() });
        addSep();
        addLabel(loading ? 'Procurando janelas abertas…' : `Janelas abertas (${list.length})`);
        if (!loading && !list.length) {
          htmlParts.push('<div class="empty-msg">Nenhuma outra janela aberta no momento.</div>');
          return;
        }
        for (const w of list) {
          const title = String(w.title || w.processName || 'Janela').slice(0, 64);
          const sub = [w.processName, w.minimized ? 'Minimizada' : ''].filter(Boolean).join(' · ');
          addRow({
            id: 'win-item:' + w.hwnd,
            icon: 'desktop',
            thumb: w.icon || '',
            thumbSq: !!w.icon,
            label: title,
            sub: sub || 'Abrir ou fechar',
            chevron: true,
            style: 'boxed',
            onChoose: () => { selected = w; changed(); }
          });
        }
      },
      title: () => ({
        title: selected ? String(selected.title || selected.processName || 'Janela').slice(0, 32) : 'Janelas abertas',
        sub: selected ? (selected.processName || 'Escolha uma ação') : (loading ? 'Atualizando…' : `${list.length} aberta(s)`)
      })
    };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GUIDE_WINDOWS = api;
})(typeof window !== 'undefined' ? window : globalThis);

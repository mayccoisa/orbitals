'use strict';
// [FORK] Alternador de janelas abertas ("Janelas abertas") no Guia.
// Lista apenas janelas reais abertas (filtrando fantasmas do DWM) para
// alternar ou fechar apps travados direto pelo controle.
(function (root) {
  function create({ api, changed, showToast, closeGuide }) {
    let list = [];
    let loading = false;

    async function load() {
      if (!api || !api.listWindows) return [];
      loading = true;
      changed();
      try {
        const r = await api.listWindows();
        list = Array.isArray(r && r.windows) ? r.windows : [];
      } catch {
        list = [];
      } finally {
        loading = false;
        changed();
      }
      return list;
    }

    async function focus(w) {
      if (!api || !api.focusWindow || !w || !w.hwnd) return;
      try {
        await api.focusWindow(w.hwnd);
        if (typeof closeGuide === 'function') closeGuide();
      } catch {
        showToast('Não foi possível alternar para a janela');
      }
    }

    async function closeWin(w) {
      if (!api || !api.closeWindow || !w || !w.hwnd) return;
      try {
        await api.closeWindow(w.hwnd);
        showToast('Fechando ' + (w.title || w.processName || 'janela'));
        setTimeout(() => load(), 450);
      } catch {
        showToast('Não foi possível fechar a janela');
      }
    }

    return {
      load,
      count: () => list.length,
      rows({ addRow, addSep, addLabel, htmlParts, leaveSubView }) {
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
            id: 'win-focus:' + w.hwnd,
            icon: 'desktop',
            label: title,
            sub: sub || 'Alternar para esta janela',
            badge: 'Ir',
            style: 'boxed',
            onChoose: () => focus(w)
          });
          addRow({
            id: 'win-close:' + w.hwnd,
            icon: 'quit',
            label: 'Fechar ' + title.slice(0, 32),
            style: 'boxed',
            onChoose: () => closeWin(w)
          });
        }
      },
      title: () => ({ title: 'Janelas abertas', sub: loading ? 'Atualizando…' : `${list.length} aberta(s)` })
    };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GUIDE_WINDOWS = api;
})(typeof window !== 'undefined' ? window : globalThis);

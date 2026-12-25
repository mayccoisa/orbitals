'use strict';
// [FORK] Vídeo no canto, no Guia (docs/YOUTUBE-NO-CANTO-PLAN.md, D6). A janela é do processo principal (web-corner.js);
// aqui ficam só as linhas do menu e os pedidos.
(function (root) {
  const NAMES = { youtube: 'YouTube', stremio: 'Stremio' };
  const CORNERS = [['top-right', 'Superior direito'], ['top-left', 'Superior esquerdo'], ['bottom-left', 'Inferior esquerdo'], ['bottom-right', 'Inferior direito']];
  const SIZES = [['small', 'Pequeno'], ['medium', 'Médio'], ['large', 'Grande']];
  const label = (list, id) => (list.find(x => x[0] === id) || list[0])[1];
  const after = (list, id, d = 1) => list[(list.findIndex(x => x[0] === id) + d + list.length) % list.length][0];

  function create({ api, changed, failed }) {
    let s = { on: false }, turn = 0, volT = null, before = 0;
    const take = (r, n) => { if (n === turn) { s = r && r.on ? r : { on: false }; changed(); } };
    /** Só a última resposta vale: segurar o botão manda vários pedidos. */
    function send(action, value) {
      if (!api || !api.corner) return Promise.resolve();
      const n = ++turn;
      return Promise.resolve(api.corner(action, value)).then(r => take(r, n), () => { if (n === turn) failed(); });
    }
    function volume(v) {
      s.volume = Math.max(0, Math.min(100, v));
      const row = root.document.querySelector('.app-vol-row[data-pid="canto"]');
      if (row) {
        row.querySelector('.vol-fill').style.width = row.querySelector('.vol-thumb').style.left = s.volume + '%';
        row.querySelector('.vol-pct').textContent = s.volume ? s.volume + '%' : 'Mudo';
      }
      turn++;
      clearTimeout(volT);
      volT = setTimeout(() => send('volume', s.volume), 60);
    }
    const status = () => (s.hidden ? 'Escondido' : s.playing ? 'Tocando' : 'Pausado');

    return {
      load: () => send('state'),
      on: () => !!s.on,
      homeRow({ addRow, openSubView }) {
        if (s.on) addRow({ id: 'corner', icon: 'corner', label: 'Vídeo no canto', sub: `${NAMES[s.id] || 'Vídeo'} · ${status()}`, chevron: true, style: 'boxed', onChoose: () => openSubView('corner') });
      },
      rows({ addRow, addSep, leaveSubView }) {
        addRow({ id: 'corner-back', icon: 'back', label: 'Voltar', style: 'boxed', onChoose: leaveSubView });
        if (!s.on) { addRow({ id: 'corner-none', icon: 'corner', label: 'Nenhum vídeo no canto', sub: 'Abra um vídeo em Apps e aperte Y', style: 'boxed', onChoose: leaveSubView }); return; }
        if (!s.hidden) addRow({ id: 'corner-play', icon: s.playing ? 'pause' : 'resume', label: s.playing ? 'Pausar vídeo' : 'Tocar vídeo', style: 'boxed', onChoose: () => send('playpause') });
        addRow({
          id: 'corner-vol', kind: 'appVolume', pid: 'canto', label: 'Volume do vídeo', volume: s.volume, muted: !s.volume,
          onChoose: () => { if (s.volume) { before = s.volume; volume(0); } else volume(before || 50); },
          onStep: d => volume(s.volume + d * 5)
        });
        const pick = (list, key) => ({ onChoose: () => send(key, after(list, s[key])), onStep: d => send(key, after(list, s[key], d)) });
        addRow({ id: 'corner-pos', icon: 'corner', label: 'Canto da tela', badge: label(CORNERS, s.corner), style: 'boxed', ...pick(CORNERS, 'corner') });
        addRow({ id: 'corner-size', icon: 'desktop', label: 'Tamanho', badge: label(SIZES, s.size), style: 'boxed', ...pick(SIZES, 'size') });
        addSep();
        addRow({ id: 'corner-hide', icon: s.hidden ? 'resume' : 'minus', label: s.hidden ? 'Mostrar vídeo' : 'Esconder vídeo', sub: s.hidden ? 'Volta a tocar de onde parou' : 'Pausa até você mostrar de novo', style: 'boxed', onChoose: () => send(s.hidden ? 'show' : 'hide') });
        addRow({ id: 'corner-close', icon: 'quit', label: 'Fechar vídeo', style: 'boxed', onChoose: () => { leaveSubView(); return send('close'); } });
      },
      title: () => ({ title: 'Vídeo no canto', sub: s.on ? `${NAMES[s.id] || 'Vídeo'} · ${status()}` : 'Fechado' })
    };
  }
  const api = { create, CORNERS, SIZES, after };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_GUIDE_CORNER = api;
})(typeof window !== 'undefined' ? window : globalThis);

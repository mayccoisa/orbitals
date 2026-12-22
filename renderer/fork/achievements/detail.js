'use strict';
// [FORK] Detalhe de uma conquista: abre ao clicar (ou A) na lista, nos dois modos. Mesma interação do Guia rápido:
// raridade, quando saiu, a captura do momento e a busca de ajuda quando falta desbloquear.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const loc = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const safe = u => (root.FORK_SAFE_URL ? root.FORK_SAFE_URL(u) : '');
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const LOCK = svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>');
  const label = tier => ({ gold: t('Ouro'), silver: t('Prata'), bronze: t('Bronze') }[tier] || t('Bronze'));

  // Igual a tierOf de util/achievement-rules.js, que só carrega com a página do jogo do Desktop
  function tierOf(a) {
    if (root.FORK_ACHIEVEMENT_RULES) return root.FORK_ACHIEVEMENT_RULES.tierOf(a);
    const r = a.rarity == null ? null : Number(a.rarity);
    if (r != null && Number.isFinite(r)) return r < 10 ? 'gold' : r < 30 ? 'silver' : 'bronze';
    const pts = Number(a.points) || 0;
    return pts >= 50 ? 'gold' : pts >= 20 ? 'silver' : 'bronze';
  }

  function html(a, i, total) {
    const tier = tierOf(a);
    const icon = safe(a.icon);
    const rarity = a.rarity != null && Number.isFinite(Number(a.rarity)) ? Number(a.rarity) : null;
    const when = a.unlockedAt ? new Date(a.unlockedAt).toLocaleString(loc(), { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    const progress = !a.unlocked && Number(a.target) > 0 ? Math.min(100, Math.max(0, Number(a.progress) || 0) / Number(a.target) * 100) : null;
    return `<div class="fkad-top is-${tier}${a.unlocked ? '' : ' is-locked'}">
        <span class="fkad-ico">${icon ? `<img src="${esc(icon)}" alt="" decoding="async" data-ach-icon="${tier}">` : root.FORK_TROPHIES.trophySvg(tier)}</span>
        <div class="fkad-copy"><span class="fkad-state">${a.unlocked ? esc(t('Desbloqueada')) : LOCK + esc(t('Bloqueada'))}</span>
          <h2>${esc(a.name || t('Conquista'))}</h2><p>${esc(a.description || (a.unlocked ? '' : t('Continue jogando para desbloquear.')))}</p></div>
        <span class="fkad-cup">${root.FORK_TROPHIES.trophySvg(tier)}<b>${esc(label(tier))}</b></span>
      </div>
      <div class="fkad-body">
        ${rarity != null ? `<div class="fkad-line"><span>${esc(t('{n}% dos jogadores têm esta conquista', { n: rarity.toLocaleString(loc()) }))}</span><span class="fkad-bar is-${tier}" aria-hidden="true"><i style="width:${Math.max(1, Math.min(100, rarity))}%"></i></span></div>` : ''}
        ${progress != null ? `<div class="fkad-line"><span>${esc(t('Seu progresso: {n} de {total}', { n: Number(a.progress) || 0, total: a.target }))}</span><span class="fkad-bar" aria-hidden="true"><i style="width:${progress}%"></i></span></div>` : ''}
        ${when ? `<p class="fkad-when">${esc(t('Conquistada em {data}', { data: when }))}</p>` : ''}
        <figure class="fkad-shot" data-ad-shot hidden><img alt="${esc(t('Captura do momento da conquista'))}" decoding="async"><figcaption>${esc(t('Captura do momento'))}</figcaption></figure>
      </div>
      <div class="fkad-acts">
        ${total > 1 ? `<button type="button" class="fk-btn" data-ad="prev" aria-label="${esc(t('Conquista anterior'))}">${svg('<path d="M15 6l-6 6 6 6"/>')}</button><span class="fkad-n">${esc(t('{n} de {total}', { n: i + 1, total }))}</span><button type="button" class="fk-btn" data-ad="next" aria-label="${esc(t('Próxima conquista'))}">${svg('<path d="M9 6l6 6-6 6"/>')}</button>` : ''}
        <span class="fkad-sp"></span>
        ${a.unlocked ? '' : `<button type="button" class="fk-btn" data-ad="help">${esc(t('Buscar ajuda'))}</button>`}
        <button type="button" class="fk-btn primary" data-ad="close">${esc(t('Fechar'))}</button>
      </div>`;
  }

  // A regra que casa captura e conquista é a do Guia (guide/guide-ach.js), carregada na primeira vez que faz falta.
  let guideLoad = null;
  const guideRules = () => (root.FORK_GUIDE_ACH ? Promise.resolve(root.FORK_GUIDE_ACH) : guideLoad || (guideLoad = new Promise((resolve, reject) => {
    const s = root.document.createElement('script');
    s.src = 'fork/guide/guide-ach.js';
    s.onload = () => resolve(root.FORK_GUIDE_ACH);
    s.onerror = () => { guideLoad = null; reject(new Error('não carregou guide-ach.js')); };
    root.document.head.appendChild(s);
  })));

  /** items: a lista na ordem da tela. game: título do jogo. */
  function open(items, index, { game = '' } = {}) {
    if (!root.FORK_MODAL || !items || !items[index]) return null;
    const list = items.slice();
    let i = index;
    let shots = null;
    const tv = root.document.body.classList.contains('fkc-console-theme');
    const back = root.FORK_MODAL.open({
      id: 'fkAchDetail', className: tv ? 'is-console' : '', ariaLabel: t('Detalhes da conquista'),
      html: `<div class="fk-modal fkad${tv ? ' is-console' : ''}"></div>`,
      onAction: act => { if (act === 'lb' || act === 'rb') { step(act === 'rb' ? 1 : -1); return true; } return false; }
    });
    const box = back.querySelector('.fkad');

    async function showShot(a) {
      if (!a.unlocked || !a.unlockedAt || !game) return;
      try {
        if (!shots) shots = Promise.all([guideRules(), root.boxshelf.fork.capturesGallery({ gameTitle: game, pageSize: 100 })]);
        const [rules, gallery] = await shots;
        if (!back.isConnected || list[i] !== a) return;
        const found = rules.findAchievementCapture({ earned: true, title: a.name, date: a.unlockedAt }, game, ((gallery && gallery.items) || []).map(c => ({ ...c, type: c.kind || c.type || '', fileName: c.fileName || c.name || '', gameName: c.gameName || c.game || '', at: c.at || c.mtimeMs || 0 })));
        const url = found && safe(found.url || found.thumbUrl);
        const fig = box.querySelector('[data-ad-shot]');
        if (url && fig) { fig.querySelector('img').src = url; fig.hidden = false; }
      } catch (e) { shots = null; console.warn('[fork:ach-detail] capture failed:', e && e.message); }
    }
    function paint(focus) {
      const a = list[i];
      box.innerHTML = html(a, i, list.length);
      root.FORK_TROPHIES.watchImages(box, root.FORK_TROPHIES.trophySvg);
      box.querySelectorAll('[data-ad]').forEach(b => b.addEventListener('click', () => {
        const act = b.dataset.ad;
        if (act === 'close') back._fkClose();
        else if (act === 'help') root.boxshelf.openExternal('https://www.google.com/search?q=' + encodeURIComponent([game, a.name, t('como desbloquear conquista')].filter(Boolean).join(' '))).catch(e => console.warn('[fork:ach-detail] help failed:', e && e.message));
        else step(act === 'next' ? 1 : -1, act);
      }));
      const el = box.querySelector(`[data-ad="${focus}"]`) || box.querySelector('[data-ad="close"]');
      if (el) { if (tv || back.querySelector('.fk-pad-focus')) el.classList.add('fk-pad-focus'); el.focus({ preventScroll: true }); }
      showShot(a);
    }
    function step(d, focus) { if (list.length < 2) return; i = (i + d + list.length) % list.length; paint(focus || (d > 0 ? 'next' : 'prev')); }
    paint('close');
    return back;
  }

  const api = { open };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_ACH_DETAIL = api;
})(typeof window !== 'undefined' ? window : globalThis);

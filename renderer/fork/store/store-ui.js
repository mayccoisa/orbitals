'use strict';
// [FORK] Loja, Wishlist & Repack Hub UI (renderer/fork/store/store-ui.js)
// Combines:
//   1. Steam Store Specials, Coming Soon & Real Steam Wishlist in BRL
//   2. Native Repack Hub (FitGirl + SkidRow unified feed, on-demand details/screenshots, and qBittorrent Web UI)

window.FORK_STORE = (() => {
  const esc = window.FORK_ESC;
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;

  let state = {
    mode: 'steam', // 'steam' | 'repack'
    // Steam state
    tab: 'deals', // 'deals' | 'wishlist' | 'featured' | 'upcoming'
    search: '',
    sort: 'discount', // 'discount' | 'price' | 'name'
    data: null,
    loading: false,
    editingId: false,
    statusMsg: '',
    // Repack Hub state
    repackSource: 'all', // 'all' | 'fitgirl' | 'skidrow'
    repackOnlyTorrent: false,
    repackSearch: '',
    repackSort: 'editorial', // 'editorial' | 'date' | 'size' | 'name'
    repackView: 'grid', // 'grid' | 'list'
    repackData: null,
    repackLoading: false,
    repackLoadingMore: false,
    repackQbtOpen: false,
    repackStatus: '',
    repackStatusTone: 'info'
  };

  let hostEl = null;
  let repackHostEl = null;
  let modalEl = null;
  let repackBackCb = null;

  function openExternal(url) {
    if (window.boxshelf && window.boxshelf.openExternal && url) {
      window.boxshelf.openExternal(url);
    }
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return '';
    }
  }

  async function refreshSteam(force = false) {
    const f = api();
    if (!f || !f.storeGet) return;
    state.loading = true;
    rerender();
    try {
      const res = await f.storeGet({ force });
      if (res && res.ok) state.data = res;
    } catch (err) {
      state.statusMsg = `Erro ao carregar loja: ${err.message || err}`;
    }
    state.loading = false;
    rerender();
  }

  async function refreshRepacks(force = false) {
    const f = api();
    if (!f || !f.repackFeed) return;
    state.repackLoading = true;
    if (force) state.repackStatus = '';
    rerender();
    try {
      const res = await f.repackFeed({ source: 'all', force });
      if (res && res.ok) {
        state.repackData = res;
      }
    } catch (err) {
      state.repackStatus = `Erro ao buscar lançamentos: ${err.message || err}`;
      state.repackStatusTone = 'err';
    }
    state.repackLoading = false;
    rerender();
  }

  async function loadMoreRepacks() {
    const f = api();
    if (!f || !f.repackLoadMore || state.repackLoadingMore) return;
    state.repackLoadingMore = true;
    rerender();
    try {
      const res = await f.repackLoadMore({ source: state.repackSource });
      if (res && res.ok) {
        state.repackData = res;
        state.repackStatus = res.addedCount > 0
          ? `+${res.addedCount} lançamentos carregados no fim da lista.`
          : 'Nenhum título inédito adicional retornado pelas páginas seguintes.';
        state.repackStatusTone = 'ok';
      }
    } catch (err) {
      state.repackStatus = `Erro ao carregar mais páginas: ${err.message || err}`;
      state.repackStatusTone = 'err';
    }
    state.repackLoadingMore = false;
    rerender();
  }

  function rerender() {
    if (modalEl && document.body.contains(modalEl)) {
      const b = modalEl.querySelector('#fkStoreModalBody');
      if (b) drawInto(b);
    }
    if (hostEl && document.body.contains(hostEl)) {
      drawInto(hostEl);
    }
    if (repackHostEl && document.body.contains(repackHostEl)) {
      drawRepackInto(repackHostEl);
    }
  }

  function currentSteamList() {
    const d = state.data || {};
    let list = [];
    if (state.tab === 'deals') list = (d.wishlistDeals || []).slice();
    else if (state.tab === 'wishlist') list = (d.wishlist || []).slice();
    else if (state.tab === 'featured') list = (d.featuredDeals || []).slice();
    else if (state.tab === 'upcoming') {
      const combined = [...(d.wishlistUpcoming || []), ...(d.featuredUpcoming || [])];
      const seen = new Set();
      list = combined.filter(x => { if (!x.appid || seen.has(x.appid)) return false; seen.add(x.appid); return true; });
    }

    const q = state.search.trim().toLowerCase();
    if (q) list = list.filter(x => String(x.name || '').toLowerCase().includes(q));

    if (state.tab !== 'upcoming') {
      if (state.sort === 'discount') list.sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0) || (a.finalCents || 9e9) - (b.finalCents || 9e9));
      else if (state.sort === 'price') list.sort((a, b) => (a.finalCents || 9e9) - (b.finalCents || 9e9));
      else list.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
    }
    return list;
  }

  function currentRepackList() {
    const rd = state.repackData || {};
    let list = (rd.items || []).filter(x => x && x.kind !== 'digest' && x.kind !== 'upcoming');

    if (state.repackSource !== 'all') {
      list = list.filter(x => x.source === state.repackSource);
    }
    if (state.repackOnlyTorrent) {
      list = list.filter(x => Boolean(x.magnet || x.source === 'fitgirl'));
    }
    const q = state.repackSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(x =>
        String(x.title || '').toLowerCase().includes(q) ||
        String(x.genres || '').toLowerCase().includes(q) ||
        String(x.companies || '').toLowerCase().includes(q)
      );
    }

    if (state.repackSort === 'date') {
      list = list.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    } else if (state.repackSort === 'size') {
      list = list.slice().sort((a, b) => (a.repackBytes || 9e15) - (b.repackBytes || 9e15));
    } else if (state.repackSort === 'name') {
      list = list.slice().sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR', { sensitivity: 'base' }));
    }
    return list;
  }

  function renderSteamCardHtml(it) {
    return `
      <button type="button" class="fk-store-card" data-surl="${esc(it.url)}">
        <div class="fk-store-thumb">
          <img src="${esc(it.image)}" alt="" loading="lazy" decoding="async">
          ${it.discountPct > 0 ? `<span class="fk-deal-badge">-${it.discountPct}%</span>` : ''}
          ${it.inWishlist ? `<span class="fk-wl-badge">Wishlist</span>` : ''}
        </div>
        <div class="fk-store-body">
          <div class="fk-store-title" title="${esc(it.name)}">${esc(it.name)}</div>
          <div class="fk-store-foot">
            ${it.isComingSoon
              ? `<span class="fk-rel-date">${esc(it.releaseDateText || 'Em breve')}</span><span class="fk-rel-chip">${esc(it.releaseCountdown || 'Em breve')}</span>`
              : `<div class="fk-price-row">
                  ${it.discountPct > 0 && it.originalPriceText ? `<span class="fk-price-orig">${esc(it.originalPriceText)}</span>` : ''}
                  <span class="fk-price-now">${esc(it.priceText || 'Ver na Steam')}</span>
                </div>`
            }
          </div>
        </div>
      </button>
    `;
  }

  function renderRepackCardHtml(it) {
    const isFg = it.source === 'fitgirl';
    const accent = isFg ? '#ff3d81' : '#7ed957';
    const badgeLabel = isFg ? 'FitGirl' : 'SkidRow';
    const dt = fmtDateShort(it.date);

    if (state.repackView === 'list') {
      return `
        <div class="fk-card" style="display:flex;align-items:center;gap:14px;padding:10px 14px;border-left:3px solid ${accent}">
          <div style="width:54px;height:72px;border-radius:8px;overflow:hidden;background:#0f172a;flex-shrink:0;display:flex;align-items:center;justify-content:center">
            ${it.cover ? `<img src="${esc(it.cover)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : `<span style="font-size:11px;color:#64748b;font-weight:700">${badgeLabel}</span>`}
          </div>
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:11px;font-weight:800;padding:2px 7px;border-radius:999px;background:${accent}22;color:${accent};border:1px solid ${accent}55">${badgeLabel}</span>
              ${it.repackSize ? `<span style="font-size:11.5px;color:#38bdf8;font-weight:700">${esc(it.repackSize)}</span>` : ''}
              ${dt ? `<span style="font-size:11.5px;color:#94a3b8">${esc(dt)}</span>` : ''}
            </div>
            <div style="font-size:14.5px;font-weight:700;color:#f1f5f9;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(it.title)}">${esc(it.title)}</div>
            ${it.genres || it.summary ? `<div style="font-size:12px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.genres || it.summary)}</div>` : ''}
          </div>
          <div style="display:flex;gap:8px;flex-shrink:0">
            ${it.magnet ? `<button type="button" class="rc-cta-primary" style="padding:7px 12px;font-size:12px" data-rpmag="${esc(it.id)}">Torrent</button>` : ''}
            <button type="button" class="fk-btn small" data-rpopen="${esc(it.id)}">Detalhes</button>
          </div>
        </div>
      `;
    }

    return `
      <button type="button" class="fk-store-card" data-rpopen="${esc(it.id)}" style="text-align:left">
        <div class="fk-store-thumb" style="aspect-ratio:3/4;background:#0b1220">
          ${it.cover
            ? `<img src="${esc(it.cover)}" alt="" loading="lazy" decoding="async" style="object-fit:cover;width:100%;height:100%">`
            : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:${accent};font-weight:800;font-size:15px">${badgeLabel}</div>`
          }
          <span class="fk-wl-badge" style="background:${accent};color:#081018;font-weight:800">${badgeLabel}</span>
          ${it.magnet ? `<span class="fk-deal-badge" style="background:rgba(14,165,233,0.92);color:#fff">Magnet</span>` : ''}
        </div>
        <div class="fk-store-body">
          <div class="fk-store-title" title="${esc(it.title)}" style="-webkit-line-clamp:2;display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;white-space:normal;min-height:36px">${esc(it.title)}</div>
          <div class="fk-store-foot" style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span class="fk-price-now" style="font-size:12px;color:${it.repackSize ? '#38bdf8' : '#94a3b8'}">${esc(it.repackSize || (isFg ? 'Ver Repack' : 'Ver Página'))}</span>
            ${dt ? `<span style="font-size:11px;color:#64748b">${esc(dt)}</span>` : ''}
          </div>
        </div>
      </button>
    `;
  }

  function openRepackDetailModal(itemId) {
    if (!window.FORK_MODAL || !state.repackData) return;
    const baseItem = (state.repackData.items || []).find(x => x.id === itemId);
    if (!baseItem) return;

    let current = { ...baseItem };
    let loadingDetail = current.source === 'fitgirl' && !current.detailLoadedAt;
    let feedback = '';

    const back = window.FORK_MODAL.open({
      html: `
        <div class="fk-modal wide">
          <div class="fk-modal-head">
            <h2>Repack Hub · Detalhes do Lançamento</h2>
            <button type="button" class="fk-btn" data-rpdm="close">Fechar (Esc / B)</button>
          </div>
          <div class="fk-modal-body" id="fkRepackDetailBody"></div>
        </div>
      `,
      ariaLabel: current.title || 'Detalhes do Repack'
    });

    const closeBtn = back.querySelector('[data-rpdm="close"]');
    if (closeBtn) closeBtn.addEventListener('click', () => window.FORK_MODAL.close(back));

    const body = back.querySelector('#fkRepackDetailBody');

    const paintDetail = () => {
      if (!body || !document.body.contains(back)) return;
      const isFg = current.source === 'fitgirl';
      const accent = isFg ? '#ff3d81' : '#7ed957';
      const qbtOn = !!(state.repackData && state.repackData.config && state.repackData.config.qbtEnabled);

      body.innerHTML = `
        <div style="display:grid;grid-template-columns:minmax(180px,230px) 1fr;gap:20px;align-items:start">
          <div style="border-radius:14px;overflow:hidden;border:1px solid rgba(148,163,184,0.2);background:#0b1220">
            ${current.cover
              ? `<img src="${esc(current.cover)}" alt="" style="width:100%;display:block;object-fit:cover">`
              : `<div style="height:280px;display:flex;align-items:center;justify-content:center;color:${accent};font-weight:800">${isFg ? 'FitGirl' : 'SkidRow'}</div>`
            }
          </div>

          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <span style="font-size:12px;font-weight:800;padding:3px 10px;border-radius:999px;background:${accent}22;color:${accent};border:1px solid ${accent}55">
                ${isFg ? 'FitGirl Repacks' : 'SkidRow Reloaded'}
              </span>
              ${current.date ? `<span style="font-size:12.5px;color:#94a3b8">${esc(fmtDateShort(current.date))}</span>` : ''}
              ${current.lossless ? `<span style="font-size:11.5px;color:#2dd4bf;background:rgba(45,212,191,0.12);padding:2px 8px;border-radius:999px">100% Lossless</span>` : ''}
            </div>

            <h3 style="margin:0;font-size:21px;color:#f8fafc;line-height:1.3">${esc(current.title)}</h3>

            ${feedback ? `<div class="fk-info-banner">${esc(feedback)}</div>` : ''}
            ${loadingDetail ? `<div style="font-size:12.5px;color:#38bdf8">Carregando magnet, tamanhos completos e capturas da página…</div>` : ''}

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
              ${current.repackSize ? `<div class="fk-card" style="padding:10px 12px"><div style="font-size:11px;color:#94a3b8">Tamanho do Repack</div><b style="font-size:15px;color:#38bdf8">${esc(current.repackSize)}</b></div>` : ''}
              ${current.originalSize ? `<div class="fk-card" style="padding:10px 12px"><div style="font-size:11px;color:#94a3b8">Tamanho Original</div><b style="font-size:15px;color:#e2e8f0">${esc(current.originalSize)}</b></div>` : ''}
              ${current.companies ? `<div class="fk-card" style="padding:10px 12px"><div style="font-size:11px;color:#94a3b8">Estúdio / Publicadora</div><b style="font-size:13px;color:#e2e8f0">${esc(current.companies)}</b></div>` : ''}
              ${current.languages ? `<div class="fk-card" style="padding:10px 12px"><div style="font-size:11px;color:#94a3b8">Idiomas</div><b style="font-size:13px;color:#e2e8f0">${esc(current.languages)}</b></div>` : ''}
            </div>

            ${current.genres ? `<div style="font-size:13px;color:#cbd5e1"><b>Gêneros / Tags:</b> ${esc(current.genres)}</div>` : ''}
            ${current.summary ? `<p style="margin:0;font-size:13.5px;color:#cbd5e1;line-height:1.55">${esc(current.summary)}</p>` : ''}
            ${current.infoHash ? `<div style="font-size:11.5px;color:#64748b;font-family:monospace">BTIH InfoHash: ${esc(current.infoHash)}</div>` : ''}

            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">
              ${current.magnet ? `
                <button type="button" class="rc-cta-primary" style="padding:10px 18px;font-size:13.5px" data-rpact="magnet">
                  ${qbtOn ? 'Baixar no qBittorrent' : 'Abrir Torrent (Magnet)'}
                </button>
              ` : ''}
              ${current.torrentPage ? `
                <button type="button" class="fk-btn" data-rpact="1337x">Página 1337x</button>
              ` : ''}
              <button type="button" class="fk-btn" data-rpact="page">Abrir Página no Navegador</button>
            </div>

            ${Array.isArray(current.screenshots) && current.screenshots.length ? `
              <div style="margin-top:6px">
                <div style="font-size:12.5px;font-weight:700;color:#94a3b8;margin-bottom:8px">Capturas do Jogo</div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">
                  ${current.screenshots.slice(0, 6).map(u => `
                    <button type="button" class="fk-btn" style="padding:0;overflow:hidden;border-radius:8px;height:90px" data-rpshot="${esc(u)}">
                      <img src="${esc(u)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block">
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      body.querySelectorAll('[data-rpact]').forEach(b => {
        b.addEventListener('click', async () => {
          const a = b.dataset.rpact;
          if (a === 'page') return openExternal(current.url);
          if (a === '1337x') return openExternal(current.torrentPage);
          if (a === 'magnet' && current.magnet) {
            try {
              const res = await api().repackMagnet({ magnet: current.magnet });
              feedback = (res && res.message) || 'Torrent iniciado!';
            } catch (e) {
              feedback = `Erro ao abrir magnet: ${e.message || e}`;
            }
            paintDetail();
          }
        });
      });

      body.querySelectorAll('[data-rpshot]').forEach(b => {
        b.addEventListener('click', () => openExternal(b.dataset.rpshot));
      });
    };

    paintDetail();

    if (loadingDetail && api() && api().repackDetail) {
      api().repackDetail({ id: current.id, url: current.url, source: current.source })
        .then(res => {
          loadingDetail = false;
          if (res && res.ok && res.item) {
            current = res.item;
            if (state.repackData && Array.isArray(state.repackData.items)) {
              state.repackData.items = state.repackData.items.map(it => (it.id === current.id ? current : it));
            }
          }
          paintDetail();
        })
        .catch(() => {
          loadingDetail = false;
          paintDetail();
        });
    }
  }

  function drawRepackInto(container) {
    repackHostEl = container;
    const rd = state.repackData || { items: [], counts: { all: 0, fitgirl: 0, skidrow: 0 }, errors: {}, config: {} };
    const cfg = rd.config || { qbtEnabled: false, qbtUrl: 'http://127.0.0.1:8080', qbtUsername: 'admin' };
    const list = currentRepackList();
    const errs = Object.entries(rd.errors || {});

    container.innerHTML = `
      <div class="rc-row-head" style="flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          ${repackBackCb ? `<button type="button" class="fk-back" data-rp="backPlats" aria-label="Voltar para Plataformas" title="Voltar para Plataformas (Esc)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Voltar</span></button>` : ''}
          <div>
            <h2 style="font-size:24px;margin:0">Repacks · FitGirl & SkidRow</h2>
            <div style="font-size:12.5px;color:#94a3b8;margin-top:2px">
              Aba privada da Biblioteca com cache instantâneo, DNS-over-HTTPS e envio direto para o qBittorrent.
            </div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="fk-btn small" data-rp="toggleQbt">
            qBittorrent ${cfg.qbtEnabled ? '· Ativo' : ''}
          </button>
          <button type="button" class="fk-btn small" data-rp="viewToggle">
            ${state.repackView === 'grid' ? 'Modo Lista' : 'Modo Grade'}
          </button>
          <button type="button" class="rc-cta-primary" style="padding:8px 14px;font-size:12.5px" data-rp="refresh" ${state.repackLoading ? 'disabled' : ''}>
            ${state.repackLoading ? 'Atualizando…' : 'Atualizar Sites'}
          </button>
        </div>
      </div>

      ${state.repackQbtOpen ? `
        <div class="fk-card" style="display:flex;flex-direction:column;gap:12px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <b style="font-size:14.5px;color:#f1f5f9">Integração com qBittorrent Web UI</b>
            <button type="button" class="fk-btn small" data-rp="toggleQbtEnable">
              Envio Direto: <b style="color:${cfg.qbtEnabled ? '#2dd4bf' : '#94a3b8'}">${cfg.qbtEnabled ? 'LIGADO' : 'DESLIGADO'}</b>
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px">
            <div class="fk-field">
              <label>Endereço Web UI</label>
              <input id="fkQbtUrl" type="text" value="${esc(cfg.qbtUrl || 'http://127.0.0.1:8080')}" placeholder="http://127.0.0.1:8080">
            </div>
            <div class="fk-field">
              <label>Usuário</label>
              <input id="fkQbtUser" type="text" value="${esc(cfg.qbtUsername || 'admin')}" placeholder="admin">
            </div>
            <div class="fk-field">
              <label>Senha</label>
              <input id="fkQbtPass" type="password" value="" placeholder="${cfg.hasQbtPassword ? 'Salva — digite para alterar' : 'Senha do Web UI'}">
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="rc-cta-primary" style="padding:8px 14px;font-size:12.5px" data-rp="saveQbt">Salvar qBittorrent</button>
            <button type="button" class="fk-btn small" data-rp="testQbt">Testar Conexão</button>
          </div>
        </div>
      ` : ''}

      <div class="fk-cap-bar">
        <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">
          ${[
            ['all', `Todos (${(rd.counts && rd.counts.all) || 0})`],
            ['fitgirl', `FitGirl (${(rd.counts && rd.counts.fitgirl) || 0})`],
            ['skidrow', `SkidRow (${(rd.counts && rd.counts.skidrow) || 0})`]
          ].map(([k, l]) => `<button type="button" class="fk-sort-pill ${state.repackSource === k ? 'active' : ''}" data-rpsrc="${k}">${l}</button>`).join('')}
          <button type="button" class="fk-sort-pill ${state.repackOnlyTorrent ? 'active' : ''}" data-rp="onlyTorrent">Só com Torrent</button>
        </div>

        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input class="fk-search" id="fkRepackSearch" type="search" placeholder="Filtrar título, gênero ou estúdio…" value="${esc(state.repackSearch)}" style="width:220px">
          <select class="fk-select-inline" id="fkRepackSort">
            <option value="editorial" ${state.repackSort === 'editorial' ? 'selected' : ''}>Ordem do site</option>
            <option value="date" ${state.repackSort === 'date' ? 'selected' : ''}>Mais recentes</option>
            <option value="size" ${state.repackSort === 'size' ? 'selected' : ''}>Menor tamanho</option>
            <option value="name" ${state.repackSort === 'name' ? 'selected' : ''}>A–Z</option>
          </select>
        </div>
      </div>

      ${state.repackStatus ? `<div class="fk-info-banner">${esc(state.repackStatus)}</div>` : ''}
      ${errs.map(([srcId, errObj]) => `
        <div class="fk-info-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span><b>${srcId === 'fitgirl' ? 'FitGirl' : 'SkidRow'}:</b> ${esc(errObj.message || '')}</span>
          ${errObj.url ? `<button type="button" class="fk-btn small" data-surl="${esc(errObj.url)}">Abrir Site no Navegador</button>` : ''}
        </div>
      `).join('')}

      ${list.length ? `
        <div class="${state.repackView === 'grid' ? 'fk-store-grid' : ''}" style="${state.repackView === 'list' ? 'display:flex;flex-direction:column;gap:8px' : ''}">
          ${list.slice(0, 160).map(renderRepackCardHtml).join('')}
        </div>
        <div style="display:flex;justify-content:center;margin-top:16px">
          <button type="button" class="fk-btn" data-rp="loadMore" ${state.repackLoadingMore ? 'disabled' : ''}>
            ${state.repackLoadingMore ? 'Carregando mais páginas…' : 'Carregar mais lançamentos (+2 páginas)'}
          </button>
        </div>
      ` : `
        <div class="fk-info-banner">
          ${state.repackLoading ? 'Consultando FitGirl Repacks e SkidRow Reloaded via DNS-over-HTTPS…' : 'Nenhum lançamento encontrado para o filtro atual.'}
        </div>
      `}
    `;

    bindCommonEvents(container);

    container.querySelectorAll('[data-rpsrc]').forEach(b => {
      b.addEventListener('click', () => { state.repackSource = b.dataset.rpsrc; drawRepackInto(container); });
    });

    container.querySelectorAll('[data-rpopen]').forEach(b => {
      b.addEventListener('click', () => openRepackDetailModal(b.dataset.rpopen));
    });

    container.querySelectorAll('[data-rpmag]').forEach(b => {
      b.addEventListener('click', async e => {
        e.stopPropagation();
        const it = (rd.items || []).find(x => x.id === b.dataset.rpmag);
        if (!it || !it.magnet) return;
        try {
          const res = await api().repackMagnet({ magnet: it.magnet });
          state.repackStatus = (res && res.message) || 'Magnet iniciado!';
        } catch (err) {
          state.repackStatus = err.message || String(err);
        }
        drawRepackInto(container);
      });
    });

    const srch = container.querySelector('#fkRepackSearch');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.repackSearch = srch.value;
        drawRepackInto(container);
        const next = container.querySelector('#fkRepackSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      });
    }

    const srt = container.querySelector('#fkRepackSort');
    if (srt) srt.addEventListener('change', () => { state.repackSort = srt.value; drawRepackInto(container); });

    container.querySelectorAll('[data-rp]').forEach(b => {
      b.addEventListener('click', async () => {
        const a = b.dataset.rp;
        if (a === 'backPlats' && repackBackCb) return repackBackCb();
        if (a === 'refresh') return refreshRepacks(true);
        if (a === 'loadMore') return loadMoreRepacks();
        if (a === 'onlyTorrent') { state.repackOnlyTorrent = !state.repackOnlyTorrent; return drawRepackInto(container); }
        if (a === 'viewToggle') { state.repackView = state.repackView === 'grid' ? 'list' : 'grid'; return drawRepackInto(container); }
        if (a === 'toggleQbt') { state.repackQbtOpen = !state.repackQbtOpen; return drawRepackInto(container); }
        if (a === 'toggleQbtEnable') {
          const res = await api().repackSaveConfig({ qbtEnabled: !cfg.qbtEnabled });
          if (state.repackData && res && res.config) state.repackData.config = res.config;
          return drawRepackInto(container);
        }
        if (a === 'saveQbt' || a === 'testQbt') {
          const qbtUrl = (container.querySelector('#fkQbtUrl') || {}).value || 'http://127.0.0.1:8080';
          const qbtUsername = (container.querySelector('#fkQbtUser') || {}).value || 'admin';
          const qbtPassword = (container.querySelector('#fkQbtPass') || {}).value || '';
          const patch = { qbtUrl: qbtUrl.trim(), qbtUsername: qbtUsername.trim() };
          if (qbtPassword) patch.qbtPassword = qbtPassword;
          const saved = await api().repackSaveConfig(patch);
          if (state.repackData && saved && saved.config) state.repackData.config = saved.config;
          if (a === 'testQbt') {
            try {
              const t = await api().repackTestQbt(patch);
              state.repackStatus = (t && t.message) || 'Conectado ao qBittorrent!';
            } catch (err) {
              state.repackStatus = err.message || String(err);
            }
          } else {
            state.repackStatus = 'Configurações do qBittorrent salvas!';
          }
          return drawRepackInto(container);
        }
      });
    });
  }

  function bindCommonEvents(container) {
    container.querySelectorAll('[data-surl]').forEach(b => {
      b.addEventListener('click', () => openExternal(b.dataset.surl));
    });
  }

  function drawInto(container) {
    if (!container) return;

    const d = state.data || { wishlist: [], wishlistDeals: [], wishlistUpcoming: [], featuredDeals: [], featuredUpcoming: [], steamId: '', accountName: '' };
    const list = currentSteamList();

    // Modo Desktop (casca .rc-shell): cabeçalho padrão, faixa da Steam e abas em chips.
    // O Console e o modal seguem com o markup abaixo, sem mudança.
    if (container.closest && container.closest('.rc-shell')) {
      drawDesktopInto(container, d, list);
      return;
    }

    container.innerHTML = `

      <div class="rc-row-head" style="flex-wrap:wrap">
        <div>
          <h2 style="font-size:24px;margin:0">Loja · Promoções & Lista de Desejos</h2>
          <div style="font-size:12.5px;color:#94a3b8;margin-top:2px">
            ${d.steamId ? `Conta Steam conectada: <b style="color:#e2e8f0">${esc(d.accountName || d.steamId)}</b> · ${(d.wishlist || []).length} jogos na Wishlist` : 'Conecte seu SteamID64 para sincronizar sua Lista de Desejos e alertas de desconto em R$'}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="fk-btn small" data-st="toggleId">${state.editingId ? 'Cancelar' : 'Conta Steam'}</button>
          <button type="button" class="rc-cta-primary" style="padding:8px 14px;font-size:12.5px" data-st="refresh" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Atualizando…' : 'Atualizar ofertas'}</button>
        </div>
      </div>

      ${state.editingId ? `
        <div class="fk-card" style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
          <div class="fk-field" style="flex:1;min-width:220px">
            <label>SteamID64 (a lista de desejos precisa estar pública na Steam)</label>
            <input id="fkStoreSteamId" type="text" value="${esc(d.steamId || '')}" placeholder="Ex.: 76561198000000000">
          </div>
          <button type="button" class="rc-cta-primary" style="padding:9px 16px" data-st="saveId">Salvar & Sincronizar</button>
        </div>
      ` : ''}

      <div class="fk-cap-bar">
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          ${[
            ['deals', `Promoções da Wishlist (${(d.wishlistDeals || []).length})`],
            ['wishlist', `Minha Wishlist (${(d.wishlist || []).length})`],
            ['featured', `Ofertas em Destaque (${(d.featuredDeals || []).length})`],
            ['upcoming', `Próximos Lançamentos (${(d.wishlistUpcoming || []).length + (d.featuredUpcoming || []).length})`]
          ].map(([k, l]) => `<button type="button" class="fk-sort-pill ${state.tab === k ? 'active' : ''}" data-stab="${k}">${l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input class="fk-search" id="fkStoreSearch" type="search" placeholder="Buscar jogo…" value="${esc(state.search)}" style="width:190px">
          ${state.tab !== 'upcoming' ? `
            <select class="fk-select-inline" id="fkStoreSort">
              <option value="discount" ${state.sort === 'discount' ? 'selected' : ''}>Maior desconto</option>
              <option value="price" ${state.sort === 'price' ? 'selected' : ''}>Menor preço</option>
              <option value="name" ${state.sort === 'name' ? 'selected' : ''}>A–Z</option>
            </select>
          ` : ''}
        </div>
      </div>

      ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
      ${d.wishlistError ? `<div class="fk-info-banner">Não foi possível ler a Wishlist (${esc(d.wishlistError)}). Verifique se sua lista de desejos da Steam está pública.</div>` : ''}

      ${list.length ? `
        <div class="fk-store-grid">
          ${list.slice(0, 120).map(renderSteamCardHtml).join('')}
        </div>
      ` : `<div class="fk-info-banner">${state.loading ? 'Buscando preços e promoções em R$ na Steam…' : 'Nenhum jogo encontrado nesta aba no momento.'}</div>`}
    `;

    bindCommonEvents(container);

    container.querySelectorAll('[data-stab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.stab; drawInto(container); });
    });

    const srch = container.querySelector('#fkStoreSearch');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.search = srch.value;
        drawInto(container);
        const next = container.querySelector('#fkStoreSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      });
    }
    const srt = container.querySelector('#fkStoreSort');
    if (srt) srt.addEventListener('change', () => { state.sort = srt.value; drawInto(container); });

    bindSteamActions(container);
  }

  function bindSteamActions(container) {
    container.querySelectorAll('[data-st]').forEach(b => {
      b.addEventListener('click', async () => {
        const a = b.dataset.st;
        if (a === 'refresh') return refreshSteam(true);
        if (a === 'toggleId') { state.editingId = !state.editingId; return drawInto(container); }
        if (a === 'saveId') {
          const inp = container.querySelector('#fkStoreSteamId');
          const id = inp ? inp.value.trim() : '';
          await api().storeSetConfig({ steamId: id });
          state.editingId = false;
          state.statusMsg = 'SteamID atualizado! Sincronizando lista de desejos…';
          return refreshSteam(true);
        }
      });
    });
  }

  function drawDesktopInto(container, d, list) {
    if (!state.deskTabSet) {
      state.deskTabSet = true;
      if (state.tab === 'deals' && !d.steamId) state.tab = 'featured';
    }
    const n = {
      featured: (d.featuredDeals || []).length,
      upcoming: (d.wishlistUpcoming || []).length + (d.featuredUpcoming || []).length,
      deals: (d.wishlistDeals || []).length,
      wishlist: (d.wishlist || []).length
    };
    const ICO_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/></svg>';
    const ICO_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
    const sub = d.steamId
      ? `Conta Steam conectada: ${esc(d.accountName || d.steamId)} · ${n.wishlist} jogos na lista de desejos`
      : 'Promoções e lista de desejos';

    let strip = '';
    if (state.editingId) {
      strip = `
        <div class="rcd-strip">
          <div class="fk-field rcd-strip-field">
            <label for="fkStoreSteamId">SteamID64 (a lista de desejos precisa estar pública na Steam)</label>
            <input id="fkStoreSteamId" type="text" value="${esc(d.steamId || '')}" placeholder="Ex.: 76561198000000000">
          </div>
          <button type="button" class="rcd-btn" data-st="toggleId">Cancelar</button>
          <button type="button" class="rc-cta-primary" data-st="saveId">Salvar e sincronizar</button>
        </div>`;
    } else if (!d.steamId) {
      strip = `
        <div class="rcd-strip">
          <p class="rcd-strip-text">Conecte seu SteamID64 para sincronizar a lista de desejos e receber alertas de desconto em R$.</p>
          <button type="button" class="rc-cta-primary" data-st="toggleId">Conectar Steam</button>
        </div>`;
    }

    container.innerHTML = `
      <div class="rcd-head rcd-store-head">
        <div>
          <h1 class="rcd-title">Loja</h1>
          <p class="rcd-sub">${sub}</p>
        </div>
        <span class="rcd-sp"></span>
        <label class="rcd-search rcd-store-search">
          ${ICO_SEARCH}
          <input class="fk-search" id="fkStoreSearch" type="search" aria-label="Buscar jogo na loja" placeholder="Buscar jogo" value="${esc(state.search)}">
        </label>
        ${d.steamId && !state.editingId ? '<button type="button" class="rcd-btn" data-st="toggleId">Conta Steam</button>' : ''}
        <button type="button" class="rcd-btn" data-st="refresh" ${state.loading ? 'disabled' : ''}>${ICO_REFRESH}<span>${state.loading ? 'Atualizando…' : 'Atualizar ofertas'}</span></button>
      </div>

      ${strip}

      <div class="rcd-store-bar">
        <div class="rcd-chips" role="group" aria-label="Abas da loja">
          ${[
            ['featured', 'Ofertas em destaque'],
            ['upcoming', 'Próximos lançamentos'],
            ['deals', 'Promoções da lista'],
            ['wishlist', 'Minha lista']
          ].map(([k, l]) => `<button type="button" class="fk-sort-pill rcd-chip ${state.tab === k ? 'active' : ''}" data-stab="${k}" aria-pressed="${state.tab === k}">${l} <span class="rcd-chip-n">${n[k]}</span></button>`).join('')}
        </div>
        <span class="rcd-sp"></span>
        ${state.tab !== 'upcoming' ? `
          <div class="rcd-seg" role="group" aria-label="Ordenar ofertas">
            ${[['discount', 'Maior desconto'], ['price', 'Menor preço'], ['name', 'A a Z']].map(([k, l]) =>
              `<button type="button" class="fk-sort-pill ${state.sort === k ? 'active' : ''}" data-ssort="${k}" aria-pressed="${state.sort === k}">${l}</button>`
            ).join('')}
          </div>
        ` : ''}
      </div>

      ${state.statusMsg ? `<div class="fk-info-banner">${esc(state.statusMsg)}</div>` : ''}
      ${d.wishlistError ? `<div class="fk-info-banner">Não foi possível ler a lista de desejos (${esc(d.wishlistError)}). Verifique se ela está pública na Steam.</div>` : ''}

      ${list.length ? `
        <div class="fk-store-grid">
          ${list.slice(0, 120).map(renderSteamCardHtml).join('')}
        </div>
      ` : `<div class="fk-info-banner">${state.loading ? 'Buscando preços e promoções em R$ na Steam…' : 'Nenhum jogo encontrado nesta aba no momento.'}</div>`}
    `;

    bindCommonEvents(container);
    container.querySelectorAll('[data-stab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.stab; drawInto(container); });
    });
    container.querySelectorAll('[data-ssort]').forEach(b => {
      b.addEventListener('click', () => { state.sort = b.dataset.ssort; drawInto(container); });
    });
    const srch = container.querySelector('#fkStoreSearch');
    if (srch) {
      srch.addEventListener('input', () => {
        const pos = srch.selectionStart;
        state.search = srch.value;
        drawInto(container);
        const next = container.querySelector('#fkStoreSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch { /* ignore */ } }
      });
    }
    bindSteamActions(container);
  }

  function renderInto(container, initialTab) {
    hostEl = container;
    state.mode = 'steam';
    if (initialTab && initialTab !== 'repack') state.tab = initialTab;
    drawInto(container);
    if (!state.data && !state.loading) refreshSteam(false);
  }

  async function renderRepackInto(container, opts = {}) {
    if (!container) return;
    repackHostEl = container;
    repackBackCb = typeof opts.onBack === 'function' ? opts.onBack : null;
    const f = api();
    if (f && f.repackAccess) {
      try {
        const acc = await f.repackAccess();
        if (!acc || !acc.visible) {
          container.innerHTML = `<div class="fk-info-banner">Aba Repacks disponível apenas na conta principal quando visível nas Configurações.</div>`;
          return;
        }
      } catch (err) {
        container.innerHTML = `<div class="fk-info-banner">${esc(err && err.message ? err.message : 'Acesso restrito.')}</div>`;
        return;
      }
    }
    drawRepackInto(container);
    if (!state.repackData && !state.repackLoading) refreshRepacks(false);
  }

  function closeModal() {
    if (modalEl) {
      if (window.FORK_MODAL) window.FORK_MODAL.close(modalEl);
      else modalEl.remove();
      modalEl = null;
    }
  }

  function openModal(initialTab) {
    if (modalEl) closeModal();
    state.mode = 'steam';
    if (initialTab && initialTab !== 'repack') state.tab = initialTab;

    if (window.FORK_MODAL) {
      modalEl = window.FORK_MODAL.open({
        id: 'fkStoreModal',
        html: `
          <div class="fk-modal wide">
            <div class="fk-modal-head">
              <h2>Loja · Promoções & Wishlist</h2>
              <button type="button" class="fk-btn" data-stm="close">Fechar (Esc / B)</button>
            </div>
            <div class="fk-modal-body" id="fkStoreModalBody"></div>
          </div>
        `,
        ariaLabel: 'Loja Steam e Wishlist',
        onClose: () => { modalEl = null; }
      });
      modalEl.querySelector('[data-stm="close"]').addEventListener('click', closeModal);
      renderInto(modalEl.querySelector('#fkStoreModalBody'));
    }
  }

  return { renderInto, renderRepackInto, openModal, closeModal, refresh: refreshSteam, refreshRepacks };
})();

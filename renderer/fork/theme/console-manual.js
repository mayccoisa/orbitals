'use strict';
// [FORK] Aba Manual e leitor em tela cheia do perfil do jogo no Tema Console (docs/MANUAL-PERFIL-PLAN.md).
// Não registra keydown nem lê navigator.getGamepads: toda entrada vem do focus-engine via camada própria.
(function (root) {
  const PAGE_BATCH = 60;
  const PAN_STEP = 140;
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const appApi = () => root.boxshelf || {};
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  // Dicas do rodapé: aba do perfil (OK + trocar de aba + fechar) e leitor.
  const fxH = (ok) => `ok:${ok};lbrb:${t('Trocar de seção')};back:${t('Voltar')}`;
  const rdH = (ok) => `${ok ? 'ok:' + ok + ';' : ''}lbrb:${t('Virar página')};x:${t('Página dupla')};y:${t('Zoom')};back:${t('Fechar')}`;

  // ---- Partes puras (testadas em tests/fork/game-manuals.test.js) ----
  function clampPage(idx, total) {
    const tot = Math.max(0, Math.floor(Number(total) || 0));
    if (!tot) return 0;
    const n = Math.floor(Number(idx) || 0);
    return Math.max(0, Math.min(tot - 1, n));
  }

  function stepPage(idx, dir, total, spread) {
    const tot = Math.max(0, Math.floor(Number(total) || 0));
    if (!tot) return 0;
    const cur = clampPage(idx, tot);
    const d = Number(dir) || 0;
    if (!d) return cur;
    if (!spread) return clampPage(cur + (d > 0 ? 1 : -1), tot);
    if (d > 0) {
      const next = cur === 0 ? 1 : cur + 2;
      return next < tot ? next : cur;
    }
    if (cur <= 1) return 0;
    let prev = Math.max(0, cur - 2);
    if (prev > 0 && prev % 2 === 0) prev = Math.max(1, prev - 1);
    return prev;
  }

  function mergeManualSources(upstreamPages, customManual) {
    const up = Array.isArray(upstreamPages) ? upstreamPages.filter(Boolean) : [];
    if (customManual && customManual.kind === 'pdf' && customManual.pdfUrl) {
      return {
        kind: 'pdf',
        pdfUrl: customManual.pdfUrl,
        pageCount: Math.max(0, Number(customManual.pageCount) || 0),
        sourceLabel: t('PDF importado'),
        sourceName: String(customManual.sourceName || ''),
        isCustom: true
      };
    }
    if (customManual && customManual.kind === 'images' && Array.isArray(customManual.pages) && customManual.pages.length) {
      return {
        kind: 'images',
        pages: customManual.pages.slice(),
        pageCount: customManual.pages.length,
        sourceLabel: t('Imagens importadas'),
        sourceName: String(customManual.sourceName || ''),
        isCustom: true
      };
    }
    if (up.length) {
      return {
        kind: 'images',
        pages: up.slice(),
        pageCount: up.length,
        sourceLabel: t('Manual da biblioteca'),
        sourceName: '',
        isCustom: false
      };
    }
    return null;
  }

  // ---- Carregamento sob demanda de PDF.js ----
  let pdfJsPromise = null;
  function loadPdfJs() {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    if (!root.document) return Promise.reject(new Error(t('Documento indisponível.')));
    if (!pdfJsPromise) {
      pdfJsPromise = new Promise((resolve, reject) => {
        const sc = root.document.createElement('script');
        sc.src = 'vendor/pdf.min.js';
        sc.onload = () => {
          if (root.pdfjsLib) {
            root.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
            resolve(root.pdfjsLib);
          } else {
            pdfJsPromise = null;
            reject(new Error(t('Suporte a PDF não carregou.')));
          }
        };
        sc.onerror = () => {
          pdfJsPromise = null;
          reject(new Error(t('Não foi possível carregar o leitor de PDF.')));
        };
        root.document.head.appendChild(sc);
      });
    }
    return pdfJsPromise;
  }

  async function openPdfDocument(pdfUrl) {
    const lib = await loadPdfJs();
    const ranged = /^bsfile:/i.test(String(pdfUrl || ''));
    const opts = ranged
      ? { url: pdfUrl, isEvalSupported: false, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144 }
      : { url: pdfUrl, isEvalSupported: false };
    return lib.getDocument(opts).promise;
  }

  // ---- Estado ativo de leitor / busca ----
  let reader = null;
  let searchModal = null;

  function clearProgressTimer() {
    if (reader && reader.saveTimer) {
      clearTimeout(reader.saveTimer);
      reader.saveTimer = null;
    }
  }

  function persistProgress(immediate) {
    if (!reader || !reader.gameId || !reader.total) return;
    const api = forkApi();
    if (!api || !api.manualsSetProgress) return;
    const payload = { gameId: reader.gameId, page: reader.idx, total: reader.total };
    clearProgressTimer();
    const run = () => Promise.resolve(api.manualsSetProgress(payload))
      .then(() => {
        if (reader && reader.owner) {
          reader.owner.manualProgress = { page: payload.page, total: payload.total };
        }
      })
      .catch(err => console.warn('[fork:console-manual] progresso não salvo:', err && err.message));
    if (immediate) { run(); return; }
    reader.saveTimer = setTimeout(run, 400);
  }

  function closeReader(silent) {
    if (!reader) return;
    const cur = reader;
    clearProgressTimer();
    persistProgress(true);
    reader = null;
    if (cur.renderTasks) {
      for (const tk of cur.renderTasks) { try { tk.cancel(); } catch {} }
    }
    if (cur.pdfDoc && cur.ownsPdfDoc) {
      try { cur.pdfDoc.destroy(); } catch {}
    }
    if (cur.engine) cur.engine.popLayer(cur.el);
    if (cur.el) cur.el.remove();
    if (cur.engine && cur.opener && cur.opener.isConnected) cur.engine.focus(cur.opener, 'restore');
    if (cur.onClosed) cur.onClosed();
    if (!silent && cur.ctx && cur.ctx.playSfx) cur.ctx.playSfx('back');
  }

  async function renderPdfPageIntoCanvas(pdfDoc, pageNum, canvas, maxWidth, renderTasks) {
    if (!pdfDoc || !canvas || !canvas.isConnected) return;
    try {
      const page = await pdfDoc.getPage(pageNum);
      if (!canvas.isConnected) return;
      const baseVp = page.getViewport({ scale: 1 });
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      const scale = Math.max(0.25, (maxWidth / Math.max(1, baseVp.width)) * dpr);
      const vp = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) return;
      const task = page.render({ canvasContext: ctx2d, viewport: vp });
      if (renderTasks) renderTasks.push(task);
      await task.promise;
    } catch (err) {
      if (err && err.name !== 'RenderingCancelledException') {
        console.warn('[fork:console-manual] página PDF falhou:', err && err.message);
      }
    }
  }

  function drawReader() {
    if (!reader) return;
    const cur = reader;
    const esc = cur.esc;
    const total = cur.total;
    const idx = clampPage(cur.idx, total);
    cur.idx = idx;
    const spread = cur.spread && idx > 0 && idx + 1 < total;
    const rightIdx = spread ? idx + 1 : -1;
    const pageText = idx === 0
      ? t('Capa · {total} pág.', { total })
      : rightIdx >= 0
        ? t('Páginas {a}–{b} de {total}', { a: idx + 1, b: rightIdx + 1, total })
        : t('Página {n} de {total}', { n: idx + 1, total });

    const prevDisabled = idx <= 0 ? ' disabled' : '';
    const nextDisabled = (rightIdx >= 0 ? rightIdx + 1 : idx + 1) >= total ? ' disabled' : '';
    const focusedAct = cur.engine && cur.engine.focused() && cur.engine.focused().getAttribute('data-mr');

    const bookHtml = cur.source.kind === 'pdf'
      ? `<canvas class="fkm-page-canvas" data-mr-canvas="${idx + 1}"></canvas>${rightIdx >= 0 ? `<canvas class="fkm-page-canvas" data-mr-canvas="${rightIdx + 1}"></canvas>` : ''}`
      : `<img class="fkm-page-img" src="${esc(cur.source.pages[idx])}" alt="${t('Página {n}', { n: idx + 1 })}" decoding="async">${rightIdx >= 0 ? `<img class="fkm-page-img" src="${esc(cur.source.pages[rightIdx])}" alt="${t('Página {n}', { n: rightIdx + 2 })}" decoding="async">` : ''}`;

    cur.el.innerHTML = `
      <div class="fkm-reader-backdrop" data-mr="close"></div>
      <div class="fkm-reader-shell">
        <header class="fkm-reader-head">
          <div class="fkm-reader-titles">
            <span class="fkm-reader-kicker">${t('Manual do jogo')}</span>
            <h2 class="fkm-reader-title">${esc(cur.title)} <span class="fkm-reader-count">· ${esc(pageText)}</span></h2>
          </div>
          <div class="fkm-reader-ctrls">
            <button type="button" class="fkc-btn" data-mr="prev"${prevDisabled} data-fx data-fx-group="mr-acts" data-fx-id="mr-prev" data-fx-hints="${esc(rdH(t('Página anterior')))}">${t('Anterior')}</button>
            <button type="button" class="fkc-btn" data-mr="next"${nextDisabled} data-fx data-fx-group="mr-acts" data-fx-id="mr-next" data-fx-hints="${esc(rdH(t('Próxima página')))}">${t('Próxima')}</button>
            <button type="button" class="fkc-btn" data-mr="spread" data-fx data-fx-group="mr-acts" data-fx-id="mr-spread" data-fx-hints="${esc(`ok:${t('Alternar modo')};x:${t('Página dupla')};y:${t('Zoom')};back:${t('Fechar')}`)}">${cur.spread ? t('1 página (X)') : t('Página dupla (X)')}</button>
            <button type="button" class="fkc-btn" data-mr="zoom" data-fx data-fx-group="mr-acts" data-fx-id="mr-zoom" data-fx-hints="${esc(`ok:${t('Alternar zoom')};y:${t('Zoom')};back:${t('Fechar')}`)}">${cur.zoomed ? t('Ajustar (Y)') : t('Ampliar (Y)')}</button>
            <button type="button" class="fkc-btn fkm-close-btn" data-mr="close" data-fx data-fx-default data-fx-group="mr-acts" data-fx-id="mr-close" data-fx-hints="${esc(`ok:${t('Fechar')};back:${t('Fechar')}`)}">${t('Fechar')}</button>
          </div>
        </header>
        <div class="fkm-stage${cur.zoomed ? ' is-zoomed' : ''}">
          <div class="fkm-book${rightIdx >= 0 ? ' is-dual' : ' is-single'}">${bookHtml}</div>
        </div>
      </div>`;

    cur.el.querySelectorAll('[data-mr="close"]').forEach(b => b.addEventListener('click', () => closeReader()));
    const prevBtn = cur.el.querySelector('[data-mr="prev"]');
    const nextBtn = cur.el.querySelector('[data-mr="next"]');
    const spreadBtn = cur.el.querySelector('[data-mr="spread"]');
    const zoomBtn = cur.el.querySelector('[data-mr="zoom"]');
    if (prevBtn) prevBtn.addEventListener('click', () => flipReader(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => flipReader(1));
    if (spreadBtn) spreadBtn.addEventListener('click', () => toggleSpread());
    if (zoomBtn) zoomBtn.addEventListener('click', () => toggleZoom());

    if (cur.renderTasks) {
      for (const tk of cur.renderTasks) { try { tk.cancel(); } catch {} }
    }
    cur.renderTasks = [];
    if (cur.source.kind === 'pdf' && cur.pdfDoc) {
      const targetW = cur.zoomed ? 1600 : (rightIdx >= 0 ? 780 : 1100);
      cur.el.querySelectorAll('[data-mr-canvas]').forEach(cv => {
        renderPdfPageIntoCanvas(cur.pdfDoc, Number(cv.getAttribute('data-mr-canvas')), cv, targetW, cur.renderTasks);
      });
    }

    const restoreBtn = (focusedAct && cur.el.querySelector(`[data-mr="${focusedAct}"]:not(:disabled)`))
      || cur.el.querySelector('[data-fx-default]')
      || cur.el.querySelector('.fkm-close-btn');
    if (cur.engine && restoreBtn) cur.engine.focus(restoreBtn, 'restore');
  }

  function flipReader(dir) {
    if (!reader) return;
    const next = stepPage(reader.idx, dir, reader.total, reader.spread);
    if (next === reader.idx) return;
    reader.idx = next;
    persistProgress(false);
    drawReader();
    if (reader.ctx && reader.ctx.playSfx) reader.ctx.playSfx('tick');
  }

  function toggleSpread() {
    if (!reader) return;
    reader.spread = !reader.spread;
    reader.zoomed = false;
    drawReader();
  }

  function toggleZoom() {
    if (!reader) return;
    reader.zoomed = !reader.zoomed;
    drawReader();
  }

  function onReaderAction(act) {
    if (!reader) return false;
    if (act === 'back') { closeReader(); return true; }
    if (act === 'x') { toggleSpread(); return true; }
    if (act === 'y') { toggleZoom(); return true; }
    if (act === 'lb' || act === 'lt') { flipReader(-1); return true; }
    if (act === 'rb' || act === 'rt') { flipReader(1); return true; }
    if (reader.zoomed && (act === 'up' || act === 'down' || act === 'left' || act === 'right')) {
      const stage = reader.el.querySelector('.fkm-stage');
      if (stage) {
        const dx = act === 'left' ? -PAN_STEP : act === 'right' ? PAN_STEP : 0;
        const dy = act === 'up' ? -PAN_STEP : act === 'down' ? PAN_STEP : 0;
        stage.scrollBy({ left: dx, top: dy, behavior: 'auto' });
        return true;
      }
    }
    if (!reader.zoomed && act === 'left') { flipReader(-1); return true; }
    if (!reader.zoomed && act === 'right') { flipReader(1); return true; }
    return false;
  }

  async function openReader(owner, source, startPage, helpers) {
    if (!owner || !owner.engine || !source) return false;
    if (reader) closeReader(true);
    let pdfDoc = null;
    let total = source.kind === 'images' ? source.pages.length : source.pageCount;
    let ownsPdfDoc = false;
    if (source.kind === 'pdf') {
      pdfDoc = owner.pdfDoc && owner.pdfUrl === source.pdfUrl ? owner.pdfDoc : await openPdfDocument(source.pdfUrl);
      ownsPdfDoc = pdfDoc !== owner.pdfDoc;
      total = pdfDoc.numPages || total || 1;
    }
    if (!total || !helpers.isCurrent()) {
      if (pdfDoc && ownsPdfDoc) { try { pdfDoc.destroy(); } catch {} }
      return false;
    }
    const el = root.document.createElement('div');
    el.className = 'fkm-reader';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Manual · {game}', { game: owner.game.title }));
    el.setAttribute('data-fx-hints', rdH(''));
    const spreadDefault = total > 2 && ((root.innerWidth || 1280) >= 1100);
    reader = {
      owner,
      engine: owner.engine,
      ctx: owner.ctx,
      esc: helpers.esc,
      el,
      gameId: owner.game.id,
      title: owner.game.title,
      source,
      pdfDoc,
      ownsPdfDoc,
      total,
      idx: clampPage(startPage, total),
      spread: spreadDefault,
      zoomed: false,
      opener: owner.engine.focused(),
      saveTimer: null,
      renderTasks: [],
      onClosed: () => {
        if (helpers.isCurrent() && owner.tab === 'manual') renderTab(owner, helpers);
      }
    };
    owner.el.appendChild(el);
    owner.engine.pushLayer(el, onReaderAction, 'game-manual');
    drawReader();
    if (owner.ctx && owner.ctx.playSfx) owner.ctx.playSfx('open');
    return true;
  }

  // ---- Busca online (Manual Studio) ----
  function closeSearchModal(silent) {
    if (!searchModal) return;
    const cur = searchModal;
    searchModal = null;
    if (cur.offCand) cur.offCand();
    if (cur.offJob) cur.offJob();
    if (cur.searching && appApi().manualCancel) {
      Promise.resolve(appApi().manualCancel()).catch(e => console.warn('[fork:console-manual] cancel falhou:', e && e.message));
    }
    if (cur.engine) cur.engine.popLayer(cur.el);
    if (cur.el) cur.el.remove();
    if (cur.engine && cur.opener && cur.opener.isConnected) cur.engine.focus(cur.opener, 'restore');
    if (!silent && cur.ctx && cur.ctx.playSfx) cur.ctx.playSfx('back');
  }

  function shelfIdOf(shelf) {
    if (!shelf) return '';
    return String((shelf._realShelf && shelf._realShelf.id) || shelf.id || '');
  }

  function canSearchOnline(owner) {
    const app = appApi();
    const sysId = shelfIdOf(owner && owner.shelf);
    return !!(owner && owner.game && owner.game.kind === 'rom' && owner.game.file && sysId && sysId !== 'pc' && sysId !== 'all' && app.manualCands && app.manualUse);
  }

  function openSearchModal(owner, helpers) {
    if (!canSearchOnline(owner) || !owner.engine) return;
    if (searchModal) closeSearchModal(true);
    const app = appApi();
    const esc = helpers.esc;
    const sysId = shelfIdOf(owner.shelf);
    const file = owner.game.file;

    const el = root.document.createElement('div');
    el.className = 'fkm-search';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Buscar manual · {game}', { game: owner.game.title }));
    el.setAttribute('data-fx-hints', 'ok:' + t('Baixar manual') + ';back:' + t('Fechar'));

    const modal = {
      owner,
      engine: owner.engine,
      ctx: owner.ctx,
      el,
      opener: owner.engine.focused(),
      list: [],
      searching: true,
      applying: false,
      statusText: t('Buscando manuais disponíveis…'),
      errorText: '',
      offCand: null,
      offJob: null
    };
    searchModal = modal;

    function drawSearch() {
      if (searchModal !== modal) return;
      const rows = modal.list.map((c, i) => {
        const meta = [c.source === 'archive' ? 'Internet Archive' : c.source === 'gamesdatabase' ? 'GamesDatabase' : c.source === 'collection' ? t('Acervo') : c.source, c.langName, c.regionName, c.pages ? t('{n} pág.', { n: c.pages }) : '', c.qualityText].filter(Boolean).join(' · ');
        return `<button type="button" class="fkm-cand" data-mcand="${i}"${modal.applying ? ' disabled' : ''} data-fx data-fx-group="ms-list" data-fx-id="mc-${i}"${i === 0 ? ' data-fx-default' : ''} data-fx-hints="${esc('ok:' + t('Usar este manual') + ';back:' + t('Fechar'))}">
          ${c.thumb ? `<img class="fkm-cand-thumb" src="${esc(c.thumb)}" alt="" loading="lazy">` : `<span class="fkm-cand-ph">${helpers.ico('manual')}</span>`}
          <span class="fkm-cand-info">
            <span class="fkm-cand-title">${esc(c.label || c.title || 'Manual')}</span>
            <span class="fkm-cand-meta">${esc(meta || t('Manual disponível'))}</span>
          </span>
          <span class="fkm-cand-act">${c.inUse ? t('Em uso') : t('Baixar')}</span>
        </button>`;
      }).join('');

      const body = modal.list.length
        ? `<div class="fkm-cand-list">${rows}</div>`
        : `<p class="fkm-search-empty">${esc(modal.errorText || (modal.searching ? t('Procurando candidatos no Internet Archive e GamesDatabase…') : t('Nenhum manual encontrado automaticamente para este jogo. Você ainda pode importar um PDF ou pasta de imagens local.')))}</p>`;

      el.innerHTML = `
        <div class="fkm-reader-backdrop" data-ms-close></div>
        <div class="fkm-search-dialog">
          <header class="fkm-search-head">
            <div>
              <span class="fkm-reader-kicker">${t('Busca de manual')}</span>
              <h2 class="fkm-reader-title">${esc(owner.game.title)}</h2>
              <p class="fkm-search-sub">${esc(modal.statusText)}</p>
            </div>
            <button type="button" class="fkc-btn" data-ms-close data-fx data-fx-group="ms-head" data-fx-id="ms-close"${!modal.list.length ? ' data-fx-default' : ''} data-fx-hints="${esc(`ok:${t('Fechar')};back:${t('Fechar')}`)}">${t('Fechar')}</button>
          </header>
          <div class="fkm-search-body">${body}</div>
        </div>`;

      el.querySelectorAll('[data-ms-close]').forEach(b => b.addEventListener('click', () => closeSearchModal()));
      el.querySelectorAll('[data-mcand]').forEach(b => {
        b.addEventListener('click', () => {
          const cand = modal.list[Number(b.getAttribute('data-mcand'))];
          if (!cand || modal.applying) return;
          modal.applying = true;
          modal.statusText = t('Baixando e preparando "{name}"…', { name: cand.label || cand.title || t('manual') });
          drawSearch();
          Promise.resolve(app.manualUse({ systemId: sysId, file, key: cand.key })).then(res => {
            if (res && Array.isArray(res.manual) && res.manual.length) {
              owner.game.art = owner.game.art || {};
              owner.game.art.manual = res.manual.slice();
              owner.cache.delete('manual');
            }
            closeSearchModal(true);
            if (helpers.isCurrent() && owner.tab === 'manual') renderTab(owner, helpers);
          }).catch(err => {
            if (searchModal !== modal) return;
            modal.applying = false;
            modal.errorText = err && err.message ? err.message : t('Falha ao baixar este manual.');
            modal.statusText = modal.errorText;
            drawSearch();
          });
        });
      });
      const focusTarget = el.querySelector('[data-fx-default]') || el.querySelector('[data-ms-close]');
      if (focusTarget) modal.engine.focus(focusTarget, 'restore');
    }

    if (app.onManualCand) {
      modal.offCand = app.onManualCand(d => {
        if (!d || d.systemId !== sysId || d.file !== file || searchModal !== modal) return;
        if (d.cand && !modal.list.some(x => x.key === d.cand.key)) {
          modal.list.push(d.cand);
        }
        if (d.done) {
          modal.searching = false;
          if (Array.isArray(d.list)) modal.list = d.list;
          modal.statusText = modal.list.length
            ? t({ one: '1 opção encontrada', other: '{n} opções encontradas' }, { n: modal.list.length })
            : (d.offline ? t('Sem conexão com a internet para buscar.') : t('Nenhum candidato encontrado.'));
        }
        drawSearch();
      });
    }
    if (app.onManualJob) {
      modal.offJob = app.onManualJob(j => {
        if (searchModal !== modal || !j) return;
        if (j.stage) { modal.statusText = String(j.stage); drawSearch(); }
      });
    }

    owner.el.appendChild(el);
    owner.engine.pushLayer(el, act => {
      if (act === 'back') { closeSearchModal(); return true; }
      return false;
    }, 'game-manual-search');
    drawSearch();

    Promise.resolve(app.manualCands({ systemId: sysId, file })).then(res => {
      if (searchModal !== modal || !res) return;
      if (Array.isArray(res.list) && res.list.length) modal.list = res.list;
      modal.searching = !!res.searching;
      if (!modal.searching && !modal.list.length) modal.statusText = t('Nenhum candidato encontrado.');
      drawSearch();
    }).catch(err => {
      if (searchModal !== modal) return;
      modal.searching = false;
      modal.errorText = err && err.message ? err.message : t('Erro ao buscar manuais.');
      modal.statusText = modal.errorText;
      drawSearch();
    });
  }

  // ---- Aba Manual ----
  async function loadTabData(owner) {
    const api = forkApi();
    const g = owner.game;
    let customData = null;
    if (api && api.manualsGet) {
      try { customData = await api.manualsGet(g.id); }
      catch (err) { console.warn('[fork:console-manual] manualsGet falhou:', err && err.message); }
    }
    const upstream = (g && g.art && Array.isArray(g.art.manual)) ? g.art.manual : [];
    const source = mergeManualSources(upstream, customData && customData.custom);
    const progress = (customData && customData.progress) || null;
    if (progress) owner.manualProgress = progress;

    let pdfDoc = null;
    if (source && source.kind === 'pdf') {
      try {
        if (owner.pdfDoc && owner.pdfUrl !== source.pdfUrl) {
          try { owner.pdfDoc.destroy(); } catch {}
          owner.pdfDoc = null;
        }
        pdfDoc = owner.pdfDoc || (await openPdfDocument(source.pdfUrl));
        owner.pdfDoc = pdfDoc;
        owner.pdfUrl = source.pdfUrl;
        source.pageCount = pdfDoc.numPages || source.pageCount || 1;
      } catch (err) {
        console.warn('[fork:console-manual] PDF não abriu:', err && err.message);
        source.pdfError = err && err.message ? err.message : t('Erro ao abrir PDF.');
      }
    }
    return { source, progress, pdfDoc };
  }

  function renderTab(owner, helpers) {
    const { esc, ico, empty, setPanel, isCurrent } = helpers;
    const g = owner.game;
    const api = forkApi();
    const onlineOk = canSearchOnline(owner);

    const drawFrom = data => {
      if (!isCurrent() || owner.tab !== 'manual') return;
      const source = data && data.source;
      const progress = owner.manualProgress || (data && data.progress) || null;

      if (!source) {
        const acts = `<div class="fkm-empty-acts">
          ${onlineOk ? `<button type="button" class="fkc-btn fkm-btn-primary" data-m-act="search" data-fx data-fx-group="game-panel" data-fx-id="man-search" data-fx-default data-fx-hints="${esc(fxH(t('Buscar online')))}">${t('Buscar manual online')}</button>` : ''}
          <button type="button" class="fkc-btn${!onlineOk ? ' fkm-btn-primary' : ''}" data-m-act="import-pdf" data-fx data-fx-group="game-panel" data-fx-id="man-pdf"${!onlineOk ? ' data-fx-default' : ''} data-fx-hints="${esc(fxH(t('Escolher PDF')))}">${t('Importar PDF')}</button>
          <button type="button" class="fkc-btn" data-m-act="import-folder" data-fx data-fx-group="game-panel" data-fx-id="man-folder" data-fx-hints="${esc(fxH(t('Escolher pasta')))}">${t('Importar pasta de imagens')}</button>
        </div>`;
        setPanel('manual', empty({
          icon: 'manual',
          title: t('Nenhum manual neste jogo'),
          text: onlineOk
            ? t('Busque no acervo online ou importe um PDF ou pasta de imagens do seu PC.')
            : t('Importe um manual em PDF ou uma pasta com as páginas escaneadas.'),
          action: acts
        }));
        wireTabEvents(owner, null, helpers);
        return;
      }

      const total = source.pageCount || (source.pages ? source.pages.length : 0);
      const savedPage = progress && total > 0 ? clampPage(progress.page, total) : 0;
      const readLabel = savedPage > 0 ? t('Continuar na pág. {n}', { n: savedPage + 1 }) : t('Ler manual');
      const limit = Math.max(PAGE_BATCH, Number(owner.manualThumbLimit) || PAGE_BATCH);
      const shownCount = Math.min(total, limit);

      const coverHtml = source.kind === 'pdf'
        ? `<canvas class="fkm-cover-canvas" data-m-cover-pdf="1"></canvas>`
        : `<img class="fkm-cover-img" src="${esc(source.pages[0])}" alt="${t('Capa do manual')}" decoding="async">`;

      const thumbs = [];
      for (let i = 0; i < shownCount; i++) {
        const isCurrentPage = savedPage > 0 && i === savedPage;
        const inner = source.kind === 'pdf'
          ? `<canvas class="fkm-thumb-canvas" data-m-pdf-page="${i + 1}"></canvas>`
          : `<img src="${esc(source.pages[i])}" alt="${t('Página {n}', { n: i + 1 })}" loading="lazy" decoding="async">`;
        thumbs.push(`<button type="button" class="fkm-thumb${isCurrentPage ? ' is-cur' : ''}" data-m-open="${i}" data-fx data-fx-group="game-panel" data-fx-id="man-p-${i}" data-fx-hints="${esc(fxH(t('Abrir página {n}', { n: i + 1 })))}">
          ${inner}
          <span class="fkm-thumb-num">${i === 0 ? t('Capa') : t('Pág. {n}', { n: i + 1 })}</span>
        </button>`);
      }

      const moreBtn = total > shownCount
        ? `<div class="fkm-more-wrap"><button type="button" class="fkc-btn" data-m-more data-fx data-fx-group="game-panel" data-fx-id="man-more" data-fx-hints="${esc(fxH(t('Carregar mais páginas')))}">${t('Mostrar mais páginas ({n} de {total})', { n: shownCount, total })}</button></div>`
        : '';

      const html = `
        <div class="fkm-wrap">
          <div class="fkm-hero">
            <div class="fkm-cover-box">${coverHtml}</div>
            <div class="fkm-summary">
              <div class="fkm-badges">
                <span class="fkm-badge">${esc(source.sourceLabel)}</span>
                <span class="fkm-badge">${t({ one: '1 página', other: '{n} páginas' }, { n: total })}</span>
                ${savedPage > 0 ? `<span class="fkm-badge is-accent">${t('Parou na pág. {n}', { n: savedPage + 1 })}</span>` : ''}
              </div>
              <h2 class="fkm-heading">${esc(g.title)}</h2>
              ${source.sourceName ? `<p class="fkm-source-name">${esc(source.sourceName)}</p>` : ''}
              ${source.pdfError ? `<p class="fkm-error">${esc(source.pdfError)}</p>` : ''}
              <div class="fkm-actions">
                <button type="button" class="fkc-btn fkm-btn-primary" data-m-open="${savedPage}"${source.pdfError ? ' disabled' : ''} data-fx data-fx-group="game-panel" data-fx-id="man-read" data-fx-default data-fx-hints="${esc(fxH(t('Abrir leitor')))}">${ico('manual')}<span>${esc(readLabel)}</span></button>
                ${onlineOk ? `<button type="button" class="fkc-btn" data-m-act="search" data-fx data-fx-group="game-panel" data-fx-id="man-search" data-fx-hints="${esc(fxH(t('Trocar manual online')))}">${t('Buscar outro')}</button>` : ''}
                ${api && api.manualsImport ? `<button type="button" class="fkc-btn" data-m-act="import-pdf" data-fx data-fx-group="game-panel" data-fx-id="man-pdf" data-fx-hints="${esc(fxH(t('Importar PDF')))}">${t('Importar PDF')}</button>` : ''}
                ${api && api.manualsImport ? `<button type="button" class="fkc-btn" data-m-act="import-folder" data-fx data-fx-group="game-panel" data-fx-id="man-folder" data-fx-hints="${esc(fxH(t('Importar pasta')))}">${t('Importar pasta')}</button>` : ''}
                ${source.isCustom && api && api.manualsRemove ? `<button type="button" class="fkc-btn fkm-btn-danger" data-m-act="remove" data-fx data-fx-group="game-panel" data-fx-id="man-remove" data-fx-hints="${esc(fxH(t('Remover manual importado')))}">${t('Remover local')}</button>` : ''}
              </div>
            </div>
          </div>
          ${source.pdfError ? '' : `<section class="fkm-pages-sec" aria-label="${t('Páginas do manual')}"><h3 class="fkm-pages-title">${t('Páginas')}</h3><div class="fkm-grid">${thumbs.join('')}</div>${moreBtn}</section>`}
        </div>`;

      setPanel('manual', html);
      wireTabEvents(owner, data, helpers);
      if (source.kind === 'pdf' && data.pdfDoc && !source.pdfError) {
        renderPdfThumbnails(owner, data.pdfDoc);
      }
    };

    if (!owner.cache.has('manual')) {
      owner.cache.set('manual', Promise.resolve().then(() => loadTabData(owner)).catch(err => {
        console.warn('[fork:console-manual] carga falhou:', err && err.message);
        return { source: null, progress: null };
      }));
    }
    owner.cache.get('manual').then(drawFrom);
  }

  function renderPdfThumbnails(owner, pdfDoc) {
    const panel = owner.el && owner.el.querySelector('.fkg-panel');
    if (!panel || !pdfDoc) return;
    const cover = panel.querySelector('[data-m-cover-pdf]');
    if (cover) renderPdfPageIntoCanvas(pdfDoc, 1, cover, 240, null);
    const canvases = [...panel.querySelectorAll('[data-m-pdf-page]')];
    if (!canvases.length) return;
    if (typeof root.IntersectionObserver === 'function') {
      const io = new root.IntersectionObserver(entries => {
        for (const ent of entries) {
          if (!ent.isIntersecting) continue;
          const cv = ent.target;
          io.unobserve(cv);
          renderPdfPageIntoCanvas(pdfDoc, Number(cv.getAttribute('data-m-pdf-page')), cv, 200, null);
        }
      }, { root: owner.el.querySelector('.fkg-scroll') || null, rootMargin: '200px' });
      for (const cv of canvases) io.observe(cv);
    } else {
      for (const cv of canvases.slice(0, 12)) {
        renderPdfPageIntoCanvas(pdfDoc, Number(cv.getAttribute('data-m-pdf-page')), cv, 200, null);
      }
    }
  }

  function wireTabEvents(owner, data, helpers) {
    const panel = owner.el && owner.el.querySelector('.fkm-panel, .fkg-panel');
    if (!panel) return;
    const api = forkApi();

    panel.querySelectorAll('[data-m-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!data || !data.source) return;
        openReader(owner, data.source, Number(btn.getAttribute('data-m-open')) || 0, helpers);
      });
    });

    const more = panel.querySelector('[data-m-more]');
    if (more) {
      more.addEventListener('click', () => {
        owner.manualThumbLimit = (Number(owner.manualThumbLimit) || PAGE_BATCH) + PAGE_BATCH;
        renderTab(owner, helpers);
      });
    }

    panel.querySelectorAll('[data-m-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-m-act');
        if (act === 'search') { openSearchModal(owner, helpers); return; }
        if ((act === 'import-pdf' || act === 'import-folder') && api && api.manualsImport) {
          btn.disabled = true;
          try {
            const res = await api.manualsImport({ gameId: owner.game.id, mode: act === 'import-folder' ? 'folder' : 'pdf' });
            if (res && res.ok) {
              owner.manualProgress = null;
              owner.manualThumbLimit = PAGE_BATCH;
              owner.cache.delete('manual');
              renderTab(owner, helpers);
            }
          } catch (err) {
            console.warn('[fork:console-manual] importação falhou:', err && err.message);
          } finally {
            btn.disabled = false;
          }
          return;
        }
        if (act === 'remove' && api && api.manualsRemove) {
          btn.disabled = true;
          try {
            await api.manualsRemove(owner.game.id);
            owner.manualProgress = null;
            owner.manualThumbLimit = PAGE_BATCH;
            if (owner.pdfDoc) { try { owner.pdfDoc.destroy(); } catch {} owner.pdfDoc = null; owner.pdfUrl = ''; }
            owner.cache.delete('manual');
            renderTab(owner, helpers);
          } catch (err) {
            console.warn('[fork:console-manual] remoção falhou:', err && err.message);
          } finally {
            btn.disabled = false;
          }
        }
      });
    });
  }

  function disposeOwner(owner) {
    closeReader(true);
    closeSearchModal(true);
    if (owner && owner.pdfDoc) {
      try { owner.pdfDoc.destroy(); } catch {}
      owner.pdfDoc = null;
      owner.pdfUrl = '';
    }
  }

  const api = {
    renderTab,
    openReader,
    closeReader,
    closeSearchModal,
    disposeOwner,
    clampPage,
    stepPage,
    mergeManualSources,
    openPdfDocument, // [FORK] também usado pela página do jogo do Modo Desktop (PAGINA-JOGO-DESKTOP-PLAN, fatia 3)
    isReaderOpen: () => !!reader,
    isSearchOpen: () => !!searchModal
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_MANUAL = api;
})(typeof window !== 'undefined' ? window : globalThis);

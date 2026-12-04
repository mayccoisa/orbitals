'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 3 do PAGINA-JOGO-DESKTOP-PLAN): abas Dados salvos, Mods e Manual & encartes.
// Usa as pontes que já existem (saveVault*, mods*, manuals*, chooseArt/pcCoverOwn) e as regras puras do Console para o
// manual (FORK_CONSOLE_MANUAL.mergeManualSources e openPdfDocument) e para os conflitos de mods
// (FORK_CONSOLE_MODS.conflictSummary). Não registra keydown nem lê o controle; a página (desktop-game.js) chama
// html/wire/enter/dispose com o ajudante h. Ações destrutivas pedem confirmação em dois toques; restaurar e excluir
// passam pelo main, que guarda cópia antes e manda para a Lixeira (safe-file-operations).
(function (root) {
  const TABS = new Set(['saves', 'mods', 'manual']);
  const THUMBS = 60; // páginas do manual por vez (listas-grandes)
  const fmtDateTime = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const rules = () => root.FORK_DESKTOP_GAME_RULES;
  const manualLib = () => root.FORK_CONSOLE_MANUAL;
  const modsLib = () => root.FORK_CONSOLE_MODS;

  const btn = (h, attrs, label, cls = 'fkd-btn') => `<button type="button" class="${cls}" ${attrs}${h.st.ui.busy ? ' disabled' : ''}>${h.esc(label)}</button>`;
  const status = h => (h.st.ui.msg ? `<p class="fkd-status" role="status">${h.esc(h.st.ui.msg)}</p>` : '');

  // ---------- Dados salvos ----------

  function savesHtml(h) {
    const { st, esc } = h;
    const e = st.vaultEntry;
    if (e === undefined) return `<div class="fkd-card">${h.emptyHtml('save', 'Consultando o Cofre', 'Procurando os saves deste jogo.')}</div>`;
    if (!e) {
      return `<div class="fkd-card">${h.emptyHtml('save', 'Save ainda não vinculado', 'Escolha a pasta onde o jogo grava o save para o Orbitals guardar cópias dela.')}
        <div class="fkd-center-row">${btn(h, 'data-sv="register"', 'Escolher pasta do save', 'fkd-btn primary')}</div>${status(h)}</div>`;
    }
    const snaps = Array.isArray(e.snapshots) ? e.snapshots : [];
    const conf = st.ui.confirm || '';
    const ro = !!e.external; // cópias do RecompLauncher: só leitura, como no Console
    const live = rules().fmtBytes(e.liveBytes) || '';
    return `
      <section class="fkd-card fkd-sv-head" aria-label="Pasta do save">
        <div class="fkd-sv-path"><span class="fkd-k">Pasta do save</span><code>${esc(e.savePath || 'Detectada automaticamente')}</code>${live ? `<small>${esc(live)} agora</small>` : ''}</div>
        <div class="fkd-actions">
          ${ro ? '<span class="fkd-tag off">Somente leitura</span>' : btn(h, 'data-sv="backup"', 'Fazer cópia agora', 'fkd-btn primary')}
          ${e.savePath ? btn(h, 'data-sv="open"', 'Abrir pasta') : ''}
          ${ro ? '' : `<button type="button" class="fkd-chip ${e.autoBackup ? 'active' : ''}" data-sv="auto" aria-pressed="${!!e.autoBackup}"${st.ui.busy ? ' disabled' : ''}>Cópia automática ${e.autoBackup ? 'ligada' : 'desligada'}</button>`}
        </div>
      </section>
      ${status(h)}
      <p class="fkd-count-line">${snaps.length ? `${snaps.length} ${snaps.length === 1 ? 'cópia' : 'cópias'} no Cofre. Antes de restaurar, o Orbitals guarda uma cópia do save atual.` : 'Nenhuma cópia no Cofre ainda.'}</p>
      ${snaps.length ? `<ul class="fkd-rows">${snaps.map((sn, i) => `
        <li class="fkd-row">
          <div class="fkd-row-main"><b>${esc(sn.createdAt ? fmtDateTime(sn.createdAt) : sn.file || 'Cópia')}</b><small>${esc([rules().fmtBytes(sn.sizeBytes), sn.note].filter(Boolean).join(' · '))}</small></div>
          ${ro ? '' : `<div class="fkd-actions">
            ${btn(h, `data-sv="restore" data-i="${i}"`, conf === 'restore:' + sn.path ? 'Confirmar restauração' : 'Restaurar', conf === 'restore:' + sn.path ? 'fkd-btn warn' : 'fkd-btn')}
            ${sn.readonlySlot ? '' : btn(h, `data-sv="delete" data-i="${i}"`, conf === 'delete:' + sn.path ? 'Confirmar exclusão' : 'Excluir', conf === 'delete:' + sn.path ? 'fkd-btn warn' : 'fkd-btn quiet')}
          </div>`}
        </li>`).join('')}</ul>` : ''}`;
  }

  // Uma operação por vez nas três abas. O token é da operação, não da montagem: se o menu lateral remontar a página no
  // meio (notícias, biblioteca relida), o st.ui é o mesmo objeto e a resposta ainda libera os botões e dá o aviso.
  let opCounter = 0;
  async function runOp(h, fn, { apply, okMsg = '', errPrefix = 'Não deu certo: ', tag = 'operação' } = {}) {
    const ui = h.st.ui;
    const gameId = h.st.game.id;
    const token = ++opCounter;
    const mine = () => !!(h.st && h.st.game.id === gameId && h.st.ui === ui);
    ui.op = token; ui.busy = true; ui.msg = '';
    h.drawPanel();
    try {
      const res = await fn();
      if (ui.op !== token) return;
      if (res && res.canceled) return;
      if (res && res.ok === false) { ui.msg = errPrefix + (res.error || res.message || 'a operação foi recusada.'); return; }
      if (apply && mine()) await apply(res);
      ui.msg = okMsg;
    } catch (e) {
      console.warn(`[fork:desktop-tabs] ${tag}:`, e && e.message);
      if (ui.op === token) ui.msg = errPrefix + ((e && e.message) || 'erro desconhecido');
    } finally {
      if (ui.op === token) { ui.busy = false; ui.confirm = ''; }
      if (mine()) h.scheduleDraw(); // etiquetas e checks do topo também mudam
    }
  }

  const applyVault = h => res => { if (res && res.list) h.setVaultEntry(rules().findVaultEntry(res.list, h.st.game)); };

  function wireSaves(panel, h) {
    const { st } = h;
    const api = h.forkApi();
    const e = st.vaultEntry;
    if (!api) return;
    panel.querySelectorAll('[data-sv]').forEach(b => b.addEventListener('click', () => {
      if (st.ui.busy) return;
      const act = b.dataset.sv;
      const sn = e && Array.isArray(e.snapshots) ? e.snapshots[Number(b.dataset.i)] : null;
      const vault = { apply: applyVault(h), tag: 'cofre' };
      if (act === 'register' && api.saveVaultPickAndRegister) {
        runOp(h, () => api.saveVaultPickAndRegister({ id: st.game.id, systemId: (st.shelf && st.shelf.id) || 'pc', title: st.game.title, autoBackup: false }), { ...vault, okMsg: 'Pasta vinculada. Agora faça a primeira cópia.' });
      } else if (act === 'backup' && e && !e.external && api.saveVaultBackup) {
        runOp(h, () => api.saveVaultBackup({ id: e.id, systemId: e.systemId, title: e.title, savePath: e.savePath, note: 'Gravação manual' }), { ...vault, okMsg: 'Cópia guardada no Cofre.' });
      } else if (act === 'auto' && e && !e.external && api.saveVaultToggleAuto) {
        runOp(h, () => api.saveVaultToggleAuto(e.id, !e.autoBackup), { ...vault, okMsg: e.autoBackup ? 'Cópia automática desligada.' : 'Cópia automática ligada: o Orbitals guarda uma cópia ao fechar o jogo.' });
      } else if (act === 'open' && e && api.saveVaultOpenPath) {
        api.saveVaultOpenPath(e.savePath).catch(err => { console.warn('[fork:desktop-tabs] abrir pasta:', err && err.message); st.ui.msg = 'Não foi possível abrir a pasta.'; h.drawPanel(); });
      } else if ((act === 'restore' || act === 'delete') && sn && !e.external && !(act === 'delete' && sn.readonlySlot)) {
        const key = act + ':' + sn.path;
        if (st.ui.confirm !== key) { st.ui.confirm = key; st.ui.msg = act === 'restore' ? 'Toque de novo para restaurar esta cópia por cima do save atual.' : 'Toque de novo para mandar esta cópia para a Lixeira.'; h.drawPanel(); return; }
        if (act === 'restore' && api.saveVaultRestore) runOp(h, () => api.saveVaultRestore({ id: e.id, zipPath: sn.path }), { ...vault, okMsg: 'Save restaurado. O save anterior ficou guardado no Cofre.' });
        if (act === 'delete' && api.saveVaultDelete) runOp(h, () => api.saveVaultDelete({ zipPath: sn.path }), { ...vault, okMsg: 'Cópia enviada para a Lixeira.' });
      }
    }));
  }

  // ---------- Mods ----------

  function modsHtml(h) {
    const { st, esc } = h;
    const ms = st.mods;
    if (!ms) return `<div class="fkd-card">${h.emptyHtml('mods', 'Carregando mods', 'Lendo os mods deste jogo.')}</div>`;
    const isOwner = ms.isOwner !== false;
    const mods = Array.isArray(ms.mods) ? ms.mods : [];
    const conf = st.ui.confirm || '';
    const summary = m => (modsLib() && modsLib().conflictSummary ? modsLib().conflictSummary(m) : '');
    const head = `
      <section class="fkd-card fkd-sv-head" aria-label="Pasta do jogo">
        <div class="fkd-sv-path"><span class="fkd-k">Pasta do jogo</span><code>${esc(ms.gameDir || 'Não detectada automaticamente')}</code></div>
        ${isOwner ? `<div class="fkd-actions">
          ${btn(h, 'data-md="add-zip"', 'Adicionar arquivo', 'fkd-btn primary')}
          ${btn(h, 'data-md="add-dir"', 'Adicionar pasta')}
          ${btn(h, 'data-md="pick-dir"', ms.gameDir ? 'Trocar pasta do jogo' : 'Escolher pasta do jogo')}
        </div>` : '<p class="fkd-count-line">Mods só podem ser mudados na conta principal.</p>'}
      </section>
      ${ms.error ? `<p class="fkd-status" role="status">${esc(ms.error)}</p>` : status(h)}`;
    if (!mods.length) {
      return head + `<div class="fkd-card">${h.emptyHtml('mods', 'Nenhum mod', isOwner ? 'Adicione um pacote (.zip, .7z, .rar) ou uma pasta de mod para ligar e desligar quando quiser.' : 'Nenhum mod configurado para este jogo.')}</div>`;
    }
    return head + `
      <p class="fkd-count-line">${mods.length} ${mods.length === 1 ? 'mod' : 'mods'}. O de cima vence quando dois mexem no mesmo arquivo.</p>
      <ul class="fkd-rows">${mods.map((m, i) => {
        const c = summary(m);
        return `<li class="fkd-row ${m.enabled ? 'on' : ''}">
          <div class="fkd-row-main"><b><span class="fkd-order">#${i + 1}</span>${esc(m.name)}</b>
            <small>${esc(`${m.fileCount || 0} ${m.fileCount === 1 ? 'arquivo' : 'arquivos'}`)}${c ? ` · <span class="fkd-warn-text">${esc(c)}</span>` : ''}</small></div>
          <span class="fkd-tag ${m.enabled ? '' : 'off'}">${m.enabled ? 'Ativo' : 'Inativo'}</span>
          ${isOwner ? `<div class="fkd-actions">
            ${btn(h, `data-md="toggle" data-mid="${esc(m.id)}"`, m.enabled ? 'Desligar' : 'Ligar', m.enabled ? 'fkd-btn' : 'fkd-btn primary')}
            <button type="button" class="fkd-sq sm" data-md="up" data-mid="${esc(m.id)}" aria-label="Subir prioridade"${i === 0 || st.ui.busy ? ' disabled' : ''}>${h.ICONS.prev}</button>
            <button type="button" class="fkd-sq sm" data-md="down" data-mid="${esc(m.id)}" aria-label="Descer prioridade"${i === mods.length - 1 || st.ui.busy ? ' disabled' : ''}>${h.ICONS.next}</button>
            ${btn(h, `data-md="remove" data-mid="${esc(m.id)}"`, conf === 'mod:' + m.id ? 'Confirmar remoção' : 'Remover', conf === 'mod:' + m.id ? 'fkd-btn warn' : 'fkd-btn quiet')}
          </div>` : ''}
        </li>`;
      }).join('')}</ul>`;
  }

  function wireMods(panel, h) {
    const { st } = h;
    const api = h.forkApi();
    if (!api) return;
    const run = fn => runOp(h, fn, { apply: res => { if (res && res.ok) h.setMods(res); }, errPrefix: '', tag: 'mods' });
    const id = st.game.id;
    panel.querySelectorAll('[data-md]').forEach(b => b.addEventListener('click', () => {
      if (st.ui.busy) return;
      const act = b.dataset.md;
      const mid = b.dataset.mid || '';
      if (act === 'add-zip' && api.modsAdd) run(() => api.modsAdd({ gameId: id, mode: 'archive' }));
      else if (act === 'add-dir' && api.modsAdd) run(() => api.modsAdd({ gameId: id, mode: 'folder' }));
      else if (act === 'pick-dir' && api.modsPickGameDir) run(() => api.modsPickGameDir(id));
      else if (act === 'toggle' && api.modsToggle) run(() => api.modsToggle({ gameId: id, modId: mid }));
      else if ((act === 'up' || act === 'down') && api.modsReorder) run(() => api.modsReorder({ gameId: id, modId: mid, direction: act }));
      else if (act === 'remove' && api.modsRemove) {
        if (st.ui.confirm !== 'mod:' + mid) { st.ui.confirm = 'mod:' + mid; st.ui.msg = 'Toque de novo para remover o mod (os arquivos do jogo voltam ao original).'; h.drawPanel(); return; }
        run(() => api.modsRemove({ gameId: id, modId: mid }));
      }
    }));
  }

  // ---------- Manual & encartes ----------

  function coverParts(h) {
    const a = h.st.game.art || {};
    return [['Capa', a.front || h.cover(h.st.game)], ['Contracapa', a.back], ['Lombada', a.spine], ['Mídia', a.disc]];
  }

  function manualSource(st) {
    const lib = manualLib();
    if (!lib || !lib.mergeManualSources) return null;
    const a = st.game.art || {};
    return lib.mergeManualSources(Array.isArray(a.manual) ? a.manual : [], st.manualRes && st.manualRes.custom);
  }

  function manualHtml(h) {
    const { st, esc } = h;
    const api = h.forkApi();
    const parts = coverParts(h);
    const encartes = `
      <section class="fkd-card" aria-label="Encartes">
        <header class="fkd-card-head"><h2>Encartes</h2>${btn(h, 'data-mn="cover"', 'Trocar capa')}</header>
        <div class="fkd-art-grid">${parts.map(([label, url], i) => `
          <button type="button" class="fkd-art ${url ? '' : 'miss'}" data-art="${i}"${url ? '' : ' disabled'} aria-label="${esc(label)}">
            <span class="fkd-art-box">${url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">` : '<span>Sem arte</span>'}</span>
            <b>${esc(label)}</b>
          </button>`).join('')}</div>
      </section>`;
    if (st.manualRes === null) return encartes + `<div class="fkd-card">${h.emptyHtml('manual', 'Procurando o manual', 'Lendo o manual deste jogo.')}</div>`;
    const src = manualSource(st);
    const imp = api && api.manualsImport ? `${btn(h, 'data-mn="import-pdf"', 'Importar PDF')}${btn(h, 'data-mn="import-folder"', 'Importar pasta de imagens')}` : '';
    if (!src) {
      return encartes + `<div class="fkd-card">${h.emptyHtml('manual', 'Sem manual', 'Importe o manual em PDF ou uma pasta com as páginas escaneadas.')}
        <div class="fkd-center-row">${imp}</div>${status(h)}</div>`;
    }
    const total = src.pageCount || (src.pages ? src.pages.length : 0) || (st.ui.pdfPages || 0);
    const prog = st.manualRes && st.manualRes.progress;
    const saved = prog && total ? Math.max(0, Math.min(total - 1, Number(prog.page) || 0)) : 0;
    const shown = src.kind === 'images' ? Math.min(total, st.ui.thumbs || THUMBS) : 0;
    const conf = st.ui.confirm || '';
    return encartes + `
      <section class="fkd-card fkd-man" aria-label="Manual">
        <div class="fkd-man-head">
          <div><h2>Manual</h2><p class="fkd-count-line">${esc([src.sourceLabel, total ? `${total} ${total === 1 ? 'página' : 'páginas'}` : '', saved > 0 ? `parou na pág. ${saved + 1}` : ''].filter(Boolean).join(' · '))}</p></div>
          <div class="fkd-actions">
            ${btn(h, `data-mn="read" data-page="${saved}"`, saved > 0 ? `Continuar na pág. ${saved + 1}` : 'Ler manual', 'fkd-btn primary')}
            ${imp}
            ${src.isCustom && api && api.manualsRemove ? btn(h, 'data-mn="remove"', conf === 'manual' ? 'Confirmar remoção' : 'Remover importado', conf === 'manual' ? 'fkd-btn warn' : 'fkd-btn quiet') : ''}
          </div>
        </div>
        ${status(h)}
        ${src.kind === 'images' ? `<div class="fkd-man-grid">${src.pages.slice(0, shown).map((u, i) => `
          <button type="button" class="fkd-man-page ${saved > 0 && i === saved ? 'cur' : ''}" data-mn="read" data-page="${i}" aria-label="Abrir página ${i + 1}">
            <img src="${esc(u)}" alt="" loading="lazy" decoding="async"><span>${i === 0 ? 'Capa' : `Pág. ${i + 1}`}</span>
          </button>`).join('')}</div>
          ${total > shown ? `<div class="fkd-more-row">${btn(h, 'data-mn="more"', `Mostrar mais páginas (${shown} de ${total})`)}</div>` : ''}`
        : `<p class="fkd-count-line">Manual em PDF: as páginas abrem no leitor.</p>`}
      </section>`;
  }

  // Leitor: a mesma camada de páginas das capturas. PDF desenhado página a página com o PDF.js do Console.
  async function openReader(h, startPage) {
    const { st, esc } = h;
    const src = manualSource(st);
    if (!src || st.ui.opening) return; // um leitor por vez, mesmo com o PDF.js ainda carregando
    st.ui.opening = true;
    try { await readerFor(h, st, src, startPage); } finally { st.ui.opening = false; }
  }

  async function readerFor(h, st, src, startPage) {
    const { esc } = h;
    const seq = st.seq;
    let total = src.kind === 'images' ? src.pages.length : src.pageCount;
    let pdf = null;
    if (src.kind === 'pdf') {
      try {
        pdf = st.ui.pdfDoc && st.ui.pdfUrl === src.pdfUrl ? st.ui.pdfDoc : await manualLib().openPdfDocument(src.pdfUrl);
      } catch (e) {
        console.warn('[fork:desktop-tabs] PDF:', e && e.message);
        if (h.live(seq)) { st.ui.msg = 'Não foi possível abrir o PDF: ' + ((e && e.message) || 'erro'); h.drawPanel(); }
        return;
      }
      if (!h.live(seq)) { if (pdf !== st.ui.pdfDoc) destroyPdf(pdf); return; }
      st.ui.pdfDoc = pdf; st.ui.pdfUrl = src.pdfUrl;
      total = pdf.numPages || total || 1;
      st.ui.pdfPages = total;
    }
    let saveTimer = 0;
    const gameId = st.game.id;
    const api = h.forkApi();
    const save = page => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        if (h.st && h.st.game.id === gameId && h.st.manualRes) h.st.manualRes = { ...h.st.manualRes, progress: { page, total } };
        if (api && api.manualsSetProgress) api.manualsSetProgress({ gameId, page, total }).catch(e => console.warn('[fork:desktop-tabs] progresso do manual:', e && e.message));
      }, 600);
    };
    let renderTask = null;
    let drawSeq = 0; // virar rápido: só a página pedida por último chega à tela
    h.openPager({
      count: total, start: startPage, ariaLabel: `Manual · ${st.game.title}`,
      render: async (stage, i) => {
        const label = `Página ${i + 1} de ${total}`;
        if (src.kind === 'images') { stage.innerHTML = `<img src="${esc(src.pages[i])}" alt="${esc(label)}">`; return label; }
        const my = ++drawSeq;
        if (renderTask) { try { renderTask.cancel(); } catch (e) { console.warn('[fork:desktop-tabs] cancelar página:', e && e.message); } renderTask = null; }
        const page = await pdf.getPage(i + 1);
        if (my !== drawSeq) return null;
        const box = stage.getBoundingClientRect();
        const base = page.getViewport({ scale: 1 });
        const scale = Math.max(0.5, Math.min((box.width || 1200) / base.width, (box.height || 800) / base.height)) * (root.devicePixelRatio || 1);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
        canvas.style.maxWidth = '100%'; canvas.style.maxHeight = '100%';
        const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
        renderTask = task;
        try { await task.promise; } catch (e) { if (e && e.name === 'RenderingCancelledException') return null; throw e; }
        if (renderTask === task) renderTask = null;
        if (my !== drawSeq) return null;
        stage.innerHTML = '';
        stage.appendChild(canvas);
        return label;
      },
      onChange: i => save(i),
      onClose: i => {
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
        if (h.st && h.st.game.id === gameId && h.st.manualRes) h.st.manualRes = { ...h.st.manualRes, progress: { page: i, total } };
        if (api && api.manualsSetProgress) api.manualsSetProgress({ gameId: gameId, page: i, total }).catch(e => console.warn('[fork:desktop-tabs] progresso do manual:', e && e.message));
        if (h.st && h.st.game.id === gameId && h.st.tab === 'manual') h.drawPanel(); // "Continuar na pág. N"
      }
    });
  }

  function destroyPdf(doc) {
    if (!doc) return;
    try { doc.destroy(); } catch (e) { console.warn('[fork:desktop-tabs] fechar PDF:', e && e.message); }
  }

  function openArt(h, idx) {
    const all = coverParts(h);
    const parts = all.filter(p => p[1]);
    const want = all[idx];
    const start = Math.max(0, parts.findIndex(p => p === want));
    h.openPager({
      count: parts.length, start, ariaLabel: 'Encartes',
      render: (stage, i) => { stage.innerHTML = `<img src="${h.esc(parts[i][1])}" alt="${h.esc(parts[i][0])}">`; return parts[i][0]; }
    });
  }

  async function changeCover(h) {
    const { st } = h;
    const app = root.boxshelf || {};
    const seq = st.seq;
    try {
      let front = '';
      if (st.game.kind === 'steam' && app.pcCoverOwn) { const r = await app.pcCoverOwn(st.game.id); front = r && r.front; }
      else if (app.chooseArt) { const r = await app.chooseArt(st.game.id); front = r && r.ok ? r.front : ''; }
      if (!front || !h.live(seq)) return;
      st.game.art = Object.assign({}, st.game.art, { front, madeFromIcon: false });
      st.ui.msg = 'Capa nova aplicada.';
      const bridge = root.BS_FORK_BRIDGE;
      if (bridge && bridge.rescanLibrary) bridge.rescanLibrary().catch(e => console.warn('[fork:desktop-tabs] reler biblioteca:', e && e.message));
      h.scheduleDraw();
    } catch (e) {
      console.warn('[fork:desktop-tabs] capa:', e && e.message);
      if (h.live(seq)) { st.ui.msg = 'Não foi possível trocar a capa.'; h.drawPanel(); }
    }
  }

  function wireManual(panel, h) {
    const { st } = h;
    const api = h.forkApi();
    panel.querySelectorAll('[data-art]').forEach(b => b.addEventListener('click', () => openArt(h, Number(b.dataset.art) || 0)));
    panel.querySelectorAll('[data-mn]').forEach(b => b.addEventListener('click', async () => {
      if (st.ui.busy) return;
      const act = b.dataset.mn;
      if (act === 'read') return openReader(h, Number(b.dataset.page) || 0);
      if (act === 'cover') return changeCover(h);
      if (act === 'more') { st.ui.thumbs = (st.ui.thumbs || THUMBS) + THUMBS; return h.drawPanel(); }
      if ((act === 'import-pdf' || act === 'import-folder') && api && api.manualsImport) {
        return runOp(h, () => api.manualsImport({ gameId: st.game.id, mode: act === 'import-folder' ? 'folder' : 'pdf' }), { apply: () => reloadManual(h), okMsg: 'Manual importado.', errPrefix: 'Não foi possível importar: ', tag: 'importar manual' });
      }
      if (act === 'remove' && api && api.manualsRemove) {
        if (st.ui.confirm !== 'manual') { st.ui.confirm = 'manual'; st.ui.msg = 'Toque de novo para remover o manual importado (o arquivo original fica onde está).'; return h.drawPanel(); }
        return runOp(h, () => api.manualsRemove(st.game.id), { apply: () => reloadManual(h), okMsg: 'Manual importado removido.', errPrefix: 'Não foi possível remover: ', tag: 'remover manual' });
      }
    }));
  }

  async function reloadManual(h) {
    const { st } = h;
    const api = h.forkApi();
    destroyPdf(st.ui.pdfDoc); st.ui.pdfDoc = null; st.ui.pdfUrl = ''; st.ui.pdfPages = 0; st.ui.thumbs = THUMBS;
    const res = api && api.manualsGet ? await api.manualsGet(st.game.id) : {};
    st.manualRes = res || {};
    st.manual = !!(res && res.custom);
  }

  // ---------- contrato com a página ----------

  function html(tab, h) {
    if (tab === 'saves') return savesHtml(h);
    if (tab === 'mods') return modsHtml(h);
    return manualHtml(h);
  }
  function wire(tab, panel, h) {
    if (tab === 'saves') wireSaves(panel, h);
    else if (tab === 'mods') wireMods(panel, h);
    else wireManual(panel, h);
  }
  // Ao entrar numa aba: limpa confirmação e aviso da aba anterior.
  function enter(tab, h) {
    h.st.ui.confirm = '';
    h.st.ui.msg = '';
  }
  // Quando a pessoa sai do jogo (não a cada remontagem: o leitor pode estar aberto por cima): solta o PDF.
  function disposeUi(ui) {
    if (!ui) return;
    destroyPdf(ui.pdfDoc);
    ui.pdfDoc = null; ui.pdfUrl = '';
  }

  root.FORK_DESKTOP_GAME_TABS = { handles: t => TABS.has(t), html, wire, enter, disposeUi, changeCover }; // changeCover: também no menu "…"
})(window);

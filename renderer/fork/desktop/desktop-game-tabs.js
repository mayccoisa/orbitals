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
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k;
  const fmtDateTime = ms => new Date(ms).toLocaleString(root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const rules = () => root.FORK_DESKTOP_GAME_RULES;
  const manualLib = () => root.FORK_CONSOLE_MANUAL;
  const modsLib = () => root.FORK_CONSOLE_MODS;

  const btn = (h, attrs, label, cls = 'fkd-btn') => `<button type="button" class="${cls}" ${attrs}${h.st.ui.busy ? ' disabled' : ''}>${h.esc(label)}</button>`;
  const status = h => (h.st.ui.msg ? `<p class="fkd-status" role="status">${h.esc(h.st.ui.msg)}</p>` : '');

  // ---------- Dados salvos ----------

  function savesHtml(h) {
    const { st, esc } = h;
    const e = st.vaultEntry;
    if (e === undefined) return `<div class="fkd-card">${h.emptyHtml('save', t('Consultando o Cofre'), t('Procurando os saves deste jogo.'))}</div>`;
    if (!e) {
      return `<div class="fkd-card">${h.emptyHtml('save', t('Save ainda não vinculado'), t('Escolha a pasta onde o jogo grava o save para o Orbitals guardar cópias dela.'))}
        <div class="fkd-center-row">${btn(h, 'data-sv="register"', t('Escolher pasta do save'), 'fkd-btn primary')}</div>${status(h)}</div>`;
    }
    const snaps = Array.isArray(e.snapshots) ? e.snapshots : [];
    const conf = st.ui.confirm || '';
    const ro = !!e.external; // cópias do RecompLauncher: só leitura, como no Console
    const live = rules().fmtBytes(e.liveBytes) || '';
    return `
      <section class="fkd-card fkd-sv-head" aria-label="${t('Pasta do save')}">
        <div class="fkd-sv-path"><span class="fkd-k">${t('Pasta do save')}${e.sharedEmulator && e.title ? ` · ${esc(e.title)}` : ''}</span><code>${esc(e.savePath || t('Detectada automaticamente'))}</code>${live ? `<small>${esc(t('{nome} agora', { nome: live }))}</small>` : ''}</div>
        <div class="fkd-actions">
          ${ro ? `<span class="fkd-tag off">${t('Somente leitura')}</span>` : btn(h, 'data-sv="backup"', t('Fazer cópia agora'), 'fkd-btn primary')}
          ${e.savePath ? btn(h, 'data-sv="open"', t('Abrir pasta')) : ''}
          ${ro ? '' : `<button type="button" class="fkd-chip ${e.autoBackup ? 'active' : ''}" data-sv="auto" aria-pressed="${!!e.autoBackup}"${st.ui.busy ? ' disabled' : ''}>${e.autoBackup ? t('Cópia automática ligada') : t('Cópia automática desligada')}</button>`}
        </div>
      </section>
      ${status(h)}
      <p class="fkd-count-line">${snaps.length ? t({ one: '1 cópia no Cofre. Antes de restaurar, o Orbitals guarda uma cópia do save atual.', other: '{n} cópias no Cofre. Antes de restaurar, o Orbitals guarda uma cópia do save atual.' }, { n: snaps.length }) : t('Nenhuma cópia no Cofre ainda.')}</p>
      ${snaps.length ? `<ul class="fkd-rows">${snaps.map((sn, i) => `
        <li class="fkd-row">
          <div class="fkd-row-main"><b>${esc(sn.createdAt ? fmtDateTime(sn.createdAt) : sn.file || t('Cópia'))}</b><small>${esc([rules().fmtBytes(sn.sizeBytes), sn.note].filter(Boolean).join(' · '))}</small></div>
          ${ro ? '' : `<div class="fkd-actions">
            ${btn(h, `data-sv="restore" data-i="${i}"`, conf === 'restore:' + sn.path ? t('Confirmar restauração') : t('Restaurar'), conf === 'restore:' + sn.path ? 'fkd-btn warn' : 'fkd-btn')}
            ${sn.readonlySlot ? '' : btn(h, `data-sv="delete" data-i="${i}"`, conf === 'delete:' + sn.path ? t('Confirmar exclusão') : t('Excluir'), conf === 'delete:' + sn.path ? 'fkd-btn warn' : 'fkd-btn quiet')}
          </div>`}
        </li>`).join('')}</ul>` : ''}`;
  }

  // Uma operação por vez nas três abas. O token é da operação, não da montagem: se o menu lateral remontar a página no
  // meio (notícias, biblioteca relida), o st.ui é o mesmo objeto e a resposta ainda libera os botões e dá o aviso.
  let opCounter = 0;
  async function runOp(h, fn, { apply, okMsg = '', err = m => t('Não deu certo: {erro}', { erro: m }), tag = 'operação' } = {}) {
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
      if (res && res.ok === false) { ui.msg = err(res.error || res.message || t('a operação foi recusada.')); return; }
      if (apply && mine()) await apply(res);
      ui.msg = okMsg;
    } catch (e) {
      console.warn(`[fork:desktop-tabs] ${tag}:`, e && e.message);
      if (ui.op === token) ui.msg = err((e && e.message) || t('erro desconhecido'));
    } finally {
      if (ui.op === token) { ui.busy = false; ui.confirm = ''; }
      if (mine()) h.scheduleDraw(); // etiquetas e checks do topo também mudam
    }
  }

  const applyVault = h => res => { if (res && res.list) h.setVaultEntry(rules().findVaultEntry(res.list, h.st.game, h.st.shelf)); };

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
        runOp(h, () => api.saveVaultPickAndRegister({ id: st.game.id, systemId: (st.shelf && st.shelf.id) || 'pc', title: st.game.title, autoBackup: false }), { ...vault, okMsg: t('Pasta vinculada. Agora faça a primeira cópia.') });
      } else if (act === 'backup' && e && !e.external && api.saveVaultBackup) {
        runOp(h, () => api.saveVaultBackup({ id: e.id, systemId: e.systemId, title: e.title, savePath: e.savePath, note: 'Gravação manual' }), { ...vault, okMsg: t('Cópia guardada no Cofre.') });
      } else if (act === 'auto' && e && !e.external && api.saveVaultToggleAuto) {
        runOp(h, () => api.saveVaultToggleAuto(e.id, !e.autoBackup), { ...vault, okMsg: e.autoBackup ? t('Cópia automática desligada.') : t('Cópia automática ligada: o Orbitals guarda uma cópia ao fechar o jogo.') });
      } else if (act === 'open' && e && api.saveVaultOpenPath) {
        api.saveVaultOpenPath(e.savePath).catch(err => { console.warn('[fork:desktop-tabs] abrir pasta:', err && err.message); st.ui.msg = 'Não foi possível abrir a pasta.'; h.drawPanel(); });
      } else if ((act === 'restore' || act === 'delete') && sn && !e.external && !(act === 'delete' && sn.readonlySlot)) {
        const key = act + ':' + sn.path;
        if (st.ui.confirm !== key) { st.ui.confirm = key; st.ui.msg = act === 'restore' ? t('Toque de novo para restaurar esta cópia por cima do save atual.') : t('Toque de novo para mandar esta cópia para a Lixeira.'); h.drawPanel(); return; }
        if (act === 'restore' && api.saveVaultRestore) runOp(h, () => api.saveVaultRestore({ id: e.id, zipPath: sn.path }), { ...vault, okMsg: t('Save restaurado. O save anterior ficou guardado no Cofre.') });
        if (act === 'delete' && api.saveVaultDelete) runOp(h, () => api.saveVaultDelete({ zipPath: sn.path }), { ...vault, okMsg: t('Cópia enviada para a Lixeira.') });
      }
    }));
  }

  // ---------- Mods ----------

  function modsHtml(h) {
    const { st, esc } = h;
    const ms = st.mods;
    if (!ms) return `<div class="fkd-card">${h.emptyHtml('mods', t('Carregando mods'), t('Lendo os mods deste jogo.'))}</div>`;
    const isOwner = ms.isOwner !== false;
    const mods = Array.isArray(ms.mods) ? ms.mods : [];
    const conf = st.ui.confirm || '';
    const summary = m => (modsLib() && modsLib().conflictSummary ? modsLib().conflictSummary(m) : '');
    const head = `${isOwner && root.FORK_MODS_CLOUD ? `<section class="fkmc${mods.length ? '' : ' is-vazia'}" data-mc-slot aria-label="${t('Mods na nuvem')}"></section>` : ''}
      <section class="fkd-card fkd-sv-head" aria-label="${t('Pasta do jogo')}">
        <div class="fkd-sv-path"><span class="fkd-k">${t('Pasta do jogo')}</span><code>${esc(ms.gameDir || t('Não detectada automaticamente'))}</code></div>
        ${isOwner ? `<div class="fkd-actions">
          ${btn(h, 'data-md="add-zip"', t('Adicionar arquivo'), 'fkd-btn primary')}
          ${btn(h, 'data-md="add-dir"', t('Adicionar pasta'))}
          ${btn(h, 'data-md="pick-dir"', ms.gameDir ? t('Trocar pasta do jogo') : t('Escolher pasta do jogo'))}
          ${btn(h, 'data-md="import"', t('Importar mods instalados'))}
        </div>` : `<p class="fkd-count-line">${t('Mods só podem ser mudados na conta principal.')}</p>`}
      </section>
      ${ms.error ? `<p class="fkd-status" role="status">${esc(ms.error)}</p>` : status(h)}`;
    if (!mods.length) {
      return head + `<div class="fkd-card fkmc-vazio">${h.emptyHtml('mods', t('Nenhum mod'), isOwner ? t('Adicione um pacote (.zip, .7z, .rar) ou uma pasta de mod para ligar e desligar quando quiser.') : t('Nenhum mod configurado para este jogo.'))}</div>`;
    }
    return head + `
      <p class="fkd-count-line">${t({ one: '1 mod. O de baixo vence quando dois mexem no mesmo arquivo.', other: '{n} mods. O de baixo vence quando dois mexem no mesmo arquivo.' }, { n: mods.length })}</p>
      <ul class="fkd-rows">${mods.map((m, i) => {
        const c = summary(m);
        return `<li class="fkd-row ${m.enabled ? 'on' : ''}">
          <div class="fkd-row-main"><b><span class="fkd-order">#${i + 1}</span>${esc(m.name)}</b>
            <small>${esc(t({ one: '1 arquivo', other: '{n} arquivos' }, { n: m.fileCount || 0 }))}${c ? ` · <span class="fkd-warn-text">${esc(c)}</span>` : ''}</small></div>
          <span class="fkd-tag ${m.enabled ? '' : 'off'}">${m.enabled ? t('Ativo') : t('Inativo')}</span>
          ${isOwner ? `<div class="fkd-actions">
            ${btn(h, `data-md="toggle" data-mid="${esc(m.id)}"`, m.enabled ? t('Desligar') : t('Ligar'), m.enabled ? 'fkd-btn' : 'fkd-btn primary')}
            <button type="button" class="fkd-sq sm" data-md="up" data-mid="${esc(m.id)}" aria-label="${t('Mover para cima')}"${i === 0 || st.ui.busy ? ' disabled' : ''}>${h.ICONS.prev}</button>
            <button type="button" class="fkd-sq sm" data-md="down" data-mid="${esc(m.id)}" aria-label="${t('Mover para baixo')}"${i === mods.length - 1 || st.ui.busy ? ' disabled' : ''}>${h.ICONS.next}</button>
            ${btn(h, `data-md="remove" data-mid="${esc(m.id)}"`, conf === 'mod:' + m.id ? t('Confirmar remoção') : t('Remover'), conf === 'mod:' + m.id ? 'fkd-btn warn' : 'fkd-btn quiet')}
          </div>` : ''}
        </li>`;
      }).join('')}</ul>`;
  }

  function wireMods(panel, h) {
    const { st } = h;
    const api = h.forkApi();
    if (!api) return;
    if (root.FORK_MODS_CLOUD) root.FORK_MODS_CLOUD.mountDesktop(panel, h);
    const run = fn => runOp(h, fn, { apply: res => { if (res && res.ok) h.setMods(res); }, err: m => m, tag: 'mods' });
    const id = st.game.id;
    panel.querySelectorAll('[data-md]').forEach(b => b.addEventListener('click', () => {
      if (st.ui.busy) return;
      const act = b.dataset.md;
      const mid = b.dataset.mid || '';
      if (act === 'add-zip' && api.modsAdd) run(() => api.modsAdd({ gameId: id, mode: 'archive' }));
      else if (act === 'add-dir' && api.modsAdd) run(() => api.modsAdd({ gameId: id, mode: 'folder' }));
      else if (act === 'import') { if (root.FORK_MODS_CLOUD) root.FORK_MODS_CLOUD.openImport(id); }
      else if (act === 'pick-dir' && api.modsPickGameDir) run(() => api.modsPickGameDir(id));
      else if (act === 'toggle' && api.modsToggle) run(() => api.modsToggle({ gameId: id, modId: mid }));
      else if ((act === 'up' || act === 'down') && api.modsReorder) run(() => api.modsReorder({ gameId: id, modId: mid, direction: act }));
      else if (act === 'remove' && api.modsRemove) {
        if (st.ui.confirm !== 'mod:' + mid) { st.ui.confirm = 'mod:' + mid; st.ui.msg = ((st.mods && st.mods.mods) || []).some(m => m.id === mid && m.adotado) ? t('Toque de novo para remover: o mod sai do jogo e a cópia dele vai para a Lixeira.') : t('Toque de novo para remover o mod (os arquivos do jogo voltam ao original).'); h.drawPanel(); return; }
        run(() => api.modsRemove({ gameId: id, modId: mid }));
      }
    }));
  }

  // ---------- Manual & encartes ----------

  function coverParts(h) {
    const a = h.st.game.art || {};
    return [[t('Capa'), a.front || h.cover(h.st.game)], [t('Contracapa'), a.back], [t('Lombada'), a.spine], [t('Mídia'), a.disc]];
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
      <section class="fkd-card" aria-label="${t('Encartes')}">
        <header class="fkd-card-head"><h2>${t('Encartes')}</h2>${btn(h, 'data-mn="cover"', t('Trocar capa'))}</header>
        <div class="fkd-art-grid">${parts.map(([label, url], i) => `
          <button type="button" class="fkd-art ${url ? '' : 'miss'}" data-art="${i}"${url ? '' : ' disabled'} aria-label="${esc(label)}">
            <span class="fkd-art-box">${url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">` : `<span>${t('Sem arte')}</span>`}</span>
            <b>${esc(label)}</b>
          </button>`).join('')}</div>
      </section>`;
    if (st.manualRes === null) return encartes + `<div class="fkd-card">${h.emptyHtml('manual', t('Procurando o manual'), t('Lendo o manual deste jogo.'))}</div>`;
    const src = manualSource(st);
    const imp = api && api.manualsImport ? `${btn(h, 'data-mn="import-pdf"', t('Importar PDF'))}${btn(h, 'data-mn="import-folder"', t('Importar pasta de imagens'))}` : '';
    if (!src) {
      return encartes + `<div class="fkd-card">${h.emptyHtml('manual', t('Sem manual'), t('Importe o manual em PDF ou uma pasta com as páginas escaneadas.'))}
        <div class="fkd-center-row">${imp}</div>${status(h)}</div>`;
    }
    const total = src.pageCount || (src.pages ? src.pages.length : 0) || (st.ui.pdfPages || 0);
    const prog = st.manualRes && st.manualRes.progress;
    const saved = prog && total ? Math.max(0, Math.min(total - 1, Number(prog.page) || 0)) : 0;
    const shown = src.kind === 'images' ? Math.min(total, st.ui.thumbs || THUMBS) : 0;
    const conf = st.ui.confirm || '';
    return encartes + `
      <section class="fkd-card fkd-man" aria-label="${t('Manual')}">
        <div class="fkd-man-head">
          <div><h2>${t('Manual')}</h2><p class="fkd-count-line">${esc([src.sourceLabel, total ? t({ one: '1 página', other: '{n} páginas' }, { n: total }) : '', saved > 0 ? t('parou na pág. {n}', { n: saved + 1 }) : ''].filter(Boolean).join(' · '))}</p></div>
          <div class="fkd-actions">
            ${btn(h, `data-mn="read" data-page="${saved}"`, saved > 0 ? t('Continuar na pág. {n}', { n: saved + 1 }) : t('Ler manual'), 'fkd-btn primary')}
            ${imp}
            ${src.isCustom && api && api.manualsRemove ? btn(h, 'data-mn="remove"', conf === 'manual' ? t('Confirmar remoção') : t('Remover importado'), conf === 'manual' ? 'fkd-btn warn' : 'fkd-btn quiet') : ''}
          </div>
        </div>
        ${status(h)}
        ${src.kind === 'images' ? `<div class="fkd-man-grid">${src.pages.slice(0, shown).map((u, i) => `
          <button type="button" class="fkd-man-page ${saved > 0 && i === saved ? 'cur' : ''}" data-mn="read" data-page="${i}" aria-label="${t('Abrir página {n}', { n: i + 1 })}">
            <img src="${esc(u)}" alt="" loading="lazy" decoding="async"><span>${i === 0 ? t('Capa') : t('Pág. {n}', { n: i + 1 })}</span>
          </button>`).join('')}</div>
          ${total > shown ? `<div class="fkd-more-row">${btn(h, 'data-mn="more"', t('Mostrar mais páginas ({n} de {total})', { n: shown, total }))}</div>` : ''}`
        : `<p class="fkd-count-line">${t('Manual em PDF: as páginas abrem no leitor.')}</p>`}
      </section>`;
  }

  // Leitor: a mesma camada de páginas das capturas. PDF desenhado página a página com o PDF.js do Console.
  async function openReader(h, startPage) {
    const { st } = h;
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
        if (h.live(seq)) { st.ui.msg = t('Não foi possível abrir o PDF: {erro}', { erro: (e && e.message) || t('erro') }); h.drawPanel(); }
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
        const label = t('Página {n} de {total}', { n: i + 1, total });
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
      count: parts.length, start, ariaLabel: t('Encartes'),
      render: (stage, i) => { stage.innerHTML = `<img src="${h.esc(parts[i][1])}" alt="${h.esc(parts[i][0])}">`; return parts[i][0]; }
    });
  }

  // Trocar capa (botão da aba Manual e menu "…"): abre a busca na web; o arquivo do PC é a ação secundária de lá.
  function changeCover(h) {
    const menu = root.FORK_DESKTOP_GAME_MENU;
    if (menu && menu.openCoverSearch) return menu.openCoverSearch(h);
    return chooseCoverFile(h);
  }

  async function chooseCoverFile(h) {
    const { st } = h;
    const app = root.boxshelf || {};
    const seq = st.seq;
    try {
      let front = '';
      if (st.game.kind === 'steam' && app.pcCoverOwn) { const r = await app.pcCoverOwn(st.game.id); front = r && r.front; }
      else if (app.chooseArt) { const r = await app.chooseArt(st.game.id); front = r && r.ok ? r.front : ''; }
      if (!front || !h.live(seq)) return;
      st.game.art = Object.assign({}, st.game.art, { front, madeFromIcon: false });
      st.ui.msg = t('Capa nova aplicada.');
      const bridge = root.BS_FORK_BRIDGE;
      if (bridge && bridge.rescanLibrary) bridge.rescanLibrary().catch(e => console.warn('[fork:desktop-tabs] reler biblioteca:', e && e.message));
      h.scheduleDraw();
    } catch (e) {
      console.warn('[fork:desktop-tabs] capa:', e && e.message);
      if (h.live(seq)) { st.ui.msg = t('Não foi possível trocar a capa.'); h.drawPanel(); }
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
        return runOp(h, () => api.manualsImport({ gameId: st.game.id, mode: act === 'import-folder' ? 'folder' : 'pdf' }), { apply: () => reloadManual(h), okMsg: t('Manual importado.'), err: m => t('Não foi possível importar: {erro}', { erro: m }), tag: 'importar manual' });
      }
      if (act === 'remove' && api && api.manualsRemove) {
        if (st.ui.confirm !== 'manual') { st.ui.confirm = 'manual'; st.ui.msg = t('Toque de novo para remover o manual importado (o arquivo original fica onde está).'); return h.drawPanel(); }
        return runOp(h, () => api.manualsRemove(st.game.id), { apply: () => reloadManual(h), okMsg: t('Manual importado removido.'), err: m => t('Não foi possível remover: {erro}', { erro: m }), tag: 'remover manual' });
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

  root.FORK_DESKTOP_GAME_TABS = { handles: id => TABS.has(id), html, wire, enter, disposeUi, changeCover, chooseCoverFile }; // changeCover: também no menu "…"
})(window);

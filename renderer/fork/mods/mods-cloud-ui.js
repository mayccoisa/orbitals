'use strict';
// [FORK] Mods na nuvem: a área "Na nuvem" e as janelas de conflito e de importar, nos dois modos (MODS-NUVEM-PLAN, fatia 4).
// Um controlador só: a operação pertence ao jogo, não à tela, então sair da aba e voltar retoma o progresso. Cada modo passa
// a sua pele (classes e atributos) e como focar. Não registra teclado nem lê o controle: as janelas são do FORK_MODAL.
(function (root) {
  const t = (k, p) => { if (root.FORK_I18N) return root.FORK_I18N.t(k, p); if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other; return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k; }; // [FORK] idioma: util/i18n.js
  const V = root.FORK_MODS_CLOUD_VIEW;
  const esc = s => root.FORK_ESC(s);
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const FRESH_MS = 20000;
  const MAX_NAMES = 8;

  const sessions = new Map(); // gameId -> o que se sabe da nuvem e a operação em curso
  let view = null;            // a aba montada agora
  let listening = false;

  function session(gameId) {
    const id = String(gameId);
    if (!sessions.has(id)) sessions.set(id, { id, cloud: null, at: 0, sig: '', token: 0, checking: false, kind: '', own: false, ev: null, canceling: false, confirm: false, notice: '', bad: false, notes: [], conflict: null });
    return sessions.get(id);
  }
  const shown = s => !!(view && view.gameId === s.id && view.slot.isConnected && view.live());
  const signature = mods => mods.map(m => `${m.id}:${m.enabled ? 1 : 0}`).join('|');

  // ---------- desenho ----------

  function noticeHtml(s) {
    if (!s.notice) return '';
    const notes = s.notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('');
    const more = s.notes.length > 6 ? `<li>${esc(t('E mais {n}.', { n: s.notes.length - 6 }))}</li>` : '';
    return `<div class="fkmc-aviso${s.bad ? ' is-bad' : ''}" role="status"><p>${esc(s.notice)}</p>${notes ? `<ul>${notes}${more}</ul>` : ''}</div>`;
  }

  function slotHtml(s) {
    const { btn } = view.skin;
    if (s.kind) {
      const p = V.progressView(s.kind, s.ev);
      return `<div class="fkmc-main"><div class="fkmc-txt"><b class="fkmc-t" data-mc-fase>${esc(p.texto)}</b><span class="fkmc-s" data-mc-num></span></div>
        <div class="fkmc-acts">${btn('cancelar', s.canceling ? t('Cancelando') : t('Cancelar'))}</div></div>
        <div class="fkmc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(t('Progresso dos mods'))}"><span data-mc-bar></span></div>${noticeHtml(s)}`;
    }
    const v = V.cloudView(s.cloud, { localCount: view.mods.length, conferindo: s.checking, conflito: s.conflict });
    const names = v.nomes.slice(0, MAX_NAMES).concat(v.nomes.length > MAX_NAMES ? [t('e mais {n}', { n: v.nomes.length - MAX_NAMES })] : []);
    const acts = v.acoes.map(a => btn(a.id, a.label, a.primary ? 'primary' : '', v.estado === 'so-nuvem'))
      .concat(v.tirar ? [btn('tirar', t('Tirar da nuvem'), 'quiet')] : []);
    return `<div class="fkmc-main"><div class="fkmc-txt"><b class="fkmc-t">${esc(v.titulo)}</b><span class="fkmc-s">${esc(v.texto)}</span>${names.length ? `<span class="fkmc-nomes">${names.map(esc).join(' · ')}</span>` : ''}</div>
      <div class="fkmc-acts">${acts.join('')}</div></div>${noticeHtml(s)}`;
  }

  function patchProgress(s) {
    const p = V.progressView(s.kind, s.ev);
    const q = sel => view.slot.querySelector(sel);
    const bar = q('.fkmc-bar');
    if (!bar) return;
    const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
    set(q('[data-mc-fase]'), p.texto);
    set(q('[data-mc-num]'), [p.pct == null ? '' : `${p.pct}%`, p.medida].filter(Boolean).join(' · '));
    q('[data-mc-bar]').style.width = `${p.pct == null ? 0 : p.pct}%`;
    if (p.pct == null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', String(p.pct));
    // aria-disabled em vez de disabled: o foco do controle continua no botão até a operação acabar
    q('[data-mc="cancelar"]').setAttribute('aria-disabled', String(!p.podeCancelar || s.canceling));
  }

  // os botões da lista que mexem nos mesmos mods param enquanto a operação roda, sem repintar a lista
  function lockList(on) {
    view.panel.querySelectorAll(on ? '[data-md]:not(:disabled)' : '[data-mc-off]').forEach(b => {
      b.disabled = on;
      if (on) b.setAttribute('data-mc-off', ''); else b.removeAttribute('data-mc-off');
    });
  }

  function paint(s) {
    if (!shown(s)) return;
    const { slot } = view;
    const had = view.focused(slot);
    const v = s.kind ? null : V.cloudView(s.cloud, { localCount: view.mods.length, conferindo: s.checking, conflito: s.conflict });
    slot.dataset.estado = s.kind ? (view.mods.length ? 'operacao' : 'so-nuvem') : v.estado;
    slot.dataset.tom = v ? v.tom : '';
    slot.toggleAttribute('data-principal', !!s.kind || v.acoes.some(a => a.primary));
    slot.innerHTML = slotHtml(s);
    slot.querySelectorAll('[data-mc]').forEach(b => b.addEventListener('click', () => onAct(s, b.dataset.mc)));
    lockList(!!s.kind);
    if (s.kind) patchProgress(s);
    if (!had && !(view.idle && s.cloud && view.idle())) return;
    const next = (had && slot.querySelector(`[data-mc="${had}"]`)) || slot.querySelector('[data-mc]:not([data-mc="tirar"])') // nunca cai sozinho em Tirar da nuvem
      || view.panel.querySelector('[data-md][data-fx-default]:not(:disabled)') || view.panel.querySelector('[data-md]:not(:disabled)');
    if (next) view.focus(next);
  }

  // ---------- estado da nuvem ----------

  async function refresh(s) {
    const a = api();
    if (!a || !a.modsCloudState || s.own) return;
    const token = ++s.token;
    s.at = Date.now();
    let res;
    try { res = await a.modsCloudState(s.id); } catch (e) { res = { nuvem: null, erro: { codigo: 'ERRO', mensagem: (e && e.message) || t('Não foi possível consultar a nuvem.') } }; }
    if (token !== s.token || s.own) return;
    s.cloud = res;
    s.checking = false;
    s.kind = res.operacao || '';
    if (!s.kind) { s.ev = null; s.canceling = false; }
    paint(s);
  }

  function onProgress(ev) {
    if (!ev || !ev.gameId) return;
    const s = session(ev.gameId);
    if (ev.fase === 'fim') {
      if (!s.own) setTimeout(() => finishOrphan(s), 250); // quem começou foi uma tela que já não existe
      return;
    }
    const drawn = !!s.kind;
    s.ev = ev;
    if (!s.kind) s.kind = 'operacao';
    if (!shown(s)) return;
    if (drawn && view.slot.querySelector('.fkmc-bar')) patchProgress(s); else paint(s);
  }

  async function finishOrphan(s) {
    if (s.own) return;
    await refresh(s);
    if (s.kind || !shown(s)) return;
    try { const mods = await api().modsState(s.id); if (mods && shown(s)) view.onMods(mods); } catch (e) { console.warn('[fork:mods-cloud] lista:', e && e.message); }
  }

  // ---------- operações ----------

  const say = (s, text, bad = false, notes = []) => { s.notice = text; s.bad = bad; s.notes = notes; };

  async function run(s, kind, fn) {
    if (s.kind) return;
    Object.assign(s, { kind, own: true, ev: null, canceling: false, confirm: false, conflict: null });
    s.token += 1; // resposta antiga da nuvem não vale mais
    say(s, '');
    paint(s);
    let res = null;
    let error = '';
    try { res = await fn(); } catch (e) { error = (e && e.message) || t('Operação falhou.'); }
    Object.assign(s, { kind: '', own: false, ev: null, canceling: false });
    if (!error && res && res.ok === false && !res.canceled && !res.conflict && !res.needsGameDir) error = res.error || res.message || t('Operação falhou.');
    if (error) say(s, error, true);
    else if (res && res.conflict) s.conflict = res.conflict;
    else if (kind === 'baixar' && res && res.needsGameDir) { paint(s); return pickDirAndDownload(s); }
    else say(s, V.resultText(kind, res), !!(res && res.erroAtivacao), V.resultNotes(res));
    const here = shown(s);
    if (res && res.state) { s.sig = signature(res.state.mods || []); s.checking = !!s.cloud; } // a mudança é desta operação: o aviso dela fica
    if (here && res && res.state) view.onMods(res.state); // redesenha a lista e remonta esta área
    paint(s);
    if (!here && root.FORK_BG_ACTIVITY) root.FORK_BG_ACTIVITY.toast(t('Mods na nuvem'), s.conflict ? t('A nuvem mudou em outro aparelho') : s.notice, { kind: error || s.conflict ? 'err' : 'ok', dedupeKey: `mods-nuvem:${s.id}` });
    if (s.conflict && here && !(root.FORK_MODAL && root.FORK_MODAL.top())) openConflict(s);
    return refresh(s);
  }

  async function pickDirAndDownload(s) {
    let r = null;
    let error = '';
    try { r = await api().modsPickGameDir(s.id); } catch (e) { error = (e && e.message) || t('Operação falhou.'); }
    if (r && r.ok) {
      if (shown(s)) view.onMods(r);
      return run(s, 'baixar', () => api().modsCloudDownload(s.id));
    }
    say(s, error || t('Escolha a pasta do jogo para baixar os mods.'), true);
    paint(s);
    return refresh(s);
  }

  const upload = (s, extra = {}) => run(s, 'enviar', () => api().modsCloudUpload({ gameId: s.id, ...extra }));

  function onAct(s, act) {
    const a = api();
    if (act === 'cancelar') {
      if (s.canceling || !V.progressView(s.kind, s.ev).podeCancelar) return;
      s.canceling = true;
      paint(s);
      Promise.resolve(a.modsCloudCancel(s.id)).catch(e => ({ ok: false, error: e && e.message })).then(r => { if (!r || !r.ok) { s.canceling = false; paint(s); } });
      return;
    }
    if (s.kind) return;
    if (act === 'tirar') {
      root.FORK_CONFIRM.ask({ title: t('Tirar os mods da nuvem?'), action: t('Tirar da nuvem'), text: t('Os mods saem da nuvem e continuam neste aparelho.'), note: t('Seus outros aparelhos não vão mais poder baixá-los, até você enviar de novo.') })
        .then(yes => { if (yes && !s.kind) run(s, 'remover', () => a.modsCloudRemove(s.id)); });
      return;
    }
    if (act === 'enviar') upload(s);
    else if (act === 'baixar') run(s, 'baixar', () => a.modsCloudDownload(s.id));
    else if (act === 'resolver') openConflict(s);
    else if (act === 'entrar') openLogin(() => refresh(s));
    else if (act === 'atualizar') { s.cloud = null; paint(s); refresh(s); }
  }

  function openLogin(onLinked) {
    const go = () => root.FORK_HUB_LOGIN && root.FORK_HUB_LOGIN.open({ onLinked });
    if (root.FORK_HUB_LOGIN) { go(); return; }
    const el = document.createElement('script');
    el.src = 'fork/cloud/cloud-login.js';
    el.onload = go;
    el.onerror = () => console.warn('[fork:mods-cloud] a janela de entrada não carregou');
    document.head.appendChild(el);
  }

  // ---------- janelas ----------

  const CONSOLE_SKIN = { backClass: '', dialogClass: 'is-console', dialogBtn: k => `fk-btn ${k}` };
  const DESKTOP_SKIN = { backClass: 'fkd-dialog-back', dialogClass: 'fkd-dialog', dialogBtn: k => `fkd-btn ${k === 'danger' ? 'warn' : k}` };

  function dialog(title, body, acts, onClose, k = view.skin) {
    return root.FORK_MODAL.open({
      className: `fkmc-back ${k.backClass}`, ariaLabel: title, onClose,
      html: `<div class="fk-modal ${k.dialogClass} fkmc-dialog"><h2>${esc(title)}</h2><div class="fk-modal-body fkmc-body">${body}</div><div class="fkmc-dialog-acts">${acts}</div></div>`
    });
  }
  const dbtn = (act, label, kind = '', extra = '', k = view.skin) => `<button type="button" class="${k.dialogBtn(kind)}" data-mcd="${act}"${extra}>${esc(label)}</button>`;

  function openConflict(s) {
    const c = s.conflict;
    if (!c || !root.FORK_MODAL) return;
    const back = dialog(t('A nuvem mudou em outro aparelho'), `<p>${esc(V.conflictText(c))}</p>`,
      dbtn('nao', t('Cancelar')).replace('class="', 'class="fk-pad-focus ') + dbtn('sim', c.removidoDaNuvem ? t('Enviar mesmo assim') : t('Substituir na nuvem'), 'danger'),
      () => { if (s.conflict === c) { s.conflict = null; say(s, t('Envio cancelado. A nuvem não mudou.')); paint(s); } });
    back.querySelector('[data-mcd="nao"]').addEventListener('click', () => back._fkClose());
    back.querySelector('[data-mcd="sim"]').addEventListener('click', () => {
      s.conflict = null;
      back._fkClose();
      upload(s, { force: true, revisao: c.revisao || '' });
    });
  }

  // ---------- pergunta ao abrir a página do jogo ----------

  const OFFER_KEY = 'fork.mods.ofertaDispensada'; // { gameId: revisão da nuvem que a pessoa deixou para depois }
  function dismissed() {
    try { return JSON.parse(root.localStorage.getItem(OFFER_KEY)) || {}; } catch (e) { console.warn('[fork:mods-cloud] oferta:', e.message); return {}; }
  }
  function dismiss(id, revisao) {
    try { root.localStorage.setItem(OFFER_KEY, JSON.stringify(Object.fromEntries([...Object.entries(dismissed()).filter(([k]) => k !== id), [id, revisao]].slice(-200)))); } catch (e) { console.warn('[fork:mods-cloud] oferta:', e.message); }
  }

  /** Outro aparelho enviou mods deste jogo e aqui ainda não estão: pergunta. Nada baixa sozinho. `goToMods` mostra a aba com o progresso. */
  async function offer({ game, isConsole, live, goToMods }) {
    const a = api();
    if (!a || !a.modsCloudState || !a.modsState || !V || !root.FORK_MODAL || !game || game.installed === false || game.uninstalled) return;
    const s = session(game.id);
    if (s.kind) return;
    try {
      const mods = await a.modsState(s.id);
      if (!mods || mods.isOwner === false || !live()) return;
      await refresh(s);
    } catch (e) { console.warn('[fork:mods-cloud] oferta:', e && e.message); return; }
    const o = V.offerView(s.cloud, dismissed()[s.id]);
    // com outra janela aberta, ou já na aba Mods (que mostra o mesmo), não interrompe
    if (!o || s.kind || !live() || root.FORK_MODAL.top() || shown(s) || (root.document.getElementById('app') || root.document.body).classList.contains('launching')) return;
    const k = isConsole ? CONSOLE_SKIN : DESKTOP_SKIN;
    const names = o.nomes.slice(0, MAX_NAMES).concat(o.nomes.length > MAX_NAMES ? [t('e mais {n}', { n: o.nomes.length - MAX_NAMES })] : []);
    let yes = false;
    const back = dialog(o.titulo, `<p>${esc(o.texto)}</p><p class="fkmc-nomes">${names.map(esc).join(' · ')}</p><p>${esc(o.detalhe)}</p>`,
      dbtn('depois', t('Agora não'), '', '', k) + dbtn('baixar', t('Baixar e ativar'), 'primary', '', k).replace('class="', 'class="fk-pad-focus '),
      () => { if (!yes) dismiss(s.id, o.revisao); }, k);
    back.dataset.mcOferta = s.id;
    const shownAt = Date.now(); // a janela chega sozinha: um A que era para Jogar não pode aceitar o download
    back.querySelector('[data-mcd="depois"]').addEventListener('click', () => back._fkClose());
    back.querySelector('[data-mcd="baixar"]').addEventListener('click', () => {
      if (Date.now() - shownAt < 700) return;
      yes = true;
      back._fkClose();
      if (live()) goToMods();
      run(s, 'baixar', () => a.modsCloudDownload(s.id));
    });
  }

  function openImport(gameId) {
    const a = api();
    const s = session(gameId);
    if (s.kind || !root.FORK_MODAL || !a || !a.modsImportScan) return;
    let scan = null;
    let error = '';
    let busy = true;
    const picked = new Set();
    const back = dialog(t('Importar mods instalados'), '', dbtn('nao', t('Cancelar')) + dbtn('pasta', t('Escolher pasta')) + dbtn('ok', t('Importar'), 'primary'));
    const q = sel => back.querySelector(sel);

    const rows = () => scan.perfis.map(raw => {
      const p = V.profileView(raw);
      const on = picked.has(p.id);
      const text = `<b>${esc(p.nome)}</b><small>${esc(p.resumo)}</small>${p.notas.map(n => `<small class="fkmc-nota">${esc(n)}</small>`).join('')}`;
      return p.suportado
        ? `<button type="button" class="fkmc-perfil" role="checkbox" aria-checked="${on}" data-perfil="${esc(p.id)}"><span class="fkmc-check" aria-hidden="true"></span><span class="fkmc-perfil-txt">${text}</span></button>`
        : `<div class="fkmc-perfil is-off"><span class="fkmc-perfil-txt">${text}</span><span class="fkmc-selo">${esc(t('Não importa'))}</span></div>`;
    }).join('');

    const draw = focusSel => {
      if (!back.isConnected) return;
      const list = scan ? scan.perfis : [];
      const intro = busy ? t('Procurando perfis deste jogo.')
        : !list.length ? t('Nenhum perfil deste jogo foi encontrado. Se o gerenciador guarda os mods em outro lugar, escolha a pasta dele.')
          : t('Escolha o que trazer. O Orbitals copia os mods e não altera nada no gerenciador.');
      const own = !busy && scan && scan.jogoJaTemBepInEx ? `<p>${esc(t('O jogo já tem o BepInEx na pasta. Os arquivos dele ficam guardados e voltam quando você desativar os mods.'))}</p>` : '';
      q('.fkmc-body').innerHTML = `<p>${esc(intro)}</p>${error ? `<p class="fkmc-aviso is-bad" role="status">${esc(error)}</p>` : ''}${busy ? '' : rows() + own}`;
      q('[data-mcd="ok"]').disabled = busy || !picked.size;
      q('[data-mcd="ok"]').hidden = !busy && !list.some(p => p.suportado);
      q('[data-mcd="pasta"]').disabled = busy;
      q('.fkmc-body').querySelectorAll('[data-perfil]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.perfil;
        const own = x => (scan.perfis.find(p => p.id === x) || {}).gerenciador === 'jogo';
        if (picked.has(id)) picked.delete(id);
        else { [...picked].filter(x => own(x) !== own(id)).forEach(x => picked.delete(x)); picked.add(id); } // a pasta do jogo vai sozinha
        q('.fkmc-body').querySelectorAll('[data-perfil]').forEach(x => x.setAttribute('aria-checked', String(picked.has(x.dataset.perfil))));
        q('[data-mcd="ok"]').disabled = !picked.size;
      }));
      const target = (focusSel && q(focusSel)) || q('[data-mcd="nao"]');
      back.querySelectorAll('.fk-pad-focus').forEach(el => el.classList.remove('fk-pad-focus'));
      target.classList.add('fk-pad-focus');
    };

    const load = async (fn, keepFocus) => {
      busy = true;
      error = '';
      draw();
      const before = new Set((scan ? scan.perfis : []).map(p => p.id));
      try {
        const r = await fn();
        if (r && r.ok) {
          scan = r;
          const fresh = r.perfis.filter(p => p.suportado && !before.has(p.id));
          if (fresh.length === 1) picked.add(fresh[0].id); // um só: já vem marcado
        }
      } catch (e) { error = (e && e.message) || t('Operação falhou.'); }
      busy = false;
      const ready = scan && scan.perfis.some(p => p.suportado);
      draw(keepFocus && !ready ? keepFocus : picked.size ? '[data-mcd="ok"]' : ready ? '[data-perfil]' : '[data-mcd="pasta"]');
    };

    q('[data-mcd="nao"]').addEventListener('click', () => back._fkClose());
    q('[data-mcd="pasta"]').addEventListener('click', () => load(() => a.modsImportPickRoot(gameId), '[data-mcd="pasta"]'));
    q('[data-mcd="ok"]').addEventListener('click', () => {
      const perfis = [...picked];
      if (!perfis.length) return;
      back._fkClose();
      run(s, 'importar', () => a.modsImportRun({ gameId, perfis }));
    });
    load(() => a.modsImportScan(gameId));
  }

  // ---------- montagem ----------

  /** Chamado logo depois de a aba pintar os mods locais; a nuvem chega depois, só nesta área. */
  function mount(opts) {
    const a = api();
    if (!opts.slot) return;
    if (!a || !a.modsCloudState || !V) { opts.slot.hidden = true; return; }
    if (!listening && a.onModsProgress) { listening = true; a.onModsProgress(onProgress); }
    view = { ...opts, gameId: String(opts.gameId) };
    const s = session(view.gameId);
    const sig = signature(view.mods);
    const changed = !!s.cloud && s.sig !== sig;
    s.sig = sig;
    if (changed) { s.checking = true; if (!s.kind) say(s, ''); }
    paint(s);
    if (changed || !s.cloud && !s.at || Date.now() - s.at > FRESH_MS) refresh(s);
  }

  // Console: botões do focus-engine, com a dica no rodapé
  function mountConsole({ owner, panel, mods, hints, live, onMods }) {
    const cls = { primary: ' fkmd-btn-primary', danger: ' fkmd-btn-danger' };
    const focusId = box => { const el = box.querySelector('.fx-focus'); return el ? el.getAttribute('data-fx-id') || '' : ''; };
    mount({
      panel, slot: panel.querySelector('[data-mc-slot]'), gameId: owner.game.id, mods, live,
      skin: {
        ...CONSOLE_SKIN,
        btn: (act, label, kind, def) => `<button type="button" class="fkc-btn${cls[kind] || ''}" data-mc="${act}" data-fx data-fx-group="game-panel" data-fx-id="mc-${act}"${def ? ' data-fx-default' : ''} data-fx-hints="${esc(hints(label))}">${esc(label)}</button>`
      },
      focused: box => focusId(box).replace(/^mc-/, ''),
      idle: () => { const el = document.querySelector('.fkg .fx-focus'); return !el || el.contains(panel); }, // ainda sem botão escolhido: a ação principal recebe o foco
      focus: el => { if (owner.engine) owner.engine.focus(el, 'restore'); },
      onMods: next => onMods(next, focusId(panel))
    });
  }

  // Desktop: foco nativo do DOM, ou o do controle quando ele está em uso
  function mountDesktop(panel, h) {
    const { game, seq } = h.st;
    let pad = false;
    mount({
      panel, slot: panel.querySelector('[data-mc-slot]'), gameId: game.id, mods: (h.st.mods && h.st.mods.mods) || [],
      live: () => h.live(seq) && h.st.tab === 'mods',
      skin: {
        ...DESKTOP_SKIN,
        btn: (act, label, kind) => `<button type="button" class="fkd-btn ${kind === 'danger' ? 'warn' : kind}" data-mc="${act}">${esc(label)}</button>`
      },
      focused: box => {
        const el = box.querySelector('.fk-pad-focus') || (box.contains(document.activeElement) ? document.activeElement : null);
        pad = !!el && el.classList.contains('fk-pad-focus');
        return el ? el.dataset.mc || '' : '';
      },
      focus: el => { if (pad) el.classList.add('fk-pad-focus'); else el.focus({ preventScroll: true }); },
      onMods: next => { h.setMods(next); h.drawPanel(); h.scheduleDraw(); }
    });
  }

  root.FORK_MODS_CLOUD = { mountConsole, mountDesktop, openImport, offer };
})(window);

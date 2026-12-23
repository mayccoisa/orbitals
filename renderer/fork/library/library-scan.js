'use strict';
// [FORK] Janela da varredura da biblioteca (docs/VARREDURA-BIBLIOTECA-PLAN.md), igual nos dois modos: andamento por
// plataforma, que vira o resultado, e o histórico com o saldo. Sob demanda (manager.js openTool 'library-scan').
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const HIST_MAX = 60; // linhas na tela; o arquivo guarda mais

  const EVERY = () => [['abrir', t('Toda vez que abrir')], ['h6', t('A cada 6 horas')], ['h12', t('A cada 12 horas')], ['dia', t('Uma vez por dia')], ['semana', t('Uma vez por semana')], ['manual', t('Só quando eu mandar')]];
  const everyLabel = v => (EVERY().find(x => x[0] === v) || EVERY()[3])[1];

  // ---------- regras puras ----------
  const name = f => (f.tipo === 'local' ? t('Jogos locais') : f.id === 'loja:recomp' ? t('Recompilações') : f.nome);
  const num = n => Number(n || 0).toLocaleString(root.FORK_I18N && root.FORK_I18N.current && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const signed = n => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '0');
  // registros antigos (conferência semanal) não têm resumo: soma das fontes
  function resumo(e) {
    if (e.resumo) return e.resumo;
    const r = { novos: 0, naoEncontrados: 0, novosConta: 0, paraEscolher: 0, movidos: 0 };
    for (const f of e.fontes || []) {
      if (f.naoLida || f.suspeita) continue;
      if (f.tipo === 'local') r.paraEscolher += f.novos || 0; else r.novos += f.novos || 0;
      r.naoEncontrados += f.sumidos || 0;
      r.movidos += f.movidos || 0;
    }
    return r;
  }
  // etiquetas de uma fonte: [tom, texto]
  function chips(f) {
    if (f.naoLida) return [['warn', t('Não deu para ler')]];
    if (f.suspeita) return [['warn', t('{n} sumiram de uma vez: HD desligado?', { n: num(f.sumidos) })]];
    const out = [];
    if (f.novos) out.push(f.tipo === 'local' ? ['info', t('{n} para escolher', { n: num(f.novos) })] : ['ok', t({ one: '1 novo', other: '{n} novos' }, { n: num(f.novos) })]);
    if (f.novosConta) out.push(['info', t({ one: '1 novo sem instalar', other: '{n} novos sem instalar' }, { n: num(f.novosConta) })]);
    if (f.movidos) out.push(['', t({ one: '1 mudou de lugar', other: '{n} mudaram de lugar' }, { n: num(f.movidos) })]);
    if (f.corrigidos) out.push(['ok', t({ one: '1 corrigido', other: '{n} corrigidos' }, { n: num(f.corrigidos) })]);
    if (f.sumidos) out.push(['bad', t({ one: '1 não encontrado', other: '{n} não encontrados' }, { n: num(f.sumidos) })]);
    if (f.contaErro) out.push(['warn', t('Steam não respondeu')]);
    return out;
  }
  function sub(f) {
    if (f.naoLida) return t('Fica para o próximo escaneamento');
    const p = [t({ one: '1 jogo', other: '{n} jogos' }, { n: num(f.conferidos) })];
    if (f.naoInstalados != null) p.push(t({ one: '1 sem instalar', other: '{n} sem instalar' }, { n: num(f.naoInstalados) }));
    if (f.primeira) p.push(t('primeira leitura'));
    return p.join(' · ');
  }
  const GROUPS = f => [
    [f.tipo === 'local' ? t('Para escolher') : t('Novos'), 'novos', f.novos], [t('Novos na Steam, sem instalar'), 'novosConta', f.novosConta],
    [t('Não encontrados'), 'sumidos', f.sumidos], [t('Mudaram de lugar'), 'movidos', f.movidos], [t('Corrigidos'), 'corrigidos', f.corrigidos]
  ].filter(g => f.nomes && Array.isArray(f.nomes[g[1]]) && f.nomes[g[1]].length);
  function pillText(v) {
    if (v.running) {
      const cur = v.fontes.find(f => f.estado === 'lendo');
      return cur ? t('Escaneando {nome} ({done} de {total})', { nome: name(cur), done: Math.min(v.total, v.done + 1), total: v.total }) : t('Escaneando a biblioteca…');
    }
    if (v.error) return t('O escaneamento não terminou');
    const r = v.result && resumo(v.result);
    if (!r) return '';
    const p = [];
    if (r.novos) p.push(t({ one: '1 novo', other: '{n} novos' }, { n: num(r.novos) }));
    if (r.novosConta) p.push(t({ one: '1 novo sem instalar', other: '{n} novos sem instalar' }, { n: num(r.novosConta) }));
    if (r.paraEscolher) p.push(t('{n} para escolher', { n: num(r.paraEscolher) }));
    if (r.naoEncontrados) p.push(t({ one: '1 não encontrado', other: '{n} não encontrados' }, { n: num(r.naoEncontrados) }));
    return p.length ? p.join(' · ') : t('Biblioteca em dia');
  }

  // ---------- tela ----------
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = { warn: svg('<path d="M12 6v7"/><path d="M12 17.5v.01"/>'), ok: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), chev: svg('<path d="m9 6 6 6-6 6"/>'), scan: svg('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'), x: svg('<path d="M6 6l12 12M18 6 6 18"/>'), back: svg('<path d="m15 6-6 6 6 6"/>') };
  let ui = null; // { back, tab, v, list, entry, open, off, timer }

  const when = ms => {
    const d = new Date(ms), day = x => new Date(x).toDateString();
    const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (day(ms) === day(Date.now())) return t('Hoje, {h}', { h });
    if (day(ms) === day(Date.now() - 86400000)) return t('Ontem, {h}', { h });
    return `${d.toLocaleDateString(root.FORK_I18N && root.FORK_I18N.current && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${h}`;
  };
  const kind = e => (e.tipo === 'manual' ? t('Manual') : t('Automático'));
  const chipHtml = l => l.map(([tone, txt]) => `<span class="fkvb-chip${tone ? ' is-' + tone : ''}">${esc(txt)}</span>`).join('');

  function sourceRow(f, live) {
    const g = live ? [] : GROUPS(f), open = ui.open.has(f.id), tag = g.length ? 'button' : 'div';
    const state = !live ? '' : f.estado === 'pronta' ? (f.naoLida || f.suspeita ? 'skip' : 'done') : f.estado === 'lendo' ? 'now' : 'wait';
    return `<${tag} class="fkvb-row${state ? ' is-' + state : ''}"${g.length ? ` type="button" data-vb="src:${esc(f.id)}" aria-expanded="${open}"` : ''}>
        ${live ? `<span class="fkvb-state" aria-hidden="true">${state === 'done' ? ICO.ok : state === 'skip' ? ICO.warn : ''}</span>` : ''}
        <span class="fkvb-name">${esc(name(f))}</span>
        <span class="fkvb-sub">${state === 'wait' ? t('Na fila') : state === 'now' && f.conferidos == null ? t('Lendo…') : esc(sub(f))}</span>
        <span class="fkvb-chips">${state === 'wait' ? '' : chipHtml(chips(f))}</span>
        ${live ? '' : `<span class="fkvb-chev${g.length ? '' : ' is-off'}" aria-hidden="true">${ICO.chev}</span>`}
      </${tag}>${open && g.length ? `<div class="fkvb-names">${g.map(([l, k, n]) => `<p><b>${esc(l)}</b> ${f.nomes[k].map(esc).join(', ')}${n > f.nomes[k].length ? ' ' + t('e mais {n}', { n: num(n - f.nomes[k].length) }) : ''}</p>`).join('')}</div>` : ''}`;
  }

  function liveHtml(v) {
    const cur = v.fontes.find(f => f.estado === 'lendo');
    return `<div class="fkvb-live"><p class="fkvb-lead" role="status">${cur ? t('Lendo {nome}', { nome: esc(name(cur)) }) : t('Preparando…')}</p>
        <span class="fkvb-count">${t('{n} de {total}', { n: v.done, total: v.total })}</span>
        <div class="fkvb-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${v.total}" aria-valuenow="${v.done}"><i style="width:${v.total ? Math.round(v.done / v.total * 100) : 0}%"></i></div></div>
      <div class="fkvb-list">${v.fontes.map(f => sourceRow(f, true)).join('')}</div>`;
  }

  function resultHtml(e) {
    const r = resumo(e);
    const tile = (n, label, tone) => `<div class="fkvb-tile${n ? ' is-' + tone : ''}"><b>${num(n)}</b><span>${label}</span></div>`;
    // o que mudou vem primeiro
    const rank = f => (chips(f).length ? 0 : 1);
    const src = (e.fontes || []).slice().sort((a, b) => rank(a) - rank(b) || String(name(a)).localeCompare(String(name(b))));
    return `<div class="fkvb-when"><span>${esc(when(e.at))} · ${kind(e)}</span>${e.total != null ? `<span>${t({ one: '1 jogo na biblioteca', other: '{n} jogos na biblioteca' }, { n: num(e.total) })}${e.saldo != null ? ` · ${t('saldo {n}', { n: signed(e.saldo) })}` : ''}</span>` : ''}</div>
      <div class="fkvb-tiles">${tile(r.novos, t({ one: 'Jogo novo', other: 'Jogos novos' }, { n: r.novos }), 'ok')}${tile(r.novosConta, t('Novos na Steam, sem instalar'), 'info')}${tile(r.paraEscolher, t('Para escolher nas pastas'), 'info')}${tile(r.naoEncontrados, t('Não encontrados'), 'bad')}</div>
      <div class="fkvb-list">${src.map(f => sourceRow(f, false)).join('')}</div>`;
  }

  function histHtml() {
    if (!ui.list) return `<p class="fkvb-empty">${t('Carregando…')}</p>`;
    if (!ui.list.length) return `<p class="fkvb-empty">${t('Nenhum escaneamento ainda.')}</p>`;
    return `<div class="fkvb-list">${ui.list.slice(0, HIST_MAX).map(e => {
      const r = resumo(e);
      const c = chips({ novos: r.novos, novosConta: r.novosConta, sumidos: r.naoEncontrados }).concat(r.paraEscolher ? [['info', t('{n} para escolher', { n: num(r.paraEscolher) })]] : []);
      return `<button type="button" class="fkvb-row is-hist" data-vb="hist:${Number(e.at) || 0}"><span class="fkvb-name">${esc(when(e.at))}</span><span class="fkvb-sub">${kind(e)}${e.total != null ? ` · ${t({ one: '1 jogo', other: '{n} jogos' }, { n: num(e.total) })}` : ''}</span>
        <span class="fkvb-chips">${chipHtml(c.length ? c : [['', t('Nada mudou')]])}</span><span class="fkvb-saldo${e.saldo > 0 ? ' is-ok' : e.saldo < 0 ? ' is-bad' : ''}">${e.saldo != null ? signed(e.saldo) : '–'}</span><span class="fkvb-chev" aria-hidden="true">${ICO.chev}</span></button>`;
    }).join('')}</div>`;
  }

  function draw() {
    if (!ui || !ui.back.isConnected) return;
    const { back, v } = ui, box = back.querySelector('.fkvb');
    const cur = box.querySelector('.fk-pad-focus') || (box.contains(root.document.activeElement) ? root.document.activeElement : null);
    const key = cur && cur.dataset.vb, body = box.querySelector('.fkvb-body'), top = body ? body.scrollTop : 0;
    const last = ui.entry || (!v.running && v.result) || (!v.running && ui.list && ui.list[0]) || null;
    const main = ui.tab === 'hist' && !ui.entry ? histHtml()
      : v.running && !ui.entry ? liveHtml(v)
        : v.error && !ui.entry ? `<p class="fkvb-empty">${t('O escaneamento não terminou: {erro}', { erro: esc(v.error) })}</p>`
          : last ? resultHtml(last) : `<p class="fkvb-empty">${t('Nenhum escaneamento ainda. Use Escanear agora para conferir todas as plataformas.')}</p>`;
    const pick = !v.running && last && resumo(last).paraEscolher && !(ui.tab === 'hist' && !ui.entry);
    box.innerHTML = `<div class="fkvb-head">${ui.entry ? `<button type="button" class="fkvb-x" data-vb="back" aria-label="${t('Voltar ao histórico')}">${ICO.back}</button>` : ''}<h2>${t('Escaneamento da biblioteca')}</h2>
        <button type="button" class="fkvb-x" data-vb="close" aria-label="${t('Fechar')}">${ICO.x}</button></div>
      <div class="fkvb-tabs" role="tablist"><button type="button" role="tab" data-vb="tab:now" aria-selected="${ui.tab === 'now'}">${v.running ? t('Andamento') : t('Resultado')}</button><button type="button" role="tab" data-vb="tab:hist" aria-selected="${ui.tab === 'hist'}">${t('Histórico')}</button></div>
      <div class="fkvb-body">${main}</div>
      <div class="fkvb-foot"><span>${t('Automático: {freq}', { freq: esc(everyLabel(v.every).toLowerCase()) })}</span>
        ${pick ? `<button type="button" class="fk-btn" data-vb="pick">${t('Escolher jogos')}</button>` : ''}<button type="button" class="fk-btn fkvb-go" data-vb="scan"${v.running ? ' disabled' : ''}>${ICO.scan}<span>${v.running ? t('Escaneando…') : t('Escanear agora')}</span></button></div>`;
    box.querySelector('.fkvb-body').scrollTop = top;
    if (v.running && ui.tab === 'now') { const now = box.querySelector('.fkvb-row.is-now'); if (now) now.scrollIntoView({ block: 'nearest' }); }
    const next = (key && box.querySelector(`[data-vb="${root.CSS.escape(key)}"]:not(:disabled)`)) || (ui.auto && box.querySelector('[data-vb="close"]')) || box.querySelector('.fkvb-go:not(:disabled)') || box.querySelector('[data-vb="tab:now"]');
    next.classList.add('fk-pad-focus');
    next.focus({ preventScroll: true });
  }

  async function loadList() {
    const f = api();
    try { const l = await f.localChecksList(); if (ui) ui.list = Array.isArray(l) ? l : []; } catch (e) { console.warn('[fork:library-scan] histórico:', e.message); if (ui) ui.list = ui.list || []; }
  }

  async function start() {
    const f = api();
    if (!f || !f.libraryScanStart) return;
    try {
      const r = await f.libraryScanStart();
      if (r && r.reason === 'game') { const b = root.BS_FORK_BRIDGE; if (b && b.toast) b.toast(t('Feche o jogo para escanear a biblioteca.')); }
    } catch (e) { console.warn('[fork:library-scan] varredura:', e.message); } // o erro aparece na janela pelo andamento
  }

  function onClick(e) {
    const b = e.target.closest('[data-vb]');
    if (!b || !ui) return;
    const [k, ...rest] = b.dataset.vb.split(':'), v = rest.join(':');
    ui.back.querySelectorAll('.fk-pad-focus').forEach(x => x.classList.remove('fk-pad-focus'));
    b.classList.add('fk-pad-focus'); // o foco acompanha o clique do mouse
    if (k === 'close') { ui.back._fkClose(); return; }
    if (k === 'scan') { ui.tab = 'now'; ui.entry = null; ui.open.clear(); start(); }
    else if (k === 'tab') { ui.tab = v; ui.entry = null; ui.open.clear(); }
    else if (k === 'back') ui.entry = null;
    else if (k === 'hist') { ui.entry = ui.list.find(x => x.at === Number(v)) || null; ui.open.clear(); ui.back.querySelector('.fkvb-body').scrollTop = 0; }
    else if (k === 'src') { if (ui.open.has(v)) ui.open.delete(v); else ui.open.add(v); }
    else if (k === 'pick') { ui.back._fkClose(); if (root.FORK_HUB) root.FORK_HUB.openTool('local-scan'); return; }
    draw();
  }

  // auto: abriu sozinha no fim do escaneamento; o foco fica no Fechar, para um A apertado na hora não começar outro
  async function open({ tab = 'now', auto = false } = {}) {
    const f = api();
    if (!f || !root.FORK_MODAL || (ui && ui.back.isConnected)) return;
    const tv = root.document.body.classList.contains('fkc-console-theme'), opener = root.document.activeElement;
    ui = { tab, auto, v: { running: false, fontes: [], every: 'dia' }, list: null, entry: null, open: new Set(), timer: 0 };
    ui.back = root.FORK_MODAL.open({
      id: 'fkLibraryScan', ariaLabel: t('Escaneamento da biblioteca'), html: `<div class="fk-modal fkvb${tv ? ' is-console' : ''}"></div>`,
      onAction: act => {
        if (act === 'back' && ui && ui.entry) { ui.entry = null; draw(); return true; }
        if (act === 'lb' || act === 'rb') { ui.tab = ui.tab === 'now' ? 'hist' : 'now'; ui.entry = null; draw(); return true; }
        return false;
      },
      onClose: () => { if (ui.off) ui.off(); clearTimeout(ui.timer); ui = null; if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); }
    });
    ui.back.querySelector('.fkvb').addEventListener('click', onClick);
    ui.off = f.onLibraryScan(v => {
      if (!ui) return;
      const ended = ui.v.running && !v.running;
      ui.v = { ...ui.v, ...v };
      if (ended) loadList().then(draw);
      if (!ui.timer || ended) { clearTimeout(ui.timer); ui.timer = setTimeout(() => { if (ui) { ui.timer = 0; draw(); } }, ended ? 0 : 120); }
    });
    draw();
    const [v] = await Promise.all([f.libraryScanState().catch(e => { console.warn('[fork:library-scan] estado:', e.message); return null; }), loadList()]);
    if (ui) { if (v) ui.v = { ...v, ...(ui.v.running ? ui.v : {}), every: v.every }; draw(); }
  }

  // Linhas das Configurações do Console (console-settings.js, Biblioteca); o Desktop monta as dele com EVERY
  const settings = {
    every: 'dia',
    async load() {
      try { settings.every = (await api().libraryScanState()).every; return settings; }
      catch (e) { console.warn('[fork:library-scan] configurações:', e.message); return null; }
    },
    rows: () => [
      { section: t('Escaneamento da biblioteca'), id: 'scanEvery', cfg: 'lojas.scanEvery', type: 'select', title: t('Escanear sozinho'), sub: t('Vale para esta conta do Orbitals. Nunca começa com um jogo aberto'), val: everyLabel(settings.every) },
      { id: 'scanNow', type: 'action', title: t('Escanear agora'), sub: t('Procura jogos novos e os que sumiram em cada plataforma'), btn: t('Escanear') },
      { id: 'scanLog', type: 'action', title: t('Histórico de escaneamentos'), sub: t('O saldo de cada escaneamento'), btn: t('Abrir') }
    ],
    spec: () => ({ opts: EVERY(), cur: settings.every, def: 'dia' }),
    apply(v) {
      settings.every = v;
      api().libraryScanSetEvery(v).catch(e => console.warn('[fork:library-scan] frequência:', e.message));
      return t('Frequência do escaneamento salva.');
    },
    act(id) { if (id === 'scanNow') start(); open({ tab: id === 'scanLog' ? 'hist' : 'now' }); }
  };

  const mod = { settings, open, start, everyLabel, EVERY, pillText, resumo, chips, signed };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.FORK_LIBRARY_SCAN = mod;
})(typeof window !== 'undefined' ? window : globalThis);

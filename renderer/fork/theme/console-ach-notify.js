'use strict';
// [FORK] Notificações de conquista no Modo Console (docs/GUIA-NOTIFICACOES-PLAN.md, fatia 2).
// Tela nativa de controle aberta pelas Configurações: lista de opções à esquerda e prévia ao vivo à direita
// (o próprio toast.html num iframe). Carregada sob demanda por console-settings.js (0 KB no boot).
// Input isolado via FORK_MODAL.open (_fkHandleAction): ↑↓ navega, ←→ muda o valor, A altera, Y testa no jogo,
// LB e RB trocam o troféu da prévia, B volta. Cada mudança é salva na hora (achievementsSaveSettings).
(function (root) {
  const esc = root.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js

  const TROPHIES = [['bronze', t('Bronze')], ['silver', t('Prata')], ['gold', t('Ouro')], ['platinum', t('Platina')]];
  const ACCENTS = [['#35d4b0', t('Verde')], ['#3a7bd5', t('Azul')], ['#e0b030', t('Âmbar')], ['#d04a3c', t('Vermelho')], ['#9b6bff', t('Violeta')], ['#f3efe8', t('Creme')]];
  const SAMPLE = {
    bronze: { name: t('Primeiro voo'), description: t('Conclua a missão de treinamento na base de Valdera.'), rarity: 61.2 },
    silver: { name: t('Esquadrão completo'), description: t('Recrute os quatro pilotos da Ala Vermelha antes do capítulo 5.'), rarity: 24.7 },
    gold: { name: t('Ás dos céus'), description: t('Derrube 50 caças inimigos em uma única missão sem sofrer dano.'), rarity: 8.4 }
  };

  // Linhas da tela. type: toggle (liga e desliga), cycle (lista de valores), range (barra com passo).
  // `when` esconde a linha quando não se aplica (cor de destaque só no estilo Xbox).
  // Sons por troféu: do tema (vazio) ou um dos embutidos; um arquivo escolhido no Desktop aparece como Personalizado.
  const SOUND_OPTIONS = [['', t('Do tema')], ['builtin:Common', t('Comum')], ['builtin:Uncommon', t('Incomum')], ['builtin:Rare', t('Raro')], ['builtin:Ultra-Rare', t('Ultrarraro')], ['builtin:Capstone', t('Fanfarra')]];
  const getKey = (s, key) => { const [a, b] = key.split('.'); return b ? ((s[a] || {})[b] || '') : s[a]; };
  const optionsOf = (row, s) => {
    const v = getKey(s, row.key);
    return row.keepCustom && /^bsfile:/.test(v || '') ? [...row.options, [v, t('Personalizado')]] : row.options;
  };

  const ROWS = [
    { section: t('Aviso na tela') },
    { key: 'toastEnabled', type: 'toggle', label: t('Avisar ao desbloquear'), sub: t('Aparece por cima do jogo sem tirar o controle dele') },
    { key: 'toastStyle', type: 'cycle', label: t('Estilo'), sub: t('Cartão, Xbox, Vidro ou Compacto'), options: [['card', t('Cartão')], ['xbox', t('Xbox')], ['glass', t('Vidro')], ['compact', t('Compacto')]] },
    { key: 'toastPosition', type: 'cycle', label: t('Posição'), sub: t('Canto da tela onde o aviso aparece'), options: [['bottom-right', t('Inferior direita')], ['bottom-center', t('Inferior central')], ['bottom-left', t('Inferior esquerda')], ['top-left', t('Superior esquerda')], ['top-center', t('Superior central')], ['top-right', t('Superior direita')]] },
    { key: 'toastSeconds', type: 'range', label: t('Duração'), sub: t('Quanto tempo o aviso fica na tela'), min: 3, max: 15, step: 1, fmt: v => `${v} s` },
    { key: 'toastScale', type: 'range', label: t('Tamanho'), sub: t('Do aviso inteiro, texto e troféu juntos'), min: 75, max: 150, step: 5, fmt: v => `${v}%` },
    { key: 'toastAccent', type: 'cycle', label: t('Cor de destaque'), sub: t('Círculo do ícone no estilo Xbox'), options: ACCENTS, when: s => s.toastStyle === 'xbox' },
    { section: t('Conteúdo do aviso') },
    { key: 'toastHeader', type: 'toggle', label: t('Linha de cabeçalho'), sub: t('"Conquista desbloqueada" acima do nome') },
    { key: 'toastGameName', type: 'toggle', label: t('Nome do jogo no cabeçalho'), sub: t('Fora do estilo Compacto, que não tem espaço'), when: s => s.toastHeader !== false },
    { key: 'toastRarityPos', type: 'cycle', label: t('Raridade'), sub: t('Troféu à direita, abaixo do texto ou esconder'), options: [['right', t('Troféu à direita')], ['under', t('Abaixo do texto')], ['hidden', t('Esconder')]] },
    { key: 'toastTierColor', type: 'toggle', label: t('Nome na cor do troféu'), sub: t('Bronze, prata, ouro ou platina') },
    { key: 'toastDescription', type: 'toggle', label: t('Descrição'), sub: t('Até duas linhas') },
    { key: 'toastTimeBar', type: 'toggle', label: t('Barra de tempo'), sub: t('Linha fina no pé do aviso mostrando quanto falta') },
    { section: t('Som') },
    { key: 'toastSound', type: 'toggle', label: t('Tocar som'), sub: t('Um som diferente para cada troféu') },
    { key: 'toastSoundPack', type: 'cycle', label: t('Tema sonoro'), sub: t('Usado quando o troféu não tem som próprio'), options: [['xbox', t('Estilo Xbox')], ['orbital', t('Orbitals Clássico')]], when: s => s.toastSound !== false },
    { key: 'toastVolume', type: 'range', label: t('Volume'), sub: t('Só do aviso, não mexe no volume do jogo'), min: 0, max: 100, step: 5, fmt: v => `${v}%`, when: s => s.toastSound !== false },
    ...TROPHIES.map(([tk]) => ({ key: `trophySounds.${tk}`, type: 'cycle', label: { bronze: t('Som do bronze'), silver: t('Som do troféu de prata'), gold: t('Som do ouro'), platinum: t('Som do troféu de platina') }[tk], sub: t('Do tema ou um dos sons do Orbitals'), options: SOUND_OPTIONS, keepCustom: true, when: s => s.toastSound !== false })),
    { key: 'toastSecretSound', type: 'cycle', label: t('Som de conquista secreta'), sub: t('Toca no lugar do som do troféu quando a conquista era secreta'), options: [['', t('Desligado')], ...SOUND_OPTIONS.slice(1)], keepCustom: true, when: s => s.toastSound !== false },
    { section: t('Controle') },
    { key: 'toastVibrate', type: 'toggle', label: t('Vibrar ao desbloquear'), sub: t('Vibra mais forte e mais longo na platina') },
    { key: 'toastVibrateStrength', type: 'range', label: t('Força da vibração'), sub: t('Do toque leve ao forte'), min: 10, max: 100, step: 10, fmt: v => `${v}%`, when: s => s.toastVibrate !== false },
    { key: 'toastMaxVisible', type: 'range', label: t('Avisos ao mesmo tempo'), sub: t('Conquistas em sequência empilham até este número'), min: 1, max: 3, step: 1, fmt: v => String(v) },
    { section: t('Print ao desbloquear') },
    { key: 'screenshotOnAchievement', type: 'toggle', label: t('Salvar print'), sub: t('Vai para Capturas, junto dos prints do jogo') },
    { key: 'screenshotKind', type: 'cycle', label: t('Tipo de print'), sub: t('Só o jogo ou com o aviso na imagem'), options: [['toast', t('Com o aviso')], ['clean', t('Limpo')]], when: s => !!s.screenshotOnAchievement },
    { key: 'screenshotTrophies', type: 'cycle', label: t('Troféus que geram print'), sub: t('A platina sempre gera'), options: [['all', t('Todos')], ['silver', t('Prata para cima')], ['gold', t('Ouro e platina')], ['platinum', t('Só platina')]], when: s => !!s.screenshotOnAchievement },
    { key: 'clipOnAchievement', type: 'toggle', label: t('Clipe dos últimos 30 s'), sub: t('Grava em MP4 junto com o print') },
    // [FORK] Amigos da Steam (docs/AMIGOS-STEAM-PLAN.md, fatia B). Os favoritos entram depois, vindos da lista de amigos.
    { section: t('Amigos') },
    { key: 'friendsOnline', type: 'toggle', label: t('Quando um amigo fica online'), sub: t('Avatar e nome por cima do jogo, com o ícone da Steam') },
    { key: 'friendsPlaying', type: 'toggle', label: t('Quando um amigo começa a jogar'), sub: t('Com a capa do jogo ao lado') },
    { key: 'friendsFavoritesOnly', type: 'toggle', label: t('Avisar só de favoritos'), sub: t('Marque os favoritos na lista logo abaixo') }
  ];
  const ESTADO = { jogando: t('Jogando'), online: t('Online'), ocupado: t('Ocupado'), ausente: t('Ausente'), offline: t('Offline') };
  // Uma linha por amigo, visível só com "Avisar só de favoritos" ligado.
  function favoriteRows(friends) {
    const list = (friends || []).filter(fr => fr && fr.steamid);
    if (!list.length) return [];
    return [{ section: t('Favoritos'), when: s => !!s.friendsFavoritesOnly }, ...list.map(fr => ({
      key: 'fav:' + fr.steamid, saveKey: 'friendsFavorites', steamid: String(fr.steamid), type: 'fav',
      label: fr.nome || t('Amigo da Steam'),
      sub: fr.estado === 'jogando' && fr.jogo && fr.jogo.nome ? t('Jogando {jogo}', { jogo: fr.jogo.nome }) : (ESTADO[fr.estado] || t('Offline')),
      when: s => !!s.friendsFavoritesOnly
    }))];
  }

  const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const glyph = btn => (root.FORK_CONSOLE && root.FORK_CONSOLE.glyph ? root.FORK_CONSOLE.glyph(btn) : `<span class="fkan-key">${esc(btn.toUpperCase())}</span>`);

  function valueOf(row, s) {
    const v = getKey(s, row.key);
    if (row.type === 'fav') return (s.friendsFavorites || []).includes(row.steamid);
    if (row.type === 'toggle') return v !== false;
    if (row.type === 'range') return Number.isFinite(Number(v)) ? Number(v) : row.min;
    return v;
  }
  function labelOf(row, s) {
    const v = valueOf(row, s);
    if (row.type === 'fav') return v ? t('Favorito') : t('Não favorito');
    if (row.type === 'toggle') return v ? t('Ligado') : t('Desligado');
    if (row.type === 'range') return row.fmt(v);
    const opts = optionsOf(row, s);
    const opt = opts.find(o => o[0] === (v || '')) || opts[0];
    return opt[1];
  }
  // Próximo valor da linha: dir +1/-1. Toggle inverte; cycle dá a volta; range para nas pontas.
  function stepValue(row, s, dir) {
    const v = valueOf(row, s);
    if (row.type === 'fav') { const cur = (s.friendsFavorites || []).filter(id => id !== row.steamid); return v ? cur : [...cur, row.steamid]; }
    if (row.type === 'toggle') return !v;
    if (row.type === 'range') return Math.max(row.min, Math.min(row.max, v + dir * row.step));
    const opts = optionsOf(row, s);
    const i = Math.max(0, opts.findIndex(o => o[0] === (v || '')));
    return opts[(i + dir + opts.length) % opts.length][0];
  }

  function open() {
    if (!root.FORK_MODAL || !root.FORK_MODAL.open || !api()) return null;
    let back = null;
    let settings = null;
    let focusKey = 'toastEnabled';
    let trophy = 'gold';
    let previewSeq = 0;
    let saveTimer = null;
    let pending = {};
    let status = '';

    let friendRows = [];
    const allRows = () => ROWS.concat(friendRows);
    const visibleRows = () => allRows().filter(r => r.key && (!r.when || r.when(settings)));

    function flushSave() {
      clearTimeout(saveTimer);
      saveTimer = null;
      const patch = pending;
      pending = {};
      if (!Object.keys(patch).length) return;
      Promise.resolve(api().achievementsSaveSettings(patch)).catch(e => {
        status = t('Não foi possível salvar: {erro}', { erro: (e && e.message) || t('erro') });
        paintStatus();
      });
    }
    function setValue(key, value) {
      const [a, b] = key.split('.');
      if (b) {
        const obj = { ...(settings[a] || {}) };
        if (value) obj[b] = value; else delete obj[b];
        settings = { ...settings, [a]: obj };
        pending[a] = obj;
        if (value) playSample(value);
      } else {
        settings = { ...settings, [key]: value };
        pending[key] = value;
        if (key === 'toastSecretSound' && value) playSample(value);
      }
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flushSave, 300);
      status = '';
      paintList();
      paintPreview();
    }

    // Ao escolher um som embutido, ele toca uma vez na própria tela (no volume do aviso).
    function playSample(v) {
      if (!/^builtin:/.test(v) || settings.toastSound === false) return;
      try { const a = new Audio(`fork/achievements/sounds/${v.slice(8)}.wav`); a.volume = Math.max(0, Math.min(1, (Number(settings.toastVolume) || 0) / 100)); a.play().catch(() => {}); } catch {}
    }
    function payload() {
      const draft = { ...settings, toastSound: false };
      if (trophy === 'platinum') return { complete: true, trophy, title: 'Cardaire Eternal Aces', total: 48, settings: draft };
      return { trophy, title: 'Cardaire Eternal Aces', ...SAMPLE[trophy], settings: draft };
    }
    // O hash muda a cada ajuste, mas o toast.js lê o hash uma vez: o ?v= força o iframe a recarregar.
    const toastSrc = () => `fork/achievements/toast.html?v=${++previewSeq}#${encodeURIComponent(JSON.stringify(payload()))}`;

    function rowHtml(row) {
      const sel = row.key === focusKey;
      let ctl;
      if (row.type === 'toggle' || row.type === 'fav') ctl = `<span class="fkan-sw${valueOf(row, settings) ? ' is-on' : ''}" aria-hidden="true"><i></i></span>`;
      else if (row.type === 'range') {
        const v = valueOf(row, settings);
        const pct = Math.round(((v - row.min) / (row.max - row.min)) * 100);
        ctl = `<span class="fkan-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="fkan-val">${esc(labelOf(row, settings))}</span>`;
      } else {
        const swatch = row.key === 'toastAccent' ? `<span class="fkan-swatch" style="background:${esc(valueOf(row, settings))}"></span>` : '';
        ctl = `<span class="fkan-cyc"><span class="fkan-arr" aria-hidden="true">‹</span>${swatch}<span class="fkan-val">${esc(labelOf(row, settings))}</span><span class="fkan-arr" aria-hidden="true">›</span></span>`;
      }
      return `<button type="button" class="fkan-row${sel ? ' is-focus' : ''}" data-an-key="${esc(row.key)}" role="menuitem" aria-label="${esc(row.label)}: ${esc(labelOf(row, settings))}">
        <span class="fkan-main"><span class="fkan-label">${esc(row.label)}</span><span class="fkan-sub">${esc(row.sub)}</span></span>
        <span class="fkan-ctl">${ctl}</span>
      </button>`;
    }

    function paintList() {
      const list = back && back.querySelector('[data-an-list]');
      if (!list) return;
      const keep = list.scrollTop;
      let html = '';
      let lastSection = '';
      for (const r of allRows()) {
        if (r.section) { lastSection = (!r.when || r.when(settings)) ? r.section : ''; continue; }
        if (r.when && !r.when(settings)) continue;
        if (lastSection) { html += `<div class="fkan-sec">${esc(lastSection)}</div>`; lastSection = ''; }
        html += rowHtml(r);
      }
      list.innerHTML = html;
      list.scrollTop = keep;
      list.querySelectorAll('[data-an-key]').forEach(btn => {
        btn.addEventListener('mouseenter', () => { if (focusKey !== btn.dataset.anKey) { focusKey = btn.dataset.anKey; syncFocus(false); } });
        btn.addEventListener('click', () => { focusKey = btn.dataset.anKey; act('ok'); });
      });
      syncFocus(false);
    }
    function syncFocus(reveal) {
      if (!back) return;
      back.querySelectorAll('[data-an-key]').forEach(el => el.classList.toggle('is-focus', el.dataset.anKey === focusKey));
      const el = back.querySelector(`[data-an-key="${focusKey}"]`);
      if (el && reveal) el.scrollIntoView({ block: 'nearest' });
    }
    function paintPreview() {
      if (!back) return;
      back.querySelectorAll('[data-an-chip]').forEach(c => c.classList.toggle('is-on', c.dataset.anChip === trophy));
      const compact = settings.toastStyle === 'compact';
      const w = compact ? 500 : 680, h = compact ? 124 : 172;
      const scale = (Number(settings.toastScale) || 100) / 100;
      const pos = String(settings.toastPosition || 'bottom-right');
      const mini = back.querySelector('[data-an-mini]');
      const big = back.querySelector('[data-an-big]');
      const src = toastSrc();
      if (mini) {
        // Miniatura: o quadro vale uma tela 1920x1080; o aviso entra na mesma proporção, no canto escolhido.
        mini.style.width = `${w * scale}px`;
        mini.style.height = `${h * scale}px`;
        mini.style.setProperty('--w', `${w * scale}px`);
        mini.className = `fkan-mini-toast ${pos.startsWith('top') ? 'at-top' : 'at-bottom'} ${pos.endsWith('left') ? 'at-left' : pos.endsWith('center') ? 'at-center' : 'at-right'}`;
        mini.src = src;
      }
      if (big) {
        big.style.width = `${w * scale}px`;
        big.style.height = `${h * scale}px`;
        big.src = src;
        fitBig();
      }
    }
    // O aviso grande ocupa a largura do painel; em tela menor encolhe junto, sem sair do quadro.
    function fitBig() {
      const big = back && back.querySelector('[data-an-big]');
      const box = back && back.querySelector('[data-an-bigbox]');
      const frame = back && back.querySelector('[data-an-frame]');
      if (frame) frame.style.setProperty('--k', String(frame.clientWidth / 1920));
      if (!big || !box) return;
      const k = Math.min(1, box.clientWidth / (parseFloat(big.style.width) || 680));
      big.style.transform = `scale(${k})`;
      box.style.height = `${(parseFloat(big.style.height) || 172) * k}px`;
    }
    function paintStatus() {
      const el = back && back.querySelector('[data-an-status]');
      if (el) { el.textContent = status; el.hidden = !status; }
    }

    function act(a) {
      if (!settings) return a === 'back' ? close() : true;
      const rows = visibleRows();
      let i = Math.max(0, rows.findIndex(r => r.key === focusKey));
      const row = rows[i];
      if (a === 'back') return close();
      if (a === 'down' || a === 'up') {
        i = (i + (a === 'down' ? 1 : -1) + rows.length) % rows.length;
        focusKey = rows[i].key;
        syncFocus(true);
        return true;
      }
      if ((a === 'left' || a === 'right' || a === 'ok') && row) {
        setValue(row.saveKey || row.key, stepValue(row, settings, a === 'left' ? -1 : 1));
        return true;
      }
      if (a === 'lb' || a === 'rb') {
        const ti = TROPHIES.findIndex(x => x[0] === trophy);
        trophy = TROPHIES[(ti + (a === 'rb' ? 1 : -1) + TROPHIES.length) % TROPHIES.length][0];
        paintPreview();
        return true;
      }
      if (a === 'y') { testInGame(); return true; }
      if (a === 'scroll-down' || a === 'scroll-up') return true;
      return false;
    }
    function testInGame() {
      flushSave();
      Promise.resolve(api().achievementsPreview(trophy, settings)).then(() => {
        status = `Aviso de ${TROPHIES.find(x => x[0] === trophy)[1].toLowerCase()} enviado para a tela.`;
        paintStatus();
      }).catch(e => { status = t('Não foi possível testar: {erro}', { erro: (e && e.message) || t('erro') }); paintStatus(); });
    }
    function close() {
      flushSave();
      root.removeEventListener('resize', fitBig);
      if (back && back._fkClose) back._fkClose();
      return true;
    }

    const hint = (g, label) => `<span class="fkan-hint">${g}<span>${esc(label)}</span></span>`;
    back = root.FORK_MODAL.open({
      className: 'fkan-backdrop',
      ariaLabel: t('Notificações de conquista'),
      html: `<div class="fkan-shell">
        <header class="fkan-head">
          <div><div class="fkan-crumb">${esc(t('Configurações · Conquistas'))}</div><h1 class="fkan-title">${esc(t('Notificações de conquista'))}</h1></div>
          <button type="button" class="fkan-test" data-an-test>${ICON_PLAY}<span>${esc(t('Testar no jogo'))}</span></button>
        </header>
        <main class="fkan-body">
          <div class="fkan-list" data-an-list role="menu"><div class="fkan-loading">${esc(t('Carregando…'))}</div></div>
          <aside class="fkan-prev">
            <div class="fkan-prev-head"><h2>${esc(t('Prévia'))}</h2>
              <div class="fkan-chips">${glyph('lb')}${TROPHIES.map(([k, n]) => `<span class="fkan-chip" data-an-chip="${k}">${n}</span>`).join('')}${glyph('rb')}</div>
            </div>
            <div class="fkan-frame" data-an-frame><div class="fkan-scene"></div><iframe class="fkan-mini-toast" data-an-mini title="${esc(t('Posição do aviso'))}" tabindex="-1" inert></iframe></div>
            <div class="fkan-lbl">${esc(t('Aviso'))}</div>
            <div class="fkan-bigbox" data-an-bigbox><iframe class="fkan-big-toast" data-an-big title="${esc(t('Prévia do aviso de conquista'))}" tabindex="-1" inert></iframe></div>
            <p class="fkan-status" data-an-status role="status" hidden></p>
          </aside>
        </main>
        <footer class="fkan-foot">
          ${hint('<span class="fkan-key">← →</span>', t('Mudar valor'))}${hint(glyph('a'), t('Alterar'))}${hint(glyph('y'), t('Testar no jogo'))}${hint(glyph('lb') + glyph('rb'), t('Troféu da prévia'))}${hint(glyph('b'), t('Voltar'))}
        </footer>
      </div>`,
      onAction: act,
      onClose: () => { flushSave(); back = null; }
    });
    back.querySelector('[data-an-test]').addEventListener('click', testInGame);
    back.querySelectorAll('[data-an-chip]').forEach(c => c.addEventListener('click', () => { trophy = c.dataset.anChip; paintPreview(); }));
    root.addEventListener('resize', fitBig);

    Promise.resolve(api().achievementsList({ page: 0 })).then(r => {
      if (!back) return;
      settings = (r && r.settings) || {};
      if (api().steamFriendsState) Promise.resolve(api().steamFriendsState({})).then(st => { friendRows = favoriteRows(st && st.friends); if (back) paintList(); }).catch(() => {});
      paintList();
      paintPreview();
    }).catch(e => {
      settings = null;
      const list = back && back.querySelector('[data-an-list]');
      if (list) list.innerHTML = `<div class="fkan-loading">${esc(t('Não foi possível carregar as configurações: {erro}', { erro: (e && e.message) || t('erro') }))}</div>`;
    });
    return back;
  }

  const exported = { open, ROWS, stepValue, labelOf, favoriteRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  else root.FORK_CONSOLE_ACH_NOTIFY = exported;
})(typeof window !== 'undefined' ? window : globalThis);

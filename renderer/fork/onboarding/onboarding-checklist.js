'use strict';
// [FORK] Checklist pós-entrada "Complete sua configuração" (docs/ONBOARDING-V2-PLAN.md, Fatia 4).
// Carregado sob demanda (0 KB na abertura). Aparece no Início (Desktop e Console) só para instalações
// novas enquanto houver pendências e não tiver sido dispensado; acessível também via Configurações.
window.FORK_ONBOARDING_CHECKLIST = (() => {
  const esc = window.FORK_ESC || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const api = () => (window.boxshelf && window.boxshelf.fork) || null;
  const bs = () => window.boxshelf || null;
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : k;
  const safe = p => (p ? Promise.resolve(p).catch(e => { console.warn('[fork:checklist]', e && e.message); return null; }) : Promise.resolve(null));

  function ensureCss() {
    if (document.getElementById('fkOnbCss')) return;
    const lk = document.createElement('link');
    lk.id = 'fkOnbCss';
    lk.rel = 'stylesheet';
    lk.href = 'fork/onboarding/onboarding.css';
    document.head.appendChild(lk);
  }

  function openCloud(onDone) {
    const go = () => { if (window.FORK_HUB_LOGIN && window.FORK_HUB_LOGIN.open) window.FORK_HUB_LOGIN.open({ onLinked: onDone }); };
    if (window.FORK_HUB_LOGIN) { go(); return; }
    const s = document.createElement('script');
    s.src = 'fork/cloud/cloud-login.js';
    s.onload = go;
    document.head.appendChild(s);
  }

  async function compute() {
    const f = api(), b = bs();
    if (!f || !f.onboardingStatus) return null;
    const [st, hub, sd, res, loc, cap] = await Promise.all([
      safe(f.onboardingStatus()),
      safe(f.hubState && f.hubState()),
      safe(f.steamDownloadsState && f.steamDownloadsState({ force: false })),
      safe(b && b.getConfig && b.getConfig()),
      safe(f.localState && f.localState()),
      safe(f.capturesGetConfig && f.capturesGetConfig())
    ]);
    if (!st) return null;
    const cfg = (res && res.config) || {};
    const systems = cfg.systems || {};
    const enabledConsoles = Object.values(systems).filter(s => s && s.enabled);
    const missingRoms = enabledConsoles.filter(s => s.emulator && (!Array.isArray(s.romDirs) || !s.romDirs.length)).length;
    const skipped = new Set(Array.isArray(st.checklistSkipped) ? st.checklistSkipped : []);
    const ra = cfg.ra || {};
    const sdCfg = (sd && sd.config) || {};

    const items = [
      {
        id: 'cloud',
        title: t('Conectar Orbitals Hub (Nuvem)'),
        sub: t('Sincroniza suas sessões entre aparelhos com código ou e-mail.'),
        done: !!(hub && hub.hasKey),
        btn: t('Entrar na conta'),
        skippable: true
      },
      {
        id: 'steam',
        title: t('Conectar Steam Web API'),
        sub: t('Libera jogos não instalados, amigos online no Guia e conquistas.'),
        done: !!(sdCfg.steamId && sdCfg.hasApiKey),
        btn: t('Configurar'),
        skippable: true
      }
    ];
    if (enabledConsoles.length > 0) {
      items.push({
        id: 'ra',
        title: t('Conectar RetroAchievements'),
        sub: t('Traz conquistas dos seus jogos de console e emuladores.'),
        done: !!(ra.user && ra.key),
        btn: t('Configurar'),
        skippable: true
      });
    }
    if (missingRoms > 0) {
      items.push({
        id: 'roms',
        title: t({ one: 'Apontar pasta de jogos em 1 console', other: 'Apontar pasta de jogos em {n} consoles' }, { n: missingRoms }),
        sub: t('Há emulador ligado sem pasta de ROMs configurada.'),
        done: false,
        btn: t('Abrir Biblioteca'),
        skippable: false
      });
    }
    items.push(
      {
        id: 'local',
        title: t('Adicionar pasta de Jogos Locais'),
        sub: t('Jogos de PC fora das lojas entram sozinhos na biblioteca.'),
        done: !!(loc && Array.isArray(loc.pastas) && loc.pastas.length > 0),
        btn: t('Adicionar pasta'),
        skippable: true
      },
      {
        id: 'captures',
        title: t('Definir pasta das Capturas'),
        sub: t('Escolha onde guardar seus prints e vídeos organizados por jogo.'),
        done: !!(cap && cap.destinationFolder),
        btn: t('Escolher pasta'),
        skippable: true
      }
    );

    const active = items.filter(it => !skipped.has(it.id));
    const doneCount = active.filter(it => it.done).length;
    const pending = active.filter(it => !it.done);
    return { st, items: active, pending, doneCount, total: active.length };
  }

  async function runAction(id, opts, refresh) {
    const f = api();
    const goSettings = (sec, cat) => {
      if (opts && typeof opts.openSettings === 'function') opts.openSettings(sec, cat);
      else if (window.FORK_HUB && window.FORK_HUB.openTool) window.FORK_HUB.openTool('settings');
    };
    if (id === 'cloud') { openCloud(refresh); return; }
    if (id === 'steam' || id === 'ra') { goSettings('achievements', 'cloud'); return; }
    if (id === 'roms') { goSettings('library', 'library'); return; }
    if (id === 'local' && f && f.localAddFolder) {
      await safe(f.localAddFolder());
      refresh();
      return;
    }
    if (id === 'captures' && f && f.capturesPickFolder && f.capturesSaveConfig) {
      const r = await safe(f.capturesPickFolder(t('Escolha a pasta das capturas')));
      const folder = typeof r === 'string' ? r : (r && (r.folder || r.path)) || '';
      if (folder) await safe(f.capturesSaveConfig({ destinationFolder: folder }));
      refresh();
    }
  }

  function cardHtml(data, { inModal = false } = {}) {
    const rows = data.pending.map(it => `
      <li class="fko-chk-item">
        <div class="fko-chk-info"><b>${esc(it.title)}</b><span>${esc(it.sub)}</span></div>
        <div class="fko-chk-acts">
          ${it.skippable ? `<button type="button" class="fko-btn" data-chk-skip="${esc(it.id)}" data-fx data-fx-group="home-chk" data-fx-id="chk-skip-${esc(it.id)}">${esc(t('Não uso'))}</button>` : ''}
          <button type="button" class="fko-btn primary" data-chk-go="${esc(it.id)}" data-fx data-fx-group="home-chk" data-fx-id="chk-go-${esc(it.id)}">${esc(it.btn)}</button>
        </div>
      </li>`).join('');
    return `<section class="fko-chk${inModal ? ' in-modal' : ''}" aria-label="${esc(t('Complete sua configuração'))}">
      <div class="fko-chk-head">
        <div>
          <h3>${esc(t('Complete sua configuração'))} <span class="fko-pill">${esc(t('{feito} de {total} prontos', { feito: data.doneCount, total: data.total }))}</span></h3>
          <p>${esc(t('Faltam poucos passos opcionais para aproveitar tudo no Orbitals.'))}</p>
        </div>
        ${inModal ? '' : `<button type="button" class="fko-btn" data-chk-dismiss data-fx data-fx-group="home-chk" data-fx-id="chk-dismiss">${esc(t('Dispensar'))}</button>`}
      </div>
      ${data.pending.length ? `<ul class="fko-chk-list">${rows}</ul>` : `<p class="fko-chk-done">${esc(t('Tudo configurado! Você aproveitou todos os recursos disponíveis.'))}</p>`}
    </section>`;
  }

  function wire(container, opts, refresh, onDismiss) {
    container.querySelectorAll('[data-chk-go]').forEach(btn => {
      btn.addEventListener('click', () => { void runAction(btn.getAttribute('data-chk-go'), opts, refresh); });
    });
    container.querySelectorAll('[data-chk-skip]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const f = api();
        if (f && f.onboardingSkipItem) await safe(f.onboardingSkipItem(btn.getAttribute('data-chk-skip')));
        refresh();
      });
    });
    const dis = container.querySelector('[data-chk-dismiss]');
    if (dis) dis.addEventListener('click', async () => {
      const f = api();
      if (f && f.onboardingDismissChecklist) await safe(f.onboardingDismissChecklist());
      if (onDismiss) onDismiss();
    });
  }

  async function maybeMount(host, opts = {}) {
    if (!host || !host.isConnected) return false;
    const data = await compute();
    if (!data || !data.st.checklistEligible || data.st.checklistDismissed || !data.pending.length) return false;
    if (!host.isConnected) return false;
    ensureCss();
    let slot = host.querySelector('[data-fko-checklist]');
    if (!slot) {
      slot = document.createElement('div');
      slot.setAttribute('data-fko-checklist', '1');
      host.prepend(slot);
    }
    const refresh = () => {
      if (!slot.isConnected) return;
      void compute().then(next => {
        if (!slot.isConnected) return;
        if (!next || next.st.checklistDismissed || !next.pending.length) { slot.remove(); return; }
        slot.innerHTML = cardHtml(next);
        wire(slot, opts, refresh, () => slot.remove());
      });
    };
    slot.innerHTML = cardHtml(data);
    wire(slot, opts, refresh, () => slot.remove());
    return true;
  }

  async function openModal(opts = {}) {
    if (!window.FORK_MODAL || !window.FORK_MODAL.open) return null;
    ensureCss();
    const data = await compute();
    if (!data) return null;
    const back = window.FORK_MODAL.open({
      className: 'fko-tour-backdrop',
      ariaLabel: t('Complete sua configuração'),
      html: `<div class="fk-modal fko-tour-modal" role="document" style="max-width:740px">
        <div class="fko-tour-head">
          <div>
            <h2>${esc(t('Complete sua configuração'))}</h2>
            <p>${esc(t('{feito} de {total} prontos', { feito: data.doneCount, total: data.total }))}</p>
          </div>
          <button type="button" class="fko-btn primary" data-chk-close data-fx data-fx-group="chk-m" data-fx-id="chk-close" data-fx-default>${esc(t('Fechar'))}</button>
        </div>
        <div class="fk-modal-body fko-tour-scroll" data-chk-body>${cardHtml(data, { inModal: true })}</div>
      </div>`
    });
    const body = back.querySelector('[data-chk-body]');
    const closeBtn = back.querySelector('[data-chk-close]');
    if (closeBtn) closeBtn.addEventListener('click', () => back._fkClose());
    const refresh = () => {
      if (!back.isConnected) return;
      void compute().then(next => {
        if (!back.isConnected || !next) return;
        body.innerHTML = cardHtml(next, { inModal: true });
        wire(body, opts, refresh);
      });
    };
    wire(body, opts, refresh);
    return back;
  }

  return { maybeMount, openModal, compute };
})();

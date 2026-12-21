'use strict';
// [FORK] Tela dedicada de Perfil do tema Console (primeira aba do Perfil, antes de Conquistas).
// Mostra identidade do jogador, métricas da coleção, resumo interativo das abas e jogos mais jogados.
// Não registra keydown nem lê navigator.getGamepads: recebe ações via console.js.
(function (root) {
  // [FORK] standard empty state (FORK_CONSOLE.emptyState); the old markup stays as fallback
  const emptyUi = (o, old) => (root.FORK_CONSOLE && root.FORK_CONSOLE.emptyState ? root.FORK_CONSOLE.emptyState(o) : old);
  const esc = s => (root.FORK_ESC ? root.FORK_ESC(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const home = () => root.FORK_CONSOLE_HOME || null;
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const LC = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en') ? 'en-US' : 'pt-BR';
  const ico = name => (root.FORK_CONSOLE && root.FORK_CONSOLE.ICONS && root.FORK_CONSOLE.ICONS[name]) || '';
  const tierTrophy = tier => {
    if (tier === 'platinum') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpPlatG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="55%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs><path d="M7 3h10v6a5 5 0 0 1-10 0V3z" fill="url(#fkpPlatG)"/><path d="M7 5H3.5v2.2A3.3 3.3 0 0 0 6.8 10.5H7.2M17 5h3.5v2.2a3.3 3.3 0 0 1-3.3 3.3h-.4" fill="none" stroke="#bae6fd" stroke-width="1.7" stroke-linecap="round"/><path d="M12 4.8l1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 10.3l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35z" fill="#0c4a6e" opacity=".78"/><path d="M10.5 14h3v3.5h-3zM8 17.5h8v1.8H8zM6.8 19.8h10.4v1.7H6.8z" fill="url(#fkpPlatG)"/></svg>';
    }
    if (tier === 'gold') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpGoldG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpGoldG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M12 5.2l.95 1.9 2.1.3-1.52 1.48.36 2.1L12 9.98l-1.89 1 .36-2.1L8.95 7.4l2.1-.3z" fill="#78350f" opacity=".7"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpGoldG)"/></svg>';
    }
    if (tier === 'silver') {
      return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpSilvG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="55%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpSilvG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#e2e8f0" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpSilvG)"/></svg>';
    }
    return '<svg class="fkp-tier-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="fkpBrzG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fed7aa"/><stop offset="55%" stop-color="#e0915a"/><stop offset="100%" stop-color="#9a3412"/></linearGradient></defs><path d="M6.5 3h11v5.8a5.5 5.5 0 0 1-11 0V3z" fill="url(#fkpBrzG)"/><path d="M6.5 5H3.5v2a3.2 3.2 0 0 0 3.2 3.2H7M17.5 5h3v2a3.2 3.2 0 0 1-3.2 3.2H17" fill="none" stroke="#fed7aa" stroke-width="1.7" stroke-linecap="round"/><path d="M9.5 5.3v5.4" stroke="#ffedd5" stroke-width="1.3" stroke-linecap="round" opacity=".45"/><path d="M10.5 14.2h3v3.3h-3zM8 17.6h8v1.8H8zM7 19.9h10v1.6H7z" fill="url(#fkpBrzG)"/></svg>';
  };
  const platLogoOf = (sh, g) => (root.FORK_CONSOLE && root.FORK_CONSOLE.platLogo ? root.FORK_CONSOLE.platLogo(sh, g) : '');
  const forkApi = () => (root.boxshelf && root.boxshelf.fork) || null;
  const bsApi = () => root.boxshelf || null;
  const cssUrl = u => `url("${String(u).replace(/["\\\n]/g, c => '\\' + c)}")`;

  function fmtDuration(sec) {
    if (home() && home().fmtDuration) return home().fmtDuration(sec);
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s ? t('menos de 1 min') : t('{m} min', { m: 0 });
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? (m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h })) : t('{m} min', { m });
  }

  function fmtWhen(ms) {
    if (home() && home().fmtWhen) return home().fmtWhen(ms);
    return ms ? new Date(ms).toLocaleDateString(LC()) : t('Nunca jogado');
  }

  // [FORK] CONSOLE-AJUSTES 4: capa do tile sem ícone do .exe e sem fundo escolhido (default-covers.js)
  const coverOf = (g, ctx) => (root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.coverOf(g, ctx) : realArtOf(g));
  function realArtOf(g) {
    if (!g) return '';
    if (root.FORK_LAZY_COVERS && root.FORK_LAZY_COVERS.realArtOf) return root.FORK_LAZY_COVERS.realArtOf(g) || '';
    const a = g.art || {}, inf = g.info || {};
    return (a.madeFromIcon ? '' : a.front) || a.hero || (Array.isArray(a.manual) && a.manual[0]) || inf.bg || (Array.isArray(inf.shots) && inf.shots[0]) || ''; // [FORK] ícone do .exe nunca é capa (CONSOLE-AJUSTES 4)
  }

  function heroOf(ctx, g) {
    if (!g) return '';
    return (g.art && (g.art.hero || g.art.front)) || (g.info && (g.info.bg || (g.info.shots && g.info.shots[0]))) || (ctx && ctx.getCoverUrl ? ctx.getCoverUrl(g) : '') || '';
  }

  function computeRank(totalSec, earnedAch) {
    const hours = Math.floor(Math.max(0, Number(totalSec) || 0) / 3600);
    const xp = hours * 10 + Math.max(0, Number(earnedAch) || 0) * 4;
    const level = Math.max(1, Math.floor(Math.sqrt(xp / 25)) + 1);
    const title = level >= 25 ? t('Lenda') : level >= 15 ? t('Veterano') : level >= 8 ? t('Explorador') : level >= 3 ? t('Jogador ativo') : t('Iniciante');
    return { level, title };
  }

  const AVATAR_COUNT = 64;
  const DEFAULT_AVATAR = 'fork/avatars/avatar-01.png';
  const AVATAR_LABELS = { 63: 'Donkey Kong', 64: 'Gustave · Expedition 33' };
  const NAME_KEYS = [
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'],
    ['U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3'],
    ['4', '5', '6', '7', '8', '9', '-', '_', '.', '!']
  ];
  function avatarList() {
    const out = [];
    for (let i = 1; i <= AVATAR_COUNT; i++) {
      out.push(`fork/avatars/avatar-${String(i).padStart(2, '0')}.png`);
    }
    return out;
  }
  function resolveAvatar(cfg, ra) {
    const saved = cfg && cfg.ui && typeof cfg.ui.profileAvatar === 'string' ? cfg.ui.profileAvatar.trim() : '';
    if (saved) return saved;
    if (ra && ra.pic) return ra.pic;
    return DEFAULT_AVATAR;
  }
  const PROFILE_STYLES = ['classic', 'showcase', 'collector'];
  function resolveProfileStyle(cfg, accounts) {
    const activeAcc = accounts && Array.isArray(accounts.accounts)
      ? accounts.accounts.find(a => a && a.id === accounts.active)
      : null;
    const fromAcc = activeAcc && typeof activeAcc.profileStyle === 'string' ? activeAcc.profileStyle.trim() : '';
    if (PROFILE_STYLES.includes(fromAcc)) return fromAcc;
    const saved = cfg && cfg.ui && typeof cfg.ui.profileStyle === 'string' ? cfg.ui.profileStyle.trim() : '';
    return PROFILE_STYLES.includes(saved) ? saved : 'classic';
  }
  function profileStyleLabel(style) {
    if (style === 'showcase') return t('Vitrine');
    if (style === 'collector') return t('Colecionador');
    return t('Clássico');
  }
  function resolveDisplayName(cfg, ra) {
    const saved = cfg && cfg.ui && typeof cfg.ui.profileName === 'string' ? cfg.ui.profileName.trim() : '';
    if (saved) return saved;
    if (ra && ra.user) return String(ra.user).trim();
    return t('Seu Perfil');
  }
  const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function fmtSessionStamp(startMs, endMs) {
    if (!startMs && !endMs) return '';
    const ref = startMs || endMs;
    const d = new Date(ref);
    const day = d.toLocaleDateString(LC(), { day: '2-digit', month: '2-digit' });
    const t1 = startMs ? new Date(startMs).toLocaleTimeString(LC(), { hour: '2-digit', minute: '2-digit' }) : '';
    const t2 = endMs ? new Date(endMs).toLocaleTimeString(LC(), { hour: '2-digit', minute: '2-digit' }) : '';
    if (t1 && t2 && t1 !== t2) return t('{dia} · {ini} às {fim}', { dia: day, ini: t1, fim: t2 });
    return t1 ? `${day} · ${t1}` : day;
  }

  function indexEntries(ctx) {
    const map = new Map();
    const byNorm = new Map();
    const platforms = [];
    for (const sh of (ctx && ctx.getShelves ? ctx.getShelves() : []) || []) {
      if (!sh || sh.id === 'home' || sh.id === 'all' || sh.isVirtualAll || !Array.isArray(sh.games) || !sh.games.length) continue;
      platforms.push(sh);
      for (const g of sh.games) {
        if (!g || !g.id || g.kind === 'random' || map.has(g.id)) continue;
        const entry = { game: g, shelf: g._realShelf || sh };
        map.set(g.id, entry);
        const nk = normKey(g.title);
        if (nk && !byNorm.has(nk)) byNorm.set(nk, entry);
      }
    }
    return { byId: map, byNorm, totalGames: map.size, totalPlatforms: platforms.length };
  }

  let st = null;
  let avModal = null;

  async function persistProfile(patch, ctxArg) {
    if (!patch) return;
    const pctx = ctxArg || (st && st.ctx);
    const cfg = pctx && pctx.getConfig ? pctx.getConfig() : null;
    if (cfg) {
      cfg.ui = cfg.ui || {};
      if (patch.profileAvatar != null) cfg.ui.profileAvatar = patch.profileAvatar;
      if (patch.profileName != null) cfg.ui.profileName = patch.profileName;
      if (patch.profileStyle != null && PROFILE_STYLES.includes(patch.profileStyle)) cfg.ui.profileStyle = patch.profileStyle;
    }
    const bs = bsApi();
    try {
      if (bs && bs.getConfig && bs.saveConfig) {
        const res = await bs.getConfig();
        if (res && res.config) {
          res.config.ui = res.config.ui || {};
          if (patch.profileAvatar != null) res.config.ui.profileAvatar = patch.profileAvatar;
          if (patch.profileName != null) res.config.ui.profileName = patch.profileName;
          if (patch.profileStyle != null && PROFILE_STYLES.includes(patch.profileStyle)) res.config.ui.profileStyle = patch.profileStyle;
          await bs.saveConfig(res.config);
        }
      }
    } catch (e) { console.warn('[fork:profile] saveConfig:', e && e.message); }
    // [FORK] Multi conta: the name, avatar and profileStyle belong to the active account
    try {
      const f = bs && bs.fork;
      if (f && f.profilesList && f.profilesUpdate) {
        const l = await f.profilesList();
        const name = patch.profileName != null && String(patch.profileName).trim() ? { name: patch.profileName } : {};
        const avatar = patch.profileAvatar != null ? { avatar: patch.profileAvatar } : {};
        const style = patch.profileStyle != null && PROFILE_STYLES.includes(patch.profileStyle) ? { profileStyle: patch.profileStyle } : {};
        if (name.name || avatar.avatar || style.profileStyle) await f.profilesUpdate({ id: l.active, ...name, ...avatar, ...style });
      }
    } catch (e) { console.warn('[fork:contas] conta não atualizada:', e.message); }
    if (patch.profileAvatar != null && st && st.shell && st.shell.syncAvatar) st.shell.syncAvatar();
  }

  function closeAvatarPicker(silent) {
    if (!avModal) return;
    const cur = avModal;
    avModal = null;
    if (cur.unsub) { try { cur.unsub(); } catch (e) { console.warn('[fork:perfil] unsub falhou:', e.message); } }
    if (st && st.engine) st.engine.popLayer(cur.el);
    cur.el.remove();
    if (st && st.engine && cur.opener && cur.opener.isConnected) {
      st.engine.focus(cur.opener, 'restore');
    }
    if (!silent && st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('back');
  }

  function onAvatarModalAction(act, focused) {
    if (!avModal) return false;
    if (act === 'back') { closeAvatarPicker(); return true; }
    if (avModal.mode === 'name') {
      if (act === 'x' && avModal.backspace) { avModal.backspace(); return true; }
      if (act === 'y' && avModal.typeChar) { avModal.typeChar(' '); return true; }
      if (act === 'ok' && focused && focused.hasAttribute && focused.hasAttribute('data-nkey')) {
        focused.click();
        return true;
      }
    }
    return false;
  }

  function ensureModalCss() {
    const doc = root.document;
    if (!doc || !doc.head || doc.getElementById('fkpModalCss')) return;
    const style = doc.createElement('style');
    style.id = 'fkpModalCss';
    style.textContent = `
.fkp-av-modal{display:flex;align-items:center;justify-content:center}
.fkp-av-backdrop{background:rgba(7,8,11,.88);backdrop-filter:none}
.fkp-av-dialog{width:min(calc(1340 * var(--fkc-u)),100%);height:min(84vh,calc(820 * var(--fkc-u)));overflow:hidden}
.fkp-name-dialog{width:min(calc(920 * var(--fkc-u)),100%);height:auto;max-height:86vh}
.fkp-name-head-id{display:flex;align-items:center;gap:calc(14 * var(--fkc-u));min-width:0}
.fkp-name-head-av{width:calc(56 * var(--fkc-u));height:calc(56 * var(--fkc-u));min-width:44px;min-height:44px;border-radius:999px;object-fit:cover;flex:none;border:2px solid rgba(255,255,255,.18)}
.fkp-name-count{font-size:var(--fkc-caption);color:var(--fkc-ink-2);font-variant-numeric:tabular-nums;flex:none}
.fkp-osk{grid-template-columns:repeat(10,minmax(0,1fr))}
.fkp-osk-save{background:var(--fkc-sel-bg);color:var(--fkc-sel-ink);font-weight:600}
.fkp-av-body{flex:1;min-height:0;display:grid;grid-template-columns:minmax(210px,calc(280 * var(--fkc-u))) minmax(0,1fr);gap:calc(24 * var(--fkc-u));overflow:hidden}
.fkp-av-stage{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(12 * var(--fkc-u));background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:calc(16 * var(--fkc-u));padding:calc(22 * var(--fkc-u));text-align:center}
.fkp-av-preview{width:clamp(132px,calc(196 * var(--fkc-u)),210px);aspect-ratio:1;border-radius:999px;overflow:hidden;border:3px solid var(--fkc-sel-bg);background:rgba(255,255,255,.06)}
.fkp-av-preview img{width:100%;height:100%;object-fit:cover;display:block}
.fkp-av-prev-name{font-size:var(--fkc-h3);font-weight:600;color:var(--fkc-ink);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fkp-av-prev-idx{font-size:var(--fkc-caption);font-weight:500;color:var(--fkc-sel-bg)}
.fkp-av-prev-hint{font-size:var(--fkc-caption);color:var(--fkc-ink-2)}
.fkp-av-grid{min-height:0;height:100%;overflow-y:auto;grid-template-columns:repeat(auto-fill,minmax(max(82px,calc(104 * var(--fkc-u))),1fr));align-content:start;padding:calc(8 * var(--fkc-u)) calc(10 * var(--fkc-u)) calc(24 * var(--fkc-u));scroll-padding-block:calc(24 * var(--fkc-u));scrollbar-width:thin}
.fkp-av-opt:hover,.fkp-av-opt.fx-focus{transform:scale(1.06);border-color:#fff}`;
    doc.head.appendChild(style);
  }

  function openNameEditor() {
    if (!st || !st.engine) return false;
    ensureModalCss();
    const mountHost = (st.shell && st.shell.modalHost && st.shell.modalHost()) || (st.host && st.host.closest && st.host.closest('.fkc')) || root.document.body;
    if (!mountHost) return false;
    if (avModal) closeAvatarPicker(true);
    const cfg = (st.ctx && st.ctx.getConfig && st.ctx.getConfig()) || {};
    const currentAvatar = resolveAvatar(cfg, st.lastData && st.lastData.ra);
    const initialName = (cfg.ui && typeof cfg.ui.profileName === 'string' ? cfg.ui.profileName : '') || (st.lastData && st.lastData.ra && st.lastData.ra.user) || '';
    let value = String(initialName).slice(0, 24);
    let upper = !value;

    const el = root.document.createElement('div');
    el.className = 'fkp-av-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Editar nome do perfil'));
    el.setAttribute('data-fx-hints', `ok:${t('Digitar')};x:${t('Apagar')};y:${t('Espaço')};back:${t('Fechar')}`);

    const keysHtml = NAME_KEYS.map((row, ri) => row.map((ch, ci) =>
      `<button type="button" class="fkc-skey" data-nkey="${esc(ch)}" data-fx data-fx-group="name-keys" data-fx-id="nkey-${ri}-${ci}"${ri === 0 && ci === 0 ? ' data-fx-default' : ''} data-fx-hints="ok:${t('Digitar')};x:${t('Apagar')};y:${t('Espaço')};back:${t('Fechar')}">${esc(ch)}</button>`
    ).join('')).join('');

    el.innerHTML = `
      <div class="fkp-av-backdrop" data-av-close></div>
      <div class="fkp-av-dialog fkp-name-dialog">
        <header class="fkp-av-head">
          <div class="fkp-name-head-id">
            <img class="fkp-name-head-av" src="${esc(currentAvatar)}" alt="">
            <div>
              <h2 class="fkp-av-title">${esc(t('Editar nome do perfil'))}</h2>
              <p class="fkp-muted">${esc(t('Use o teclado na tela com o controle ou digite direto pelo teclado físico'))}</p>
            </div>
          </div>
          <button type="button" class="fkc-btn" data-av-close data-fx data-fx-group="name-keys" data-fx-id="nkey-close" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${esc(t('Fechar'))}</button>
        </header>
        <form class="fkp-name-row" data-av-form>
          <input type="text" id="fkpNameInput" class="fkp-name-input" maxlength="24" value="${esc(value)}" placeholder="${esc(t('Digite seu nome de jogador'))}" autocomplete="off" spellcheck="false">
          <span class="fkp-name-count" data-name-count>${value.length}/24</span>
          <button type="submit" class="fkc-btn fkp-name-save" data-av-save-name data-fx data-fx-group="name-keys" data-fx-id="nkey-save" data-fx-hints="ok:${t('Salvar nome')};back:${t('Fechar')}">${esc(t('Salvar nome'))}</button>
        </form>
        <div class="fkc-search-keys fkp-osk" role="group" aria-label="${esc(t('Teclado de edição de nome'))}">
          ${keysHtml}
          <button type="button" class="fkc-skey fkc-skey-wide" data-nkey="CASE" data-fx data-fx-group="name-keys" data-fx-id="nkey-case" data-fx-hints="ok:${t('Alternar maiúsculas')};back:${t('Fechar')}">Aa</button>
          <button type="button" class="fkc-skey fkc-skey-wide" data-nkey=" " data-fx data-fx-group="name-keys" data-fx-id="nkey-space" data-fx-hints="ok:${t('Espaço')};x:${t('Apagar')};back:${t('Fechar')}">${esc(t('Espaço'))}</button>
          <button type="button" class="fkc-skey fkc-skey-wide" data-nkey="BACK" data-fx data-fx-group="name-keys" data-fx-id="nkey-back" data-fx-hints="ok:${t('Apagar')};y:${t('Espaço')};back:${t('Fechar')}">${esc(t('Apagar'))}</button>
          <button type="button" class="fkc-skey fkc-skey-wide" data-nkey="CLEAR" data-fx data-fx-group="name-keys" data-fx-id="nkey-clear" data-fx-hints="ok:${t('Limpar')};back:${t('Fechar')}">${esc(t('Limpar'))}</button>
          <button type="button" class="fkc-skey fkc-skey-wide fkp-osk-save" data-nkey="SAVE" data-fx data-fx-group="name-keys" data-fx-id="nkey-ok" data-fx-hints="ok:${t('Salvar nome')};back:${t('Fechar')}">${esc(t('Salvar'))}</button>
        </div>
      </div>`;

    const inp = el.querySelector('#fkpNameInput');
    const countEl = el.querySelector('[data-name-count]');
    const syncCase = () => {
      el.querySelectorAll('[data-nkey]').forEach(b => {
        const raw = b.getAttribute('data-nkey');
        if (raw && raw.length === 1 && /[A-Z]/.test(raw)) {
          b.textContent = upper ? raw : raw.toLowerCase();
        }
      });
    };
    const syncValue = next => {
      value = String(next || '').slice(0, 24);
      if (inp && inp.value !== value) inp.value = value;
      if (countEl) countEl.textContent = `${value.length}/24`;
    };
    const typeChar = ch => {
      if (value.length >= 24) return;
      if (ch === ' ' && (!value || value.endsWith(' '))) return;
      const out = (ch.length === 1 && /[A-Z]/.test(ch)) ? (upper ? ch : ch.toLowerCase()) : ch;
      syncValue(value + out);
      if (ch === ' ') { upper = true; syncCase(); }
      else if (upper && /[A-Z]/.test(ch)) { upper = false; syncCase(); }
      if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('tick');
    };
    const backspace = () => {
      if (!value) return;
      syncValue(value.slice(0, -1));
      if (!value) { upper = true; syncCase(); }
      if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('tick');
    };
    const saveName = async () => {
      const clean = (inp ? inp.value : value).trim().slice(0, 24);
      await persistProfile({ profileName: clean });
      if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('ok');
      closeAvatarPicker(true);
      if (st) {
        renderProfile(st.lastData || {});
        const btn = st.host && st.host.querySelector('[data-p-name]');
        if (btn && st.engine) st.engine.focus(btn, 'restore');
      }
    };

    avModal = { el, mode: 'name', opener: st.engine.focused(), typeChar, backspace };
    syncCase();
    if (inp) inp.addEventListener('input', () => syncValue(inp.value));
    const form = el.querySelector('[data-av-form]');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); saveName(); });
    el.querySelectorAll('[data-av-close]').forEach(b => b.addEventListener('click', () => closeAvatarPicker()));
    el.querySelectorAll('[data-nkey]').forEach(b => b.addEventListener('click', () => {
      const k = b.getAttribute('data-nkey');
      if (k === 'BACK') backspace();
      else if (k === 'CLEAR') { syncValue(''); upper = true; syncCase(); }
      else if (k === 'CASE') { upper = !upper; syncCase(); }
      else if (k === 'SAVE') saveName();
      else typeChar(k);
    }));
    mountHost.appendChild(el);
    st.engine.pushLayer(el, onAvatarModalAction, 'profile-name');
    const firstKey = el.querySelector('[data-fx-default]') || el.querySelector('[data-nkey]');
    if (firstKey) st.engine.focus(firstKey, 'restore');
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
    return true;
  }

  function openAvatarPicker(focusNameInput) {
    if (focusNameInput) return openNameEditor();
    if (!st || !st.engine) return false;
    ensureModalCss();
    const mountHost = (st.shell && st.shell.modalHost && st.shell.modalHost()) || (st.host && st.host.closest && st.host.closest('.fkc')) || root.document.body;
    if (!mountHost) return false;
    if (avModal) closeAvatarPicker(true);
    const cfg = (st.ctx && st.ctx.getConfig && st.ctx.getConfig()) || {};
    const current = resolveAvatar(cfg, st.lastData && st.lastData.ra);
    const displayName = resolveDisplayName(cfg, st.lastData && st.lastData.ra);
    const list = avatarList();
    const curIdx = Math.max(0, list.indexOf(current));
    const labelOf = idx => AVATAR_LABELS[idx + 1] || t('Avatar {n}', { n: idx + 1 });

    const el = root.document.createElement('div');
    el.className = 'fkp-av-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('Escolher avatar'));
    el.setAttribute('data-fx-hints', `ok:${t('Aplicar avatar')};back:${t('Fechar')}`);
    el.innerHTML = `
      <div class="fkp-av-backdrop" data-av-close></div>
      <div class="fkp-av-dialog">
        <header class="fkp-av-head">
          <div>
            <h2 class="fkp-av-title">${esc(t('Escolher avatar'))}</h2>
            <p class="fkp-muted">${esc(t('{n} avatares disponíveis · navegue para visualizar em destaque e confirme', { n: list.length }))}</p>
          </div>
          <button type="button" class="fkc-btn" data-av-close data-fx data-fx-group="av-head" data-fx-id="av-close" data-fx-hints="ok:${t('Fechar')};back:${t('Fechar')}">${esc(t('Fechar'))}</button>
        </header>
        <div class="fkp-av-body">
          <aside class="fkp-av-stage" aria-live="polite">
            <div class="fkp-av-preview"><img data-av-prev-img src="${esc(list[curIdx] || current)}" alt=""></div>
            <div class="fkp-av-prev-name">${esc(displayName)}</div>
            <div class="fkp-av-prev-idx" data-av-prev-lbl>${esc(labelOf(curIdx))} · ${curIdx + 1}/${list.length}</div>
            <div class="fkp-av-prev-hint">${esc(t('Confirme com A ou clique para aplicar'))}</div>
          </aside>
          <div class="fkp-av-grid" role="listbox" aria-label="${esc(t('Galeria de avatares'))}">
            ${list.map((src, i) => `
              <button type="button" class="fkp-av-opt${src === current ? ' sel' : ''}" data-av-src="${esc(src)}" data-av-idx="${i}" data-fx data-fx-group="av-grid" data-fx-id="av-${i}" ${src === current ? 'data-fx-default' : ''} aria-label="${esc(labelOf(i))}" aria-pressed="${src === current ? 'true' : 'false'}" data-fx-hints="ok:${esc(t('Escolher {nome}', { nome: labelOf(i) }))};back:${t('Fechar')}">
                <img src="${esc(src)}" alt="" loading="lazy" decoding="async">
              </button>`).join('')}
          </div>
        </div>
      </div>`;

    const prevImg = el.querySelector('[data-av-prev-img]');
    const prevLbl = el.querySelector('[data-av-prev-lbl]');
    const updatePreview = btn => {
      if (!btn || !btn.hasAttribute || !btn.hasAttribute('data-av-src')) return;
      const src = btn.getAttribute('data-av-src');
      const idx = Number(btn.getAttribute('data-av-idx') || 0);
      if (prevImg && src) prevImg.src = src;
      if (prevLbl) prevLbl.textContent = `${labelOf(idx)} · ${idx + 1}/${list.length}`;
    };
    const unsub = st.engine.onChange ? st.engine.onChange(() => {
      const f = st && st.engine && st.engine.focused();
      if (f && el.contains(f)) updatePreview(f);
    }) : null;

    avModal = { el, mode: 'avatar', opener: st.engine.focused(), unsub };
    el.querySelectorAll('[data-av-close]').forEach(b => b.addEventListener('click', () => closeAvatarPicker()));
    el.querySelectorAll('[data-av-src]').forEach(b => {
      b.addEventListener('mouseenter', () => updatePreview(b));
      b.addEventListener('focus', () => updatePreview(b));
      b.addEventListener('click', async () => {
        const chosen = b.getAttribute('data-av-src');
        if (!chosen) return;
        await persistProfile({ profileAvatar: chosen });
        if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('ok');
        closeAvatarPicker(true);
        if (st) {
          renderProfile(st.lastData || {});
          const btn = st.host && st.host.querySelector('[data-p-avatar]');
          if (btn && st.engine) st.engine.focus(btn, 'restore');
        }
      });
    });
    mountHost.appendChild(el);
    st.engine.pushLayer(el, onAvatarModalAction, 'profile-avatar');
    const initial = el.querySelector('.fkp-av-opt.sel') || el.querySelector('.fkp-av-opt');
    if (initial) {
      updatePreview(initial);
      st.engine.focus(initial, 'restore');
      if (initial.scrollIntoView) initial.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    if (st.ctx && st.ctx.playSfx) st.ctx.playSfx('open');
    return true;
  }

  // [FORK] Modelo do perfil: os números saem daqui para o Console e para a página Perfil do Desktop.
  function profileModel(data, ctx, idx) {
    data = data || {};
    const summary = data.summary || (ctx.getSummary && ctx.getSummary()) || {};
    const rich = data.rich || null;
    const cfg = (ctx.getConfig && ctx.getConfig()) || {};
    const favCount = ((cfg.ui && cfg.ui.favorites) || []).length;
    const ach = data.ach || { summary: { earned: 0, total: 0, completed: 0, games: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } }, items: [] };
    const achSum = ach.summary || { earned: 0, total: 0, completed: 0, games: 0, tiers: { platinum: 0, gold: 0, silver: 0, bronze: 0 } };
    const achTiers = achSum.tiers || { platinum: achSum.completed || 0, gold: 0, silver: 0, bronze: 0 };
    const platCount = Number(achTiers.platinum != null ? achTiers.platinum : (achSum.completed || 0));
    const goldCount = Number(achTiers.gold || 0);
    const silverCount = Number(achTiers.silver || 0);
    const bronzeCount = Number(achTiers.bronze || 0);
    const ra = data.ra || null;
    const caps = data.caps || { items: [], totalFiltered: 0 };
    const timeline = (data.timeline && data.timeline.buckets) || [];
    const vault = data.vault || { entries: [], external: [] };
    const vaultCount = (vault.entries || []).length + (vault.external || []).length;
    const vaultSnaps = [...(vault.entries || []), ...(vault.external || [])].reduce((acc, e) => acc + ((e.snapshots && e.snapshots.length) || 0), 0);
    const curYear = (rich && rich.year) || new Date().getFullYear();

    const findEntry = (id, title) => idx.byId.get(id) || idx.byNorm.get(normKey(title)) || null;
    const yearTopRaw = (rich && Array.isArray(rich.topGamesYear)) ? rich.topGamesYear : [];
    const topStats = yearTopRaw
      .map(item => {
        const ref = findEntry(item.id, item.title);
        if (!ref) return null;
        return { ...ref, stat: { totalSec: item.totalSec || 0, lastMs: item.lastMs || 0 } };
      })
      .filter(Boolean)
      .slice(0, 9);

    const recentSessions = ((rich && Array.isArray(rich.recentSessions)) ? rich.recentSessions : [])
      .slice(0, 8)
      .map(s => ({ ...s, ref: findEntry(s.id, s.title) }));

    const leadGame = (topStats[0] && topStats[0].game) || (recentSessions[0] && recentSessions[0].ref && recentSessions[0].ref.game) || null;
    const heroBg = leadGame ? heroOf(ctx, leadGame) : '';
    const rank = computeRank(summary.totalSec, achSum.earned);
    const displayName = resolveDisplayName(cfg, ra);
    const avatarSrc = resolveAvatar(cfg, ra);
    const profileStyle = resolveProfileStyle(cfg, data.accounts);
    const plats = rich && Array.isArray(rich.platforms) ? rich.platforms : [];
    const favPlat = plats.find(p => p && String(p.systemId || '').toLowerCase() !== 'cloud') || plats[0] || null;
    const favPlatShelf = favPlat ? ((ctx.getShelves && ctx.getShelves()) || []).find(sh => sh && sh.id === favPlat.systemId) : null;
    const rawPlatId = favPlat ? String(favPlat.systemId || '').trim() : '';
    const favPlatName = (favPlatShelf && (favPlatShelf.name || favPlatShelf.title))
      || (rawPlatId.toLowerCase() === 'cloud' ? t('Nuvem') : (rawPlatId ? rawPlatId.toUpperCase() : t('Sem registro')));
    const favPlatLogo = favPlat && rawPlatId.toLowerCase() !== 'cloud' ? platLogoOf(favPlatShelf || favPlat.systemId) : '';
    const favGameRaw = rich && Array.isArray(rich.topGamesAll) && rich.topGamesAll[0] ? rich.topGamesAll[0] : null;
    const favGameRef = favGameRaw ? findEntry(favGameRaw.id, favGameRaw.title) : null;
    const favGameName = (favGameRef && favGameRef.game && favGameRef.game.title) || (favGameRaw && favGameRaw.title) || t('Sem registro');
    const favGameHours = favGameRaw ? fmtDuration(favGameRaw.totalSec || 0) : '';
    const maxBucket = timeline.reduce((mx, b) => Math.max(mx, b.totalSec || 0), 0) || 1;
    const weekTotal = timeline.reduce((sum, b) => sum + (b.totalSec || 0), 0);
    const recentCap = caps.items && caps.items[0];
    const recentAchGame = ach.items && ach.items[0];
    return { summary, rich, cfg, favCount, ach, achSum, achTiers, platCount, goldCount, silverCount, bronzeCount, ra, caps, timeline, vault, vaultCount, vaultSnaps, curYear, findEntry, yearTopRaw, topStats, recentSessions, leadGame, heroBg, rank, displayName, avatarSrc, profileStyle, favPlat, favPlatShelf, favPlatName, favPlatLogo, favGameRaw, favGameRef, favGameName, favGameHours, maxBucket, weekTotal, recentCap, recentAchGame };
  }

  function renderProfile(data) {
    if (!st || !st.host) return;
    st.lastData = data || {};
    const { ctx, shell, idx } = st;
    const { summary, rich, achSum, platCount, goldCount, silverCount, bronzeCount, ra, caps, timeline, vaultCount, curYear, topStats, recentSessions, heroBg, rank, displayName, avatarSrc, profileStyle, favPlat, favPlatName, favPlatLogo, favGameName, favGameHours, maxBucket, weekTotal, recentCap, recentAchGame } = profileModel(data, ctx, idx);

    const barsHtml = timeline.length
      ? `<div class="fkp-bars" aria-hidden="true">${timeline.slice(-7).map(b => {
          const pct = Math.max(8, Math.round(((b.totalSec || 0) / maxBucket) * 100));
          return `<span class="fkp-bar-col"><span class="fkp-bar-fill" style="height:${pct}%"></span></span>`;
        }).join('')}</div>`
      : '';

    const topGamesHtml = topStats.length
      ? topStats.map((entry, i) => {
          const g = entry.game;
          const cov = coverOf(g);
          const logo = platLogoOf(entry.shelf, g);
          const hrs = fmtDuration(entry.stat && entry.stat.totalSec);
          const when = fmtWhen(entry.stat && entry.stat.lastMs);
          return `<button type="button" class="fkl-tile" data-pgi="${i}" data-fx data-fx-group="content" data-fx-id="p-top-${esc(g.id)}"
            data-fx-hints="ok:${t('Abrir jogo')};back:${t('Barra')}">
            <span class="fkl-cover">${root.FORK_DEFAULT_COVERS ? root.FORK_DEFAULT_COVERS.html(g.title) : `<span class="fkl-cover-fallback">${esc(g.title)}</span>`}${cov ? `<img class="fkl-cover-img" src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${logo ? `<span class="fkc-plat-chip" aria-hidden="true"><img src="${esc(logo)}" alt="" loading="lazy"></span>` : ''}</span>
            <span class="fkl-name">${esc(g.title)}</span>
            <span class="fkl-hours">${ico('clock')}${esc(hrs)}</span>
            <span class="fkp-last-when">${ico('calendar')}${esc(when)}</span>
          </button>`;
        }).join('')
      : (rich ? emptyUi({ icon: 'clock', title: t('Nada jogado em {ano} ainda', { ano: curYear }), text: t('Veja o histórico completo em Atividade.'), compact: true }, `<p class="fkp-muted">${esc(t('Nenhuma sessão registrada em {ano} ainda.', { ano: curYear }))}</p>`)
        : `<p class="fkp-muted">${esc(t('Carregando mais jogados do ano…'))}</p>`);

    const recentSessionsHtml = recentSessions.length
      ? `<div class="fkp-sess-list">${recentSessions.map((s, i) => {
          const g = s.ref && s.ref.game;
          const sh = s.ref && s.ref.shelf;
          const cov = g ? realArtOf(g) : '';
          const logo = platLogoOf(sh || s.systemId, g);
          const stamp = fmtSessionStamp(s.startedAt, s.endedAt);
          const cn = root.FORK_NOTIFICATIONS;
          const cm = cn && cn.shortSessionMetaTag ? cn.shortSessionMetaTag(s) : { isShortLocal: false, syncTag: (s.origin === 'cloud' || s.syncedAt) ? ' · Sincronizada' : '' };
          const platLabel = (sh && (sh.name || sh.title)) || String(s.systemId || '').toUpperCase();
          const rowBtn = `<button type="button" class="fkp-sess-row" data-psess="${i}" data-fx data-fx-group="content" data-fx-id="p-sess-${i}" data-fx-hints="ok:${t('Ver resumo da sessão')};back:${t('Barra')}">
            <span class="fkp-sess-thumb">${cov ? `<img src="${esc(cov)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : `<span class="fkp-sess-ico">${ico('game')}</span>`}</span>
            <span class="fkp-sess-info">
              <span class="fkp-sess-title">${esc(g ? g.title : s.title)}</span>
              <span class="fkp-sess-meta">${logo ? `<img class="fkc-plat-inline" src="${esc(logo)}" alt="${esc(platLabel)}" title="${esc(platLabel)}">` : esc(platLabel)}${stamp ? ` · ${esc(stamp)}` : ''}${s.deviceName ? ` · ${esc(s.deviceName)}` : ''}${esc(cm.syncTag)}</span>
            </span>
            <span class="fkp-sess-dur">${ico('clock')}<span>${esc(fmtDuration(s.durationSec || 0))}</span></span>
          </button>`;
          return cn && cn.wrapShortSessionRow ? cn.wrapShortSessionRow(rowBtn, i, cm.isShortLocal) : rowBtn;
        }).join('')}</div>`
      : (rich ? emptyUi({ icon: 'activity', title: t('Nenhuma sessão recente'), text: t('Jogue pelo Orbitals para ver suas sessões aqui.'), compact: true }, `<p class="fkp-muted">${esc(t('Nenhuma sessão recente registrada ainda.'))}</p>`)
        : `<p class="fkp-muted">${esc(t('Carregando últimas sessões…'))}</p>`);

    st.topGames = topStats;
    st.recentSessions = recentSessions;
    const achPct = achSum.total > 0 ? Math.min(100, Math.round((achSum.earned / achSum.total) * 100)) : 0;
    const collectorRibbon = profileStyle === 'collector'
      ? `<div class="fkp-collector-ribbon" aria-label="${esc(t('Troféus por raridade'))}">
          <div class="fkp-cr-tiers">
            <span class="fkp-tier-pill fkp-tier-platinum">${tierTrophy('platinum')}<b>${platCount.toLocaleString(LC())}</b><span>${esc(t('Platina'))}</span></span>
            <span class="fkp-tier-pill fkp-tier-gold">${tierTrophy('gold')}<b>${goldCount.toLocaleString(LC())}</b><span>${esc(t('Ouro'))}</span></span>
            <span class="fkp-tier-pill fkp-tier-silver">${tierTrophy('silver')}<b>${silverCount.toLocaleString(LC())}</b><span>${esc(t('Prata'))}</span></span>
            <span class="fkp-tier-pill fkp-tier-bronze">${tierTrophy('bronze')}<b>${bronzeCount.toLocaleString(LC())}</b><span>${esc(t('Bronze'))}</span></span>
          </div>
          <div class="fkp-cr-prog">
            <span>${esc(t('{earned} de {total} conquistas ({pct}%)', { earned: achSum.earned.toLocaleString(LC()), total: achSum.total.toLocaleString(LC()), pct: achPct }))}</span>
            <span class="fkp-cr-bar"><span style="width:${achPct}%"></span></span>
          </div>
        </div>`
      : '';
    st.host.innerHTML = `<div class="fkp" data-profile-style="${esc(profileStyle)}">
      <section class="fkp-hero"${heroBg ? ` style="--fkp-hero-img:${esc(cssUrl(heroBg))}"` : ''}>
        <div class="fkp-hero-bg" aria-hidden="true"></div>
        <div class="fkp-identity">
          <button type="button" class="fkp-avatar-ring fkp-avatar-btn" data-p-avatar data-fx data-fx-group="content" data-fx-id="p-avatar" data-fx-hints="ok:${t('Trocar avatar')};back:${t('Barra')}" aria-label="${esc(t('Trocar imagem do perfil'))}">
            ${avatarSrc ? `<img src="${esc(avatarSrc)}" alt="" onerror="this.remove()">` : `<span class="fkp-avatar-ico">${ico('user')}</span>`}
            <span class="fkp-avatar-edit" aria-hidden="true">${ico('camera')}</span>
          </button>
          <div class="fkp-id-copy">
            <div class="fkp-badges">
              <span class="fkp-badge fkp-badge-lvl">${esc(t('Nível {n} · {titulo}', { n: rank.level, titulo: rank.title }))}</span>
              ${summary.streakDays > 0 ? `<span class="fkp-badge">${ico('calendar')}${esc(t({ one: '{n} dia seguido', other: '{n} dias seguidos' }, { n: summary.streakDays }))}</span>` : ''}
            </div>
            <div class="fkp-name-wrap">
              <h1 class="fkp-name">${esc(displayName)}</h1>
              <button type="button" class="fkp-edit-name-btn" data-p-edit-profile data-fx data-fx-group="content" data-fx-id="p-edit-profile" data-fx-hints="ok:${t('Editar perfil nas Configurações')};back:${t('Barra')}" aria-label="${esc(t('Editar perfil'))}">${esc(t('Editar perfil'))}</button>
              <button type="button" class="fkp-edit-name-btn" data-p-avatar-btn data-fx data-fx-group="content" data-fx-id="p-avatar-btn" data-fx-hints="ok:${t('Trocar avatar')};back:${t('Barra')}" aria-label="${esc(t('Trocar avatar'))}">${esc(t('Trocar avatar'))}</button>
              <button type="button" class="fkp-edit-name-btn fkp-style-btn" data-p-style data-fx data-fx-group="content" data-fx-id="p-style" data-fx-hints="ok:${t('Alternar modelo de perfil')};back:${t('Barra')}" aria-label="${esc(t('Modelo de perfil: {modelo}', { modelo: profileStyleLabel(profileStyle) }))}">${esc(t('Modelo: {modelo}', { modelo: profileStyleLabel(profileStyle) }))}</button>
            </div>
            <p class="fkp-sub">${ra && ra.points ? `${esc(t('{n} pts no RetroAchievements', { n: Number(ra.points).toLocaleString(LC()) }))} · ` : ''}${ico('game')}${idx.totalGames.toLocaleString(LC())} · ${ico('spines')}${esc(t({ one: '{n} plataforma', other: '{n} plataformas' }, { n: idx.totalPlatforms }))}</p>
          </div>
        </div>
        ${collectorRibbon}
        <div class="fkp-kpis">
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('clock')}<span>${esc(t('Tempo jogado'))}</span></span>
            <span class="fkp-kpi-val">${esc(fmtDuration(summary.totalSec || 0))}</span>
            <span class="fkp-kpi-sub">${summary.last30Sec ? esc(t('{tempo} nos últimos 30 dias', { tempo: fmtDuration(summary.last30Sec) })) : esc(t('Histórico acumulado'))}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('calendar')}<span>${esc(t('Sessões'))}</span></span>
            <span class="fkp-kpi-val">${Number(summary.totalSessions || 0).toLocaleString(LC())}</span>
            <span class="fkp-kpi-sub">${esc(t({ one: '{n} dia ativo', other: '{n} dias ativos' }, { n: Number(summary.activeDays || 0) }))}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('spines')}<span>${esc(t('Plataforma favorita'))}</span></span>
            <span class="fkp-kpi-val fkp-kpi-text">${favPlatLogo ? `<img class="fkc-plat-inline" src="${esc(favPlatLogo)}" alt="${esc(favPlatName)}" title="${esc(favPlatName)}">` : `<span>${esc(favPlatName)}</span>`}</span>
            <span class="fkp-kpi-sub">${favPlat ? esc(fmtDuration(favPlat.totalSec || 0)) : esc(t('Baseado em horas jogadas'))}</span>
          </div>
          <div class="fkp-kpi">
            <span class="fkp-kpi-head">${ico('star')}<span>${esc(t('Jogo favorito'))}</span></span>
            <span class="fkp-kpi-val fkp-kpi-text"><span>${esc(favGameName)}</span></span>
            <span class="fkp-kpi-sub">${favGameHours ? esc(favGameHours) : esc(t('Baseado em horas jogadas'))}</span>
          </div>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-cards">
          <button type="button" class="fkp-card" data-ptab="achievements" data-fx data-fx-group="content" data-fx-id="p-card-ach" data-fx-default data-fx-hints="ok:${t('Abrir Conquistas')};back:${t('Barra')}">
            <span class="fkp-card-top">${ico('trophy')}<span>${esc(t('Conquistas'))}</span><span class="fkp-card-total">${achSum.earned.toLocaleString(LC())}</span></span>
            <span class="fkp-trophy-row" aria-label="${esc(t('Troféus por raridade'))}">
              <span class="fkp-tier-pill fkp-tier-platinum" title="${esc(t('Platina'))}">${tierTrophy('platinum')}<span>${platCount.toLocaleString(LC())}</span></span>
              <span class="fkp-tier-pill fkp-tier-gold" title="${esc(t('Ouro'))}">${tierTrophy('gold')}<span>${goldCount.toLocaleString(LC())}</span></span>
              <span class="fkp-tier-pill fkp-tier-silver" title="${esc(t('Prata'))}">${tierTrophy('silver')}<span>${silverCount.toLocaleString(LC())}</span></span>
              <span class="fkp-tier-pill fkp-tier-bronze" title="${esc(t('Bronze'))}">${tierTrophy('bronze')}<span>${bronzeCount.toLocaleString(LC())}</span></span>
            </span>
            <span class="fkp-card-foot">${recentAchGame ? esc(t('Recente: {jogo}', { jogo: recentAchGame.title })) : esc(t('Ver catálogo completo'))}</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="captures" data-fx data-fx-group="content" data-fx-id="p-card-cap" data-fx-hints="ok:${t('Abrir Capturas')};back:${t('Barra')}">
            <span class="fkp-card-top">${ico('camera')}<span>${esc(t('Capturas'))}</span></span>
            <span class="fkp-card-main">${Number(caps.totalFiltered || (caps.items && caps.items.length) || 0).toLocaleString(LC())} ${esc(caps.totalFiltered === 1 ? t('registro') : t('registros'))}</span>
            ${recentCap && (recentCap.thumbUrl || recentCap.url) ? `<span class="fkp-cap-preview"><img src="${esc(recentCap.thumbUrl || recentCap.url)}" alt="" loading="lazy"></span>` : ''}
            <span class="fkp-card-foot">${recentCap && recentCap.gameTitle ? esc(recentCap.gameTitle) : esc(t('Galeria organizada por jogo'))}</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-card-act" data-fx-hints="ok:${t('Abrir Atividade')};back:${t('Barra')}">
            <span class="fkp-card-top">${ico('activity')}<span>${esc(t('Últimos 7 dias'))}</span></span>
            <span class="fkp-card-main">${esc(fmtDuration(weekTotal || summary.last7Sec || 0))}</span>
            ${barsHtml}
            <span class="fkp-card-foot">${esc(t('Gráficos por dia, jogo e plataforma'))}</span>
          </button>

          <button type="button" class="fkp-card" data-ptab="saves" data-fx data-fx-group="content" data-fx-id="p-card-save" data-fx-hints="ok:${t('Abrir Cofre de saves')};back:${t('Barra')}">
            <span class="fkp-card-top">${ico('save')}<span>${esc(t('Cofre de saves'))}</span></span>
            <span class="fkp-card-main">${esc(t({ one: '{n} jogo protegido', other: '{n} jogos protegidos' }, { n: vaultCount }))}</span>
          </button>
        </div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-sec-head">
          <h2>${esc(t('Mais jogados em {ano}', { ano: curYear }))}</h2>
          <button type="button" class="fkc-btn" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-go-alltime" data-fx-hints="ok:${t('Ver todos os tempos em Atividade')};back:${t('Barra')}">${esc(t('Ver todos os tempos'))}</button>
        </div>
        <div class="fkp-top-grid">${topGamesHtml}</div>
      </section>

      <section class="fkp-sec">
        <div class="fkp-sec-head">
          <h2>${esc(t('Últimas sessões'))}</h2>
          <button type="button" class="fkc-btn" data-ptab="activity" data-fx data-fx-group="content" data-fx-id="p-go-sessions" data-fx-hints="ok:${t('Ver histórico em Atividade')};back:${t('Barra')}">${esc(t('Ver histórico completo'))}</button>
        </div>
        ${recentSessionsHtml}
      </section>
    </div>`;

    // a galeria de avatares ficou sem botão em 24a2c11 (08/12/2026); religada a pedido do dono (20/12/2026)
    for (const sel of ['[data-p-avatar]', '[data-p-avatar-btn]']) {
      const b = st.host.querySelector(sel);
      if (b) b.addEventListener('click', () => openAvatarPicker(false));
    }
    const editProfileBtn = st.host.querySelector('[data-p-edit-profile]');
    if (editProfileBtn) editProfileBtn.addEventListener('click', () => {
      if (root.FORK_HUB && typeof root.FORK_HUB.openSettings === 'function') {
        root.FORK_HUB.openSettings({ cat: 'cloud' });
      } else if (root.FORK_ACCOUNTS && typeof root.FORK_ACCOUNTS.openPicker === 'function') {
        root.FORK_ACCOUNTS.openPicker();
      } else {
        openNameEditor();
      }
    });
    const styleBtn = st.host.querySelector('[data-p-style]');
    if (styleBtn) styleBtn.addEventListener('click', async () => {
      const next = PROFILE_STYLES[(PROFILE_STYLES.indexOf(profileStyle) + 1) % PROFILE_STYLES.length];
      await persistProfile({ profileStyle: next });
      if (st && st.lastData && st.lastData.accounts && Array.isArray(st.lastData.accounts.accounts)) {
        const activeAcc = st.lastData.accounts.accounts.find(a => a && a.id === st.lastData.accounts.active);
        if (activeAcc) activeAcc.profileStyle = next;
      }
      if (st && st.ctx && st.ctx.playSfx) st.ctx.playSfx('ok');
      if (st) {
        renderProfile(st.lastData || {});
        const btn = st.host && st.host.querySelector('[data-p-style]');
        if (btn && st.engine) st.engine.focus(btn, 'restore');
      }
    });
    st.host.querySelectorAll('[data-ptab]').forEach(btn => {
      btn.addEventListener('click', () => shell && shell.setTab && shell.setTab(btn.getAttribute('data-ptab')));
    });
    st.host.querySelectorAll('[data-psec]').forEach(btn => {
      btn.addEventListener('click', () => shell && shell.goSection && shell.goSection(btn.getAttribute('data-psec')));
    });
    st.host.querySelectorAll('[data-pgi]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = st && st.topGames && st.topGames[Number(btn.getAttribute('data-pgi'))];
        if (entry && ctx && ctx.openDetails) ctx.openDetails(entry.game, entry.shelf);
      });
    });
    if (root.FORK_NOTIFICATIONS && root.FORK_NOTIFICATIONS.wireShortSessionCloud) {
      root.FORK_NOTIFICATIONS.wireShortSessionCloud(st.host, st.recentSessions, () => renderProfile(st.lastData || {}), st.engine);
    }
    st.host.querySelectorAll('[data-psess]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = st && st.recentSessions && st.recentSessions[Number(btn.getAttribute('data-psess'))];
        if (!s) return;
        const g = s.ref && s.ref.game;
        if (root.FORK_HUB && typeof root.FORK_HUB.openSessionSummary === 'function') {
          root.FORK_HUB.openSessionSummary({
            gameId: (g && g.id) || s.id,
            title: (g && g.title) || s.title,
            systemId: s.systemId,
            startedAt: s.startedAt,
            endedAt: s.endedAt,
            durationSec: s.durationSec
          });
          return;
        }
        if (s.ref && ctx && ctx.openDetails) ctx.openDetails(s.ref.game, s.ref.shelf);
      });
    });

    if (ctx && ctx.getCoverUrl) {
      st.host.querySelectorAll('[data-pgi]').forEach(el => {
        const box = el.querySelector('.fkl-cover');
        if (!box || box.querySelector('.fkl-cover-img')) return;
        const entry = st.topGames[Number(el.getAttribute('data-pgi'))];
        const url = entry && entry.game && entry.game.kind !== 'steam' ? coverOf(entry.game, ctx) : ''; // [FORK] PC sem capa: nunca o ícone do .exe
        if (url) box.insertAdjacentHTML('afterbegin', `<img class="fkl-cover-img" src="${esc(url)}" alt="" decoding="async" onerror="this.remove()">`);
      });
    }
  }

  function mount(host, ctx, shell, engine) {
    unmount();
    const idx = indexEntries(ctx);
    const token = Symbol('profile');
    st = { host, ctx, shell, engine, idx, token, topGames: [], recentSessions: [], lastData: {} };
    renderProfile({});

    const api = forkApi();
    const bs = bsApi();
    Promise.all([
      api && api.activitySummary ? api.activitySummary().catch(() => null) : Promise.resolve(null),
      api && api.activityRich ? api.activityRich({ days: 30 }).catch(() => null) : Promise.resolve(null),
      api && api.achievementsList ? api.achievementsList({ page: 0 }).catch(() => null) : Promise.resolve(null),
      api && api.capturesGallery ? api.capturesGallery({ pageSize: 4 }).catch(() => null) : Promise.resolve(null),
      api && api.activityTimeline ? api.activityTimeline({ range: '7d' }).catch(() => null) : Promise.resolve(null),
      api && api.saveVaultList ? api.saveVaultList({ force: false }).catch(() => null) : Promise.resolve(null),
      bs && bs.raProfile ? bs.raProfile().catch(() => null) : Promise.resolve(null),
      api && api.profilesList ? api.profilesList().catch(() => null) : Promise.resolve(null)
    ]).then(([summary, rich, ach, caps, timeline, vault, ra, accounts]) => {
      if (!st || st.token !== token) return;
      const focused = st.engine && st.engine.focused();
      const inside = !!(focused && st.host.contains(focused));
      const fxId = inside ? focused.getAttribute('data-fx-id') : '';
      renderProfile({ summary, rich, ach, caps, timeline, vault, ra, accounts });
      if (inside && st.engine) {
        const nextEl = (fxId && st.host.querySelector(`[data-fx-id="${fxId}"]`)) || st.host.querySelector('[data-fx-default]');
        if (nextEl) st.engine.focus(nextEl, 'restore');
      }
    });
  }

  function unmount() {
    if (avModal) closeAvatarPicker(true);
    if (!st) return;
    st.token = null;
    if (st.host) st.host.innerHTML = '';
    st = null;
  }

  function handleAction(act, engine) {
    if (!st) return false;
    if (act === 'back') return 'bar';
    if (act === 'ok') {
      const f = engine && engine.focused();
      if (f) f.click();
      return true;
    }
    const moved = engine ? engine.handle(act) : false;
    const now = engine && engine.focused();
    if ((!moved && act === 'up') || (now && !st.host.contains(now))) return 'bar';
    return true;
  }

  const api = { mount, unmount, handleAction, computeRank, profileModel, indexEntries, persistProfile, fmtDuration, fmtWhen, fmtSessionStamp, realArtOf, coverOf, tierTrophy, avatarList, resolveAvatar, resolveDisplayName, resolveProfileStyle, profileStyleLabel, PROFILE_STYLES, DEFAULT_AVATAR, AVATAR_COUNT, isMounted: () => !!st };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_PROFILE = api;
})(typeof window !== 'undefined' ? window : globalThis);

'use strict';
// [FORK] Aviso de conquista (docs/GUIA-NOTIFICACOES-PLAN.md). O conteúdo chega no hash da URL (achievement-toast.js
// buildToastPayload) e as opções vêm de settings: estilo, troféu, posição da raridade, cabeçalho, descrição, nome na
// cor do troféu, barra de tempo e som por troféu.
try {
  const data = JSON.parse(decodeURIComponent(location.hash.slice(1)));
  const settings = data.settings || {};
  const body = document.body;
  const $ = id => document.getElementById(id);
  const t = (k, p) => window.FORK_I18N ? window.FORK_I18N.t(k, p) : String(k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)); // esta janela não carrega o dicionário: os valores entram aqui
  const STYLES = ['card', 'xbox', 'glass', 'compact'];
  const TROPHIES = ['bronze', 'silver', 'gold', 'platinum'];
  const TROPHY_LABEL = { bronze: t('Bronze'), silver: t('Prata'), gold: t('Ouro'), platinum: t('Platina') };
  const CUP = '<path d="M6 3h12v5a6 6 0 0 1-12 0V3zm12 2h3v2.5A3.5 3.5 0 0 1 17.5 11H17V5zM6 5H3v2.5A3.5 3.5 0 0 0 6.5 11H7V5h-1zm5 10h2v4h3v2H8v-2h3v-4z"/>';
  const trophySvg = t => t === 'platinum'
    ? `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#24477f"/><circle cx="24" cy="24" r="21" fill="none" stroke="url(#gPlatinum)" stroke-width="2.5"/><path d="M24 7l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L24 30.6l-9.3 4.9 1.8-10.3L9 17.9l10.4-1.5z" fill="url(#gPlatinum)"/><g transform="translate(17 15) scale(.58)" fill="#24477f">${CUP}</g></svg>`
    : `<svg viewBox="0 0 24 24" aria-hidden="true" fill="url(#g${t[0].toUpperCase()}${t.slice(1)})">${CUP}</svg>`;
  const pctText = r => (r == null || !Number.isFinite(Number(r)) ? '' : `${Number(r).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
  const okIcon = src => /^(bsfile:|https:\/\/(?:shared\.cloudflare\.steamstatic\.com|cdn\.cloudflare\.steamstatic\.com|avatars\.(?:cloudflare\.|akamai\.|fastly\.)?steamstatic\.com|media\.retroachievements\.org)\/)/.test(src || '');

  function layout() {
    const style = settings.toastStyle === 'playnite' ? 'card' : (STYLES.includes(settings.toastStyle) ? settings.toastStyle : 'card');
    const pos = String(settings.toastPosition || 'bottom-right');
    body.classList.add(style, pos.startsWith('top') ? 'pos-top' : 'pos-bottom', pos.endsWith('left') ? 'pos-left' : pos.endsWith('center') ? 'pos-center' : 'pos-right');
    if (style === 'xbox' && /^#[0-9a-f]{6}$/i.test(settings.toastAccent || '')) body.style.setProperty('--accent', settings.toastAccent);
    body.classList.toggle('no-timebar', settings.toastTimeBar === false);
    body.style.setProperty('--dur', `${Math.max(3, Math.min(15, Number(data.seconds || settings.toastSeconds) || 6))}s`);
    document.documentElement.style.zoom = String(Math.max(0.75, Math.min(1.5, Number(settings.toastScale || 100) / 100)));
  }
  // símbolos nomeados de aviso genérico (o padrão é o sino)
  const GLYPHS = {
    // jogo novo nas pastas: controle com um "+" no canto
    'new-game': '<rect x="2" y="9" width="16" height="10" rx="4"/><path d="M6.5 12v4M4.5 14h4"/><circle cx="12.5" cy="13" r="1" fill="currentColor"/><circle cx="14.5" cy="15" r="1" fill="currentColor"/><path d="M20 2.5v6M17 5.5h6"/>'
  };

  function showIcon(src, symbolSvg, onError) {
    const sym = $('symbol');
    if (symbolSvg && sym) sym.innerHTML = symbolSvg;
    if (!okIcon(src)) return;
    const icon = $('icon');
    icon.onload = () => { icon.style.display = 'block'; if (sym) sym.style.display = 'none'; };
    if (typeof onError === 'function') icon.onerror = onError;
    icon.src = src;
  }

  function playChime(trophy, volPct) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const v = Math.max(0, Math.min(1, Number(volPct || 0) / 100));
    if (v <= 0.01) return;
    const ctx = new AC();
    const note = (freq, start, dur, gainPeak, type = 'sine') => {
      const t = ctx.currentTime + start;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gainPeak * v, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.04);
    };
    if (trophy === 'platinum') {
      note(523.25, 0.02, 0.28, 0.14);
      note(659.25, 0.11, 0.30, 0.15);
      note(783.99, 0.20, 0.34, 0.16);
      note(1046.50, 0.30, 0.72, 0.18, 'triangle');
      note(523.25, 0.30, 0.72, 0.08);
    } else if (trophy === 'gold') {
      note(587.33, 0.02, 0.30, 0.14);
      note(880.00, 0.11, 0.34, 0.16);
      note(1174.66, 0.21, 0.68, 0.16, 'triangle');
      note(1760.00, 0.28, 0.58, 0.09);
    } else if (trophy === 'silver') {
      note(523.25, 0.02, 0.24, 0.15);
      note(783.99, 0.11, 0.46, 0.16);
      note(1046.50, 0.15, 0.38, 0.07);
    } else {
      note(493.88, 0.02, 0.22, 0.15);
      note(739.99, 0.11, 0.44, 0.16);
      note(987.77, 0.13, 0.36, 0.06);
    }
    setTimeout(() => { try { ctx.close(); } catch {} }, 1600);
  }
  // Som: o da conquista secreta (se ligado) ganha do som do troféu; som próprio (arquivo ou embutido) ganha do tema.
  function playSound(trophy, hidden) {
    if (!settings.toastSound || data.mute) return;
    const vol = Math.max(0, Math.min(1, Number(settings.toastVolume || 0) / 100));
    const play = (url, delay) => { const audio = new Audio(url); audio.volume = vol; setTimeout(() => audio.play().catch(e => console.warn('[fork:achievement-toast] Áudio:', e.message)), delay); };
    const builtin = name => new URL('sounds/' + name + '.wav', location.href).href;
    const pick = (hidden && settings.toastSecretSound) || (settings.trophySounds && settings.trophySounds[trophy]) || '';
    if (/^bsfile:/.test(pick)) play(pick, 250);
    else if (/^builtin:(Common|Uncommon|Rare|Ultra-Rare|Capstone)$/.test(pick)) play(builtin(pick.slice(8)), 250);
    else if (settings.toastSoundPack === 'orbital') play(builtin({ platinum: 'Capstone', gold: 'Ultra-Rare', silver: 'Rare', bronze: 'Common' }[trophy]), 350);
    else setTimeout(() => { try { playChime(trophy, settings.toastVolume); } catch (e) { console.warn('[fork:achievement-toast] Chime:', e.message); } }, 180);
  }

  layout();
  document.body.classList.toggle('small-notif', !!(data.friend || data.sessionSummary || data.generic)); // só a conquista usa o cartão grande
  // [FORK] Amigos da Steam (fatia B): avatar no lugar do ícone; ao lado, a capa do jogo (começou a jogar) ou o ícone da Steam (ficou online).
  const STEAM_SVG = '<svg class="friend-steam" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-9.96 9.04l5.35 2.21a2.83 2.83 0 0 1 1.6-.49l2.39-3.46v-.05a3.78 3.78 0 1 1 3.78 3.78h-.09l-3.4 2.43a2.84 2.84 0 0 1-5.62.56L2.3 14.4A10 10 0 1 0 12 2Zm-4.24 15.17-1.22-.5a2.13 2.13 0 1 0 1.17-2.9l1.26.52a1.57 1.57 0 1 1-1.2 2.9Zm9.5-7.4a2.52 2.52 0 1 0-2.52 2.52 2.52 2.52 0 0 0 2.52-2.52Zm-4.4 0a1.89 1.89 0 1 1 1.89 1.89 1.89 1.89 0 0 1-1.9-1.89Z"/></svg>';
  if (data.friend) {
    body.classList.add('friend-notif', data.friend === 'jogando' ? 'friend-playing' : 'friend-online');
    $('label').textContent = data.friend === 'jogando' ? t('Amigo começou a jogar') : t('Amigo ficou online');
    $('name').textContent = String(data.name || t('Amigo da Steam'));
    $('description').textContent = data.friend === 'jogando' ? String(data.game || t('Jogando')) : t('Online na Steam');
    const showFriendInitials = () => {
      const parts = String(data.name || '').trim().split(/\s+/).filter(Boolean);
      let h = 0;
      for (const c of String(data.id || data.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const pic = document.querySelector('.pic');
      pic.classList.add('friend-ini', 'fkf-g' + ((h % 8) + 1));
      pic.textContent = ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
    };
    showIcon(data.avatar || '', '<circle cx="12" cy="8" r="4" fill="currentColor" stroke="none"/><path d="M4 21a8 8 0 0 1 16 0z" fill="currentColor" stroke="none"/>', showFriendInitials);
    // Sem foto: iniciais sobre o gradiente do painel de amigos (mesma conta do console-friends.js), não o ícone genérico.
    if (!okIcon(data.avatar)) showFriendInitials();
    const side = $('tro');
    if (data.friend === 'jogando' && okIcon(data.cover)) {
      const img = document.createElement('img');
      img.className = 'friend-cover';
      img.alt = '';
      img.onerror = () => { side.innerHTML = STEAM_SVG; };
      img.src = data.cover;
      side.appendChild(img);
    } else side.innerHTML = STEAM_SVG;
  } else if (data.sessionSummary || data.generic) {
    body.classList.add(data.sessionSummary ? 'session-summary' : 'generic-notif');
    $('label').textContent = data.sessionSummary ? t('Sessão encerrada') : String(data.title || 'Orbitals');
    $('name').textContent = data.sessionSummary ? String(data.title || t('Jogo')) : String(data.name || t('Notificação'));
    $('description').textContent = data.sessionSummary
      ? t('Tempo: {tempo}  ·  Conquistas: {c}  ·  Capturas: {cap}', { tempo: data.durationText || '0m', c: data.achievementsText || '0', cap: data.capturesText || '0' })
      : String(data.description || '');
    showIcon(/^bsfile:/.test(data.icon || '') ? data.icon : '', data.sessionSummary
      ? '<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/>'
      : (GLYPHS[data.glyph] || '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'));
  } else {
    const trophy = TROPHIES.includes(data.trophy) ? data.trophy : (data.complete ? 'platinum' : 'bronze');
    const rarityPos = ['right', 'under', 'hidden'].includes(settings.toastRarityPos) ? settings.toastRarityPos : (settings.toastRarity === false ? 'hidden' : 'right');
    body.classList.add(`t-${trophy}`, `rar-${rarityPos}`);
    if (data.complete) body.classList.add('complete');
    body.classList.toggle('no-tiercolor', settings.toastTierColor === false);
    body.classList.toggle('no-desc', settings.toastDescription === false);
    const head = [settings.toastHeader === false ? '' : (data.complete ? t('Platina desbloqueada') : t('Conquista desbloqueada')), settings.toastGameName === false || data.complete || body.classList.contains('compact') ? '' : String(data.title || '')].filter(Boolean).join(' · ');
    body.classList.toggle('no-header', !head);
    $('label').textContent = head;
    $('name').textContent = data.complete ? String(data.title || t('Jogo completo')) : String(data.name || t('Conquista'));
    $('description').textContent = data.complete
      ? (data.total > 0 ? t('Você desbloqueou as {n} conquistas do jogo.', { n: data.total }) : t('Você desbloqueou todas as conquistas do jogo.'))
      : String(data.description || '');
    const pct = data.complete ? '' : pctText(data.rarity);
    $('tro').innerHTML = trophySvg(trophy) + (pct ? `<span class="pc">${pct}</span>` : '');
    $('under').innerHTML = trophySvg(trophy) + `<span>${TROPHY_LABEL[trophy]}${pct ? ` · ${pct} dos jogadores` : ''}</span>`;
    showIcon(data.icon);
    playSound(trophy, !!data.hidden);
  }
} catch (error) { console.warn('[fork:achievement-toast]', error.message); }

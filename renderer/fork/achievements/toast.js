'use strict';
try {
  const data = JSON.parse(decodeURIComponent(location.hash.slice(1)));
  const settings = data.settings || {};
  const body = document.body;
  const ALLOWED_STYLES = ['playnite', 'xbox', 'glass', 'compact'];

  function playXboxChime(tier, volPct) {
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
    if (tier === 'complete') {
      note(523.25, 0.02, 0.28, 0.14);
      note(659.25, 0.11, 0.30, 0.15);
      note(783.99, 0.20, 0.34, 0.16);
      note(1046.50, 0.30, 0.72, 0.18, 'triangle');
      note(523.25, 0.30, 0.72, 0.08);
    } else if (tier === 'rare' || tier === 'ultra') {
      note(587.33, 0.02, 0.30, 0.14);
      note(880.00, 0.11, 0.34, 0.16);
      note(1174.66, 0.21, 0.68, 0.16, 'triangle');
      note(1760.00, 0.28, 0.58, 0.09);
    } else {
      note(493.88, 0.02, 0.22, 0.15);
      note(739.99, 0.11, 0.44, 0.16);
      note(987.77, 0.13, 0.36, 0.06);
    }
    setTimeout(() => { try { ctx.close(); } catch {} }, 1600);
  }

  if (data.sessionSummary) {
    body.classList.add(ALLOWED_STYLES.includes(settings.toastStyle) ? settings.toastStyle : 'playnite', 'session-summary');
    if (/^#[0-9a-f]{6}$/i.test(settings.toastAccent || '')) body.style.setProperty('--accent', settings.toastAccent);
    document.documentElement.style.zoom = String(Math.max(0.75, Math.min(1.5, Number(settings.toastScale || 100) / 100)));
    document.getElementById('label').textContent = 'Sessão encerrada';
    document.getElementById('name').textContent = String(data.title || 'Jogo');
    document.getElementById('description').textContent = `Tempo: ${data.durationText || '0m'}  ·  Conquistas: ${data.achievementsText || '0'}  ·  Capturas: ${data.capturesText || '0'}`;
    document.getElementById('game').textContent = 'Resumo salvo na Central de Notificações';
    document.getElementById('rarity').textContent = '';
    const sym = document.getElementById('symbol');
    if (sym) sym.innerHTML = '<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/>';
    if (/^bsfile:/.test(data.icon || '')) {
      const icon = document.getElementById('icon'); icon.onload = () => { icon.style.display = 'block'; if (sym) sym.style.display = 'none'; }; icon.src = data.icon;
    }
  } else if (data.generic) {
    body.classList.add(ALLOWED_STYLES.includes(settings.toastStyle) ? settings.toastStyle : 'playnite', 'generic-notif');
    if (/^#[0-9a-f]{6}$/i.test(settings.toastAccent || '')) body.style.setProperty('--accent', settings.toastAccent);
    document.documentElement.style.zoom = String(Math.max(0.75, Math.min(1.5, Number(settings.toastScale || 100) / 100)));
    document.getElementById('label').textContent = String(data.title || 'Orbitals');
    document.getElementById('name').textContent = String(data.name || 'Notificação');
    document.getElementById('description').textContent = String(data.description || '');
    document.getElementById('game').textContent = '';
    document.getElementById('rarity').textContent = '';
    const sym = document.getElementById('symbol');
    if (sym) sym.innerHTML = '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>';
    if (/^bsfile:/.test(data.icon || '')) {
      const icon = document.getElementById('icon'); icon.onload = () => { icon.style.display = 'block'; if (sym) sym.style.display = 'none'; }; icon.src = data.icon;
    }
  } else {
    const rare = data.rarity != null && data.rarity < 10;
    const ultra = data.rarity != null && data.rarity < 5;
    const uncommon = data.rarity != null && data.rarity < 50;
    const tierKey = data.complete ? 'complete' : ultra ? 'ultra' : rare ? 'rare' : uncommon ? 'uncommon' : 'common';
    const tierCfg = (settings.tierStyles && settings.tierStyles[tierKey]) || {};
    const styleCls = ALLOWED_STYLES.includes(tierCfg.style) ? tierCfg.style : (ALLOWED_STYLES.includes(settings.toastStyle) ? settings.toastStyle : 'playnite');
    const accent = /^#[0-9a-f]{6}$/i.test(tierCfg.accent || '') ? tierCfg.accent : (/^#[0-9a-f]{6}$/i.test(settings.toastAccent || '') ? settings.toastAccent : '');

    body.classList.add(styleCls);
    body.classList.toggle('complete', !!data.complete);
    body.classList.toggle('rare', !data.complete && rare);
    body.classList.toggle('ultra', !data.complete && ultra);
    body.classList.toggle('hide-game', settings.toastGameName === false);
    body.classList.toggle('hide-description', settings.toastDescription === false);
    body.classList.toggle('hide-rarity', settings.toastRarity === false);
    if (accent) body.style.setProperty('--accent', accent);
    document.documentElement.style.zoom = String(Math.max(0.75, Math.min(1.5, Number(settings.toastScale || 100) / 100)));
    document.getElementById('name').textContent = data.complete ? 'Todas as conquistas desbloqueadas' : String(data.name || 'Conquista');
    document.getElementById('description').textContent = data.complete ? 'Você conquistou tudo. Parabéns por essa jornada.' : String(data.description || '');
    document.getElementById('game').textContent = String(data.title || '');
    document.getElementById('rarity').textContent = data.rarity == null ? '' : `${Number(data.rarity).toLocaleString('pt-BR')}%`;
    document.getElementById('label').textContent = data.complete ? 'Jogo 100% concluído' : ultra ? 'Conquista ultrarrara desbloqueada' : rare ? 'Conquista rara desbloqueada' : 'Conquista desbloqueada';
    if (/^(bsfile:|https:\/\/(?:shared\.cloudflare\.steamstatic\.com|cdn\.cloudflare\.steamstatic\.com|media\.retroachievements\.org)\/)/.test(data.icon || '')) {
      const icon = document.getElementById('icon'); icon.onload = () => { icon.style.display = 'block'; document.getElementById('symbol').style.display = 'none'; }; icon.src = data.icon;
    }
    if (settings.toastSound) {
      const vol = Math.max(0, Math.min(1, Number(settings.toastVolume || 0) / 100));
      if (tierCfg.customSound && /^bsfile:/.test(tierCfg.customSound)) {
        const audio = new Audio(tierCfg.customSound);
        audio.volume = vol;
        setTimeout(() => audio.play().catch(error => console.warn('[fork:achievement-toast] Custom audio:', error.message)), 250);
      } else if (settings.toastSoundPack === 'orbital') {
        const wavName = { complete: 'Capstone', ultra: 'Ultra-Rare', rare: 'Rare', uncommon: 'Uncommon', common: 'Common' }[tierKey];
        const audio = new Audio(new URL('sounds/' + wavName + '.wav', location.href).href);
        audio.volume = vol;
        setTimeout(() => audio.play().catch(error => console.warn('[fork:achievement-toast] Audio:', error.message)), 350);
      } else {
        setTimeout(() => { try { playXboxChime(tierKey, settings.toastVolume); } catch (error) { console.warn('[fork:achievement-toast] Chime:', error.message); } }, 180);
      }
    }
  }
} catch (error) { console.warn('[fork:achievement-toast]', error.message); }

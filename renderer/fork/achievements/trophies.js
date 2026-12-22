'use strict';
// [FORK] Vitrine de troféus e ícone da plataforma, usados pelas Conquistas do Desktop e do Console
// (docs/CONQUISTAS-NUVEM-PLAN.md, fatia 2). Só monta HTML: quem chama põe na tela. CSS em trophies.css.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k.other || k).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m)));
  const loc = () => (root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');
  const num = n => Math.max(0, Number(n) || 0).toLocaleString(loc());

  // borda, meio escuro, corpo, luz, sombra
  const METAL = {
    platinum: ['#5b8fb0', '#9fd4ee', '#e3f6ff', '#ffffff', '#24506e'],
    gold: ['#9a6207', '#f0b429', '#ffe08a', '#fff8dc', '#5e3a02'],
    silver: ['#69717f', '#b4bdca', '#e6ebf2', '#ffffff', '#3b424e'],
    bronze: ['#7c3f1c', '#c9794a', '#f2b48a', '#ffe6d3', '#4a230d']
  };
  let serial = 0; // id de gradiente repetido some quando a primeira cópia está escondida

  function trophySvg(tier) {
    const [edge, mid, body, light, dark] = METAL[tier] || METAL.bronze;
    const id = `fkt${++serial}`;
    const plat = tier === 'platinum';
    return `<svg class="fkt-cup" viewBox="0 0 120 132" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${edge}"/><stop offset=".2" stop-color="${mid}"/><stop offset=".38" stop-color="${light}"/><stop offset=".55" stop-color="${body}"/><stop offset=".8" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></linearGradient>
        <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${body}"/><stop offset="1" stop-color="${edge}"/></linearGradient>
        <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${dark}" stop-opacity=".62"/></linearGradient>
      </defs>
      <path d="M31 24H14c-2 22 7 36 25 39M89 24h17c2 22-7 36-25 39" stroke="url(#${id}h)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M28 14h64c0 34-8 60-32 66-24-6-32-32-32-66z" fill="url(#${id}b)"/>
      <path d="M28 14h64c0 34-8 60-32 66-24-6-32-32-32-66z" fill="url(#${id}s)"/>
      <ellipse cx="60" cy="14" rx="32" ry="6.5" fill="${body}"/><ellipse cx="60" cy="14.8" rx="26.5" ry="4.4" fill="${dark}" opacity=".72"/>
      <path d="M38 25c1 20 5 34 13 42" stroke="${light}" stroke-width="4" stroke-linecap="round" opacity=".7"/>
      ${plat
    ? `<path d="M60 26l5.6 12 13.1 1.6-9.7 9 2.5 13L60 55.300l-11.5 6.3 2.5-13-9.7-9L54.4 38z" fill="${light}" stroke="${dark}" stroke-opacity=".45" stroke-width="1.4" stroke-linejoin="round"/>`
    : `<path d="M60 31l4 8.5 9.3 1.2-6.8 6.4 1.7 9.2-8.2-4.5-8.2 4.5 1.7-9.2-6.8-6.4 9.3-1.200z" fill="${dark}" opacity=".5"/>`}
      <path d="M54 79h12l3 17H51z" fill="url(#${id}b)"/><path d="M54 79h12l1 6H53z" fill="${dark}" opacity=".42"/>
      <rect x="42" y="95" width="36" height="9" rx="3" fill="url(#${id}b)"/>
      <path d="M36 104h48l5 18a3 3 0 0 1-3 4H34a3 3 0 0 1-3-4z" fill="url(#${id}b)"/><path d="M36 104h48l5 18a3 3 0 0 1-3 4H34a3 3 0 0 1-3-4z" fill="url(#${id}s)"/>
      <rect x="47" y="111" width="26" height="7" rx="2" fill="${light}" opacity=".62"/>
    </svg>`;
  }

  const levelTier = level => (level >= 600 ? 'platinum' : level >= 300 ? 'gold' : level >= 100 ? 'silver' : 'bronze');
  function levelSvg(tier) {
    const [edge, mid, body, light, dark] = METAL[tier];
    const id = `fkt${++serial}`;
    return `<svg viewBox="0 0 64 72" fill="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".35" stop-color="${body}"/><stop offset=".7" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></linearGradient></defs>
      <path d="M32 2l28 16v36L32 70 4 54V18z" fill="url(#${id})"/><path d="M32 9l22 12.500v29L32 63 10 50.500v-29z" fill="${dark}"/><path d="M32 9l22 12.500v29L32 63z" fill="#000" opacity=".18"/></svg>`;
  }

  /** Platina grande e os três metais. tiers: { platinum, gold, silver, bronze }. */
  function cabinetHtml(tiers) {
    const src = tiers || {};
    const meta = {
      platinum: [t('Platina'), t('Jogos 100% concluídos')],
      gold: [t('Ouro'), t('Menos de 10% têm')],
      silver: [t('Prata'), t('De 10% a 30% têm')],
      bronze: [t('Bronze'), t('30% ou mais têm')]
    };
    return `<div class="fkt-cabinet" role="list" aria-label="${esc(t('Troféus por raridade'))}">${Object.keys(meta).map(tier => {
      const n = Math.max(0, Number(src[tier]) || 0);
      return `<div class="fkt-card is-${tier}${n ? '' : ' is-zero'}" role="listitem" data-trophy="${tier}">${trophySvg(tier)}<div class="fkt-copy"><strong>${num(n)}</strong><span>${esc(meta[tier][0])}</span><small>${esc(meta[tier][1])}</small></div></div>`;
    }).join('')}</div>`;
  }

  /** Nível de caçador com a barra. level: o objeto de hunterLevel (main/fork/achievement-extras.js). */
  function levelHtml(level) {
    if (!level || !(Number(level.level) >= 1)) return '';
    const n = Math.floor(Number(level.level));
    const pct = Math.max(0, Math.min(100, Number(level.percent) || 0));
    const need = Math.max(0, Number(level.need) || 0);
    const text = need
      ? t({ one: 'Falta {n} ponto para o nível {nivel}', other: 'Faltam {n} pontos para o nível {nivel}' }, { n: Math.max(0, need - (Number(level.into) || 0)), nivel: n + 1 })
      : t('Nível máximo');
    const rule = t('Bronze vale 15 pontos, Prata 30, Ouro 90 e Platina 300.');
    return `<section class="fkt-level" aria-label="${esc(t('Nível de caçador'))}" title="${esc(rule)}">
      <span class="fkt-badge">${levelSvg(levelTier(n))}<b>${n}</b></span>
      <div class="fkt-level-main">
        <div class="fkt-level-head"><strong>${esc(t('Nível de caçador'))}</strong><span>${esc(t('{n} pontos', { n: num(level.points) }))}</span></div>
        <div class="fkt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(text)}"><span style="width:${pct}%"></span></div>
        <small>${esc(text)}</small>
      </div></section>`;
  }

  // ---------- plataforma ----------
  const PROVIDER_LOGO = { steam: 'steam', epic: 'epic', gog: 'gog', ea: 'ea', ubisoft: 'ubisoft', xbox: 'xboxpc', battlenet: 'battlenet', rpcs3: 'ps3', xenia: 'x360' };
  /** Id do logo de fork/logos para a fonte das conquistas; o que não é loja usa a plataforma do jogo na biblioteca. */
  function logoIdOf(item) {
    const provider = String((item && item.provider) || '').toLowerCase();
    if (PROVIDER_LOGO[provider]) return PROVIDER_LOGO[provider];
    const shelf = String((item && item.shelfId) || '').toLowerCase();
    return shelf && shelf !== 'pc' && shelf !== 'all' ? shelf : provider === 'local' ? 'local' : 'pc';
  }
  /** Ícone da plataforma. platLogo resolve o arquivo; o nome fica no alt e volta como texto se a imagem falhar. */
  function platformHtml(item, platLogo = (root.FORK_CONSOLE || root.FORK_LAYOUT_RECOMP_HUB || {})[root.FORK_CONSOLE ? 'platLogo' : 'platLogoOf']) {
    const name = String((item && item.provider) || '');
    const src = typeof platLogo === 'function' ? platLogo(logoIdOf(item)) : '';
    return src ? `<img class="fkt-plat" src="${esc(src)}" alt="${esc(name)}" title="${esc(name)}" decoding="async">` : esc(name);
  }
  // Ícone que não baixou vira o troféu da conquista, e logo que falhou vira o nome. Uma vez por imagem.
  function watchImages(host, fallbackIcon) {
    host.querySelectorAll('img.fkt-plat, img[data-ach-icon]').forEach(img => img.addEventListener('error', () => {
      if (img.dataset.achIcon) img.insertAdjacentHTML('afterend', fallbackIcon(img.dataset.achIcon));
      else img.insertAdjacentText('afterend', img.alt);
      img.remove();
    }, { once: true }));
  }

  const api = { cabinetHtml, levelHtml, levelTier, logoIdOf, platformHtml, watchImages, trophySvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_TROPHIES = api;
})(typeof window !== 'undefined' ? window : globalThis);

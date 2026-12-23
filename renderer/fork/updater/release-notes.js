'use strict';
// [FORK] Novidades de uma versão: cada item do CHANGELOG ("**Título:** explicação") vira um ícone do tipo (Novo, Melhoria,
// Correção) ligado aos outros por uma linha, com o título e só a primeira frase. O resto da explicação e o print do
// como-funciona/<versão>.json aparecem em "Ver detalhes" (pedido do dono, 23/12/2026). Bilíngue: ver FIG_BASE.

(function (root) {
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escDefault = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]);

  // Rótulo do tipo no idioma da pessoa; as chaves literais em t() ficam aqui para a régua do idioma.
  const t = (k, p) => (root && root.FORK_I18N ? root.FORK_I18N.t(k, p) : p ? k.replace(/\{(\w+)\}/g, (m, n) => (n in p ? p[n] : m)) : k);
  const kindLabel = kind => (kind === 'new' ? t('Novo') : kind === 'fix' ? t('Correção') : t('Melhoria'));

  const RX_FIX = /\b(corrig\w*|consert\w*|bug|falha\w*|erro\b|volta(m)? a\b|deixa(m)? de (travar|falhar|sumir)|n[aã]o (trava|quebra|some|falha)\w* mais|nunca mais|fim d[aoe]s?\b|sem (borda|travar))/i;
  const RX_NEW = /\b(nov[oa]s?\b|novidade|ganh(a|am|ou)\b|adicionad\w*|chega(m)?\b|estreia|passa(m)? a ter|agora (d[aá]|mostra|tem|funciona|aparece|traz))/i;

  // "Correções", "Novidades", "Melhorias": o cabeçalho da seção decide o tipo quando o texto não decide.
  function kindFromHeading(heading) {
    const h = String(heading || '').toLowerCase();
    if (/corre[cç]/.test(h) && /melhori/.test(h)) return 'mixed';
    if (/corre[cç]/.test(h)) return 'fix';
    if (/melhori/.test(h)) return 'improve';
    if (/^novidades?$|^novo|^nova/.test(h)) return 'new';
    return '';
  }

  function inferKind(title, body, heading) {
    const byHeading = kindFromHeading(heading);
    const text = `${title || ''} ${body || ''}`;
    if (byHeading === 'mixed') return RX_FIX.test(text) ? 'fix' : 'improve';
    if (byHeading) return byHeading;
    if (RX_FIX.test(text)) return 'fix';
    if (RX_NEW.test(text)) return 'new';
    return 'improve';
  }

  // "**Título:** explicação" -> { title: 'Título', body: 'explicação' }. Sem negrito no começo: só body.
  function parseNoteItem(raw, heading) {
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    let title = '';
    let body = s;
    const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(s);
    if (m) {
      title = m[1].trim().replace(/[:.]\s*$/, '').trim();
      body = m[2].replace(/^[:.\-–—]\s*/, '').trim();
      // a explicação vira frase própria, embaixo do título: começa com maiúscula
      body = body.replace(/^([a-zà-ú])/, c => c.toUpperCase());
    }
    return { title, body, kind: inferKind(title, body, heading) };
  }

  function inlineHtml(s, esc) {
    let out = esc(String(s || ''));
    out = out.replace(/\*\*([^*]+)\*\*/g, '<span class="fk-rn-em">$1</span>');
    out = out.replace(/\*([^*\s][^*]*)\*/g, '$1');
    out = out.replace(/`([^`]+)`/g, '<code class="fk-rn-code">$1</code>');
    return out;
  }

  // ---------- Como funciona: print do app ligado ao tópico pelo título ----------
  // Manifesto em renderer/fork/updater/como-funciona/<versão>.json: { "topicos": { "<título>": { "imagem", "legenda" } } }.
  // Título casa sem caixa, espaço ou dois pontos finais; imagem em como-funciona/<versão>/.
  // Inglês (M8): "en": { "topicos": {...} } com os títulos do CHANGELOG.en.md; em en valem os dois mapas. Sem en, pt.
  const FIG_BASE = 'fork/updater/como-funciona';
  const RX_VERSION = /^[0-9A-Za-z.+-]+$/;
  const RX_FILE = /^[0-9A-Za-z._-]+\.(webp|jpe?g|png)$/i;
  const normTitle = t => String(t || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().replace(/[:.]\s*$/, '').trim().toLowerCase();
  const curLang = () => { try { return root && root.FORK_I18N ? root.FORK_I18N.current() : 'pt'; } catch { return 'pt'; } };

  // manifesto -> { títuloNormalizado: { src, caption } }. Entrada inválida some sem erro.
  function resolveFigures(manifest, version, base = FIG_BASE, lang = curLang()) {
    const out = {};
    const v = String(version || '').replace(/^v/i, '');
    const ok = o => o && typeof o === 'object';
    const pt = ok(manifest) && ok(manifest.topicos) ? manifest.topicos : null;
    const en = lang === 'en' && ok(manifest) && ok(manifest.en) && ok(manifest.en.topicos) ? manifest.en.topicos : null;
    if (!RX_VERSION.test(v) || !(pt || en)) return out;
    for (const [title, val] of [...Object.entries(pt || {}), ...Object.entries(en || {})]) {
      const file = val && typeof val === 'object' ? val.imagem : val;
      if (!normTitle(title) || !RX_FILE.test(String(file || ''))) continue;
      out[normTitle(title)] = { src: `${base}/${v}/${file}`, caption: val && typeof val.legenda === 'string' ? val.legenda.trim() : '' };
    }
    return out;
  }

  function figureForTitle(figures, title) {
    return (figures && title && figures[normTitle(title)]) || null;
  }

  function figureHtml(fig, title, esc) {
    if (!fig) return '';
    const alt = fig.caption || `Como funciona: ${title}`;
    return `<figure class="fk-rn-fig"><img class="fk-rn-img" src="${esc(fig.src)}" alt="${esc(alt)}" loading="lazy" decoding="async">${fig.caption ? `<figcaption class="fk-rn-cap">${esc(fig.caption)}</figcaption>` : ''}</figure>`;
  }

  // Cache por versão. null = não tem manifesto (ou falhou): o tópico segue sem imagem.
  const figCache = Object.create(null);
  const figPending = Object.create(null);
  function readJson(url) {
    return new Promise(resolve => {
      try {
        const xhr = new XMLHttpRequest(); // XHR e não fetch: o renderer abre por file://
        xhr.open('GET', url, true);
        xhr.onload = () => { try { resolve(xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300) ? JSON.parse(xhr.responseText) : null); } catch { resolve(null); } };
        xhr.onerror = () => resolve(null);
        xhr.send();
      } catch { resolve(null); }
    });
  }
  function loadFigures(version) {
    const v = String(version || '').replace(/^v/i, '');
    if (!RX_VERSION.test(v) || typeof XMLHttpRequest === 'undefined') return Promise.resolve({});
    if (v in figCache) return Promise.resolve(figCache[v] || {});
    if (!figPending[v]) {
      figPending[v] = readJson(`${FIG_BASE}/${v}.json`).then(m => {
        const figs = resolveFigures(m, v);
        figCache[v] = Object.keys(figs).length ? figs : null;
        delete figPending[v];
        hydrate(v);
        return figs;
      });
    }
    return figPending[v];
  }
  // Lista já desenhada antes do manifesto chegar: acrescenta a figura nos tópicos que têm print.
  function hydrate(v) {
    const figs = figCache[v];
    if (!figs || typeof document === 'undefined') return;
    document.querySelectorAll(`.fk-rn-list[data-rn-ver="${v}"] > .fk-rn-item[data-rn-key]`).forEach(li => {
      if (li.querySelector('.fk-rn-fig')) return;
      const fig = figs[li.getAttribute('data-rn-key')];
      const t = li.querySelector('.fk-rn-title');
      if (fig) li.insertAdjacentHTML('beforeend', figureHtml(fig, t ? t.textContent : '', escDefault));
    });
  }

  const SV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  const KIND_ICON = {
    new: SV + '<path d="M12 4v5M12 15v5M4 12h5M15 12h5M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2"/></svg>',
    improve: SV + '<path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    fix: SV + '<path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  // Primeira frase na tela, o resto só em "Ver detalhes". Ponto de número ou de versão não termina frase.
  function splitLead(body) {
    const m = /^(.+?[.!?])\s+(?=\S)/.exec(String(body || ''));
    return m ? { lead: m[1], rest: body.slice(m[0].length) } : { lead: String(body || ''), rest: '' };
  }

  // "1.39.0-nightling.5" -> "Nightling 5"; "1.38.0" -> "Versão 1.38". base vai na linha pequena.
  function versionName(version) {
    const v = String(version || '').replace(/^v/i, '');
    const m = /^(\d+\.\d+)\.(\d+)(?:-nightling\.(\d+))?$/.exec(v);
    if (!m) return { name: t('Versão {v}', { v }), base: '' };
    const base = t('Versão {v}', { v: m[2] === '0' ? m[1] : `${m[1]}.${m[2]}` });
    return m[3] ? { name: `Nightling ${m[3]}`, base } : { name: base, base: '' };
  }

  function itemHtml(raw, heading, esc, figures) {
    const it = parseNoteItem(raw, heading);
    const { lead, rest } = splitLead(it.body);
    const icon = `<span class="fk-rn-ico" aria-hidden="true">${KIND_ICON[it.kind]}</span><span class="fk-rn-sr">${kindLabel(it.kind)}: </span>`;
    const title = it.title ? `<div class="fk-rn-title">${inlineHtml(it.title, esc)}</div>` : '';
    const desc = lead ? `<p class="fk-rn-desc">${inlineHtml(lead, esc)}${rest ? `<span class="fk-rn-more"> ${inlineHtml(rest, esc)}</span>` : ''}</p>` : '';
    const key = it.title ? ` data-rn-key="${esc(normTitle(it.title))}"` : '';
    return `<li class="fk-rn-item tone-${it.kind}"${key}>${icon}${title}${desc}${figureHtml(figureForTitle(figures, it.title), it.title, esc)}</li>`;
  }

  // sections: [{ heading, items }]; hideHeading: o da versão; version liga os prints; figures: mapa pronto (testes).
  function buildSectionsHtml(sections, { esc = escDefault, hideHeading = '', version = '', figures = null } = {}) {
    const ver = RX_VERSION.test(String(version || '').replace(/^v/i, '')) ? String(version).replace(/^v/i, '') : '';
    let figs = figures;
    if (!figs && ver) {
      figs = figCache[ver] || null;
      if (!(ver in figCache)) loadFigures(ver);
    }
    const secs = (Array.isArray(sections) ? sections : []).filter(s => s && Array.isArray(s.items) && s.items.length);
    const norm = t => String(t || '').trim().toLowerCase();
    return secs.map(sec => {
      const showHeading = sec.heading && norm(sec.heading) !== norm(hideHeading) && !/^novidades desta vers/.test(norm(sec.heading));
      return `
        <section class="fk-rn-sec">
          ${showHeading ? `<h4 class="fk-rn-head">${esc(sec.heading)}</h4>` : ''}
          <ul class="fk-rn-list"${ver ? ` data-rn-ver="${ver}"` : ''}>${sec.items.map(item => itemHtml(item, sec.heading, esc, figs)).join('')}</ul>
        </section>`;
    }).join('');
  }

  const api = { splitLead, versionName, parseNoteItem, inferKind, buildSectionsHtml, resolveFigures, figureForTitle, loadFigures };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FORK_RELEASE_NOTES = api;
})(typeof window !== 'undefined' ? window : null);

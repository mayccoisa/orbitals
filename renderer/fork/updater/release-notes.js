'use strict';
// [FORK] Novidades em tópicos: cada item do CHANGELOG ("**Título:** explicação") vira título e explicação de
// uma linha que abre com A, Enter ou clique, com o print do como-funciona/<versão>.json. Bilíngue: ver FIG_BASE.

(function (root) {
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escDefault = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]);

  const KIND_LABEL = { new: 'Novo', improve: 'Melhoria', fix: 'Correção' };
  // Rótulo do leitor de tela no idioma da pessoa; as chaves literais ficam aqui para a régua do idioma.
  const t = k => (root && root.FORK_I18N ? root.FORK_I18N.t(k) : k);
  const kindLabel = kind => (kind === 'new' ? t('Novo') : kind === 'fix' ? t('Correção') : t('Melhoria'));
  const ICONS = {
    // estrela de quatro pontas: novo
    new: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/>',
    // seta para cima: melhoria
    improve: '<path d="M12 19V6"/><path d="M6.5 11.5L12 6l5.5 5.5"/>',
    // chave inglesa: correção
    fix: '<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L4.5 16.5a1.8 1.8 0 0 0 2.5 2.5l5-5a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.1-.4-.4-2.1z"/>'
  };

  const RX_FIX = /\b(corrig\w*|consert\w*|bug|falha\w*|erro\b|volta(m)? a\b|deixa(m)? de (travar|falhar|sumir)|n[aã]o (trava|quebra|some|falha)\w* mais|nunca mais|fim d[aoe]s?\b|sem (borda|travar))/i;
  const RX_NEW = /\b(nov[oa]s?\b|novidade|ganh(a|am|ou)\b|adicionad\w*|chega(m)?\b|estreia|passa(m)? a ter|agora (d[aá]|mostra|tem|funciona|aparece|traz))/i;

  // "Correções", "Novidades", "Melhorias": o cabeçalho da seção decide o tipo quando o texto não decide.
  function kindFromHeading(heading) {
    const h = String(heading || '').toLowerCase();
    if (/corre[cç]/.test(h)) return 'fix';
    if (/melhori/.test(h)) return 'improve';
    if (/^novidades?$|^novo|^nova/.test(h)) return 'new';
    return '';
  }

  function inferKind(title, body, heading) {
    const byHeading = kindFromHeading(heading);
    if (byHeading) return byHeading;
    const text = `${title || ''} ${body || ''}`;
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

  function itemHtml(raw, heading, esc, figures) {
    const it = parseNoteItem(raw, heading);
    const ico = `<span class="fk-rn-ico" data-kind="${it.kind}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[it.kind]}</svg></span>`;
    const sr = `<span class="fk-rn-sr">${kindLabel(it.kind)}: </span>`;
    const titleHtml = it.title ? `<span class="fk-rn-title">${inlineHtml(it.title, esc)}</span>` : '';
    if (!it.body) {
      return `<li class="fk-rn-item"><div class="fk-rn-row">${ico}<span class="fk-rn-txt">${sr}${titleHtml}</span></div></li>`;
    }
    const key = it.title ? ` data-rn-key="${esc(normTitle(it.title))}"` : '';
    const fig = figureHtml(figureForTitle(figures, it.title), it.title, esc);
    return `<li class="fk-rn-item${fig ? ' has-fig' : ''}"${key}><button type="button" class="fk-rn-row fk-rn-btn${it.title ? '' : ' no-title'}" data-rn-toggle aria-expanded="false">${ico}<span class="fk-rn-txt">${sr}${titleHtml}<span class="fk-rn-desc">${inlineHtml(it.body, esc)}</span></span></button>${fig}</li>`;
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

  // A, Enter ou clique abre e fecha a explicação do tópico. Um ouvinte só, no documento: vale para o aviso
  // de atualização, o aviso depois de atualizar e o Registro de alterações, mesmo depois de re-render.
  let wired = false;
  function wire() {
    if (wired || typeof document === 'undefined') return;
    wired = true;
    document.addEventListener('click', e => {
      const btn = e.target && e.target.closest && e.target.closest('[data-rn-toggle]');
      if (!btn) return;
      const open = !btn.classList.contains('is-open');
      btn.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  wire();

  const api = { parseNoteItem, inferKind, buildSectionsHtml, resolveFigures, figureForTitle, loadFigures, wire, KIND_LABEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FORK_RELEASE_NOTES = api;
})(typeof window !== 'undefined' ? window : null);

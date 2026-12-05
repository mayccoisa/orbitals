'use strict';
// [FORK] Novidades da versão em tópicos (renderer/fork/updater/release-notes.js)
// Lê cada item do CHANGELOG ("**Título:** explicação") e devolve um tópico: título em negrito, explicação
// numa linha só (cortada com reticências) que abre por inteiro com A, Enter ou clique. Serve o aviso de
// atualização, o aviso depois de atualizar e o Registro de alterações do desktop. Funciona com as seções
// antigas (parágrafos longos) e com as novas (frase curta). Também exportado para os testes em node.

(function (root) {
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escDefault = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]);

  const KIND_LABEL = { new: 'Novo', improve: 'Melhoria', fix: 'Correção' };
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

  function itemHtml(raw, heading, esc) {
    const it = parseNoteItem(raw, heading);
    const ico = `<span class="fk-rn-ico" data-kind="${it.kind}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[it.kind]}</svg></span>`;
    const sr = `<span class="fk-rn-sr">${KIND_LABEL[it.kind]}: </span>`;
    const titleHtml = it.title ? `<span class="fk-rn-title">${inlineHtml(it.title, esc)}</span>` : '';
    if (!it.body) {
      return `<li class="fk-rn-item"><div class="fk-rn-row">${ico}<span class="fk-rn-txt">${sr}${titleHtml}</span></div></li>`;
    }
    return `<li class="fk-rn-item"><button type="button" class="fk-rn-row fk-rn-btn${it.title ? '' : ' no-title'}" data-rn-toggle aria-expanded="false">${ico}<span class="fk-rn-txt">${sr}${titleHtml}<span class="fk-rn-desc">${inlineHtml(it.body, esc)}</span></span></button></li>`;
  }

  // sections: [{ heading, items: [string] }]. hideHeading: título da seção que já está no topo (o da versão).
  function buildSectionsHtml(sections, { esc = escDefault, hideHeading = '' } = {}) {
    const secs = (Array.isArray(sections) ? sections : []).filter(s => s && Array.isArray(s.items) && s.items.length);
    const norm = t => String(t || '').trim().toLowerCase();
    return secs.map(sec => {
      const showHeading = sec.heading && norm(sec.heading) !== norm(hideHeading) && !/^novidades desta vers/.test(norm(sec.heading));
      return `
        <section class="fk-rn-sec">
          ${showHeading ? `<h4 class="fk-rn-head">${esc(sec.heading)}</h4>` : ''}
          <ul class="fk-rn-list">${sec.items.map(item => itemHtml(item, sec.heading, esc)).join('')}</ul>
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

  const api = { parseNoteItem, inferKind, buildSectionsHtml, wire, KIND_LABEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FORK_RELEASE_NOTES = api;
})(typeof window !== 'undefined' ? window : null);

'use strict';
// [FORK] Teclado na tela do Console (Renomear jogo e busca de imagens). Um componente só para as duas telas: muda o
// título e o botão de ação. Cursor visível na posição de inserção (LB/RB movem; no PC o teclado físico digita, apaga e move), Apagar remove o caractere antes do
// cursor, Maiúsculas por tecla e por LT. Padrão minúsculo, com maiúscula automática enquanto não há texto antes do
// cursor. O estado é puro (create/apply/upper, testados em tests/fork/console-osk.test.js); mount liga ao DOM.
// Medidas: docs/CONSOLE-ESCALA-TIPOGRAFIA.md (teclas de 84px em 1080, mínimo 52px), unidade --fku do painel.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(typeof k === 'object' ? (p && p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && x in p ? p[x] : m)); // [FORK] idioma: util/i18n.js (sem ele, pt com parâmetros)
  const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM,.-'];
  const WEB = { 'Ç': '/', ',': '_' }; // endereço de site: teclas que faltam no lugar das que não se usam
  const MAX = 120;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isLetter = ch => /\p{L}/u.test(ch);

  // ---- estado puro ----
  function create(value, caps) {
    const v = String(value == null ? '' : value).slice(0, MAX);
    return { value: v, caret: v.length, caps: !!caps, autoOff: false };
  }
  // maiúscula vale quando travada ou, no automático, enquanto não há texto antes do cursor
  const upper = s => !!(s.caps || (!s.autoOff && s.value.slice(0, s.caret).trim() === ''));
  function apply(s, op, arg) {
    const v = s.value, c = s.caret;
    switch (op) {
      case 'type': {
        let ch = String(arg == null ? '' : arg);
        if (!ch || v.length + ch.length > MAX) return s;
        if (isLetter(ch)) ch = upper(s) ? ch.toUpperCase() : ch.toLowerCase();
        return { ...s, value: v.slice(0, c) + ch + v.slice(c), caret: c + ch.length, autoOff: ch.trim() ? false : s.autoOff };
      }
      case 'space': return apply(s, 'type', ' ');
      case 'insert': { // teclado físico: entra o caractere digitado como veio, sem a regra de maiúscula
        const ch = String(arg == null ? '' : arg);
        if (!ch || v.length + ch.length > MAX) return s;
        return { ...s, value: v.slice(0, c) + ch + v.slice(c), caret: c + ch.length, autoOff: ch.trim() ? false : s.autoOff };
      }
      case 'back': return c > 0 ? { ...s, value: v.slice(0, c - 1) + v.slice(c), caret: c - 1 } : s;
      case 'del': return c < v.length ? { ...s, value: v.slice(0, c) + v.slice(c + 1) } : s;
      case 'clear': return { ...create('', s.caps) };
      case 'left': return { ...s, caret: Math.max(0, c - 1) };
      case 'right': return { ...s, caret: Math.min(v.length, c + 1) };
      case 'home': return { ...s, caret: 0 };
      case 'end': return { ...s, caret: v.length };
      case 'shift': return upper(s) ? { ...s, caps: false, autoOff: true } : { ...s, caps: true, autoOff: false };
      case 'set': return create(arg, s.caps);
      default: return s;
    }
  }
  // Tecla física em operação do teclado. k = e.key; m = { ctrl, alt, meta }. Devolve null quando a tecla não é do
  // campo (Esc, setas verticais, F11, Ctrl+G): ela segue para a navegação do console.
  function keyOp(k, m) {
    m = m || {};
    if ((m.ctrl || m.meta) && !(m.ctrl && m.alt)) return null; // Ctrl+Alt é o AltGr do Windows e digita
    if (typeof k === 'string' && [...k].length === 1) return ['insert', k];
    const map = { Backspace: ['back'], Delete: ['del'], ArrowLeft: ['left'], ArrowRight: ['right'], Home: ['home'], End: ['end'], Enter: ['submit'] };
    return map[k] || null;
  }
  const count = n => t({ one: '1 caractere', other: '{n} caracteres' }, { n });

  // ---- interface ----
  const CSS = `.fkosk{width:min(100%,max(640px,calc(950 * var(--fku))));margin-inline:auto;display:grid;gap:max(14px,calc(24 * var(--fku)));color:var(--fkc-ink)}
.fkosk-head{display:grid;gap:max(4px,calc(8 * var(--fku)))}
.fkosk-title{margin:0;font-size:max(28px,calc(44 * var(--fku)));font-weight:600;line-height:1.15}
.fkosk-sub{margin:0;font-size:max(15px,calc(19 * var(--fku)));font-weight:400;color:var(--fkc-ink-2)}
.fkosk-field{display:flex;align-items:center;gap:max(12px,calc(20 * var(--fku)));min-height:max(62px,calc(98 * var(--fku)));padding:0 max(18px,calc(28 * var(--fku)));box-sizing:border-box;border-radius:max(10px,calc(14 * var(--fku)));background:rgba(12,12,16,.72);border:2px solid rgba(243,239,232,.55)}
.fkosk-text{flex:1;min-width:0;overflow:hidden;white-space:pre;font-size:max(22px,calc(34 * var(--fku)));font-weight:400;line-height:1.3}
.fkosk-ph{color:var(--fkc-ink-2)}
.fkosk-caret{display:inline-block;width:2px;height:1.15em;margin:0 -1px;vertical-align:-.2em;background:currentColor;animation:fkosk-blink 1.06s steps(1) infinite}
@keyframes fkosk-blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.fkosk-caret{animation:none}}
.fkosk-count{flex:none;font-size:max(14px,calc(17 * var(--fku)));font-weight:400;color:var(--fkc-ink-2);font-variant-numeric:tabular-nums}
.fkosk-sug{display:flex;align-items:center;gap:max(10px,calc(16 * var(--fku)));min-height:max(40px,calc(54 * var(--fku)));font-size:max(15px,calc(19 * var(--fku)));color:var(--fkc-ink-2)}
.fkosk-sug[hidden]{display:none}
.fkosk-chip{appearance:none;border:0;font:inherit;display:inline-flex;align-items:center;gap:max(8px,calc(12 * var(--fku)));padding:max(6px,calc(8 * var(--fku))) max(8px,calc(10 * var(--fku))) max(6px,calc(8 * var(--fku))) max(12px,calc(18 * var(--fku)));border-radius:999px;background:rgba(243,239,232,.1);color:var(--fkc-ink);font-size:max(17px,calc(22 * var(--fku)));font-weight:500;cursor:pointer;transition-property:background-color,color;transition-duration:.12s}
.fkosk-chip svg{width:1em;height:1em;flex:none}
.fkosk-use{display:inline-flex;align-items:center;gap:6px;padding:max(4px,calc(6 * var(--fku))) max(10px,calc(14 * var(--fku)));border-radius:999px;background:rgba(243,239,232,.1);font-size:max(15px,calc(19 * var(--fku)))}
.fkosk-chip:hover{background:rgba(243,239,232,.16)}
.fkosk-chip.fx-focus{background:var(--fkc-sel-bg);color:var(--fkc-sel-ink);outline:var(--fk-anel-linha);outline-offset:var(--fk-anel-vao);box-shadow:var(--fk-anel-faixa)}
.fkosk-chip.fx-focus .fkosk-use{background:rgba(20,21,26,.1)}
.fkosk-keys{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:max(8px,calc(12 * var(--fku)))}
.fkosk-key{appearance:none;font:inherit;height:max(52px,calc(84 * var(--fku)));min-width:0;padding:0 max(6px,calc(10 * var(--fku)));display:flex;align-items:center;justify-content:center;gap:max(8px,calc(12 * var(--fku)));border:1px solid rgba(243,239,232,.08);border-radius:max(10px,calc(14 * var(--fku)));background:rgba(20,21,26,.82);color:var(--fkc-ink);font-size:max(18px,calc(27 * var(--fku)));font-weight:500;cursor:pointer;white-space:nowrap;transition-property:background-color,color,transform;transition-duration:.12s}
.fkosk-key:hover{background:rgba(243,239,232,.12)}
.fkosk-key:active{transform:scale(.96)}
.fkosk-key.fx-focus{background:var(--fkc-sel-bg);color:var(--fkc-sel-ink);border-color:transparent;outline:var(--fk-anel-linha);outline-offset:var(--fk-anel-vao);box-shadow:var(--fk-anel-faixa)}
.fkosk-key.w2{grid-column:span 2;font-size:max(16px,calc(23 * var(--fku)))}.fkosk-key.w3{grid-column:span 3;font-size:max(16px,calc(23 * var(--fku)))}
.fkosk-key svg{width:1.05em;height:1.05em;flex:none}
.fkosk-key.is-on{background:rgba(243,239,232,.22)}
.fkosk-key.is-on.fx-focus{background:var(--fkc-sel-bg)}
.fkosk-go{background:rgba(243,239,232,.14)}
.fkosk-key .fkc-g{flex:none}`;
  function ensureCss() {
    if (!root.document || root.document.getElementById('fkosk-css')) return;
    const s = root.document.createElement('style'); s.id = 'fkosk-css'; s.textContent = CSS; root.document.head.appendChild(s);
  }
  const ICON = {
    shift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 4 4 12.5h4.5V20h7v-7.5H20z"/></svg>',
    clear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l9.6-9.6a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L12 19.6M7 21h14M5.8 12.8l6.4 6.4"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 11.8 8.2 17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  };

  // [FORK] H12: atalhos Y, X e Menu aparecem no rodapé de dicas, não dentro das teclas
  // o: { group, idp, title, sub, label (nome acessível do campo), action ('Salvar nome'), suggestion, placeholder }
  function html(o) {
    const g = esc(o.group || 'game-menu'), p = esc(o.idp || 'osk');
    const key = (k, label, cls, extra, hint) => `<button type="button" class="fkosk-key${cls ? ' ' + cls : ''}" data-osk-key="${esc(k)}" data-fx data-fx-group="${g}" data-fx-id="${p}-${esc(extra)}" data-fx-hints="ok:${esc(hint || t('Digitar'))};back:${t('Voltar')};y:${t('Espaço')};x:${t('Apagar')};menu:${esc(o.action)}"${extra === '1-0' ? ' data-fx-default' : ''}>${label}</button>`;
    const keys = ROWS.map((r, ri) => r.split('').map(c => (o.web && WEB[c]) || c).map((ch, ci) => key(ch, `<span data-osk-cap>${esc(ch)}</span>`, '', ri + '-' + ci)).join('')).join('')
      + `<button type="button" class="fkosk-key" data-osk-key="SHIFT" data-fx data-fx-group="${g}" data-fx-id="${p}-shift" data-fx-hints="ok:${t('Maiúsculas')};back:${t('Voltar')}" aria-label="${t('Maiúsculas')}" aria-pressed="false">${ICON.shift}</button>`
      + key('SPACE', `<span>${t('Espaço')}</span>`, 'w2', 'space', t('Espaço'))
      + key('BACK', `<span>${t('Apagar')}</span>`, 'w2', 'back', t('Apagar'))
      + key('CLEAR', `${ICON.clear}<span>${t('Limpar')}</span>`, 'w2', 'clear', t('Limpar'))
      + key('GO', `<span>${esc(o.action)}</span>`, 'w3 fkosk-go', 'go', o.action);
    const sug = `<div class="fkosk-sug" data-osk-sugrow hidden><span>${t('Sugestão')}</span><button type="button" class="fkosk-chip" data-osk-key="SUGGEST" data-fx data-fx-group="${g}" data-fx-id="${p}-sug" data-fx-hints="ok:${t('Usar sugestão')};back:${t('Voltar')}">${ICON.spark}<span data-osk-sug></span><span class="fkosk-use">${ICON.up}${t('Usar')}</span></button><span>${t('Nome limpo do arquivo')}</span></div>`;
    return `<div class="fkosk" data-osk><header class="fkosk-head"><h2 class="fkosk-title">${esc(o.title)}</h2>${o.sub ? `<p class="fkosk-sub">${esc(o.sub)}</p>` : ''}</header>
      <div class="fkosk-field" role="textbox" aria-readonly="true" aria-label="${esc(o.label || o.title)}" data-osk-field><span class="fkosk-text" data-osk-text></span><span class="fkosk-count" data-osk-count aria-live="polite"></span></div>
      ${sug}<div class="fkosk-keys" role="group" aria-label="${t('Teclado na tela')}">${keys}</div></div>`;
  }
  const FOOT = action => [['ok', t('Digitar')], ['x', t('Apagar')], ['y', t('Espaço')], ['lt', t('Maiúsculas')], ['lbrb', t('Mover cursor')], ['menu', action], ['back', t('Voltar')]];

  // liga o teclado já desenhado (html) dentro de el. o: { value, suggestion, placeholder, onSubmit(value), onChange(value) }
  function mount(el, o) {
    ensureCss();
    let s = create(o.value);
    const q = sel => el.querySelector(sel);
    const textEl = q('[data-osk-text]'), countEl = q('[data-osk-count]'), sugRow = q('[data-osk-sugrow]'), shiftEl = q('[data-osk-key="SHIFT"]');
    const caps = Array.from(el.querySelectorAll('[data-osk-cap]'));
    const sug = String(o.suggestion || '').trim();
    if (q('[data-osk-sug]')) q('[data-osk-sug]').textContent = sug;
    function paint() {
      const a = s.value.slice(0, s.caret), b = s.value.slice(s.caret);
      textEl.innerHTML = s.value ? `<span>${esc(a)}</span><span class="fkosk-caret" data-osk-caret></span><span>${esc(b)}</span>`
        : `<span class="fkosk-caret" data-osk-caret></span><span class="fkosk-ph">${esc(o.placeholder || '')}</span>`;
      const caret = textEl.querySelector('[data-osk-caret]');
      if (caret) { // mantém o cursor à vista em nome longo
        const x = caret.offsetLeft, w = textEl.clientWidth;
        if (x - textEl.scrollLeft > w - 12) textEl.scrollLeft = x - w + 24;
        else if (x < textEl.scrollLeft) textEl.scrollLeft = Math.max(0, x - 24);
      }
      countEl.textContent = count(s.value.length);
      const up = upper(s);
      caps.forEach(c => { const ch = c.textContent; if (isLetter(ch)) c.textContent = up ? ch.toUpperCase() : ch.toLowerCase(); });
      if (shiftEl) { shiftEl.classList.toggle('is-on', up); shiftEl.setAttribute('aria-pressed', up ? 'true' : 'false'); }
      if (sugRow) sugRow.hidden = !sug || sug === s.value.trim();
      if (o.onChange) o.onChange(s.value);
    }
    function act(op, arg) { s = apply(s, op, arg); paint(); }
    function press(k) {
      if (k === 'GO') return o.onSubmit && o.onSubmit(s.value);
      if (k === 'SHIFT') return act('shift');
      if (k === 'SPACE') return act('space');
      if (k === 'BACK') return act('back');
      if (k === 'CLEAR') return act('clear');
      if (k === 'SUGGEST') return act('set', sug);
      const cap = el.querySelector(`[data-osk-key="${k}"] [data-osk-cap]`);
      return act('type', cap ? cap.textContent : k);
    }
    el.querySelectorAll('[data-osk-key]').forEach(b => b.addEventListener('click', () => press(b.getAttribute('data-osk-key'))));
    // ações do controle (camada do painel repassa): true quando tratou
    function onAction(a) {
      const map = { x: 'BACK', y: 'SPACE', lt: 'SHIFT', menu: 'GO' };
      if (map[a]) { press(map[a]); return true; }
      if (a === 'lb' || a === 'rb') { act(a === 'lb' ? 'left' : 'right'); return true; }
      return false;
    }
    // teclado físico enquanto o teclado na tela está aberto: escuta na captura da janela para a tecla não chegar
    // ao focus-engine (Enter viraria A, Backspace viraria B). Esc não é do campo e segue como Voltar.
    const win = root.window || null;
    function onKey(e) {
      if (!el.isConnected) { win.removeEventListener('keydown', onKey, true); return; }
      if (!e.isTrusted || e.isComposing || el.closest('[hidden]')) return;
      const op = keyOp(e.key, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey });
      if (!op) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (op[0] === 'submit') { if (!e.repeat) press('GO'); return; }
      act(op[0], op[1]);
    }
    if (win && win.addEventListener) win.addEventListener('keydown', onKey, true);
    const destroy = () => { if (win && win.removeEventListener) win.removeEventListener('keydown', onKey, true); };
    paint();
    return { onAction, destroy, press, value: () => s.value, state: () => ({ ...s }) };
  }

  const api = { ROWS, MAX, create, apply, upper, keyOp, count, html, mount, FOOT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_CONSOLE_OSK = api;
})(typeof window !== 'undefined' ? window : globalThis);

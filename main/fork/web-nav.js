'use strict';
// [FORK] Funções que rodam DENTRO da página aberta (web-page.js e web-edge.js), num mundo isolado: a página não as vê.
// São enviadas como texto (toString), então não podem usar nada de fora do próprio corpo.
/* global document, innerWidth, innerHeight, getComputedStyle, scrollBy, CSSStyleSheet, DOMRect, setInterval */

/** Anda entre os itens clicáveis pela posição na tela. Devolve 'video' quando há um vídeo cheio e nada em foco. */
function pageMove(dir) {
  const D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
  const MARK = 'data-orbitals-focus';
  const box = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom < -innerHeight || r.top > innerHeight * 2) return null;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(el).pointerEvents !== 'none' ? r : null;
  };
  // está mesmo por cima? Assim o que ficou atrás de um aviso aberto não entra
  const hit = el => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    let h = document.elementFromPoint(x, y);
    while (h && h.shadowRoot && h.shadowRoot.elementFromPoint(x, y) && h.shadowRoot.elementFromPoint(x, y) !== h) h = h.shadowRoot.elementFromPoint(x, y);
    return h;
  };
  const onTop = el => { const h = hit(el); return !!h && (el.contains(h) || h.contains(el)); };
  // dentro de uma caixa recolhida (altura zero, cortada): a página guarda ali o campo que só aparece depois
  const folded = el => {
    if (el.contains(hit(el))) return false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if ((!p.offsetHeight || !p.offsetWidth) && getComputedStyle(p).overflow !== 'visible') return true;
    return false;
  };
  const memo = document.documentElement.dataset;
  let cur = document.querySelector(`[${MARK}]`), from = cur && box(cur) && onTop(cur) ? cur.getBoundingClientRect() : null;
  if (cur && !from) cur.removeAttribute(MARK);
  const full = [...document.querySelectorAll('video')].some(v => { const r = v.getBoundingClientRect(); return r.width > innerWidth * 0.8 && r.height > innerHeight * 0.6 && v.readyState > 0; });
  if (full && !from && D[0]) return 'video';
  if (!cur) {
    const act = document.activeElement;
    // o campo que a página já abriu em foco, ou o lugar de onde o item sumiu quando ela se redesenhou
    if (act && act.matches('input,textarea') && box(act) && onTop(act)) { cur = act; from = act.getBoundingClientRect(); } else if (memo.orbitalsAt) from = new DOMRect(...memo.orbitalsAt.split(',').map(Number));
  }
  // aviso que cobre a tela e guarda o item em foco: o que está atrás dele não entra
  let layer = null;
  const behind = el => {
    if (!cur || layer) return !!layer && !layer.contains(el);
    for (let c = hit(el); c && !c.contains(el); c = c.parentElement) {
      if (!c.contains(cur)) continue;
      const r = c.getBoundingClientRect();
      if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) layer = c;
      return true;
    }
    return false;
  };

  const found = [];
  for (const el of document.querySelectorAll('a[href],button:not([disabled]),input:not([type=hidden]),textarea,[role=button],[role=tab],[role=menuitem],[role=slider],[tabindex="0"]')) {
    if (el === cur || (from && cur && (cur.contains(el) || el.contains(cur))) || el.closest('[aria-hidden=true],[hidden]')) continue;
    const r = box(el);
    if (!r || folded(el)) continue;
    // caixa larga que só guarda botões (aviso de cookies): o foco vai para os botões dela
    if (r.width > innerWidth * 0.5 && !el.matches('a,button,input,textarea') && el.querySelector('a[href],button,input,[role=button]')) continue;
    let s;
    if (!from) { if (r.top < 0 || r.left < 0) continue; s = r.top * 2 + r.left; } else {
      const main = D[0] ? (r.left + r.width / 2 - from.left - from.width / 2) * D[0] : (r.top + r.height / 2 - from.top - from.height / 2) * D[1];
      const edge = D[0] > 0 ? r.left - from.right : D[0] < 0 ? from.left - r.right : D[1] > 0 ? r.top - from.bottom : from.top - r.bottom;
      if (main <= 4 || edge < -Math.min(D[0] ? from.width : from.height, D[0] ? r.width : r.height) / 2) continue;
      const gap = D[0] ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
      const side = D[0] ? Math.abs(r.top + r.height / 2 - from.top - from.height / 2) : Math.abs(r.left + r.width / 2 - from.left - from.width / 2);
      s = Math.max(0, edge) + gap * 3 + main * 0.05 + side * 0.15; // o mais alinhado ganha do botão solto no canto do cartão
      if (D[0] && gap) s += 200; // para os lados, a mesma linha vem primeiro
      if (D[1]) s += Math.max(0, edge - innerHeight * 0.25) * 3; // para cima e para baixo, não pula o que está perto só por estar fora do prumo
    }
    found.push([s, el, r]);
  }
  // botão solto dentro de um cartão que já é clicável (só aparece com o mouse): fica o cartão, se ele não estiver coberto por um aviso
  const inside = (r, o) => r !== o && o.width * o.height > r.width * r.height * 4 && r.left >= o.left && r.right <= o.right && r.top >= o.top && r.bottom <= o.bottom;
  const cards = found.filter(f => f[1].tagName === 'A').concat(from && cur && cur.tagName === 'A' ? [[0, cur, from]] : []);
  const list = found.filter(f => !cards.some(o => inside(f[2], o[2]) && (!hit(o[1]) || onTop(o[1])))).sort((a, b) => a[0] - b[0]);
  let scrolls = 0; // o que está coberto não conta: atrás de um aviso pode haver centenas de itens
  for (const [, el] of list) {
    if (!onTop(el)) {
      if (behind(el) || !from || scrolls++ >= 12) continue;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      if (!onTop(el)) continue;
    }
    if (cur) cur.removeAttribute(MARK);
    el.setAttribute(MARK, '');
    const at = el.getBoundingClientRect();
    globalThis.orbitalsKept = { el, x: at.left, y: at.top }; // para a guarda: ao receber o foco, a página pode trocar o item na hora
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = el.isConnected ? el.getBoundingClientRect() : at;
    memo.orbitalsAt = [r.left, r.top, r.width, r.height].map(Math.round).join();
    return true;
  }
  if (!cur && from) { delete memo.orbitalsAt; return pageMove(dir); } // nada a partir do lugar antigo: começa do primeiro item
  if (D[1]) scrollBy({ top: D[1] * innerHeight * 0.6 });
  return false;
}

/** Vídeo ou música tocando na página: pausa, volta a tocar, avança ou volta 10 segundos. */
function pageMedia(what) {
  const v = [...document.querySelectorAll('video,audio')].find(m => m.readyState > 0);
  if (!v) return false;
  if ((what === 'play' && !v.paused) || (what === 'pause' && v.paused)) return true;
  if (what === 'left' || what === 'right') v.currentTime = Math.max(0, v.currentTime + (what === 'left' ? -10 : 10));
  else if (v.paused) v.play().catch(() => false); // sem o que tocar: fica pausado
  else v.pause();
  return true;
}

/** O vídeo da página: { playing } ou null quando não há nenhum carregado. */
function pageVideo() {
  const v = [...document.querySelectorAll('video')].find(m => m.readyState > 0);
  return v ? { playing: !v.paused && !v.ended } : null;
}
/** Volume só da página, de 0 a 1, mantido quando o vídeo troca. Sem número, volta ao da própria página. */
function pageVolume(level) {
  const all = () => document.querySelectorAll('video,audio');
  const keep = m => { if (globalThis.orbitalsVolume != null && Math.abs(m.volume - globalThis.orbitalsVolume) > 0.004) m.volume = globalThis.orbitalsVolume; };
  if (!globalThis.orbitalsKeep) {
    globalThis.orbitalsKeep = true;
    globalThis.orbitalsBefore = (all()[0] || { volume: 1 }).volume;
    for (const ev of ['play', 'loadeddata', 'volumechange']) document.addEventListener(ev, e => keep(e.target), true); // evento de mídia não sobe: só na captura
  }
  const back = !Number.isFinite(level);
  if (!back && globalThis.orbitalsVolume == null) globalThis.orbitalsBefore = (all()[0] || { volume: 1 }).volume;
  globalThis.orbitalsVolume = back ? null : Math.max(0, Math.min(1, level));
  for (const m of all()) { if (back) m.volume = globalThis.orbitalsBefore; else keep(m); }
  return true;
}

/** O campo de texto em foco, se houver. A senha nunca sai da página. */
function pageField() {
  const el = document.querySelector('[data-orbitals-focus]') || document.activeElement;
  const text = el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email|password|url|tel|number|)$/.test(el.type)));
  if (!text) return null;
  const password = el.type === 'password';
  return { password, value: password ? '' : String(el.value || '').slice(0, 120), label: String(el.getAttribute('aria-label') || el.placeholder || '').slice(0, 60), submit: !document.querySelector('input[type=password]') };
}

/** Toque ou clique do mouse: o item tocado passa a ser o item em foco. */
function pageTapped() {
  const el = document.activeElement;
  if (!el || el === document.body || el.tagName === 'IFRAME') return false;
  for (const old of document.querySelectorAll('[data-orbitals-focus]')) old.removeAttribute('data-orbitals-focus');
  el.setAttribute('data-orbitals-focus', '');
  return true;
}

/** Clica no item em foco (só no modo por posição). */
function pageClick() {
  const el = document.querySelector('[data-orbitals-focus]');
  if (!el) return false;
  el.click();
  return true;
}

/** Põe o cursor no campo e seleciona o que havia, para o texto novo substituir. */
function pageSelect() {
  const el = document.querySelector('[data-orbitals-focus]') || document.activeElement;
  if (!el) return false;
  el.focus();
  if (el.select) el.select();
  return true;
}

/** Ponteiro do controle: anda uma fração da tela e devolve onde parou. Sem argumento, some. */
function pageCursor(step) {
  let el = document.querySelector('orbitals-cursor');
  if (!step) { if (el) el.remove(); return null; }
  if (!el) {
    el = document.createElement('orbitals-cursor');
    el.setAttribute('popover', 'manual'); // na camada do topo: aparece também por cima de vídeo cheio e de aviso
    el.style.cssText = 'all:initial;position:fixed;inset:auto;margin:0;padding:0;border:0;width:52px;height:44px;overflow:visible;background:none;pointer-events:none;z-index:2147483647;display:block;transition:opacity .2s';
    // seta com a marca de controle ao lado (sem innerHTML: o YouTube barra)
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 52 44'); svg.setAttribute('width', '52'); svg.setAttribute('height', '44');
    for (const [d, fill, line] of [
      ['M2 2v25l6.6-5.6 4.3 9.7 4.6-2-4.3-9.5 8.6-.7z', '#fff', '#111'],
      ['M28 25h14a7 7 0 0 1 7 8.200l-.7 4.300a4 4 0 0 1-7.200 1.600L39.500 37h-9l-1.600 2.100a4 4 0 0 1-7.200-1.600l-.7-4.300A7 7 0 0 1 28 25z', '#111', '#fff'],
      ['M27.500 29v4M25.500 31h4M41 30.500h.1M43.500 33h.1', 'none', '#fff']]) {
      const p = document.createElementNS(NS, 'path');
      for (const [k, v] of Object.entries({ d, fill, stroke: line, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
      svg.appendChild(p);
    }
    el.appendChild(svg);
    el.dataset.x = (step.x >= 0 ? step.x : 0.5) * innerWidth; el.dataset.y = (step.y >= 0 ? step.y : 0.5) * innerHeight;
    document.documentElement.appendChild(el);
    if (el.showPopover) el.showPopover();
  }
  if (step.dx || step.dy) for (const old of document.querySelectorAll('[data-orbitals-focus]')) old.removeAttribute('data-orbitals-focus');
  const x = Math.max(2, Math.min(innerWidth - 3, Number(el.dataset.x) + step.dx * innerWidth)), y = Math.max(2, Math.min(innerHeight - 3, Number(el.dataset.y) + step.dy * innerHeight));
  el.dataset.x = x; el.dataset.y = y;
  el.style.left = (x - 2) + 'px'; el.style.top = (y - 2) + 'px';
  el.style.opacity = '1';
  clearTimeout(el.idle);
  el.idle = setTimeout(() => { // parado por cima de um vídeo grande tocando: some até o próximo movimento
    if ([...document.querySelectorAll('video')].some(v => !v.paused && v.getBoundingClientRect().width > innerWidth * 0.6)) el.style.opacity = '0';
  }, 3000);
  return { x: Math.round(x), y: Math.round(y), fx: x / innerWidth, fy: y / innerHeight };
}
/** false: o ponteiro sumiu por ficar parado sobre um vídeo. */
function pageCursorSeen() {
  const el = document.querySelector('orbitals-cursor');
  return !!el && el.style.opacity !== '0';
}
/** Aviso curto embaixo da página: a tela do Orbitals está por trás e não aparece. */
function pageNote(text) {
  const old = document.querySelector('orbitals-aviso');
  if (old) old.remove();
  const el = document.createElement('orbitals-aviso');
  el.setAttribute('popover', 'manual');
  el.setAttribute('role', 'status');
  el.style.cssText = 'all:initial;position:fixed;inset:auto;left:50%;bottom:7vh;transform:translateX(-50%);max-width:80vw;margin:0;padding:.7em 1.3em;border:0;border-radius:999px;background:rgba(17,18,22,.94);color:#fff;font:500 max(16px,1.05vw)/1.4 system-ui,sans-serif;text-align:center;pointer-events:none;z-index:2147483647;display:block';
  el.textContent = text;
  document.documentElement.appendChild(el);
  if (el.showPopover) el.showPopover();
  setTimeout(() => el.remove(), 4500);
  return true;
}

/** LT e RT: rola quase uma tela da área que está no meio. */
function pageScroll(dir) {
  let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  while (el && !(el.scrollHeight > el.clientHeight + 4 && /(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
  (el || document.scrollingElement || document.documentElement).scrollBy({ top: (dir === 'pgup' ? -0.8 : 0.8) * innerHeight, behavior: 'smooth' });
  return true;
}

/** A folha de estilo do item em foco. Montada por código: a regra de segurança do site não a barra. */
function pageCss(text) {
  if (document.documentElement.dataset.orbitalsCss) return true;
  const s = new CSSStyleSheet();
  s.replaceSync(text);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
  document.documentElement.dataset.orbitalsCss = '1';
  return true;
}

/** Guarda do foco: quando a página troca o item em foco por outro igual (botão que muda de estado, filtro escolhido), o foco vai junto. */
function pageKeep() {
  if (document.documentElement.dataset.orbitalsKeep) return true;
  document.documentElement.dataset.orbitalsKeep = '1';
  const MARK = 'data-orbitals-focus', name = e => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 80);
  setInterval(() => {
    const el = document.querySelector(`[${MARK}]`);
    if (el) { const r = el.getBoundingClientRect(); globalThis.orbitalsKept = { el, x: r.left, y: r.top }; return; }
    const kept = globalThis.orbitalsKept;
    if (!kept) return;
    globalThis.orbitalsKept = null;
    const { el: old, x, y } = kept, label = name(old);
    if (old.isConnected || !label) return; // saiu de propósito: cursor ou toque
    const far = e => { const r = e.getBoundingClientRect(); return r.width ? Math.hypot(r.left - x, r.top - y) : Infinity; };
    const twin = [...document.querySelectorAll(old.localName)].filter(e => name(e) === label && far(e) < 160).sort((a, b) => far(a) - far(b))[0];
    if (!twin) return;
    twin.setAttribute(MARK, '');
    if (document.activeElement === document.body) twin.focus({ preventScroll: true });
  }, 200);
  return true;
}

const FOCUS_CSS = '[data-orbitals-focus]{outline:3px solid #fff!important;outline-offset:-1px!important;box-shadow:0 0 0 5px rgba(0,0,0,.55)!important;border-radius:6px}';
const call = (fn, arg) => `(${fn.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`;

module.exports = { pageMove, pageMedia, pageVideo, pageVolume, pageField, pageTapped, pageClick, pageSelect, pageCursor, pageCursorSeen, pageNote, pageScroll, pageCss, pageKeep, FOCUS_CSS, call };

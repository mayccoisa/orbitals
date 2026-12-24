'use strict';
// [FORK] Início do Navegador do Console (docs/APPS-CONSOLE-PLAN.md, fatia 5): endereço ou busca, favoritos e últimas
// páginas. A página em si abre por cima da tela (console-apps.js). Montado e desmontado pela seção Apps.
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};
  const esc = v => root.FORK_ESC(v);
  const LENS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';

  let st = null; // { host, engine, open, data }
  const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

  function card(p, list, i) {
    const h = host(p.url);
    return `<button type="button" class="fkbr-card" data-br="${list}:${i}" data-fx data-fx-group="content" data-fx-id="br-${list}-${i}" data-fx-hints="ok:${t('Abrir')};x:${t('Opções')}">
      <span class="fkbr-letter" aria-hidden="true">${esc(h.charAt(0).toUpperCase())}</span><span class="fkbr-name">${esc(p.title)}</span><small>${esc(h)}</small></button>`;
  }
  const block = (title, list, name) => (list.length ? `<section class="fkfm-block"><h3>${title}</h3><div class="fkbr-grid">${list.map((p, i) => card(p, name, i)).join('')}</div></section>` : '');
  // janela por cima (teclado, aviso, Busca): desenhar agora tiraria o foco dela
  const covered = () => !!root.document.querySelector('body > .fk-modal-backdrop') || !!st.engine.top();
  function render(id) {
    const { favorites, recent } = st.data;
    st.host.innerHTML = `<div class="fkbr"><h2>${t('Navegador')}</h2>
      <button type="button" class="fkbr-bar" data-br="type" data-fx data-fx-default data-fx-group="content" data-fx-id="br-type" data-fx-hints="ok:${t('Escrever')}">${LENS}<span>${t('Buscar ou digitar um endereço')}</span></button>
      ${block(t('Favoritos'), favorites, 'fav')}${block(t('Últimas páginas'), recent, 'rec')}
      ${favorites.length ? '' : `<p class="fkbr-tip">${t('Com uma página aberta, aperte X para guardá-la nos favoritos.')}</p>`}
      <button type="button" class="fkc-btn fkbr-clear" data-br="clear" data-fx data-fx-group="content" data-fx-id="br-clear" data-fx-hints="ok:${t('Escolher')}">${t('Limpar dados do Navegador')}</button>
      <p class="fkbr-say" role="status"></p></div>`;
    const el = id && st.host.querySelector(`[data-fx-id="${id}"]`);
    if (el) st.engine.focus(el); else st.engine.enterGroup('content', st.host);
  }
  function say(text) { const el = st && st.host.querySelector('.fkbr-say'); if (el) el.textContent = text || ''; }
  const take = r => { if (r && r.ok && r.favorites) st.data = { favorites: r.favorites, recent: r.recent }; };

  async function load(id) {
    const me = st;
    const r = await Promise.resolve(api().webBrowser()).catch(e => { console.warn('[fork:web]', e.message); return null; });
    if (st !== me) return;
    take(r);
    while (st === me && covered()) await new Promise(ok => setTimeout(ok, 200));
    if (st === me) render(id);
  }

  async function type() {
    const me = st;
    const v = await root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title: t('Buscar ou digitar um endereço'), sub: t('Sem um endereço, a busca é feita no Google.'), action: t('Abrir') });
    if (st === me && v) me.open(v);
  }
  async function clear() {
    const me = st;
    const yes = await root.FORK_CONFIRM.ask({ title: t('Limpar dados do Navegador?'), text: t('Sai das contas abertas no Navegador e apaga as últimas páginas. Os favoritos ficam.'), action: t('Limpar') });
    if (!yes || st !== me) return;
    say(t('Limpando…'));
    const r = await Promise.resolve(api().webClear()).catch(e => ({ ok: false, error: e.message }));
    if (st !== me) return;
    take(r);
    if (r && r.ok) render('br-clear');
    say(r && r.ok ? t('Dados do Navegador apagados.') : (r && r.error) || t('Não deu para limpar agora. Tente de novo.'));
  }
  const pageOf = v => { const [list, i] = String(v).split(':'); return (list === 'fav' ? st.data.favorites : st.data.recent)[+i]; };
  async function options() {
    const f = st.engine.focused(), v = f && st.host.contains(f) ? f.getAttribute('data-br') || '' : '', p = v.includes(':') ? pageOf(v) : null;
    if (!p) return;
    const me = st, fav = st.data.favorites.some(x => x.url === p.url);
    const id = await root.FORK_CONFIRM.pick({ title: p.title, item: host(p.url), options: [{ id: 'open', label: t('Abrir') }, { id: 'fav', label: fav ? t('Tirar dos favoritos') : t('Pôr nos favoritos') }] });
    if (st !== me || !id) return;
    if (id === 'open') { me.open(p.url); return; }
    const r = await Promise.resolve(api().webFavorite(!fav, p.url)).catch(e => ({ ok: false, error: e.message }));
    if (st !== me) return;
    take(r); render(v.replace(':', '-').replace(/^/, 'br-'));
    if (r && r.error) say(r.error);
  }

  function onClick(ev) {
    const b = st && ev.target.closest('[data-br]');
    if (!b || !st.host.contains(b)) return;
    const v = b.getAttribute('data-br');
    if (v === 'type') type(); else if (v === 'clear') clear(); else { const p = pageOf(v); if (p) st.open(p.url); }
  }

  root.FORK_CONSOLE_BROWSER = {
    /** open(texto ou endereço) abre a página por cima da tela. */
    mount(el, engine, open) {
      st = { host: el, engine, open, data: { favorites: [], recent: [] } };
      el.addEventListener('click', onClick);
      render();
      load();
    },
    unmount() { if (st) st.host.removeEventListener('click', onClick); st = null; },
    refresh: () => { if (st) load('br-type'); },
    handleAction(act, engine) {
      if (act === 'back') return 'apps';
      if (act === 'x') options(); else if (act === 'y') type(); else if (act !== 'lt' && act !== 'rt') engine.handle(act);
      return true;
    }
  };
})(window);

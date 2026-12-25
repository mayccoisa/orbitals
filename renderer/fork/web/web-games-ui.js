'use strict';
// [FORK] Jogos Web nas telas (docs/PLATAFORMA-WEB-PLAN.md, fatia 2): adicionar pelo endereço, trocar o endereço e remover,
// nos dois modos. O endereço pode ser um convite pessoal: aparece só na janela que o edita, nunca em aviso ou log.
(function (root) {
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const esc = v => root.FORK_ESC(v);
  const api = () => (root.boxshelf && root.boxshelf.fork) || {};
  const tv = () => root.document.body.classList.contains('fkc-console-theme');
  const say = (text, title, err) => { if (root.FORK_BG_ACTIVITY && root.FORK_BG_ACTIVITY.toast) root.FORK_BG_ACTIVITY.toast(text, title || t('Jogos Web'), err ? { kind: 'err', dedupeMs: 1500 } : { dedupeMs: 1500 }); };

  function reason(r) {
    const e = r && r.error;
    if (e === 'empty') return t('Não há endereço copiado. Copie o endereço do jogo e tente de novo.');
    if (e === 'url') return t('Este endereço não serve. Use o endereço completo de um site seguro (https).');
    if (e === 'dup') return r.title ? t('{jogo} já usa este endereço.', { jogo: r.title }) : t('Outro jogo já usa este endereço.');
    if (e === 'max') return t('A lista de jogos Web está cheia.');
    return t('Não deu para salvar. Tente de novo.');
  }
  const ask = p => Promise.resolve(p).catch(e => { console.warn('[fork:web-jogos]', e && e.message); return { ok: false }; });

  /** Console: colar ou digitar. Sem id adiciona; com id troca o endereço. */
  async function byPad(id) {
    const how = await root.FORK_CONFIRM.pick({
      title: id ? t('Trocar endereço') : t('Adicionar jogo Web'),
      text: t('Copie o endereço do jogo no navegador ou na mensagem do convite e volte aqui para colar.'),
      options: [{ id: 'paste', label: t('Colar endereço copiado') }, { id: 'type', label: t('Digitar o endereço') }]
    });
    if (!how) return null;
    if (how === 'paste') return ask(api().webGamePaste(id));
    const url = await root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title: t('Endereço do jogo'), sub: t('Exemplo: jogo.com.br/jogar'), action: t('Salvar'), web: true });
    if (!url) return null;
    return ask(id ? api().webGameUpdate({ id, url }) : api().webGameAdd({ url }));
  }

  /** Desktop: endereço e, ao adicionar, o nome. */
  function byForm(id, url) {
    return new Promise(resolve => {
      let got = null;
      const back = root.FORK_MODAL.open({
        className: 'fkd-dialog-back', ariaLabel: id ? t('Trocar endereço') : t('Adicionar jogo Web'), onClose: () => resolve(got),
        html: `<form class="fk-modal fkd-dialog" data-wg="form" novalidate>
          <h2>${id ? t('Trocar endereço') : t('Adicionar jogo Web')}</h2>
          ${id ? '' : `<p class="fkd-count-line">${t('O jogo abre numa janela do Orbitals, sem instalar nada.')}</p>`}
          <label class="fkd-count-line" for="fkWgUrl">${t('Endereço do jogo')}</label>
          <input type="text" id="fkWgUrl" class="fkd-input" data-wg="url" value="${esc(url || '')}" maxlength="2000" placeholder="https://" autocomplete="off" spellcheck="false">
          ${id ? '' : `<label class="fkd-count-line" for="fkWgName">${t('Nome do jogo')}</label>
          <input type="text" id="fkWgName" class="fkd-input" data-wg="name" maxlength="120" placeholder="${t('Se ficar vazio, usamos o nome do site')}" autocomplete="off">`}
          <p class="fkd-status" data-wg="msg" role="alert" hidden></p>
          <div class="fkd-actions fkd-dialog-acts"><button type="button" class="fkd-btn quiet" data-wg="cancel">${t('Cancelar')}</button><button type="submit" class="fkd-btn primary">${id ? t('Salvar') : t('Adicionar')}</button></div>
        </form>`
      });
      const q = k => back.querySelector(`[data-wg="${k}"]`);
      let busy = false;
      // um anel de foco só, no campo em uso; o aviso sai assim que a pessoa corrige
      back.addEventListener('focusin', e => { for (const x of back.querySelectorAll('.fk-pad-focus')) if (x !== e.target) x.classList.remove('fk-pad-focus'); });
      q('form').addEventListener('input', () => { q('msg').hidden = true; });
      q('form').addEventListener('submit', async e => {
        e.preventDefault();
        if (busy) return;
        busy = true;
        const v = q('url').value;
        const r = await ask(id ? api().webGameUpdate({ id, url: v }) : api().webGameAdd({ url: v, title: q('name').value }));
        busy = false;
        if (r.ok) { got = r; back._fkClose(); return; }
        q('msg').hidden = false;
        q('msg').textContent = reason(v.trim() ? r : { error: 'url' });
        q('url').focus();
      });
      q('cancel').addEventListener('click', () => back._fkClose());
      setTimeout(() => { if (back.isConnected) q('url').focus(); }, 0);
    });
  }

  async function add() {
    if (!tv()) { const r = await byForm(); if (r) say(t('Jogo adicionado à Biblioteca.'), r.title); return r; }
    let r = await byPad();
    if (!r) return null;
    if (!r.ok) { say(reason(r), '', true); return null; }
    const name = await root.FORK_CONSOLE_SETTINGS_NATIVE.askText({ title: t('Nome do jogo'), sub: t('Jogo adicionado. Confira o nome que aparece na Biblioteca.'), value: r.title, action: t('Salvar nome') });
    if (name && name !== r.title) { const n = await ask(api().webGameUpdate({ id: r.id, title: name })); if (n.ok) r = n; }
    say(t('Jogo adicionado à Biblioteca.'), r.title);
    return r;
  }
  async function editUrl(game) {
    const now = await ask(api().webGameGet(game.id));
    if (!now.ok) { say(reason(now), game.title, true); return null; }
    const r = tv() ? await byPad(game.id) : await byForm(game.id, now.url);
    if (r) say(r.ok ? t('Endereço trocado.') : reason(r), game.title, !r.ok);
    return r;
  }
  async function remove(game) {
    const yes = await root.FORK_CONFIRM.ask({
      title: t('Remover este jogo Web?'), item: game.title, action: t('Remover'),
      text: t('O jogo sai da Biblioteca e o endereço guardado é apagado.'), note: t('As horas jogadas e o login no site continuam.')
    });
    if (!yes) return null;
    const r = await ask(api().webGameRemove(game.id));
    say(r.ok ? t('Jogo removido da Biblioteca.') : t('Não deu para remover. Tente de novo.'), game.title, !r.ok);
    return r;
  }
  root.FORK_WEB_GAMES = { add, editUrl, remove };
})(window);

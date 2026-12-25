'use strict';
// [FORK] Janela única de "tem certeza?" para excluir, remover e restaurar, nos dois modos.
// FORK_CONFIRM.ask({ title, item, text, note, action, danger, wide }) → Promise<boolean>. O foco começa em Cancelar; Esc, B e clique fora = não.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : k);
  const TRASH = '<svg class="fk-ico-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.8c0-.5.4-.8.8-.8h3.4c.4 0 .8.3.8.8V7M6.5 7l.8 12c0 .6.5 1 1 1h7.4c.5 0 1-.4 1-1l.8-12M10 11v5.5M14 11v5.5"/></svg>';

  function ask({ title, item = '', text = '', note = '', action, danger = true, wide = false }) {
    if (!root.FORK_MODAL) return Promise.resolve(false); // sem a janela não há confirmação: não apaga
    return new Promise(resolve => {
      const tv = root.document.body.classList.contains('fkc-console-theme');
      const opener = root.document.activeElement;
      let yes = false;
      const back = root.FORK_MODAL.open({
        id: 'fkConfirm', ariaLabel: title,
        onClose: () => { if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); resolve(yes); },
        html: `<div class="fk-modal fkcf${tv ? ' is-console' : ''}${danger ? ' is-danger' : ''}${wide ? ' is-wide' : ''}">
          <div class="fkcf-head">${danger ? `<span class="fkcf-ico">${TRASH}</span>` : ''}<h2>${esc(title)}</h2></div>
          ${item ? `<p class="fkcf-item">${esc(item)}</p>` : ''}<p>${esc(text)}</p>${note ? `<p>${esc(note)}</p>` : ''}
          <div class="fkcf-acts"><button type="button" class="fk-btn fk-pad-focus" data-cf="no">${esc(t('Cancelar'))}</button><button type="button" class="fk-btn fkcf-yes" data-cf="yes">${esc(action)}</button></div>
        </div>`
      });
      back.querySelector('[data-cf="no"]').addEventListener('click', () => back._fkClose());
      back.querySelector('[data-cf="yes"]').addEventListener('click', () => { yes = true; back._fkClose(); });
      back.querySelector('[data-cf="no"]').focus({ preventScroll: true });
    });
  }

  /** Escolher um entre poucos: um botão por opção, o primeiro com o foco. → Promise<id ou null>. */
  function pick({ title, item = '', text = '', ico = '', options }) { // ico (geral ou de cada opção): html pronto, nunca texto de fora
    if (!root.FORK_MODAL) return Promise.resolve(null);
    return new Promise(resolve => {
      const tv = root.document.body.classList.contains('fkc-console-theme'), opener = root.document.activeElement;
      let got = null;
      const back = root.FORK_MODAL.open({
        id: 'fkConfirm', ariaLabel: title,
        onClose: () => { if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); resolve(got); },
        html: `<div class="fk-modal fkcf fkcf-pick${tv ? ' is-console' : ''}">
          <div class="fkcf-head">${ico}<h2>${esc(title)}</h2></div>${item ? `<p class="fkcf-item">${esc(item)}</p>` : ''}${text ? `<p>${esc(text)}</p>` : ''}
          <div class="fkcf-opts">${options.map((o, i) => `<button type="button" class="fk-btn${i ? '' : ' fk-pad-focus'}" data-cfo="${i}">${o.ico || ''}<span>${esc(o.label)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
          <div class="fkcf-acts"><button type="button" class="fk-btn" data-cf="no">${esc(t('Cancelar'))}</button></div>
        </div>`
      });
      back.querySelectorAll('[data-cfo]').forEach(b => b.addEventListener('click', () => { got = options[+b.dataset.cfo].id; back._fkClose(); }));
      back.querySelector('[data-cf="no"]').addEventListener('click', () => back._fkClose());
      back.querySelector('[data-cfo]').focus({ preventScroll: true });
    });
  }

  /** Textos dos mods e dos saves, iguais nos dois modos. */
  const removeMod = mod => ask({
    title: t('Remover este mod?'), item: mod && mod.name, action: t('Remover mod'),
    text: t('O mod sai do jogo e os arquivos originais voltam ao lugar.'),
    note: mod && mod.adotado ? t('A cópia dele vai para a Lixeira do Windows.') : t('A cópia guardada no Orbitals é apagada. Para usar de novo, será preciso adicionar o arquivo outra vez.')
  });
  const deleteSave = item => ask({
    title: t('Excluir esta cópia do save?'), item, action: t('Excluir cópia'),
    text: t('Ela vai para a Lixeira do Memory Card e pode ser recuperada por 30 dias. Depois disso é apagada de vez.'),
    note: t('O save que o jogo está usando não muda.')
  });
  const restoreSave = item => ask({
    title: t('Restaurar esta cópia do save?'), item, action: t('Restaurar'), danger: false,
    text: t('Ela entra no lugar do save que o jogo está usando agora.'),
    note: t('Antes, o Orbitals guarda uma cópia do save atual.')
  });

  root.FORK_CONFIRM = { ask, pick, removeMod, deleteSave, restoreSave, TRASH };
})(typeof window !== 'undefined' ? window : globalThis);

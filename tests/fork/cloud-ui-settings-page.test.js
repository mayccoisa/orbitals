'use strict';
// Página Nuvem (Hub Cloud) dentro de Configurações (BS_SETPAGES.hubcloud).
// O settings.js reaproveita o mesmo contêiner (E.cp) para todas as páginas custom e, ao sair de uma
// delas ou fechar Configurações, faz `E.cp._on = false; E.cp.innerHTML = ''`. A página precisa
// repintar na volta; antes ela guardava `_hcMounted`, que nunca zerava, e a segunda visita ficava em branco.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');

function montar() {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/esc.js'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/cloud/cloud-ui.js'), 'utf8');
  let html = '';
  const container = {
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v || ''); },
    querySelectorAll: () => [],
    querySelector: sel => (sel === '[data-hcroot]' && html.includes('data-hcroot') ? {} : null)
  };
  const sandbox = {
    console, setTimeout, clearTimeout,
    addEventListener() {},
    document: { body: { contains: () => true }, head: { appendChild() {} }, createElement: () => ({}) },
    boxshelf: {
      fork: {
        // perfil sem conta Orbitals Cloud
        hubState: async () => ({ hubEnabled: true, hasKey: false, maskedKey: '', deviceName: '', savesPreview: { games: 0, files: 0, totalMb: 0 } }),
        hubLogs: async () => ({ lines: [] }),
        onHubState: () => () => {}
      }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(uiSrc, sandbox);
  return { page: sandbox.BS_SETPAGES.hubcloud, container, html: () => html };
}

// o que o settings.js faz ao sair da página custom ou fechar Configurações
function sairComoSettings(container) {
  container._on = false;
  container.innerHTML = '';
}

test('Nuvem repinta ao voltar depois de sair da página (contêiner reaproveitado e limpo)', async () => {
  const { page, container, html } = montar();
  page.render(container, { play() {} }, false);
  await new Promise(r => setTimeout(r, 10));
  assert.match(html(), /data-hcact="pushInc"/, 'primeira visita mostra o botão de sincronizar');

  for (let visita = 2; visita <= 4; visita++) {
    // outra página custom (Memory Card) desenha no mesmo contêiner, depois o settings limpa
    container._on = true;
    container.innerHTML = '<div class="mc-shell">memory card</div>';
    sairComoSettings(container);
    page.hide();
    page.render(container, { play() {} }, false);
    await new Promise(r => setTimeout(r, 10));
    assert.match(html(), /data-hcact="pushInc"/, `visita ${visita} mostra o botão de sincronizar`);
  }
});

test('Nuvem repinta quando chega direto de outra página custom (contêiner ligado com o HTML dela)', async () => {
  const { page, container, html } = montar();
  page.render(container, { play() {} }, false);
  await new Promise(r => setTimeout(r, 10));
  for (let visita = 2; visita <= 4; visita++) {
    // Memory Card ou Conquistas desenha no mesmo contêiner e o deixa ligado (Conquistas nem mexe em _on); o settings.js não limpa entre duas páginas custom
    container.innerHTML = '<div class="mc-shell">memory card</div>';
    container._on = true;
    page.render(container, { play() {} }, false);
    await new Promise(r => setTimeout(r, 10));
    assert.match(html(), /data-hcact="pushInc"/, `visita ${visita} mostra a Nuvem, não o Memory Card`);
  }
});

test('Nuvem marca o contêiner como ligado (_on), o sinal que o settings.js usa para limpar na saída', () => {
  const { page, container } = montar();
  page.render(container, { play() {} }, false);
  assert.equal(container._on, true);
});

test('Nuvem não repinta à toa quando o settings só atualiza o foco', async () => {
  const { page, container, html } = montar();
  page.render(container, { play() {} }, false);
  await new Promise(r => setTimeout(r, 10));
  const antes = html();
  let escritas = 0;
  const desc = Object.getOwnPropertyDescriptor(container, 'innerHTML');
  Object.defineProperty(container, 'innerHTML', { get: desc.get, set(v) { escritas++; desc.set(v); } });
  page.render(container, { play() {} }, true);
  assert.equal(escritas, 0, 'segundo render com o contêiner ligado não reescreve o HTML');
  assert.equal(html(), antes);
});

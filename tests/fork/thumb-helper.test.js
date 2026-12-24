'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createThumbHelper } = require('../../main/fork/thumb-helper');

function bancada(responde) {
  const b = { janelas: [], pedidos: [] };
  class Win {
    constructor(o) {
      this.o = o; this.morta = false; b.janelas.push(this);
      this.webContents = Object.assign(new EventEmitter(), { ipc: new EventEmitter(), setWindowOpenHandler() {}, send: (_c, p) => { b.pedidos.push(p); responde(p, r => this.webContents.ipc.emit('fork-thumb', {}, r), this); } });
    }
    loadURL(u) { this.url = u; return Promise.resolve(); }
    isDestroyed() { return this.morta; }
    destroy() { this.morta = true; }
  }
  b.Win = Win;
  return b;
}

test('faz as miniaturas numa janela escondida e vazia, uma por vez, e fecha quando fica parada', async t => {
  let juntas = 0, maior = 0;
  const b = bancada((p, volta) => { maior = Math.max(maior, ++juntas); setImmediate(() => { juntas--; volta({ n: p.n, url: p.file === 'ruim' ? '' : 'data:' + p.file, error: p.file === 'ruim' ? 'x' : '' }); }); });
  const h = createThumbHelper({ BrowserWindow: b.Win, idleMs: 20 });
  t.after(() => h.dispose());
  assert.equal(b.janelas.length, 0, 'nada abre antes do primeiro pedido');
  assert.deepEqual(await Promise.all([h.make('a', 96), h.make('ruim', 96), h.make('c', 96)]), ['data:a', '', 'data:c']);
  assert.equal(maior, 1); assert.equal(b.janelas.length, 1);
  assert.deepEqual([b.janelas[0].url, b.janelas[0].o.show, b.janelas[0].o.webPreferences.nodeIntegration, b.janelas[0].o.webPreferences.contextIsolation], ['about:blank', false, false, true]);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(b.janelas[0].morta, true);
  assert.equal(await h.make('d', 96), 'data:d'); assert.equal(b.janelas.length, 2);
});

test('arquivo que trava ou derruba o processo não segura os seguintes', async t => {
  const b = bancada((p, volta, win) => { if (p.file === 'cai') win.webContents.emit('render-process-gone'); else if (p.file !== 'trava') volta({ n: p.n, url: 'data:ok' }); });
  const h = createThumbHelper({ BrowserWindow: b.Win, timeoutMs: 20 });
  t.after(() => h.dispose());
  assert.deepEqual(await Promise.all([h.make('trava', 96), h.make('cai', 96), h.make('bom', 96)]), ['', '', 'data:ok']);
  assert.equal(b.janelas.filter(w => !w.morta).length, 1);
});

test('lado de dentro da janela: devolve a imagem ou o motivo, sempre com o número do pedido', async () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const enviados = [], ipcRenderer = Object.assign(new EventEmitter(), { send: (_c, r) => enviados.push(r) });
  const nativeImage = { createThumbnailFromPath: async (f, s) => { if (f === 'ruim') throw new Error('formato'); return { isEmpty: () => f === 'vazia', toJPEG: () => Buffer.from(String(s.width)) }; } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../main/fork/thumb-helper-preload'), 'utf8'), { require: () => ({ ipcRenderer, nativeImage }) });
  for (const [n, file] of ['boa', 'vazia', 'ruim'].entries()) ipcRenderer.emit('fork-thumb', {}, { n, file, px: 96 });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(enviados.sort((a, b) => a.n - b.n).map(r => [r.n, r.url, r.error]), [[0, 'data:image/jpeg;base64,' + Buffer.from('96').toString('base64'), ''], [1, '', ''], [2, '', 'formato']]);
});

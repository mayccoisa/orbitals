'use strict';

// Gera os arquivos do símbolo a partir de renderer/fork/brand/mark.js (fonte única):
//   constelacao-aurora.svg  (vetor mestre, usado pela marca do topo)
//   constelacao-aurora.png  (1024 px, instalador Linux)
//   constelacao-aurora.ico  (16–256 px; de 32 px para baixo usa a versão chapada)
// Rodar com o Electron do projeto, SEM ELECTRON_RUN_AS_NODE:
//   .\node_modules\electron\dist\electron.exe scripts\fork\gerar-logo.js
const path = require('path');
const fs = require('fs/promises');
const { app, BrowserWindow } = require('electron');

const BRAND = path.join(__dirname, '..', '..', 'renderer', 'fork', 'brand');
const mark = require(path.join(BRAND, 'mark.js'));
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
const FLAT_MAX = 32;

// ICO com entradas PNG (aceito pelo Windows desde o Vista).
function buildIco(entries) {
  const head = Buffer.alloc(6 + entries.length * 16);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach(({ size, png }, i) => {
    const o = 6 + i * 16;
    head.writeUInt8(size >= 256 ? 0 : size, o);
    head.writeUInt8(size >= 256 ? 0 : size, o + 1);
    head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...entries.map(e => e.png)]);
}

async function rasterize(win, svgText, size) {
  const dataUrl = await win.webContents.executeJavaScript(`(async () => {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(svgText)});
    await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = ${size};
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, ${size}, ${size});
    return c.toDataURL('image/png');
  })()`);
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function main() {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<!doctype html><meta charset="utf-8">');

  const master = mark.markSVG({ idPrefix: 'ca' });
  await fs.writeFile(path.join(BRAND, 'constelacao-aurora.svg'), master + '\n', 'utf8');
  await fs.writeFile(path.join(BRAND, 'constelacao-aurora.png'), await rasterize(win, master, 1024));

  const flat = mark.markSVG({ idPrefix: 'caf', flat: true });
  const entries = [];
  for (const size of ICO_SIZES) entries.push({ size, png: await rasterize(win, size <= FLAT_MAX ? flat : master, size) });
  await fs.writeFile(path.join(BRAND, 'constelacao-aurora.ico'), buildIco(entries));

  console.log(`[gerar-logo] svg, png 1024 e ico (${ICO_SIZES.join(', ')}) gravados em ${BRAND}`);
}

app.whenReady()
  .then(main)
  .catch(e => { console.error('[gerar-logo] falhou:', e.message); process.exitCode = 1; })
  .finally(() => app.quit());

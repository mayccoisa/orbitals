'use strict';
// [FORK] Lado de dentro da janela escondida das miniaturas (thumb-helper.js). A página é vazia e nada é exposto a ela.
const { ipcRenderer, nativeImage } = require('electron');

ipcRenderer.on('fork-thumb', async (_ev, { n, file, px }) => {
  let url = '', error = '';
  try {
    const img = await nativeImage.createThumbnailFromPath(file, { width: px, height: px });
    if (!img.isEmpty()) url = 'data:image/jpeg;base64,' + img.toJPEG(82).toString('base64');
  } catch (e) { error = String((e && e.message) || e); } // formato que o Windows não sabe desenhar
  ipcRenderer.send('fork-thumb', { n, url, error });
});

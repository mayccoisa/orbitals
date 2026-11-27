'use strict';
// [FORK] Preload bridge for the native Performance / FPS Overlay window.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('perfOverlay', {
  onUpdate: fn => {
    if (typeof fn !== 'function') return;
    ipcRenderer.on('perf-overlay:update', (_e, data) => fn(data));
  }
});

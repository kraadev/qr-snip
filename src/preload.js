'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('qr', {
  // overlay
  onOverlayInit: (cb) => ipcRenderer.on('overlay:init', (_e, d) => cb(d)),
  overlayReady: () => ipcRenderer.send('overlay:ready'),
  snipDone: (payload) => ipcRenderer.send('snip:done', payload),
  snipCancel: () => ipcRenderer.send('snip:cancel'),
  // jendela utama
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  onSettings: (cb) => ipcRenderer.on('settings:changed', (_e, s) => cb(s)),
  startSnip: () => ipcRenderer.send('snip:start'),
  // jendela hasil
  onResult: (cb) => ipcRenderer.on('result:data', (_e, d) => cb(d)),
  openItem: (index, browserId) => ipcRenderer.send('result:open', { index, browserId }),
  copyItem: (index) => ipcRenderer.send('result:copy', { index }),
  retry: () => ipcRenderer.send('result:retry'),
  closeResult: () => ipcRenderer.send('result:close'),
  resize: (height) => ipcRenderer.send('result:resize', height),
});

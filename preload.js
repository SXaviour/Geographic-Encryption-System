'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('geolock', {
  openFileDialog: () =>
    ipcRenderer.invoke('dialog:openFile'),

  checkHeader: (filePath) =>
    ipcRenderer.invoke('file:checkHeader', { filePath }),

  encryptFile: (filePath, placeName, osmPlaceId) =>
    ipcRenderer.invoke('file:encrypt', { filePath, placeName, osmPlaceId }),

  decryptFile: (filePath, placeName, osmPlaceId) =>
    ipcRenderer.invoke('file:decrypt', { filePath, placeName, osmPlaceId }),

  readLog: () =>
    ipcRenderer.invoke('log:read'),

  getVersion: () =>
    ipcRenderer.invoke('app:getVersion'),

  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close:    () => ipcRenderer.invoke('window:close'),
});

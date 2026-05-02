'use strict';

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');

const { encryptFile, decryptFile } = require('./src/encryption');
const { readFileRaw, writeFileRaw, hasGeoLockHeader, buildHeader, parseHeader } = require('./src/fileHandler');
const { setLogPath, appendLog, readLog } = require('./src/logger');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    title: 'GeoLock',
    backgroundColor: '#000000',
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

//  IPC: Window controls 
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (mainWindow) mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
});
ipcMain.handle('window:close', () => mainWindow?.close());

app.whenReady().then(() => {
  setLogPath(app.getPath('userData'));
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

//  IPC: Open file dialog 
ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'] });
  return { filePath: result.canceled ? null : result.filePaths[0] };
});

//  IPC: Check if file has GeoLock header 
ipcMain.handle('file:checkHeader', (_event, { filePath }) => {
  try {
    const isEncrypted = hasGeoLockHeader(filePath);
    return { isEncrypted, error: null };
  } catch (err) {
    return { isEncrypted: false, error: err.message };
  }
});

// IPC: Encrypt file in-place 
ipcMain.handle('file:encrypt', async (_event, { filePath, placeName, osmPlaceId }) => {
  if (!placeName || !osmPlaceId) {
    return { success: false, error: 'No place selected. Please pin a location on the map.' };
  }

  try {
    const rawBytes = readFileRaw(filePath);

    if (hasGeoLockHeader(rawBytes)) {
      return { success: false, error: 'This file is already encrypted by GeoLock.' };
    }

    const { ciphertext, iv, authTag, salt } = await encryptFile(rawBytes, placeName, osmPlaceId);
    const header = buildHeader(salt, iv, authTag);
    writeFileRaw(filePath, Buffer.concat([header, ciphertext]));

    appendLog({ filePath });

    return { success: true, placeName, error: null };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

//  IPC: Decrypt file in-place 
ipcMain.handle('file:decrypt', async (_event, { filePath, placeName, osmPlaceId }) => {
  if (!placeName || !osmPlaceId) {
    return { success: false, error: 'No place selected. Please pin a location on the map.' };
  }

  try {
    const rawBytes = readFileRaw(filePath);

    if (!hasGeoLockHeader(rawBytes)) {
      return { success: false, error: 'This file was not encrypted by GeoLock.' };
    }

    const { salt, iv, authTag, ciphertext } = parseHeader(rawBytes);
    const plaintext = await decryptFile(ciphertext, salt, iv, authTag, placeName, osmPlaceId);
    writeFileRaw(filePath, plaintext);

    return { success: true, error: null };
  } catch (err) {
    if (err.code === 'ERR_CRYPTO_GCM_AUTH_FAILED' || err.message.includes('auth')) {
      return { success: false, error: 'Wrong location — decryption failed. Please select the exact place used during encryption.' };
    }
    return { success: false, error: err.message };
  }
});

//  IPC: Read encryption log 
ipcMain.handle('log:read', () => {
  try {
    return { entries: readLog(), error: null };
  } catch (err) {
    return { entries: [], error: err.message };
  }
});

//  IPC: App version 
ipcMain.handle('app:getVersion', () => ({ version: app.getVersion() }));

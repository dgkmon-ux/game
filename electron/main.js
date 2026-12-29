'use strict';
// Electron main process. Loads dist/index.html (run `npm run build` first) or src/ui/index.html in development.
const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { createSteam } = require('./steam.js');

const root = path.join(__dirname, '..');
const savePath = () => path.join(app.getPath('userData'), 'saves', 'slot1.json'); // Steam Auto-Cloud syncs this folder
const steam = createSteam({ queueFile: path.join(app.getPath('userData'), 'steam-queue.json') });

// Overlay must be enabled before the first window. Guarded: the native module may be absent.
try { require('steamworks.js').electronEnableSteamOverlay(); } catch { /* not running under Steam */ }

function createWindow() {
  const win = new BrowserWindow({
    width: 1366, height: 800, minWidth: 960, minHeight: 600, backgroundColor: '#070a14', autoHideMenuBar: true, title: 'Singularity Inc.',
    icon: path.join(root, 'assets', 'art', 'brand', 'icon.svg'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  const dist = path.join(root, 'dist', 'index.html');
  win.loadFile(fs.existsSync(dist) ? dist : path.join(root, 'src', 'ui', 'index.html'));
  // Never navigate away or open new windows from the game page.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  return win;
}

ipcMain.on('save:read', (e) => { try { e.returnValue = fs.readFileSync(savePath(), 'utf8'); } catch { e.returnValue = null; } });
ipcMain.on('save:write', (_e, json) => {
  if (typeof json !== 'string' || json.length > 1_000_000) return;
  try { fs.mkdirSync(path.dirname(savePath()), { recursive: true }); fs.writeFileSync(`${savePath()}.tmp`, json); fs.renameSync(`${savePath()}.tmp`, savePath()); } catch { /* disk full or read-only: localStorage still has it */ }
});
ipcMain.on('steam:unlock', (_e, id) => { steam.unlock(id); });

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  createWindow();
  steam.flush();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

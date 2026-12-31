// The Windows app: the same game files as the website, in their own window.
const { app, BrowserWindow, ipcMain, protocol, net, shell, Menu, powerSaveBlocker } = require('electron'), path = require('node:path'), { pathToFileURL } = require('node:url'), fs = require('node:fs');
protocol.registerSchemesAsPrivileged([{ scheme: 'ranch', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
// Progress lives here, apart from the program, so updates and reinstalls never touch it. Do not change this path, even if the game is renamed.
/* Checks bring their own folder, so they never touch the saves of a player. */ app.setPath('userData', (process.env.RANCH_TEST && process.env.RANCH_DATA) || path.join(app.getPath('appData'), 'Untitled Ranch Game'));
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// VSync has to be chosen before the window exists, so the game leaves a note here for next time.
const VSYNC = path.join(app.getPath('userData'), 'vsync-off'), FREE = fs.existsSync(VSYNC); ipcMain.on('free-running', (e) => { e.returnValue = FREE; }); if (FREE) { app.commandLine.appendSwitch('disable-gpu-vsync'); app.commandLine.appendSwitch('disable-frame-rate-limit'); }
ipcMain.on('vsync', (_, on) => { try { if (on) fs.rmSync(VSYNC, { force: true }); else fs.writeFileSync(VSYNC, ''); } catch { /* it stays as it was */ } });
if (!app.requestSingleInstanceLock() && !process.env.RANCH_TEST) app.quit();
const ROOT = path.join(__dirname, 'app'); let win = null;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle('ranch', (q) => { let p = decodeURIComponent(new URL(q.url).pathname); if (p === '/') p = '/index.html'; const f = path.normalize(path.join(ROOT, p)); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 }); return net.fetch(pathToFileURL(f).href); });
  Menu.setApplicationMenu(null); win = new BrowserWindow({ width: 1280, height: 720, minWidth: 800, minHeight: 480, backgroundColor: '#050607', autoHideMenuBar: true, fullscreen: !process.env.RANCH_TEST, title: 'Untitled Ranch Game', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('ranch://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  powerSaveBlocker.start('prevent-display-sleep'); win.loadURL('ranch://game/index.html' + (process.env.RANCH_TEST ? '?debug=1' : ''));
});
// New versions download in the background and install when the game closes, or when the player asks from the menu.
if (app.isPackaged) {
  const { autoUpdater: up } = require('electron-updater'); let v = '', last = null; const tell = (state, pct) => { last = { v, state, pct }; if (win && !win.isDestroyed()) win.webContents.send('update', last); };
  up.autoDownload = true; up.autoInstallOnAppQuit = true; up.allowDowngrade = false; up.on('update-available', (i) => { v = i.version; tell('loading', 0); }); up.on('download-progress', (p) => tell('loading', p.percent)); up.on('update-downloaded', (i) => { v = i.version; tell('ready', 100); }); up.on('error', () => { if (v && last?.state !== 'ready') tell('failed', 0); });
  ipcMain.on('update-check', () => { if (last?.state === 'ready' || last?.state === 'loading') { win.webContents.send('update', last); return; } up.checkForUpdates().catch(() => {}); }); ipcMain.on('update-install', () => { if (last?.state === 'ready') up.quitAndInstall(true, true); });
}
app.on('window-all-closed', () => app.quit());

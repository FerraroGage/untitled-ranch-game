// The Windows app: the same game files as the website, in their own window.
const { app, BrowserWindow, protocol, net, shell, Menu, powerSaveBlocker } = require('electron'), path = require('node:path'), { pathToFileURL } = require('node:url'), fs = require('node:fs');
protocol.registerSchemesAsPrivileged([{ scheme: 'ranch', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock() && !process.env.RANCH_TEST) app.quit();
const ROOT = path.join(__dirname, 'app'); let win = null;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle('ranch', (q) => { let p = decodeURIComponent(new URL(q.url).pathname); if (p === '/') p = '/index.html'; const f = path.normalize(path.join(ROOT, p)); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 }); return net.fetch(pathToFileURL(f).href); });
  Menu.setApplicationMenu(null); win = new BrowserWindow({ width: 1280, height: 720, minWidth: 800, minHeight: 480, backgroundColor: '#050607', autoHideMenuBar: true, fullscreen: !process.env.RANCH_TEST, title: 'Untitled Ranch Game', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('ranch://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  powerSaveBlocker.start('prevent-display-sleep'); win.loadURL('ranch://game/index.html' + (process.env.RANCH_TEST ? '?debug=1' : ''));
});
app.on('window-all-closed', () => app.quit());

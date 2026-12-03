'use strict';
const {
  app, BrowserWindow, Tray, Menu, globalShortcut, desktopCapturer,
  screen, ipcMain, shell, clipboard, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { decodeInWorker } = require('./decode-async');
const { classify } = require('./links');
const { listBrowsers } = require('./browsers');

const HOTKEY = 'CommandOrControl+Shift+Q';
const HOTKEY_LABEL = 'Ctrl + Shift + Q';
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');
const TRAY_ICON = path.join(__dirname, '..', 'assets', 'tray.png');
const PRELOAD = path.join(__dirname, 'preload.js');
const web = (f) => path.join(__dirname, 'web', f);
const webPrefs = () => ({ preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true });

process.on('uncaughtException', (err) => console.error('uncaughtException:', err));
process.on('unhandledRejection', (err) => console.error('unhandledRejection:', err));

app.setAppUserModelId('com.qrsnip.app');

let mainWin = null;
let tray = null;
let resultWin = null;
let resultReady = false;
let resultPending = null;
let overlays = [];
let snipping = false;
let quitting = false;
let hotkeyOk = false;
let currentItems = [];
let settings = { alwaysDefault: false, autoStart: false };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- settings
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    if (typeof s.alwaysDefault === 'boolean') settings.alwaysDefault = s.alwaysDefault;
    if (typeof s.autoStart === 'boolean') settings.autoStart = s.autoStart;
  } catch (_) { /* pertama kali jalan */ }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch (_) { /* abaikan */ }
}

function applyAutoStart() {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.autoStart,
      // versi portable berjalan dari folder sementara; path aslinya ada di env ini
      path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
      args: ['--hidden'],
    });
  } catch (_) { /* abaikan */ }
}

function settingsPayload() {
  return { ...settings, hotkey: HOTKEY_LABEL, hotkeyOk };
}

function pushSettings() {
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('settings:changed', settingsPayload());
  rebuildTrayMenu();
}

// ---------------------------------------------------------------- browser
let browserCache = { at: 0, list: [] };

async function getBrowsers() {
  if (browserCache.list.length && Date.now() - browserCache.at < 60000) return browserCache.list;
  let list = [];
  try { list = await listBrowsers(); } catch (_) { list = []; }
  if (list.length && !list.some((b) => b.isDefault)) {
    try {
      const info = await app.getApplicationInfoForProtocol('https://');
      const p = String((info && info.path) || '').toLowerCase();
      const hit = list.find((b) => b.exe.toLowerCase() === p);
      if (hit) hit.isDefault = true;
    } catch (_) { /* tidak apa-apa */ }
  }
  // browser default tampil paling atas
  list.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  browserCache = { at: Date.now(), list };
  return list;
}

async function openUrl(rawUrl, browserId) {
  const c = classify(rawUrl);
  if (c.kind !== 'url') return false; // hanya http/https yang boleh dibuka
  if (browserId !== null && browserId !== undefined) {
    const b = (await getBrowsers()).find((x) => x.id === String(browserId));
    if (b) {
      try {
        const child = spawn(b.exe, [c.url], { detached: true, stdio: 'ignore' });
        child.on('error', () => { shell.openExternal(c.url).catch(() => {}); });
        child.unref();
        return true;
      } catch (_) { /* jatuh ke browser default */ }
    }
  }
  try { await shell.openExternal(c.url); return true; } catch (_) { return false; }
}

// ---------------------------------------------------------------- snip
async function captureDisplays() {
  const displays = screen.getAllDisplays();
  const shots = [];
  for (let i = 0; i < displays.length; i++) {
    const d = displays[i];
    const sf = d.scaleFactor || 1;
    const size = { width: Math.round(d.size.width * sf), height: Math.round(d.size.height * sf) };
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const src = sources.find((s) => s.display_id === String(d.id)) || sources[i] || sources[0];
    if (!src || src.thumbnail.isEmpty()) continue;
    shots.push({ display: d, png: src.thumbnail.toPNG() });
  }
  return shots;
}

function createOverlay(shot, active) {
  const b = shot.display.bounds;
  const win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false,
    backgroundColor: '#000000', webPreferences: webPrefs(),
  });
  win.qrActive = active;
  win.setMenuBarVisibility(false);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setBounds(b);
  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed()) win.webContents.send('overlay:init', { png: shot.png });
  });
  win.loadFile(web('overlay.html'));
  return win;
}

function closeOverlays() {
  try { globalShortcut.unregister('Escape'); } catch (_) { /* abaikan */ }
  for (const w of overlays) if (!w.isDestroyed()) w.destroy();
  overlays = [];
  snipping = false;
}

function cancelSnip() {
  if (snipping || overlays.length) closeOverlays();
}

async function startSnip() {
  if (snipping) return;
  snipping = true;
  try {
    closeResult();
    if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) mainWin.hide();
    await sleep(250); // beri waktu jendela hilang dari layar sebelum ditangkap

    const shots = await captureDisplays();
    if (!shots.length) {
      snipping = false;
      showResult({ state: 'error', message: 'Gagal mengambil tangkapan layar.' });
      return;
    }
    try { globalShortcut.register('Escape', cancelSnip); } catch (_) { /* abaikan */ }

    const active = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    overlays = shots.map((s) => createOverlay(s, s.display.id === active.id));
  } catch (err) {
    console.error('startSnip:', err);
    closeOverlays();
    showResult({ state: 'error', message: 'Gagal memulai pemilihan area.' });
  }
}

function toClamped(x) {
  if (x instanceof Uint8ClampedArray) return x;
  if (x instanceof Uint8Array) return new Uint8ClampedArray(x.buffer, x.byteOffset, x.length);
  return Uint8ClampedArray.from(x || []);
}

async function runScan(img) {
  const timer = setTimeout(() => showResult({ state: 'scanning' }), 700);
  let results = [];
  try { results = await decodeInWorker(img); } finally { clearTimeout(timer); }
  await handleResults(results);
}

async function handleResults(results) {
  const items = results.map((r) => {
    const c = classify(r.text);
    return { text: r.text, kind: c.kind, url: c.url || null };
  });
  currentItems = items;
  if (!items.length) { showResult({ state: 'none' }); return; }

  const browsers = await getBrowsers();
  if (items.length === 1 && items[0].kind === 'url' && (settings.alwaysDefault || browsers.length <= 1)) {
    closeResult();
    await openUrl(items[0].url, null); // browser default
    return;
  }
  showResult({
    state: 'found',
    items: items.map((i) => ({ text: i.text, kind: i.kind })),
    browsers: browsers.map((b) => ({ id: b.id, name: b.name, isDefault: b.isDefault })),
    alwaysDefault: settings.alwaysDefault,
  });
}

// ---------------------------------------------------------------- jendela hasil
function ensureResultWindow() {
  if (resultWin && !resultWin.isDestroyed()) return resultWin;
  resultReady = false;
  resultWin = new BrowserWindow({
    width: 480, height: 220, useContentSize: true, resizable: false, minimizable: false,
    maximizable: false, fullscreenable: false, alwaysOnTop: true, show: false, title: 'QR Snip',
    icon: ICON, backgroundColor: '#0b1220', autoHideMenuBar: true, webPreferences: webPrefs(),
  });
  resultWin.qrPlaced = false;
  resultWin.setMenuBarVisibility(false);
  resultWin.on('closed', () => { resultWin = null; resultReady = false; resultPending = null; });
  resultWin.webContents.once('did-finish-load', () => {
    resultReady = true;
    if (resultPending) { resultWin.webContents.send('result:data', resultPending); resultPending = null; }
  });
  resultWin.loadFile(web('result.html'));
  return resultWin;
}

function showResult(payload) {
  const win = ensureResultWindow();
  if (resultReady) win.webContents.send('result:data', payload);
  else resultPending = payload;
  // jaga-jaga bila renderer tidak mengirim ukuran
  setTimeout(() => { if (!win.isDestroyed() && !win.isVisible()) placeAndShow(win); }, 600);
}

function placeAndShow(win) {
  if (!win.qrPlaced) {
    const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const [w, h] = win.getSize();
    win.setPosition(
      Math.round(d.workArea.x + (d.workArea.width - w) / 2),
      Math.round(d.workArea.y + (d.workArea.height - h) / 2),
    );
    win.qrPlaced = true;
  }
  if (!win.isVisible()) win.show();
  win.focus();
}

function closeResult() {
  if (resultWin && !resultWin.isDestroyed()) resultWin.destroy();
  resultWin = null; resultReady = false; resultPending = null;
}

// ---------------------------------------------------------------- jendela utama + tray
function createMain(show) {
  mainWin = new BrowserWindow({
    width: 400, height: 440, resizable: false, maximizable: false, fullscreenable: false,
    show: false, title: 'QR Snip', icon: ICON, backgroundColor: '#0b1220',
    autoHideMenuBar: true, webPreferences: webPrefs(),
  });
  mainWin.setMenuBarVisibility(false);
  mainWin.loadFile(web('index.html'));
  mainWin.once('ready-to-show', () => { if (show) mainWin.show(); });
  mainWin.on('close', (e) => {
    if (!quitting) { e.preventDefault(); mainWin.hide(); } // tetap hidup di tray
  });
}

function showMain() {
  if (!mainWin || mainWin.isDestroyed()) createMain(true);
  else { if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus(); }
}

function rebuildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Pindai QR (${HOTKEY_LABEL})`, click: () => startSnip() },
    { label: 'Buka jendela', click: showMain },
    { type: 'separator' },
    {
      label: 'Selalu buka di browser default', type: 'checkbox', checked: settings.alwaysDefault,
      click: (item) => {
        settings.alwaysDefault = item.checked; saveSettings(); pushSettings();
      },
    },
    { type: 'separator' },
    { label: 'Keluar', click: () => { quitting = true; app.quit(); } },
  ]));
}

function buildTray() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON));
  tray.setToolTip(`QR Snip — ${HOTKEY_LABEL} untuk memindai`);
  tray.on('click', () => startSnip());
  rebuildTrayMenu();
}

// ---------------------------------------------------------------- IPC
ipcMain.handle('settings:get', () => settingsPayload());
ipcMain.handle('settings:set', (_e, patch) => {
  if (patch && typeof patch.alwaysDefault === 'boolean') settings.alwaysDefault = patch.alwaysDefault;
  if (patch && typeof patch.autoStart === 'boolean') settings.autoStart = patch.autoStart;
  saveSettings(); applyAutoStart(); rebuildTrayMenu();
  return settingsPayload();
});
ipcMain.on('snip:start', () => startSnip());
ipcMain.on('snip:cancel', () => cancelSnip());

ipcMain.on('overlay:ready', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || win.isDestroyed() || !overlays.includes(win)) return;
  if (win.qrActive) { win.show(); win.focus(); } else win.showInactive();
});

ipcMain.on('snip:done', async (_e, p) => {
  if (!snipping && !overlays.length) return; // sudah dibatalkan
  const w = p && Number.isInteger(p.width) ? p.width : 0;
  const h = p && Number.isInteger(p.height) ? p.height : 0;
  const data = p ? toClamped(p.data) : null;
  closeOverlays();
  if (!data || w < 1 || h < 1 || w > 16384 || h > 16384 || data.length !== w * h * 4) return;
  await runScan({ width: w, height: h, data });
});

const validIndex = (i) => Number.isInteger(i) && i >= 0 && i < currentItems.length;

ipcMain.on('result:open', async (_e, p) => {
  if (!p || !validIndex(p.index) || currentItems[p.index].kind !== 'url') return;
  const ok = await openUrl(currentItems[p.index].url, p.browserId);
  if (ok && currentItems.length === 1) closeResult();
});
ipcMain.on('result:copy', (_e, p) => {
  if (p && validIndex(p.index)) clipboard.writeText(currentItems[p.index].text);
});
ipcMain.on('result:retry', () => startSnip());
ipcMain.on('result:close', () => closeResult());
ipcMain.on('result:resize', (e, height) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win || win.isDestroyed() || win !== resultWin) return;
  const h = Math.max(140, Math.min(640, Math.ceil(Number(height) || 0)));
  win.setContentSize(480, h);
  placeAndShow(win);
});

// ---------------------------------------------------------------- siklus hidup app
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());
  app.on('window-all-closed', () => { /* tetap berjalan di tray */ });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    loadSettings();
    try { hotkeyOk = globalShortcut.register(HOTKEY, () => startSnip()); } catch (_) { hotkeyOk = false; }
    buildTray();
    createMain(!process.argv.includes('--hidden'));
    applyAutoStart();
  });
}

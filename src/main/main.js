'use strict';
/* =============================================================================
   Reproductor XP 2.0 — proceso principal (la parte "de Windows" del programa)
   Se encarga de la ventana, la miniatura, los archivos, la bandeja del sistema,
   los botones de la barra de tareas y el puente con Spotify.
============================================================================= */
const {
  app, BrowserWindow, ipcMain, screen, shell, dialog, Menu, Tray,
  nativeImage, globalShortcut, session, desktopCapturer, protocol
} = require('electron');
const { Readable } = require('stream');
const path = require('path');
const fs = require('fs');
const store = require('./store');
const spotify = require('./spotify');

const ASSETS = path.join(__dirname, '..', 'assets');
const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.flac', '.wma', '.webm', '.mp4'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'];

const SIZE = {
  normal: { w: 720, h: 640, minW: 560, minH: 520 },
  desk: { w: 940, h: 760, minW: 760, minH: 640 },
  mini: { w: 300, h: 400 }
};

let win = null, tray = null;
let mode = 'normal';              // normal | mini | max | full
let saved = null;                 // tamaño antes de miniatura / maximizar
let estado = { playing: false, title: 'Reproductor XP' };
let pendientes = [];              // archivos recibidos antes de que la interfaz esté lista

/* ---------- Protocolo xpm:// para servir tu música e imágenes a la interfaz (con saltos dentro de la canción) ---------- */
protocol.registerSchemesAsPrivileged([{ scheme: 'xpm', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wma': 'audio/x-ms-wma', '.webm': 'audio/webm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp', '.webp': 'image/webp' };
const urlDe = p => 'xpm://f/' + Buffer.from(p, 'utf8').toString('base64url');
async function servir(req) {
  let p;
  try { p = Buffer.from(new URL(req.url).pathname.slice(1), 'base64url').toString('utf8'); } catch (e) { return new Response('', { status: 400 }); }
  const type = MIME[path.extname(p).toLowerCase()];
  if (!type) return new Response('', { status: 403 });
  let st;
  try { st = await fs.promises.stat(p); if (!st.isFile()) throw 0; } catch (e) { return new Response('', { status: 404 }); }
  let start = 0, end = st.size - 1, status = 200;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (m && st.size) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); }
    else if (m[2]) start = Math.max(0, st.size - +m[2]);
    if (start > end) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + st.size } });
    status = 206;
  }
  const h = { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' };
  if (status === 206) h['Content-Range'] = 'bytes ' + start + '-' + end + '/' + st.size;
  return new Response(Readable.toWeb(fs.createReadStream(p, { start, end })), { status, headers: h });
}

/* ---------- Una sola copia del programa ---------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', (e, argv) => {
  const files = archivosDeArgs(argv);
  if (files.length) enviar('open-files', files);
  if (win) { if (mode === 'mini') salirMini(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});
function archivosDeArgs(argv) {
  return argv.slice(1).filter(a => {
    try { return !a.startsWith('-') && fs.statSync(a).isFile() && AUDIO_EXT.includes(path.extname(a).toLowerCase()); } catch (e) { return false; }
  });
}

/* ---------- Ventana ---------- */
function crearVentana() {
  const s = store.get('settings') || {};
  const base = s.desk ? SIZE.desk : SIZE.normal;
  const b = store.get('bounds');
  win = new BrowserWindow({
    width: b && b.width >= base.minW ? b.width : base.w,
    height: b && b.height >= base.minH ? b.height : base.h,
    x: b ? b.x : undefined, y: b ? b.y : undefined,
    minWidth: base.minW, minHeight: base.minH,
    frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false,
    backgroundColor: '#00000000', show: false,
    title: 'Reproductor XP',
    icon: path.join(ASSETS, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  });
  if (b && !visibleEnPantalla(b)) win.center();
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => { win.show(); actualizarThumbar(); });
  win.on('closed', () => { win = null; pararSeguimiento(); });
  win.on('moved', guardarPosicion);
  // Escape siempre funciona como salida de emergencia de la miniatura / pantalla completa
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || input.key !== 'Escape') return;
    if (mode === 'mini') { salirMini(); e.preventDefault(); }
    else if (mode === 'full') { pantallaCompleta(false); e.preventDefault(); }
  });
  // Nunca se abren páginas dentro del programa: los enlaces van al navegador
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}
function visibleEnPantalla(b) {
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x + 80 > a.x && b.x < a.x + a.width - 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 60;
  });
}
function guardarPosicion() {
  if (!win || mode !== 'normal') return;
  store.set('bounds', win.getBounds());
}
const enviar = (canal, ...args) => { if (win && !win.isDestroyed()) win.webContents.send(canal, ...args); };
const avisarModo = () => enviar('mode', mode);

/* ---------- Miniatura ---------- */
function entrarMini() {
  if (!win || mode === 'mini') return;
  if (mode === 'full') pantallaCompleta(false);
  if (mode === 'max') { mode = 'normal'; win.setBounds(saved); }
  saved = win.getBounds();
  mode = 'mini';
  const s = store.get('settings') || {};
  const wa = screen.getDisplayMatching(saved).workArea;
  const m = store.get('miniBounds');
  win.setMinimumSize(220, 280);
  const pos = m && visibleEnPantalla(m) ? { x: m.x, y: m.y } : { x: wa.x + wa.width - SIZE.mini.w - 16, y: wa.y + wa.height - SIZE.mini.h - 16 };
  win.setBounds({ ...pos, width: SIZE.mini.w, height: SIZE.mini.h });
  win.setAlwaysOnTop(s.miniTop !== false, 'floating');
  win.setOpacity(Math.min(1, Math.max(0.3, s.miniOpacity || 1)));
  avisarModo();
}
function salirMini() {
  if (!win || mode !== 'mini') return;
  pararSeguimiento();
  store.set('miniBounds', win.getBounds());
  mode = 'normal';
  win.setAlwaysOnTop(false);
  win.setOpacity(1);
  aplicarMinimo();
  let b = saved;
  if (!b || !visibleEnPantalla(b)) { const t = tamBase(); b = { width: t.w, height: t.h, ...centro(t.w, t.h) }; }
  win.setBounds(b);
  // En Windows las ventanas transparentes a veces ignoran el primer cambio de tamaño
  setTimeout(() => { if (win && mode === 'normal') win.setBounds(b); }, 120);
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  avisarModo();
}
const tamBase = () => ((store.get('settings') || {}).desk ? SIZE.desk : SIZE.normal);
function aplicarMinimo() { const t = tamBase(); win.setMinimumSize(t.minW, t.minH); }
function centro(w, h) {
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  return { x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + Math.round((wa.height - h) / 2) };
}

/* ---------- Maximizar y pantalla completa (a mano: las ventanas transparentes no lo hacen solas) ---------- */
function maximizar(on) {
  if (!win || mode === 'mini' || mode === 'full') return;
  if (on && mode !== 'max') {
    saved = win.getBounds(); mode = 'max';
    win.setBounds(screen.getDisplayMatching(saved).workArea);
  } else if (!on && mode === 'max') {
    mode = 'normal'; win.setBounds(saved);
  }
  avisarModo();
}
let previoFull = null;
function pantallaCompleta(on) {
  if (!win) return;
  if (on && mode !== 'full') {
    previoFull = { mode, bounds: win.getBounds() };
    if (mode === 'mini') { win.setAlwaysOnTop(false); win.setOpacity(1); }
    mode = 'full';
    win.setBounds(screen.getDisplayMatching(win.getBounds()).bounds);
    win.setAlwaysOnTop(true, 'screen-saver');
  } else if (!on && mode === 'full') {
    win.setAlwaysOnTop(false);
    const p = previoFull || { mode: 'normal', bounds: saved };
    mode = p.mode;
    win.setBounds(p.bounds);
    if (mode === 'mini') { const s = store.get('settings') || {}; win.setAlwaysOnTop(s.miniTop !== false, 'floating'); win.setOpacity(s.miniOpacity || 1); }
  }
  avisarModo();
}

/* ---------- Arrastrar (miniatura) y cambiar tamaño siguiendo el cursor ---------- */
let seguir = null;
function pararSeguimiento() { clearInterval(seguir); seguir = null; }
function seguirCursor(tipo) {
  pararSeguimiento();
  if (!win) return;
  const c0 = screen.getCursorScreenPoint(), b0 = win.getBounds(), t0 = Date.now();
  const min = win.getMinimumSize();
  seguir = setInterval(() => {
    if (!win || Date.now() - t0 > 120000) return pararSeguimiento();
    const c = screen.getCursorScreenPoint(), dx = c.x - c0.x, dy = c.y - c0.y;
    if (tipo === 'move') win.setBounds({ x: b0.x + dx, y: b0.y + dy, width: b0.width, height: b0.height });
    else win.setBounds({ x: b0.x, y: b0.y, width: Math.max(min[0], b0.width + dx), height: Math.max(min[1], b0.height + dy) });
  }, 16);
}

/* ---------- Bandeja del sistema y botones de la vista previa de la barra de tareas ---------- */
const icono = n => nativeImage.createFromPath(path.join(ASSETS, n));
function crearBandeja() {
  try {
    tray = new Tray(icono('tray.png'));
    tray.setToolTip('Reproductor XP');
    tray.on('click', () => { if (!win) return; if (mode === 'mini') return win.show(); win.isVisible() && win.isFocused() ? win.minimize() : (win.show(), win.focus()); });
    actualizarBandeja();
  } catch (e) { tray = null; }
}
function actualizarBandeja() {
  if (!tray) return;
  tray.setToolTip(('Reproductor XP — ' + (estado.title || '')).slice(0, 120));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: estado.title ? String(estado.title).slice(0, 60) : 'Reproductor XP', enabled: false },
    { type: 'separator' },
    { label: estado.playing ? 'Pausa' : 'Reproducir', click: () => enviar('cmd', 'toggle') },
    { label: 'Anterior', click: () => enviar('cmd', 'prev') },
    { label: 'Siguiente', click: () => enviar('cmd', 'next') },
    { type: 'separator' },
    { label: mode === 'mini' ? 'Volver a la ventana completa' : 'Modo miniatura', click: () => (mode === 'mini' ? salirMini() : entrarMini()) },
    { label: 'Abrir Spotify', click: () => spotify.abrirApp().then(r => enviar('sp-launch', r)) },
    { label: 'Mostrar el reproductor', click: () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } } },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() }
  ]));
}
function actualizarThumbar() {
  if (!win || process.platform !== 'win32') return;
  try {
    win.setThumbarButtons([
      { tooltip: 'Anterior', icon: icono('th-prev.png'), click: () => enviar('cmd', 'prev') },
      { tooltip: estado.playing ? 'Pausa' : 'Reproducir', icon: icono(estado.playing ? 'th-pause.png' : 'th-play.png'), click: () => enviar('cmd', 'toggle') },
      { tooltip: 'Siguiente', icon: icono('th-next.png'), click: () => enviar('cmd', 'next') }
    ]);
  } catch (e) { /* no crítico */ }
}

/* ---------- Archivos ---------- */
function leerCarpeta(dir, out, prof) {
  if (prof > 6 || out.length > 5000) return;
  let items = [];
  try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  for (const it of items) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) leerCarpeta(p, out, prof + 1);
    else if (AUDIO_EXT.includes(path.extname(it.name).toLowerCase())) out.push(p);
  }
}
function expandir(rutas) {
  const out = [];
  for (const r of rutas || []) {
    try {
      const st = fs.statSync(r);
      if (st.isDirectory()) leerCarpeta(r, out, 0);
      else if (AUDIO_EXT.includes(path.extname(r).toLowerCase())) out.push(r);
    } catch (e) { /* ruta que ya no existe */ }
  }
  return out;
}
let mm = null;
async function metadatos(p, conPortada) {
  const base = { path: p, url: urlDe(p), title: path.basename(p, path.extname(p)), artist: '', album: '', dur: 0, exists: fs.existsSync(p) };
  if (!base.exists) return base;
  try {
    mm = mm || require('music-metadata');
    const m = await mm.parseFile(p, { skipCovers: !conPortada, duration: false });
    const c = m.common || {};
    if (c.title) base.title = c.title;
    base.artist = c.artist || (c.artists || []).join(', ') || '';
    base.album = c.album || '';
    base.dur = m.format && m.format.duration ? m.format.duration : 0;
    if (conPortada && c.picture && c.picture[0]) {
      const pic = c.picture[0];
      if (pic.data.length < 6 * 1024 * 1024) base.cover = 'data:' + (pic.format || 'image/jpeg') + ';base64,' + Buffer.from(pic.data).toString('base64');
    }
  } catch (e) { /* archivo sin etiquetas: se usa el nombre */ }
  return base;
}

/* ---------- Mensajes desde la interfaz ---------- */
ipcMain.handle('store:all', () => store.all());
ipcMain.on('store:set', (e, k, v) => store.set(k, v));
ipcMain.handle('ui:ready', () => { const f = [...new Set(pendientes)]; pendientes = []; return { files: f, platform: process.platform, version: app.getVersion() }; });
ipcMain.on('win:min', () => win && win.minimize());
ipcMain.on('win:max', (e, on) => maximizar(on));
ipcMain.on('win:full', (e, on) => pantallaCompleta(on));
ipcMain.on('win:mini', (e, on) => (on ? entrarMini() : salirMini()));
ipcMain.on('win:quit', () => app.quit());
ipcMain.on('win:track', (e, tipo) => (tipo ? seguirCursor(tipo) : (pararSeguimiento(), mode === 'mini' ? store.set('miniBounds', win.getBounds()) : guardarPosicion())));
ipcMain.on('win:top', (e, v) => { if (win && mode === 'mini') win.setAlwaysOnTop(!!v, 'floating'); });
ipcMain.on('win:opacity', (e, v) => { if (win && mode === 'mini') win.setOpacity(Math.min(1, Math.max(0.3, Number(v) || 1))); });
ipcMain.on('win:desk', (e, on) => {
  if (!win || mode !== 'normal') return;
  const t = on ? SIZE.desk : SIZE.normal, b = win.getBounds();
  win.setMinimumSize(t.minW, t.minH);
  win.setBounds({ x: b.x + Math.round((b.width - t.w) / 2), y: b.y, width: t.w, height: t.h });
});
ipcMain.on('win:menu', () => {
  if (!win) return;
  Menu.buildFromTemplate([
    { label: 'Volver a la ventana completa', visible: mode === 'mini', click: salirMini },
    { label: 'Modo miniatura', visible: mode !== 'mini', click: entrarMini },
    { label: 'Siempre encima', type: 'checkbox', visible: mode === 'mini', checked: win.isAlwaysOnTop(), click: m => { win.setAlwaysOnTop(m.checked, 'floating'); enviar('mini-top', m.checked); } },
    { type: 'separator' },
    { label: 'Abrir Spotify', click: () => spotify.abrirApp().then(r => enviar('sp-launch', r)) },
    { type: 'separator' },
    { label: 'Cerrar el reproductor', click: () => app.quit() }
  ]).popup({ window: win });
});
ipcMain.on('state', (e, s) => {
  const cambia = s.playing !== estado.playing || s.title !== estado.title;
  estado = s;
  if (cambia) { actualizarThumbar(); actualizarBandeja(); if (win) win.setTitle(s.title ? s.title + ' — Reproductor XP' : 'Reproductor XP'); }
});
ipcMain.handle('files:pick', async (e, tipo) => {
  const opts = tipo === 'folder'
    ? { title: 'Elige una carpeta con música', properties: ['openDirectory', 'multiSelections'] }
    : tipo === 'image'
      ? { title: 'Elige una imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: IMAGE_EXT.map(x => x.slice(1)) }] }
      : { title: 'Agregar música', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Música', extensions: AUDIO_EXT.map(x => x.slice(1)) }, { name: 'Todos los archivos', extensions: ['*'] }] };
  const r = await dialog.showOpenDialog(win, opts);
  if (r.canceled) return [];
  if (tipo === 'image') return r.filePaths.map(p => ({ path: p, url: urlDe(p) }));
  return expandir(r.filePaths);
});
ipcMain.handle('files:expand', (e, rutas) => expandir(rutas));
ipcMain.handle('files:meta', (e, p, conPortada) => metadatos(p, !!conPortada));
ipcMain.handle('files:url', (e, p) => { try { return p && fs.existsSync(p) ? urlDe(p) : null; } catch (er) { return null; } });
ipcMain.on('files:show', (e, p) => { try { shell.showItemInFolder(p); } catch (er) { /* nada */ } });
ipcMain.on('open-url', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

/* ---------- Arranque ---------- */
app.whenReady().then(() => {
  protocol.handle('xpm', servir);
  // Captura del sonido del sistema (solo audio) para que el visualizador reaccione a Spotify de verdad
  try {
    session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then(src => cb(src[0] ? { video: src[0], audio: 'loopback' } : {}))
        .catch(() => cb({}));
    });
  } catch (e) { /* versión sin soporte: el visualizador usa la animación */ }
  // Solo se conceden los permisos que el reproductor usa
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'display-capture'));

  pendientes = archivosDeArgs(process.argv);
  crearVentana();
  crearBandeja();
  spotify.iniciar({ enviar, ipcMain });
  try {
    globalShortcut.register('CommandOrControl+Alt+M', () => { if (!win) return; mode === 'mini' ? salirMini() : entrarMini(); });
  } catch (e) { /* atajo ocupado por otro programa */ }
});
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch (e) {} spotify.detener(); store.flush(); });
app.on('window-all-closed', () => app.quit());

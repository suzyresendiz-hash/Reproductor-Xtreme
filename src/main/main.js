'use strict';
/* =============================================================================
   Reproductor Xtreme — proceso principal (código hecho por Claude, idea por DRPIELZ) (la parte "de Windows" del programa)
   Ventana con forma (cada tema tiene su tamaño y figura), clic a través de las
   zonas transparentes, miniatura, archivos, bandeja, barra de tareas y Spotify.
============================================================================= */
const electron = require('electron');
const {
  app, BrowserWindow, ipcMain, screen, shell, dialog, Menu, Tray,
  nativeImage, globalShortcut, session, desktopCapturer, protocol, net
} = electron;
const { Readable } = require('stream');
const path = require('path');
const fs = require('fs');
const http = require('http');
const store = require('./store');
const spotify = require('./spotify');

const RENDERER = path.join(__dirname, '..', 'renderer');
const ASSETS = path.join(__dirname, '..', 'assets');
const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.flac', '.wma', '.webm', '.mp4'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp'];
const VIDEO_EXT = ['.mp4', '.webm', '.mkv', '.mov', '.m4v'];
const SOLO_AUDIO = AUDIO_EXT.filter(x => !VIDEO_EXT.includes(x));

let win = null, tray = null, uiUrl = '';
let mode = 'normal';                // normal | mini | full
let estado = { playing: false, title: 'Reproductor Xtreme' };
let pendientes = [];
let ignorando = false;              // la ventana deja pasar los clics (zona transparente)

/* ---------- Una sola copia del programa ---------- */
// El programa se llamaba "ReproductorXP": se siguen usando sus mismos ajustes, lista, letras y cuenta de Spotify
app.setName('Reproductor Xtreme');
if (app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'ReproductorXP'));
if (!app.requestSingleInstanceLock()) { app.quit(); }
app.on('second-instance', (e, argv) => {
  const files = archivosDeArgs(argv);
  if (files.length) enviar('open-files', files);
  if (win) { if (mode === 'mini') cambiarModo('normal'); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});
function archivosDeArgs(argv) {
  return argv.slice(1).filter(a => {
    try { return !a.startsWith('-') && fs.statSync(a).isFile() && AUDIO_EXT.includes(path.extname(a).toLowerCase()); } catch (e) { return false; }
  });
}

/* ---------- Protocolo xpm:// para tu música e imágenes (con saltos dentro de la canción) ---------- */
protocol.registerSchemesAsPrivileged([{ scheme: 'xpm', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
const MIME = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.mkv': 'video/webm', '.mov': 'video/mp4', '.m4v': 'video/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.wma': 'audio/x-ms-wma', '.webm': 'video/webm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp', '.webp': 'image/webp'
};
const urlDe = p => 'xpm://f/' + Buffer.from(p, 'utf8').toString('base64url');
async function servirArchivo(req) {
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

/* ---------- La interfaz se sirve desde 127.0.0.1 (solo para este programa) ---------- */
const TIPOS = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.mjs': 'text/javascript; charset=utf-8', '.ogg': 'audio/ogg' };
function servidorInterfaz() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
      if (rel === '/') rel = '/index.html';
      const file = path.normalize(path.join(RENDERER, rel));
      if (!file.startsWith(RENDERER + path.sep) || !TIPOS[path.extname(file)]) { res.writeHead(404); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        const cab = { 'Content-Type': TIPOS[path.extname(file)], 'Cache-Control': 'no-store' };
        if (path.extname(file) === '.html') cab['Document-Policy'] = 'js-profiling';   // deja al monitor de rendimiento tomar muestras de qué código corre
        res.writeHead(200, cab);
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + srv.address().port + '/index.html'));
  });
}

/* ---------- Ventana ---------- */
/* ---------- Pantalla de arranque: la imagen del reproductor con su barra de carga ---------- */
let splash = null, listoYa = false;
function crearSplash() {
  const wa = screen.getPrimaryDisplay().workArea, kS = Math.min(1, (wa.width - 20) / 460, (wa.height - 20) / 598);   // en pantallas chicas se achica
  splash = new BrowserWindow({ width: Math.round(460 * kS), height: Math.round(598 * kS), frame: false, transparent: true, resizable: false, movable: true, skipTaskbar: false,
    alwaysOnTop: true, show: false, backgroundColor: '#00000000', title: 'Reproductor Xtreme', icon: path.join(ASSETS, 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  splash.setMenuBarVisibility(false);
  splash.loadFile(path.join(RENDERER, 'splash.html'));
  if (kS < 1) splash.webContents.on('did-finish-load', () => splash && splash.webContents.setZoomFactor(kS));
  splash.once('ready-to-show', () => splash && splash.show());
  splash.on('closed', () => { splash = null; });
}
function cargaSplash(p, texto) { if (splash && !splash.isDestroyed()) splash.webContents.executeJavaScript(`progreso(${Number(p) || 0}, ${JSON.stringify(String(texto || ''))})`).catch(() => {}); }
function mostrarPrincipal() {
  if (listoYa || !win) return; listoYa = true; if (process.env.XP_DIAG) console.log('JS DIAG arranque ms', Math.round(process.uptime() * 1000));
  cargaSplash(100, 'Listo');
  setTimeout(() => {
    if (win) { win.show(); win.focus(); actualizarThumbar(); }
    if (splash && !splash.isDestroyed()) { splash.webContents.executeJavaScript('salir()').catch(() => {}); setTimeout(() => { if (splash && !splash.isDestroyed()) splash.close(); }, 380); }
  }, 120);
}
ipcMain.on('app:carga', (e, p, t) => { if (!listoYa) cargaSplash(p, t); });
ipcMain.on('app:listo', () => mostrarPrincipal());

function crearVentana() {
  const b = store.get('bounds');
  win = new BrowserWindow({
    width: b ? b.width : 760, height: b ? b.height : 560,
    x: b ? b.x : undefined, y: b ? b.y : undefined,
    frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, fullscreenable: true,
    backgroundColor: '#00000000', show: false, title: 'Reproductor Xtreme',
    icon: path.join(ASSETS, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false, webviewTag: false
    }
  });
  if (b && !visible(b)) win.center();
  win.setMenuBarVisibility(false);
  // no se permite incrustar páginas web
  win.webContents.on('will-attach-webview', ev => ev.preventDefault());
  // la ventana se muestra cuando todo terminó de cargar (o a los 15 s, por si algo tarda)
  win.once('ready-to-show', () => { if (!listoYa) cargaSplash(25, 'Abriendo la interfaz…'); setTimeout(mostrarPrincipal, 15000); });
  win.webContents.once('did-fail-load', () => mostrarPrincipal());
  win.on('closed', () => { win = null; pararSeguimiento(); });
  win.on('moved', () => { guardarPosicion(); enviarArea(); });
  win.webContents.on('did-finish-load', () => { areaUlt = ''; enviarArea(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || input.key !== 'Escape') return;
    if (mode === 'mini' || mode === 'full') { cambiarModo('normal'); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (url !== uiUrl) e.preventDefault(); });
  win.loadURL(uiUrl);
  iniciarSonda();
}
function visible(b) {
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x + 80 > a.x && b.x < a.x + a.width - 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 60;
  });
}
const enviar = (canal, ...args) => { if (win && !win.isDestroyed()) win.webContents.send(canal, ...args); };
/* Cuánto espacio libre hay en la pantalla donde está la ventana (sin la barra de tareas): la interfaz se acomoda a eso */
let areaUlt = '';
function areaLibre() { const wa = screen.getDisplayMatching(win ? win.getBounds() : screen.getPrimaryDisplay().bounds).workArea; return { w: wa.width, h: wa.height }; }
function enviarArea() { if (!win || win.isDestroyed()) return; const a = areaLibre(), k = a.w + 'x' + a.h; if (k !== areaUlt) { areaUlt = k; enviar('area', a); } }
function guardarPosicion() {
  if (!win || seguir || maximizado) return;
  const b = win.getBounds();
  if (mode === 'normal') store.set('bounds', b);
  else if (mode === 'mini') store.set('miniPos', { x: b.x, y: b.y });
}

/* La interfaz mide su tema y pide el tamaño justo */
let tamPedido = { normal: null, mini: null };
function ajustar(w, h) {
  if (!win || mode === 'full') return;
  if (maximizado) return;
  w = Math.max(60, Math.min(6000, Math.round(w))); h = Math.max(24, Math.min(4000, Math.round(h)));
  tamPedido[mode] = { w, h };
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  let x = b.x, y = b.y;
  // si al crecer se sale de la pantalla, se acomoda
  if (x + w > wa.x + wa.width) x = Math.max(wa.x, wa.x + wa.width - w);
  if (y + h > wa.y + wa.height) y = Math.max(wa.y, wa.y + wa.height - h);
  win.setBounds({ x, y, width: w, height: h });
  setTimeout(() => { if (win && tamPedido[mode] && tamPedido[mode].w === w) { const c = win.getBounds(); if (c.width !== w || c.height !== h) win.setBounds({ x: c.x, y: c.y, width: w, height: h }); } }, 120);
}

/* ---------- Modos: normal, miniatura y visualizador a pantalla completa ---------- */
let antesFull = null;
function cambiarModo(nuevo) {
  if (!win) return;
  const viejo = mode;
  if (viejo === 'full' && nuevo === 'normal' && antesFull && antesFull.mode === 'mini') nuevo = 'mini';
  if (nuevo === viejo) return;
  if (maximizado) { maximizado = false; if (antesMax) win.setBounds(antesMax); enviar('max', null); }
  const s = store.get('settings') || {};
  if (viejo === 'normal') store.set('bounds', win.getBounds());
  if (viejo === 'mini') { store.set('miniPos', { x: win.getBounds().x, y: win.getBounds().y }); win.setAlwaysOnTop(false); win.setOpacity(1); }
  if (viejo === 'full') { win.setAlwaysOnTop(false); }
  if (nuevo === 'full') {
    antesFull = { mode: viejo, bounds: win.getBounds() };
    mode = 'full'; ponerIgnorar(false);
    win.setBounds(screen.getDisplayMatching(win.getBounds()).bounds);
    win.setAlwaysOnTop(true, 'screen-saver');
  } else if (nuevo === 'mini') {
    mode = 'mini';
    const p = store.get('miniPos'), wa = screen.getDisplayMatching(win.getBounds()).workArea;
    const t = tamPedido.mini || { w: 300, h: 360 };
    const pos = p && visible({ x: p.x, y: p.y }) ? p : { x: wa.x + wa.width - t.w - 16, y: wa.y + wa.height - t.h - 16 };
    win.setBounds({ x: pos.x, y: pos.y, width: t.w, height: t.h });
    win.setAlwaysOnTop(s.miniTop !== false, 'floating');
    win.setOpacity(Math.min(1, Math.max(0.3, s.miniOpacity || 1)));
  } else {
    mode = 'normal';
    const b = (viejo === 'full' && antesFull && antesFull.mode === 'normal') ? antesFull.bounds : store.get('bounds');
    const t = tamPedido.normal;
    if (b && visible(b)) win.setBounds({ x: b.x, y: b.y, width: t ? t.w : b.width, height: t ? t.h : b.height });
    else win.center();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
  }
  enviar('mode', mode);
  actualizarBandeja();
}

/* ---------- Clic a través: las zonas transparentes de un tema con forma no estorban ---------- */
let sondaT = null, sondaId = 0, esperandoSonda = false;
function ponerIgnorar(v) {
  if (!win || v === ignorando) return;
  ignorando = v;
  try { win.setIgnoreMouseEvents(v, { forward: true }); } catch (e) { /* no crítico */ }
}
function iniciarSonda() {
  clearInterval(sondaT);
  sondaT = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible() || mode === 'full' || seguir || redim || esperandoSonda) { if (mode === 'full') ponerIgnorar(false); return; }
    const c = screen.getCursorScreenPoint(), b = win.getBounds();
    if (c.x < b.x || c.y < b.y || c.x >= b.x + b.width || c.y >= b.y + b.height) return;
    esperandoSonda = true;
    const id = ++sondaId;
    win.webContents.send('probe', { id, x: c.x - b.x, y: c.y - b.y });
    setTimeout(() => { if (sondaId === id) esperandoSonda = false; }, 300);
  }, 50);
}
ipcMain.on('probe-r', (e, r) => { if (r.id === sondaId) { esperandoSonda = false; ponerIgnorar(!r.solid); } });

/* ---------- Mover la ventana siguiendo el cursor (funciona con cualquier forma) ---------- */
let seguir = null;
function pararSeguimiento() { clearInterval(seguir); seguir = null; }

/* ---------- Cambiar el tamaño: el tema entero se agranda o se achica (zoom), así cada forma se conserva ---------- */
let redim = null, maximizado = false, antesMax = null;
function pararRedim() { clearInterval(redim); redim = null; }
function empezarRedim() {
  // la interfaz decide cómo se estira cada tema: aquí sólo se mide cuánto creció el arrastre a lo ancho y a lo alto
  pararRedim(); if (!win || maximizado) return;
  ponerIgnorar(false);
  const c0 = screen.getCursorScreenPoint(), b0 = win.getBounds(), t0 = Date.now();
  let ult = '';
  redim = setInterval(() => {
    if (!win || Date.now() - t0 > 120000) return pararRedim();
    const c = screen.getCursorScreenPoint();
    const rx = Math.max(.2, (b0.width + c.x - c0.x) / b0.width), ry = Math.max(.2, (b0.height + c.y - c0.y) / b0.height);
    const k = rx.toFixed(3) + ',' + ry.toFixed(3);
    if (k !== ult) { ult = k; enviar('zoom-live', { rx, ry }); }
  }, 16);
}
/* Maximizar: la ventana ocupa la pantalla (sin la barra de tareas) con el fondo del tema y el reproductor en grande al centro */
function maximizar(v) {
  if (!win || mode !== 'normal' || !!v === maximizado) return;
  pararSeguimiento(); pararRedim();
  if (v) {
    antesMax = win.getBounds(); maximizado = true;
    const wa = screen.getDisplayMatching(antesMax).workArea;
    win.setBounds(wa);
    enviar('max', { w: wa.width, h: wa.height });
  } else {
    maximizado = false;
    if (antesMax) win.setBounds(antesMax);
    enviar('max', null);
  }
  actualizarBandeja();
}

/* Cambió la resolución, la escala o el monitor: la ventana maximizada (o a pantalla completa) vuelve a llenar la pantalla
   y la normal se regresa adentro si quedó fuera */
function reacomodarPantalla() {
  if (!win || win.isDestroyed()) return;
  const d = screen.getDisplayMatching(win.getBounds());
  if (maximizado) { const wa = d.workArea; win.setBounds(wa); enviar('max', { w: wa.width, h: wa.height }); }
  else if (mode === 'full') win.setBounds(d.bounds);
  else if (!visible(win.getBounds())) { const b = win.getBounds(), wa = d.workArea; win.setBounds({ x: wa.x + Math.max(0, (wa.width - b.width) >> 1), y: wa.y + Math.max(0, (wa.height - b.height) >> 1), width: b.width, height: b.height }); }
  areaUlt = ''; enviarArea();
}
function seguirCursor() {
  pararSeguimiento();
  if (!win || maximizado) return;
  ponerIgnorar(false);
  const c0 = screen.getCursorScreenPoint(), b0 = win.getBounds(), t0 = Date.now();
  seguir = setInterval(() => {
    if (!win || Date.now() - t0 > 120000) return pararSeguimiento();
    const c = screen.getCursorScreenPoint();
    win.setBounds({ x: b0.x + c.x - c0.x, y: b0.y + c.y - c0.y, width: b0.width, height: b0.height });
  }, 16);
}

/* ---------- Bandeja del sistema y botones de la vista previa ---------- */
const icono = n => nativeImage.createFromPath(path.join(ASSETS, n));
function crearBandeja() {
  try {
    tray = new Tray(icono('tray.png'));
    tray.on('click', () => { if (!win) return; if (win.isMinimized() || !win.isVisible()) { win.restore(); win.show(); win.focus(); } else win.minimize(); });
    actualizarBandeja();
  } catch (e) { tray = null; }
}
function actualizarBandeja() {
  if (!tray) return;
  tray.setToolTip(('Reproductor Xtreme — ' + (estado.title || '')).slice(0, 120));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: estado.title ? String(estado.title).slice(0, 60) : 'Reproductor Xtreme', enabled: false },
    { type: 'separator' },
    { label: estado.playing ? 'Pausa' : 'Reproducir', click: () => enviar('cmd', 'toggle') },
    { label: 'Anterior', click: () => enviar('cmd', 'prev') },
    { label: 'Siguiente', click: () => enviar('cmd', 'next') },
    { type: 'separator' },
    { label: mode === 'mini' ? 'Volver a la ventana completa' : 'Modo miniatura', click: () => cambiarModo(mode === 'mini' ? 'normal' : 'mini') },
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
  const base = { path: p, url: urlDe(p), title: path.basename(p, path.extname(p)), artist: '', album: '', dur: 0, kbps: 0, khz: 0, exists: fs.existsSync(p) };
  if (!base.exists) return base;
  try {
    mm = mm || require('music-metadata');
    const m = await mm.parseFile(p, { skipCovers: !conPortada, duration: false });
    const c = m.common || {}, f = m.format || {};
    if (c.title) base.title = c.title;
    base.artist = c.artist || (c.artists || []).join(', ') || '';
    base.album = c.album || '';
    base.dur = f.duration || 0;
    base.kbps = f.bitrate ? Math.round(f.bitrate / 1000) : 0;
    base.khz = f.sampleRate ? Math.round(f.sampleRate / 1000) : 0;
    base.stereo = (f.numberOfChannels || 2) > 1;
    if (conPortada && c.picture && c.picture[0] && c.picture[0].data.length < 6 * 1024 * 1024) {
      const pic = c.picture[0];
      base.cover = 'data:' + (pic.format || 'image/jpeg') + ';base64,' + Buffer.from(pic.data).toString('base64');
    }
  } catch (e) { /* archivo sin etiquetas: se usa el nombre */ }
  return base;
}

/* ---------- Mensajes desde la interfaz ---------- */
ipcMain.handle('store:all', () => store.all());
ipcMain.on('store:set', (e, k, v) => { if (process.env.XP_DIAG) { diag.sets[k] = (diag.sets[k] || 0) + 1; const t0 = Date.now(); store.set(k, v); diag.setMs += Date.now() - t0; } else store.set(k, v); });
const diag = { sets: {}, setMs: 0, lagMax: 0 };
/* ---------- Monitor de rendimiento (en tiempo real, desde la interfaz) ---------- */
let monT = null, monLag = 0, monUlt = 0, monLagT = null;
ipcMain.on('diag:on', (e, on) => {
  clearInterval(monT); clearInterval(monLagT); monT = monLagT = null;
  if (!on) return;
  monUlt = Date.now(); monLag = 0;
  monLagT = setInterval(() => { const n = Date.now(), l = n - monUlt - 50; monUlt = n; if (l > monLag) monLag = l; }, 50);
  monT = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    let procs = [];
    try { procs = app.getAppMetrics().map(m => ({ tipo: m.type, cpu: +(m.cpu.percentCPUUsage || 0).toFixed(1), memMB: Math.round((m.memory.workingSetSize || 0) / 1024) })); } catch (er) {}
    let sp = 0; try { sp = require('./spotify').avisos(); } catch (er) {}
    win.webContents.send('diag-main', { lag: monLag, procs, avisosSp: sp, ajustesGuardados: diag.setMs });
    monLag = 0;
  }, 1000);
});
ipcMain.handle('diag:guardar', (e, txt) => {
  try {
    const f = new Date(), nom = 'Rendimiento Reproductor Xtreme ' + f.toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.txt';
    const ruta = path.join(app.getPath('desktop'), nom);
    fs.writeFileSync(ruta, String(txt || ''), 'utf8');
    try { shell.showItemInFolder(ruta); } catch (er) {}
    return { ok: true, ruta };
  } catch (er) { return { ok: false, error: er.message }; }
});
if (process.env.XP_DIAG) {
  let ult = Date.now();
  setInterval(() => { const n = Date.now(), lag = n - ult - 100; ult = n; if (lag > diag.lagMax) diag.lagMax = lag; }, 100);
  setInterval(() => { console.log('JS DIAG main lagMax', diag.lagMax, 'sets', JSON.stringify(diag.sets), 'setMs', diag.setMs); diag.sets = {}; diag.lagMax = 0; diag.setMs = 0; }, 5000);
}
ipcMain.handle('ui:ready', () => { const f = [...new Set(pendientes)]; pendientes = []; return { files: f, platform: process.platform, version: app.getVersion(), mode }; });
ipcMain.on('win:min', () => win && win.minimize());
ipcMain.on('win:mode', (e, m) => cambiarModo(['normal', 'mini', 'full'].includes(m) ? m : 'normal'));
ipcMain.on('win:quit', () => app.quit());
ipcMain.handle('win:area', () => areaLibre());
ipcMain.on('win:fit', (e, w, h, forMode) => { if (forMode === mode) ajustar(w, h); else if (forMode === 'mini' || forMode === 'normal') tamPedido[forMode] = { w: Math.round(w), h: Math.round(h) }; });
ipcMain.on('win:zoom', (e, z) => { if (win) win.webContents.setZoomFactor(Math.min(2.5, Math.max(0.5, Number(z) || 1))); });
ipcMain.on('win:resize', (e, on) => { if (on) empezarRedim(); else pararRedim(); });
ipcMain.on('win:max', (e, v) => maximizar(v === 'toggle' ? !maximizado : !!v));
ipcMain.on('win:drag', (e, on) => { if (on) seguirCursor(); else { pararSeguimiento(); guardarPosicion(); } });
ipcMain.on('win:top', (e, v) => { if (win && mode === 'mini') win.setAlwaysOnTop(!!v, 'floating'); });
ipcMain.on('win:opacity', (e, v) => { if (win && mode === 'mini') win.setOpacity(Math.min(1, Math.max(0.3, Number(v) || 1))); });
ipcMain.on('win:menu', () => {
  if (!win) return;
  Menu.buildFromTemplate([
    { label: 'Volver a la ventana completa', visible: mode !== 'normal', click: () => cambiarModo('normal') },
    { label: maximizado ? 'Restaurar tamaño' : 'Maximizar', visible: mode === 'normal', click: () => maximizar(!maximizado) },
    { label: 'Modo miniatura', visible: mode === 'normal', click: () => cambiarModo('mini') },
    { label: 'Siempre encima', type: 'checkbox', visible: mode === 'mini', checked: win.isAlwaysOnTop(), click: m => { win.setAlwaysOnTop(m.checked, 'floating'); enviar('mini-top', m.checked); } },
    { label: 'Visualizador a pantalla completa', click: () => cambiarModo('full') },
    { type: 'separator' },
    { label: 'Configuración', click: () => { if (mode !== 'normal') cambiarModo('normal'); enviar('cmd', 'config'); } },
    { label: 'Biblioteca', click: () => { if (mode !== 'normal') cambiarModo('normal'); enviar('cmd', 'biblioteca'); } },
    { label: 'Videos', click: () => { if (mode !== 'normal') cambiarModo('normal'); enviar('cmd', 'videos'); } },
    { label: 'Visualizadores', click: () => { if (mode !== 'normal') cambiarModo('normal'); enviar('cmd', 'visu'); } },
    { type: 'separator' },
    { label: 'Abrir Spotify', click: () => spotify.abrirApp().then(r => enviar('sp-launch', r)) },
    { type: 'separator' },
    { label: 'Cerrar el reproductor', click: () => app.quit() }
  ]).popup({ window: win });
});
ipcMain.on('state', (e, s) => {
  const cambia = s.playing !== estado.playing || s.title !== estado.title;
  estado = s;
  if (cambia) { actualizarThumbar(); actualizarBandeja(); if (win) win.setTitle(s.title ? s.title + ' — Reproductor Xtreme' : 'Reproductor Xtreme'); }
});
ipcMain.handle('files:pick', async (e, tipo) => {
  const opts = (tipo === 'folder' || tipo === 'carpetas')
    ? { title: 'Elige una carpeta con música', properties: ['openDirectory', 'multiSelections'] }
    : tipo === 'image'
      ? { title: 'Elige una imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: IMAGE_EXT.map(x => x.slice(1)) }] }
      : { title: 'Agregar música', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Música', extensions: AUDIO_EXT.map(x => x.slice(1)) }, { name: 'Todos los archivos', extensions: ['*'] }] };
  ponerIgnorar(false);
  const r = await dialog.showOpenDialog(win, opts);
  if (r.canceled) return [];
  if (tipo === 'carpetas') return r.filePaths;
  if (tipo === 'image') return r.filePaths.map(p => ({ path: p, url: urlDe(p) }));
  return expandir(r.filePaths);
});
ipcMain.handle('files:expand', (e, rutas) => expandir(rutas));
/* contenido de una carpeta (sin bajar a subcarpetas): para el explorador de la Biblioteca */
const orden = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
ipcMain.handle('files:list', async (e, dir) => {
  try {
    const items = await fs.promises.readdir(dir, { withFileTypes: true });
    const dirs = [], audio = [], video = [];
    for (const it of items) {
      if (it.name.startsWith('.') || it.name.startsWith('$')) continue;
      const p = path.join(dir, it.name), ext = path.extname(it.name).toLowerCase();
      if (it.isDirectory()) dirs.push({ name: it.name, path: p });
      else if (VIDEO_EXT.includes(ext)) video.push({ name: it.name, path: p });
      else if (SOLO_AUDIO.includes(ext)) audio.push({ name: it.name, path: p });
    }
    const s = (a, b) => orden.compare(a.name, b.name);
    return { ok: true, dirs: dirs.sort(s), audio: audio.sort(s), video: video.sort(s) };
  } catch (er) { return { ok: false, error: String(er.code || er.message) }; }
});
ipcMain.handle('files:pickVideo', async () => {
  ponerIgnorar(false);
  const r = await dialog.showOpenDialog(win, { title: 'Abrir video', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Video', extensions: VIDEO_EXT.map(x => x.slice(1)) }] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('files:meta', (e, p, conPortada) => metadatos(p, !!conPortada));
ipcMain.handle('files:url', (e, p) => { try { return p && fs.existsSync(p) ? urlDe(p) : null; } catch (er) { return null; } });
ipcMain.on('open-url', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

/* ---------- Arranque ---------- */
app.whenReady().then(async () => {
  protocol.handle('xpm', servirArchivo);
  try {
    session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then(src => cb(src[0] ? { video: src[0], audio: 'loopback' } : {}))
        .catch(() => cb({}));
    });
  } catch (e) { /* el visualizador usará la animación */ }
  const PERMISOS = ['media', 'display-capture', 'fullscreen', 'clipboard-sanitized-write'];
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(PERMISOS.includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => PERMISOS.includes(perm));

  // limpiar los datos que guardaba la antigua pestaña de YouTube (versiones 5.0–5.6)
  fs.rm(path.join(app.getPath('userData'), 'Partitions', 'youtube'), { recursive: true, force: true }, () => {});
  crearSplash();
  pendientes = archivosDeArgs(process.argv);
  uiUrl = await servidorInterfaz();
  crearVentana();
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(reacomodarPantalla, 300));   // cambió la resolución o el monitor
  crearBandeja();
  spotify.iniciar({ enviar, ipcMain });
  setTimeout(iniciarActualizador, 8000);   /* revisa si hay versión nueva en GitHub (sin estorbar el arranque) */
  try { globalShortcut.register('CommandOrControl+Alt+M', () => { if (win) cambiarModo(mode === 'mini' ? 'normal' : 'mini'); }); } catch (e) { /* atajo ocupado */ }
});
/* ---------- Actualizaciones automáticas desde GitHub (Releases de suzyresendiz-hash/Reproductor-Xtreme) ----------
   Al abrir (y cada 4 horas) revisa si hay una versión nueva; la descarga en segundo plano y pregunta si
   reiniciar para instalarla. Tus ajustes, tu biblioteca y lo que aprendió la mosca viven en %APPDATA%: no se tocan. */
let updater = null;
function iniciarActualizador() {
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return;   // en desarrollo o en la versión portátil no hay actualizador
  try { updater = require('electron-updater').autoUpdater; } catch (e) { return; }
  updater.autoDownload = true; updater.autoInstallOnAppQuit = true;
  updater.on('update-available', i => enviar('update', { estado: 'descargando', version: i.version }));
  updater.on('download-progress', p => enviar('update', { estado: 'progreso', pct: Math.round(p.percent || 0) }));
  updater.on('update-not-available', () => enviar('update', { estado: 'al-dia', version: app.getVersion() }));
  updater.on('error', e => enviar('update', { estado: 'error', msg: String((e && e.message) || e).slice(0, 200) }));
  updater.on('update-downloaded', async i => {
    enviar('update', { estado: 'lista', version: i.version });
    const r = await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, {
      type: 'info', buttons: ['Reiniciar ahora', 'Después'], defaultId: 0, cancelId: 1, title: 'Reproductor Xtreme',
      message: `¡Ya llegó la versión ${i.version}!`,
      detail: 'Se instala al reiniciar (o la próxima vez que cierres el reproductor). Tu música, tus ajustes y lo que aprendió la mosca se conservan.'
    });
    if (r.response === 0) setImmediate(() => updater.quitAndInstall(false, true));
  });
  updater.checkForUpdates().catch(() => {});
  setInterval(() => updater.checkForUpdates().catch(() => {}), 4 * 3600e3);
}
ipcMain.handle('update:check', async () => {
  if (!updater) return { estado: app.isPackaged ? 'portable' : 'dev', version: app.getVersion() };
  try { const r = await updater.checkForUpdates(); const v = r && r.updateInfo && r.updateInfo.version; return { estado: v && v !== app.getVersion() ? 'descargando' : 'al-dia', version: v || app.getVersion() }; }
  catch (e) { return { estado: 'error', msg: String(e.message || e).slice(0, 200) }; }
});

app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch (e) {} spotify.detener(); store.flush(); });
app.on('window-all-closed', () => app.quit());

/* ---------- Nada de navegación dentro del programa: los enlaces se abren en tu navegador ---------- */
app.on('web-contents-created', (e, wc) => {
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
});

/* ---------- Letras de canciones ----------
   1) archivo .lrc (o .txt) con el mismo nombre junto a la canción
   2) letra guardada dentro del archivo (etiquetas)
   3) LRCLIB (lrclib.net), un servicio gratuito de letras sincronizadas; sólo si está permitido
   Se guardan en caché para no volver a pedirlas. */
const letrasCache = new Map();
let letrasArchivo = null;
function cacheLetras() {
  if (letrasArchivo) return letrasArchivo;
  letrasArchivo = path.join(app.getPath('userData'), 'letras-cache.json');
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(letrasArchivo, 'utf8')))) letrasCache.set(k, v); } catch (e) {}
  return letrasArchivo;
}
let tGuardarLetras = 0;
function guardarLetras() {
  clearTimeout(tGuardarLetras);
  tGuardarLetras = setTimeout(() => { try { const o = Object.fromEntries([...letrasCache.entries()].slice(-800)); fs.writeFileSync(cacheLetras(), JSON.stringify(o)); } catch (e) {} }, 1500);
}
const limpiar = t => String(t || '').replace(/\s*[\(\[][^\)\]]*(remaster|live|en vivo|versi[oó]n|edit|mix|feat\.?|ft\.)[^\)\]]*[\)\]]/ig, '').replace(/\s+-\s+(remaster|live).*$/i, '').trim();
/* ---------- Subtítulos en español (tema Héroes de Guitarra) ----------
   Traduce la letra completa al español de una sola vez (líneas separadas por saltos) y la guarda en caché.
   Si la canción ya está en español regresa las mismas líneas. Sin internet regresa null. */
const tradCache = new Map(); let tradArchivo = null, tGuardarTrad = 0;
function cacheTrad() {
  if (tradArchivo) return tradArchivo;
  tradArchivo = path.join(app.getPath('userData'), 'traducciones-cache.json');
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(tradArchivo, 'utf8')))) tradCache.set(k, v); } catch (e) {}
  return tradArchivo;
}
ipcMain.handle('lyrics:traducir', async (e, lineas) => {
  if (!Array.isArray(lineas) || !lineas.length) return null;
  cacheTrad();
  const clave = require('crypto').createHash('sha1').update(lineas.join('\n')).digest('hex');
  if (tradCache.has(clave)) return tradCache.get(clave);
  const unicas = [...new Set(lineas.map(l => String(l || '').trim()).filter(Boolean))];
  const trozos = []; let act = [];
  for (const l of unicas) { if (act.join('\n').length + l.length > 3500) { trozos.push(act); act = []; } act.push(l); }
  if (act.length) trozos.push(act);
  const mapa = new Map(); let idioma = null;
  for (const tz of trozos) {
    try {
      const res = await net.fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=es&dt=t', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'Mozilla/5.0' }, body: 'q=' + encodeURIComponent(tz.join('\n')) });
      if (!res.ok) return null;
      const d = await res.json(); idioma = idioma || d[2];
      const sal = (d[0] || []).map(x => x[0] || '').join('').split('\n');
      tz.forEach((l, i) => mapa.set(l, (sal[i] || '').trim() || l));
    } catch (er) { return null; }
  }
  const r = { idioma, lineas: lineas.map(l => mapa.get(String(l || '').trim()) || l) };
  tradCache.set(clave, r);
  clearTimeout(tGuardarTrad);
  tGuardarTrad = setTimeout(() => { try { fs.writeFileSync(cacheTrad(), JSON.stringify(Object.fromEntries([...tradCache.entries()].slice(-400)))); } catch (er) {} }, 1500);
  return r;
});
ipcMain.handle('lyrics:get', async (e, q) => {
  q = q || {}; cacheLetras();
  const clave = [q.path || '', (q.artist || '').toLowerCase(), (q.title || '').toLowerCase()].join('|');
  if (letrasCache.has(clave)) return letrasCache.get(clave);
  let r = null;
  if (q.path) {
    const base = q.path.replace(/\.[^.\\/]+$/, '');
    for (const ext of ['.lrc', '.LRC', '.txt']) { try { const t = fs.readFileSync(base + ext, 'utf8'); if (t.trim()) { r = { fuente: 'archivo', texto: t, sinc: /\[\d+:\d+/.test(t) }; break; } } catch (er) {} }
    if (!r) {
      try {
        mm = mm || require('music-metadata');
        const m = await mm.parseFile(q.path, { skipCovers: true, duration: false });
        const l = (m.common && m.common.lyrics) || [];
        const t = l.map(x => typeof x === 'string' ? x : (x && (x.text || (x.syncText || []).map(s => s.text).join('\n'))) || '').filter(Boolean).join('\n');
        if (t.trim()) r = { fuente: 'archivo', texto: t, sinc: /\[\d+:\d+/.test(t) };
      } catch (er) {}
    }
  }
  if (!r && q.online && q.title) {
    const artista = limpiar(q.artist), titulo = limpiar(q.title);
    const pedir = async url => { try { const res = await net.fetch(url, { headers: { 'User-Agent': 'ReproductorXP/5 (https://github.com)' } }); return res.ok ? await res.json() : null; } catch (er) { return undefined; } };   // undefined = sin internet
    let d = null;
    if (artista) d = await pedir('https://lrclib.net/api/get?' + new URLSearchParams({ artist_name: artista, track_name: titulo, ...(q.dur ? { duration: String(Math.round(q.dur)) } : {}) }));
    if (!d || (!d.syncedLyrics && !d.plainLyrics)) {
      const lista = await pedir('https://lrclib.net/api/search?' + new URLSearchParams(artista ? { track_name: titulo, artist_name: artista } : { q: titulo }));
      if (Array.isArray(lista)) d = lista.find(x => x.syncedLyrics) || lista.find(x => x.plainLyrics) || null;
    }
    if (d && (d.syncedLyrics || d.plainLyrics)) r = { fuente: 'LRCLIB', texto: d.syncedLyrics || d.plainLyrics, sinc: !!d.syncedLyrics, instrumental: !!d.instrumental };
    if (!r && d === undefined) return { fuente: null, error: 'sin-red' };     // no se guarda: puede ser falta de internet
  }
  r = r || { fuente: null };
  letrasCache.set(clave, r); guardarLetras();
  return r;
});

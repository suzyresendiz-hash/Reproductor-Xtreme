'use strict';
/* =============================================================================
   Spotify dentro de Reproductor XP
   1) Abrir la app de Spotify instalada (escritorio o Microsoft Store).
   2) Puente con Windows: lee lo que suena en Spotify y lo controla (gratis o Premium, sin configurar nada).
   3) Opcional: conectar tu cuenta para ver playlists y buscar (Web API de Spotify).
============================================================================= */
const { app, shell, safeStorage } = require('electron');
const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');

/* Si pegas aquí tu Client ID antes de crear el .exe, nadie más tendrá que configurarlo. */
const CLIENT_ID_FIJO = '';

let enviar = () => {};
let ultimo = { ok: false, found: false, pending: true };
const portadas = new Map();

/* ---------------------------- 1) Abrir la app ---------------------------- */
const STORE_ID = 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0';
function existe(p) { try { return fs.existsSync(p); } catch (e) { return false; } }
async function abrirApp() {
  if (process.platform !== 'win32') {
    try { await shell.openExternal('spotify:'); return { ok: true, how: 'protocol' }; } catch (e) { return { ok: false }; }
  }
  const exe = path.join(process.env.APPDATA || '', 'Spotify', 'Spotify.exe');
  if (existe(exe)) {
    try { spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); return { ok: true, how: 'desktop' }; } catch (e) { /* sigue */ }
  }
  if (existe(path.join(process.env.LOCALAPPDATA || '', 'Packages', STORE_ID))) {
    try { spawn('explorer.exe', ['shell:AppsFolder\\' + STORE_ID + '!Spotify'], { detached: true, stdio: 'ignore' }).unref(); return { ok: true, how: 'store' }; } catch (e) { /* sigue */ }
  }
  const registrado = await new Promise(res => execFile('reg', ['query', 'HKCR\\spotify'], { windowsHide: true }, err => res(!err)));
  if (registrado) { try { await shell.openExternal('spotify:'); return { ok: true, how: 'protocol' }; } catch (e) { /* sigue */ } }
  return { ok: false, reason: 'noapp' };
}

/* ------------------- 2) Puente con los controles de Windows ------------------- */
let ps = null, reintentos = 0, buffer = '', parado = false, reproducirAlAparecer = 0;
function arrancarPuente() {
  if (process.platform !== 'win32' || ps || parado) {
    if (process.platform !== 'win32') { ultimo = { ok: false, found: false, error: 'Solo disponible en Windows' }; enviar('sp-now', ultimo); }
    return;
  }
  // PowerShell no puede leer dentro del paquete del programa: se copia el script a la carpeta de datos
  const destino = path.join(app.getPath('userData'), 'puente-spotify.ps1');
  try {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, '\ufeff' + fs.readFileSync(path.join(__dirname, 'smtc.ps1'), 'utf8'));
  } catch (e) { ultimo = { ok: false, error: 'No se pudo preparar el puente' }; return; }
  const sys = process.env.SystemRoot || 'C:\\Windows';
  const exe = path.join(sys, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    ps = spawn(existe(exe) ? exe : 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', destino], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) { ps = null; return; }
  ps.stdout.setEncoding('utf8');
  ps.stdout.on('data', d => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const linea = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1);
      if (!linea) continue;
      try { recibir(JSON.parse(linea)); } catch (e) { /* línea incompleta */ }
    }
  });
  ps.stderr.on('data', () => {});
  ps.on('error', () => {});
  ps.on('exit', () => {
    ps = null; buffer = '';
    if (parado) return;
    if (++reintentos <= 4) setTimeout(arrancarPuente, 2000 * reintentos);
    else { ultimo = { ok: false, found: false, error: 'Windows no permitió leer los controles multimedia' }; enviar('sp-now', ultimo); }
  });
}
function recibir(s) {
  if (s.ok === false) { ultimo = s; enviar('sp-now', s); return; }
  if (s.ready) reintentos = 0;
  if (s.found && s.key) {
    if (s.cover) { portadas.set(s.key, s.cover); if (portadas.size > 30) portadas.delete(portadas.keys().next().value); }
    s.cover = portadas.get(s.key) || null;
    // "Abrir y reproducir": en cuanto Spotify aparece, se le da play
    if (reproducirAlAparecer && Date.now() < reproducirAlAparecer && s.status !== 'Playing') { orden('play'); reproducirAlAparecer = 0; }
  }
  ultimo = s;
  enviar('sp-now', s);
}
function orden(c) { if (ps && ps.stdin.writable) ps.stdin.write(String(c).replace(/[^\w ]/g, '') + '\n'); }

/* ------------------- 3) Cuenta de Spotify (opcional, Web API) ------------------- */
const PUERTO = 8888;
const REDIRECT = 'http://127.0.0.1:' + PUERTO + '/callback';
const SCOPES = ['streaming', 'user-read-email', 'user-read-private', 'playlist-read-private', 'playlist-read-collaborative',
  'user-library-read', 'user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing'].join(' ');
const tieneStreaming = c => !!(c.tokens && String(c.tokens.scope || '').split(' ').includes('streaming'));
let cuenta = null;
const archivoCuenta = () => path.join(app.getPath('userData'), 'spotify-cuenta.json');
function cargarCuenta() {
  if (cuenta) return cuenta;
  cuenta = { clientId: CLIENT_ID_FIJO, tokens: null };
  try {
    const raw = JSON.parse(fs.readFileSync(archivoCuenta(), 'utf8'));
    cuenta.clientId = CLIENT_ID_FIJO || raw.clientId || '';
    if (raw.tokens && safeStorage.isEncryptionAvailable()) cuenta.tokens = JSON.parse(safeStorage.decryptString(Buffer.from(raw.tokens, 'base64')));
  } catch (e) { /* primera vez o sesión ilegible */ }
  return cuenta;
}
function guardarCuenta() {
  const c = cargarCuenta(), out = { clientId: CLIENT_ID_FIJO ? '' : c.clientId };
  // La sesión solo se guarda cifrada por Windows para tu usuario; si no se puede cifrar, vive solo en memoria
  if (c.tokens && safeStorage.isEncryptionAvailable()) out.tokens = safeStorage.encryptString(JSON.stringify(c.tokens)).toString('base64');
  try { fs.writeFileSync(archivoCuenta(), JSON.stringify(out)); } catch (e) { /* no crítico */ }
}
async function pedirToken(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.error || 'Error ' + r.status); e.rechazado = true; throw e; }
  return j;
}
function ponerTokens(j) {
  const c = cargarCuenta(), viejo = c.tokens || {};
  c.tokens = { access: j.access_token, refresh: j.refresh_token || viejo.refresh, exp: Date.now() + (j.expires_in || 3600) * 1000, scope: j.scope || viejo.scope || '' };
  guardarCuenta();
}
async function acceso() {
  const c = cargarCuenta();
  const falla = m => Object.assign(new Error(m), { auth: true });
  if (!c.tokens || !c.clientId) throw falla('No has conectado tu cuenta de Spotify');
  if (Date.now() > c.tokens.exp - 60000) {
    try { ponerTokens(await pedirToken({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh, client_id: c.clientId })); }
    catch (e) { if (e.rechazado) { c.tokens = null; guardarCuenta(); throw falla('La sesión de Spotify caducó: vuelve a conectar'); } throw e; }
  }
  return c.tokens.access;
}
function login() {
  return new Promise((resolve, reject) => {
    const c = cargarCuenta();
    if (!c.clientId) return reject(new Error('Falta el Client ID'));
    const verifier = crypto.randomBytes(64).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const state = crypto.randomBytes(16).toString('hex');
    let listo = false, timer = null;
    const fin = err => { if (listo) return; listo = true; clearTimeout(timer); try { srv.close(); } catch (e) {} err ? reject(err) : resolve(); };
    const srv = http.createServer(async (req, res) => {
      const u = new URL(req.url, REDIRECT);
      if (u.pathname !== '/callback') { res.writeHead(404); return res.end(); }
      const pagina = (t, m) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!doctype html><meta charset="utf-8"><title>Reproductor XP</title><body style="font:16px Tahoma,Segoe UI,sans-serif;text-align:center;margin-top:20vh;background:#ece9d8"><h2>' + t + '</h2><p>' + m + '</p>'); };
      if (u.searchParams.get('state') !== state) return pagina('Solicitud no válida', 'Esta dirección no corresponde a tu conexión.');
      const code = u.searchParams.get('code'), err = u.searchParams.get('error');
      if (err || !code) { pagina('No se conectó', 'Puedes cerrar esta pestaña y volver al reproductor.'); return fin(new Error(err === 'access_denied' ? 'Cancelaste la conexión' : 'Spotify devolvió un error')); }
      try {
        ponerTokens(await pedirToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: c.clientId, code_verifier: verifier }));
        pagina('¡Listo!', 'Tu cuenta de Spotify quedó conectada. Vuelve al reproductor.'); fin(null);
      } catch (e) { pagina('No se pudo conectar', 'Vuelve al reproductor para ver el detalle.'); fin(e); }
    });
    srv.on('error', e => fin(new Error(e.code === 'EADDRINUSE' ? 'El puerto ' + PUERTO + ' está ocupado por otro programa' : e.message)));
    timer = setTimeout(() => fin(new Error('Se agotó el tiempo de espera (3 minutos)')), 180000);
    srv.listen(PUERTO, '127.0.0.1', () => {
      const q = new URLSearchParams({ client_id: c.clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge });
      shell.openExternal('https://accounts.spotify.com/authorize?' + q);
    });
  });
}
async function api(method, p, body, otraVez) {
  const tok = await acceso();
  const r = await fetch('https://api.spotify.com/v1' + p, {
    method, headers: Object.assign({ Authorization: 'Bearer ' + tok }, body ? { 'Content-Type': 'application/json' } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  if (r.status === 401 && !otraVez) { cargarCuenta().tokens.exp = 0; return api(method, p, body, true); }
  const txt = r.status === 204 ? '' : await r.text();
  let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = { error: { message: txt.slice(0, 200) } }; }
  return { status: r.status, data, retry: Number(r.headers.get('retry-after')) || 0 };
}

/* ---------------------------- Conexión con la interfaz ---------------------------- */
/* ¿Puede sonar Spotify dentro del programa? (Widevine + firma de reproducción protegida) */
function estadoWidevine(components) {
  const out = { windows: process.platform === 'win32', widevine: false, firma: false, carpeta: path.dirname(process.execPath), empaquetado: app.isPackaged };
  try {
    if (components) {
      const st = components.status() || {};
      out.widevine = Object.values(st).some(v => v && (v.status === 'new' || v.status === 'updated' || v.status === 'up-to-date' || v.version));
      out.detalle = st;
    }
  } catch (e) { /* sin datos */ }
  // En Windows y Mac la firma va junto al .exe; en Linux no hace falta
  out.firma = process.platform === 'linux' ? true : existe(process.execPath + '.sig');
  return out;
}

function iniciar(ctx) {
  enviar = ctx.enviar;
  const { ipcMain, components } = ctx;
  ipcMain.handle('sp:token', async () => { try { return await acceso(); } catch (e) { return null; } });
  ipcMain.handle('sp:wv', () => estadoWidevine(components));
  ipcMain.handle('sp:activar', async () => {
    const bat = path.join(path.dirname(process.execPath), 'Activar Spotify.bat');
    if (!existe(bat)) return { ok: false, error: 'No encuentro «Activar Spotify.bat» junto al programa.' };
    const r = await shell.openPath(bat);
    return r ? { ok: false, error: r } : { ok: true };
  });
  ipcMain.on('sp:relanzar', () => { app.relaunch(); app.exit(0); });
  ipcMain.handle('sp:launch', async (e, opts) => {
    const r = await abrirApp();
    if (r.ok && opts && opts.play) reproducirAlAparecer = Date.now() + 25000;
    return r;
  });
  ipcMain.on('sp:cmd', (e, c) => orden(c));
  ipcMain.handle('sp:state', () => {
    const c = cargarCuenta();
    return { now: ultimo, clientId: c.clientId, fijo: !!CLIENT_ID_FIJO, conectado: !!c.tokens, streaming: tieneStreaming(c), redirect: REDIRECT, windows: process.platform === 'win32' };
  });
  ipcMain.handle('sp:client', (e, id) => {
    const c = cargarCuenta(); if (CLIENT_ID_FIJO) return true;
    id = String(id || '').trim(); if (id !== c.clientId) { c.clientId = id; c.tokens = null; }
    guardarCuenta(); return true;
  });
  ipcMain.handle('sp:login', async () => { try { await login(); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; } });
  ipcMain.handle('sp:logout', () => { cargarCuenta().tokens = null; guardarCuenta(); return true; });
  ipcMain.handle('sp:api', async (e, method, p, body) => {
    if (!['GET', 'PUT', 'POST'].includes(method) || typeof p !== 'string' || p[0] !== '/') return { status: 0, error: 'Solicitud no válida' };
    try { return await api(method, p, body); }
    catch (err) { return { status: 0, auth: !!err.auth, error: err.auth ? err.message : 'Sin conexión con Spotify' }; }
  });
  ipcMain.on('sp:dash', () => shell.openExternal('https://developer.spotify.com/dashboard'));
  arrancarPuente();
}
function detener() { parado = true; if (ps) { try { ps.stdin.end(); ps.kill(); } catch (e) {} } }

module.exports = { iniciar, detener, abrirApp };

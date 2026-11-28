'use strict';
/* =============================================================================
   Spotify en Reproductor XP (versión 4, configurada desde cero)
   - La música suena en la APP de Spotify o en el NAVEGADOR (open.spotify.com).
   - El programa detecta dónde está sonando, muestra la canción y la controla.
   - Con tu cuenta conectada: playlists, "Me gusta", álbumes, recientes y búsqueda.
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
const existe = p => { try { return fs.existsSync(p); } catch (e) { return false; } };

/* ---------------------------- La app de Spotify ---------------------------- */
const STORE_ID = 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0';
const exeEscritorio = () => path.join(process.env.APPDATA || '', 'Spotify', 'Spotify.exe');
async function appInstalada() {
  if (process.platform !== 'win32') return false;
  if (existe(exeEscritorio())) return true;
  if (existe(path.join(process.env.LOCALAPPDATA || '', 'Packages', STORE_ID))) return true;
  return new Promise(res => execFile('reg', ['query', 'HKCR\\spotify'], { windowsHide: true }, err => res(!err)));
}
async function abrirApp(uri) {
  if (process.platform === 'win32' && !uri) {
    if (existe(exeEscritorio())) { try { spawn(exeEscritorio(), [], { detached: true, stdio: 'ignore' }).unref(); return { ok: true, how: 'app' }; } catch (e) {} }
    if (existe(path.join(process.env.LOCALAPPDATA || '', 'Packages', STORE_ID))) {
      try { spawn('explorer.exe', ['shell:AppsFolder\\' + STORE_ID + '!Spotify'], { detached: true, stdio: 'ignore' }).unref(); return { ok: true, how: 'app' }; } catch (e) {}
    }
  }
  if (await appInstalada() || process.platform !== 'win32') {
    try { await shell.openExternal(uri || 'spotify:'); return { ok: true, how: 'app' }; } catch (e) {}
  }
  return { ok: false, reason: 'noapp' };
}
async function abrirWeb(url) {
  const u = String(url || 'https://open.spotify.com/');
  if (!/^https:\/\/open\.spotify\.com\//.test(u)) return { ok: false };
  try { await shell.openExternal(u); return { ok: true, how: 'web' }; } catch (e) { return { ok: false }; }
}

/* ---------- Puente con los controles multimedia de Windows (detecta la app aunque no conectes cuenta) ---------- */
let ps = null, reintentos = 0, buffer = '', parado = false, reproducirAlAparecer = 0;
function arrancarPuente() {
  if (process.platform !== 'win32') { ultimo = { ok: false, found: false, error: 'Solo disponible en Windows' }; return; }
  if (ps || parado) return;
  const destino = path.join(app.getPath('userData'), 'puente-spotify.ps1');
  try {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, '\ufeff' + fs.readFileSync(path.join(__dirname, 'smtc.ps1'), 'utf8'));
  } catch (e) { ultimo = { ok: false, error: 'No se pudo preparar el puente' }; return; }
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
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
let avisosSp = 0;
function recibir(s) {
  avisosSp++;
  if (s.ok === false) { ultimo = s; enviar('sp-now', s); return; }
  if (s.ready) reintentos = 0;
  if (s.found && s.key) {
    if (s.cover) { portadas.set(s.key, s.cover); if (portadas.size > 30) portadas.delete(portadas.keys().next().value); }
    s.cover = portadas.get(s.key) || null;
    if (reproducirAlAparecer && Date.now() < reproducirAlAparecer && s.status !== 'Playing') { orden('play'); reproducirAlAparecer = 0; }
  }
  s.via = 'app';
  ultimo = s;
  // la portada (imagen completa en base64) viaja una sola vez por canción, no en cada aviso de posición
  if (s.cover && s.key === portadaEnviada) { const sin = Object.assign({}, s); delete sin.cover; enviar('sp-now', sin); }
  else { portadaEnviada = s.cover ? s.key : null; enviar('sp-now', s); }
}
let portadaEnviada = null;
function orden(c) { if (ps && ps.stdin.writable) ps.stdin.write(String(c).replace(/[^\w ]/g, '') + '\n'); }

/* ---------------------------- Tu cuenta (Web API) ---------------------------- */
const PUERTO = 8888;
const REDIRECT = 'http://127.0.0.1:' + PUERTO + '/callback';
const SCOPES = ['user-read-private', 'playlist-read-private', 'playlist-read-collaborative', 'user-library-read',
  'user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing', 'user-read-recently-played'].join(' ');
let cuenta = null;
// Archivo nuevo: la configuración empieza de cero (no se reutiliza la de versiones anteriores)
const archivoCuenta = () => path.join(app.getPath('userData'), 'spotify-v4.json');
function cargarCuenta() {
  if (cuenta) return cuenta;
  cuenta = { clientId: CLIENT_ID_FIJO, tokens: null, usuario: null };
  try {
    const raw = JSON.parse(fs.readFileSync(archivoCuenta(), 'utf8'));
    cuenta.clientId = CLIENT_ID_FIJO || raw.clientId || '';
    cuenta.usuario = raw.usuario || null;
    if (raw.tokens && safeStorage.isEncryptionAvailable()) cuenta.tokens = JSON.parse(safeStorage.decryptString(Buffer.from(raw.tokens, 'base64')));
  } catch (e) { /* primera vez */ }
  return cuenta;
}
function guardarCuenta() {
  const c = cargarCuenta(), out = { clientId: CLIENT_ID_FIJO ? '' : c.clientId, usuario: c.usuario };
  // La sesión solo se guarda cifrada por Windows para tu usuario
  if (c.tokens && safeStorage.isEncryptionAvailable()) out.tokens = safeStorage.encryptString(JSON.stringify(c.tokens)).toString('base64');
  try { fs.mkdirSync(path.dirname(archivoCuenta()), { recursive: true }); fs.writeFileSync(archivoCuenta(), JSON.stringify(out)); } catch (e) { /* no crítico */ }
}
async function pedirToken(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.error || 'Error ' + r.status); e.rechazado = true; e.codigo = j.error; throw e; }
  return j;
}
function ponerTokens(j) {
  const c = cargarCuenta(), viejo = c.tokens || {};
  c.tokens = { access: j.access_token, refresh: j.refresh_token || viejo.refresh, exp: Date.now() + (j.expires_in || 3600) * 1000 };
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
function traducirError(e, codigo) {
  const m = String(e || '');
  if (/invalid_client|INVALID_CLIENT/i.test(m + codigo)) return 'Spotify no reconoce ese Client ID. Revisa que lo copiaste completo desde Settings de tu app.';
  if (/redirect/i.test(m)) return 'La dirección de regreso no coincide. En tu app de Spotify, el Redirect URI debe ser exactamente ' + REDIRECT;
  if (/not registered|user not registered|USER_NOT_REGISTERED/i.test(m)) return 'Tu cuenta no está autorizada en la app. En el panel de Spotify, abre tu app > User Management y agrega tu correo.';
  return m;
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
      if (err || !code) { pagina('No se conectó', 'Puedes cerrar esta pestaña y volver al reproductor.'); return fin(new Error(err === 'access_denied' ? 'Cancelaste la conexión' : traducirError(err))); }
      try {
        ponerTokens(await pedirToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: c.clientId, code_verifier: verifier }));
        pagina('¡Listo!', 'Tu cuenta de Spotify quedó conectada. Vuelve al reproductor.'); fin(null);
      } catch (e) { pagina('No se pudo conectar', 'Vuelve al reproductor para ver el detalle.'); fin(new Error(traducirError(e.message, e.codigo))); }
    });
    srv.on('error', e => fin(new Error(e.code === 'EADDRINUSE' ? 'El puerto ' + PUERTO + ' está ocupado por otro programa. Ciérralo e inténtalo de nuevo.' : e.message)));
    timer = setTimeout(() => fin(new Error('Se agotó el tiempo de espera (3 minutos)')), 180000);
    srv.listen(PUERTO, '127.0.0.1', () => {
      const q = new URLSearchParams({ client_id: c.clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge, show_dialog: 'true' });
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
function iniciar(ctx) {
  enviar = ctx.enviar;
  const { ipcMain } = ctx;
  ipcMain.handle('sp:launch', async (e, opts) => {
    const r = await abrirApp();
    if (r.ok && opts && opts.play) reproducirAlAparecer = Date.now() + 25000;
    return r;
  });
  ipcMain.handle('sp:open', async (e, donde, uri, url) => (donde === 'web' ? abrirWeb(url) : abrirApp(uri)));
  ipcMain.handle('sp:detect', async () => ({ appInstalada: await appInstalada(), appSonando: !!ultimo.found, windows: process.platform === 'win32' }));
  ipcMain.on('sp:cmd', (e, c) => orden(c));
  ipcMain.handle('sp:state', () => {
    const c = cargarCuenta();
    return { now: ultimo, clientId: c.clientId, fijo: !!CLIENT_ID_FIJO, conectado: !!c.tokens, usuario: c.usuario, redirect: REDIRECT };
  });
  ipcMain.handle('sp:client', (e, id) => {
    const c = cargarCuenta(); if (CLIENT_ID_FIJO) return true;
    id = String(id || '').trim(); if (id !== c.clientId) { c.clientId = id; c.tokens = null; c.usuario = null; }
    guardarCuenta(); return true;
  });
  ipcMain.handle('sp:login', async () => {
    try {
      await login();
      const me = await api('GET', '/me').catch(() => null);
      if (me && me.status === 200) { cargarCuenta().usuario = { nombre: me.data.display_name || me.data.id, premium: me.data.product === 'premium' }; guardarCuenta(); }
      return { ok: true, usuario: cargarCuenta().usuario };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('sp:logout', () => { const c = cargarCuenta(); c.tokens = null; c.usuario = null; guardarCuenta(); return true; });
  // Empezar de cero: borra Client ID y sesión
  ipcMain.handle('sp:reset', () => {
    cuenta = { clientId: CLIENT_ID_FIJO, tokens: null, usuario: null };
    try { fs.unlinkSync(archivoCuenta()); } catch (e) {}
    return true;
  });
  ipcMain.handle('sp:api', async (e, method, p, body) => {
    if (!['GET', 'PUT', 'POST'].includes(method) || typeof p !== 'string' || p[0] !== '/') return { status: 0, error: 'Solicitud no válida' };
    try { return await api(method, p, body); }
    catch (err) { return { status: 0, auth: !!err.auth, error: err.auth ? err.message : 'Sin conexión con Spotify' }; }
  });
  ipcMain.on('sp:dash', () => shell.openExternal('https://developer.spotify.com/dashboard'));
  arrancarPuente();
}
function detener() { parado = true; if (ps) { try { ps.stdin.end(); ps.kill(); } catch (e) {} } }

module.exports = { iniciar, detener, abrirApp, avisos: () => { const n = avisosSp; avisosSp = 0; return n; } };

'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const on = (canal, cb) => ipcRenderer.on(canal, (e, ...a) => cb(...a));

// La ventana pregunta "¿hay algo del reproductor bajo el cursor?" para dejar pasar los clics en lo transparente
let sonda = null;
ipcRenderer.on('probe', (e, p) => {
  let solid = true;
  try { solid = sonda ? !!sonda(p.x, p.y) : true; } catch (er) { solid = true; }
  ipcRenderer.send('probe-r', { id: p.id, solid });
});

contextBridge.exposeInMainWorld('xp', {
  ready: () => ipcRenderer.invoke('ui:ready'),
  store: { all: () => ipcRenderer.invoke('store:all'), set: (k, v) => ipcRenderer.send('store:set', k, v) },
  setProbe: fn => { sonda = fn; },
  /* pantalla de arranque: avance de la carga y aviso de que todo está listo */
  carga: (p, texto) => ipcRenderer.send('app:carga', p, texto),
  listo: () => ipcRenderer.send('app:listo'),
  win: {
    min: () => ipcRenderer.send('win:min'),
    mode: m => ipcRenderer.send('win:mode', m),
    quit: () => ipcRenderer.send('win:quit'),
    fit: (w, h, mode) => ipcRenderer.send('win:fit', w, h, mode),
    zoom: z => ipcRenderer.send('win:zoom', z),
    drag: on_ => ipcRenderer.send('win:drag', !!on_),
    resize: (on_, z0) => ipcRenderer.send('win:resize', !!on_, z0),
    max: v => ipcRenderer.send('win:max', v),
    top: v => ipcRenderer.send('win:top', !!v),
    opacity: v => ipcRenderer.send('win:opacity', v),
    menu: () => ipcRenderer.send('win:menu'),
    area: () => ipcRenderer.invoke('win:area')
  },
  files: {
    pick: tipo => ipcRenderer.invoke('files:pick', tipo),
    expand: rutas => ipcRenderer.invoke('files:expand', rutas),
    meta: (p, cover) => ipcRenderer.invoke('files:meta', p, cover),
    url: p => ipcRenderer.invoke('files:url', p),
    list: dir => ipcRenderer.invoke('files:list', dir),
    pickVideo: () => ipcRenderer.invoke('files:pickVideo'),
    lyrics: q => ipcRenderer.invoke('lyrics:get', q),
    traducir: lineas => ipcRenderer.invoke('lyrics:traducir', lineas),
    pathOf: f => { try { return webUtils.getPathForFile(f); } catch (e) { return f.path || ''; } }
  },
  /* monitor de rendimiento: el proceso principal informa cada segundo; el informe se guarda en el Escritorio */
  diag: { activar: v => ipcRenderer.send('diag:on', !!v), onMain: cb => on('diag-main', cb), guardar: txt => ipcRenderer.invoke('diag:guardar', txt) },
  /* actualizaciones automáticas (GitHub) */
  update: { check: () => ipcRenderer.invoke('update:check'), on: cb => on('update', cb) },
  state: s => ipcRenderer.send('state', s),
  openUrl: u => ipcRenderer.send('open-url', u),
  onMode: cb => on('mode', cb),
  onMax: cb => on('max', cb),
  onZoomLive: cb => on('zoom-live', cb),
  onArea: cb => on('area', cb),
  onCmd: cb => on('cmd', cb),
  onFiles: cb => on('open-files', cb),
  onMiniTop: cb => on('mini-top', cb),
  spotify: {
    launch: opts => ipcRenderer.invoke('sp:launch', opts || {}),
    open: (donde, uri, url) => ipcRenderer.invoke('sp:open', donde, uri, url),
    detect: () => ipcRenderer.invoke('sp:detect'),
    send: c => ipcRenderer.send('sp:cmd', c),
    onNow: cb => on('sp-now', cb),
    onLaunch: cb => on('sp-launch', cb),
    state: () => ipcRenderer.invoke('sp:state'),
    setClient: id => ipcRenderer.invoke('sp:client', id),
    login: () => ipcRenderer.invoke('sp:login'),
    logout: () => ipcRenderer.invoke('sp:logout'),
    reset: () => ipcRenderer.invoke('sp:reset'),
    api: (m, p, b) => ipcRenderer.invoke('sp:api', m, p, b),
    dashboard: () => ipcRenderer.send('sp:dash')
  }
});

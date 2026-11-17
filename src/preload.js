'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const on = (canal, cb) => ipcRenderer.on(canal, (e, ...a) => cb(...a));

contextBridge.exposeInMainWorld('xp', {
  ready: () => ipcRenderer.invoke('ui:ready'),
  store: { all: () => ipcRenderer.invoke('store:all'), set: (k, v) => ipcRenderer.send('store:set', k, v) },
  win: {
    min: () => ipcRenderer.send('win:min'),
    max: on_ => ipcRenderer.send('win:max', !!on_),
    full: on_ => ipcRenderer.send('win:full', !!on_),
    mini: on_ => ipcRenderer.send('win:mini', !!on_),
    quit: () => ipcRenderer.send('win:quit'),
    track: tipo => ipcRenderer.send('win:track', tipo || null),
    top: v => ipcRenderer.send('win:top', !!v),
    opacity: v => ipcRenderer.send('win:opacity', v),
    desk: v => ipcRenderer.send('win:desk', !!v),
    menu: () => ipcRenderer.send('win:menu')
  },
  files: {
    pick: tipo => ipcRenderer.invoke('files:pick', tipo),
    expand: rutas => ipcRenderer.invoke('files:expand', rutas),
    meta: (p, cover) => ipcRenderer.invoke('files:meta', p, cover),
    url: p => ipcRenderer.invoke('files:url', p),
    show: p => ipcRenderer.send('files:show', p),
    // Ruta real de un archivo arrastrado a la ventana
    pathOf: f => { try { return webUtils.getPathForFile(f); } catch (e) { return f.path || ''; } }
  },
  state: s => ipcRenderer.send('state', s),
  openUrl: u => ipcRenderer.send('open-url', u),
  onMode: cb => on('mode', cb),
  onCmd: cb => on('cmd', cb),
  onFiles: cb => on('open-files', cb),
  onMiniTop: cb => on('mini-top', cb),
  spotify: {
    launch: opts => ipcRenderer.invoke('sp:launch', opts || {}),
    send: c => ipcRenderer.send('sp:cmd', c),
    onNow: cb => on('sp-now', cb),
    onLaunch: cb => on('sp-launch', cb),
    state: () => ipcRenderer.invoke('sp:state'),
    setClient: id => ipcRenderer.invoke('sp:client', id),
    login: () => ipcRenderer.invoke('sp:login'),
    logout: () => ipcRenderer.invoke('sp:logout'),
    api: (m, p, b) => ipcRenderer.invoke('sp:api', m, p, b),
    dashboard: () => ipcRenderer.send('sp:dash')
  }
});

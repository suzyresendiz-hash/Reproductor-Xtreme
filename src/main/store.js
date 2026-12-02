'use strict';
// Ajustes y lista de canciones guardados en %APPDATA%\reproductor-xp\ajustes.json
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

let data = null, timer = null;
const archivo = () => path.join(app.getPath('userData'), 'ajustes.json');

function cargar() {
  if (data) return data;
  try { data = JSON.parse(fs.readFileSync(archivo(), 'utf8')) || {}; } catch (e) { data = {}; }
  return data;
}
function flush() {
  clearTimeout(timer); timer = null;
  if (!data) return;
  try {
    fs.mkdirSync(path.dirname(archivo()), { recursive: true });
    const tmp = archivo() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, archivo());
  } catch (e) { /* no crítico */ }
}
module.exports = {
  all: () => cargar(),
  get: k => cargar()[k],
  set(k, v) { cargar()[k] = v; clearTimeout(timer); timer = setTimeout(flush, 400); },
  flush
};

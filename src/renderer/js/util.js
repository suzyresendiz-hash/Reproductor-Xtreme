'use strict';
/* Utilidades compartidas */
const $ = id => document.getElementById(id);
const XP = window.xp || null;   // puente con el proceso principal (null si se abre fuera del programa)
const App = { settings: {}, events: new EventTarget() };

App.emit = (name, detail) => App.events.dispatchEvent(new CustomEvent(name, { detail }));
App.on = (name, fn) => App.events.addEventListener(name, e => fn(e.detail));

function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x;
}
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let toastT = 0;
function toast(msg, err, ms) {
  const t = $('toast');
  t.textContent = msg; t.classList.toggle('err', !!err); t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || (err ? 5000 : 2600));
}

/* Ajustes con guardado automático */
const DEFAULTS = {
  theme: 'xp', vol: 70, muted: false, shuffle: false, repeat: 'all',
  eqOn: true, eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], pre: 0, preset: 'Plano',
  vt: 'espectro', vc: 'tema', loop: true, useCover: true, image: null,
  desk: false, bg: 'tema', bgImage: null, bgColor: '#245edb',
  noMix: true, spAuto: true, miniTop: true, miniOpacity: 1, zoom: 1, ajustePantalla: true, motor3d: 'babylon', sfxNaves: true, sfxVol: .8, teclaBoost: true, fujiAuto: 'gunther', fujiHora: '22', fujiClima: 'auto', fujiToma: 'auto', rutaAuto: 'mazda2', rutaHora: 'ciclo', rutaClima: 'auto', rutaToma: 'auto', rutaCentro: 'auto', toggles: {}, scene: 'ninguna', aMapa: 'auto', aClima: 'auto', aHora: 'auto', gfx: 'media', fps: '60', resDin: true, pausa3d: true, letras: true, cinematica: true, letrasWeb: true, visCover: true, carpetas: [], videosRecientes: [], pMundo: 'auto', pClima: 'auto', pNave: 'aurora', scene3dScreen: true, personaje: 'pancho', aToma: 'auto', paseoHud: true, cToma: 'auto', cEscenario: 'auto', rToma: 'auto', rEstilo: 'normal', rSaldo: '1000', casinoHud: true, cHora: 'auto', cocinaHud: true, claMedidor: true, claTelefono: false, sceneAuto: false, beatFx: true
};
function setting(k, v) {
  if (v === undefined) return App.settings[k] !== undefined ? App.settings[k] : DEFAULTS[k];
  App.settings[k] = v;
  if (XP) XP.store.set('settings', App.settings);
  return v;
}

/* Pinta el relleno de los deslizadores */
function paintRange(r) {
  const min = +r.min || 0, max = +r.max || 100;
  r.style.setProperty('--p', ((r.value - min) / (max - min || 1)) * 100 + '%');
}
document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('rng')) paintRange(e.target); });

/* Marquesina: solo se mueve si el texto no cabe */
function setMarquee(span, text) {
  if (span.textContent === text && span.dataset.ok) return;
  span.textContent = text; span.dataset.ok = '1';
  const box = span.parentElement;
  box.classList.remove('run');
  requestAnimationFrame(() => {
    const over = span.scrollWidth - box.clientWidth;
    if (over > 4) {
      box.style.setProperty('--mx', -(over + 16) + 'px');
      box.style.setProperty('--mq', Math.max(6, over / 25) + 's');
      box.classList.add('run');
    }
  });
}

/* Color dominante de una imagen (para "Colores según la portada") */
function dominantColor(img) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data;
    let best = null, bestScore = -1, avg = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      avg[0] += r; avg[1] += g; avg[2] += b;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
      const score = sat * (mx / 255) * (mx > 50 ? 1 : .2);
      if (score > bestScore) { bestScore = score; best = [r, g, b]; }
    }
    const n = d.length / 4;
    avg = avg.map(v => Math.round(v / n));
    const a = best || avg, hsl = rgb2hsl(a);
    const c1 = `hsl(${hsl[0]},${Math.max(55, hsl[1])}%,${clamp(hsl[2], 50, 65)}%)`;
    const c2 = `hsl(${(hsl[0] + 40) % 360},${Math.max(55, hsl[1])}%,${clamp(hsl[2] + 15, 60, 80)}%)`;
    return [c1, c2, '#ffffff'];
  } catch (e) { return null; }
}
function rgb2hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

/* Mientras no se elige un visualizador 3D, el motor no se carga: este sustituto responde por él
   (no dibuja nada) y se reemplaza solo cuando llega el de verdad (js/scenes.js). */
if (!window.Scenes) {
  const base = { stub: true, disponible: false, lista: false, carrera: null, mundo: '', mundoClave: '', clima: null, plano: null, MUNDOS_INFO: {},
    ORDEN: ['tubo', 'paseo', 'rally', 'ruta', 'fuji', 'cocina', 'casino'], NOMBRES: {}, calidad: 'media', escala: 1, motor: 'babylon', motorActivo: 'babylon',
    render: () => null, necesita: () => true, precargar: () => Promise.resolve(false) };
  window.Scenes = new Proxy(base, { get: (o, k) => (k in o ? o[k] : (typeof k === 'string' && k !== 'then' && k !== 'toJSON' ? () => undefined : undefined)) });
}

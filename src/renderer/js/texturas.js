/* =============================================================================
   Texturas generadas por código para el motor de la pista.
   Nada se descarga: todo se pinta con ruido y figuras, y se guarda en caché
   para no repetir el trabajo al cambiar de canción o de ambiente.
   Cada material puede traer: color (map), relieve (normalMap), aspereza y
   metal (roughness/metalness en un solo mapa) y luces propias (emissiveMap).
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';

const cache = new Map();
const una = (clave, fn) => { if (!cache.has(clave)) cache.set(clave, fn()); return cache.get(clave); };

/* ---------- Ruido repetible (se puede embaldosar sin costuras) ---------- */
function semilla(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function ruido(per, sem = 7) {
  const r = semilla(sem * 7919 + 13), g = new Float32Array(per * per);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (x, y) => g[((y % per + per) % per) * per + ((x % per + per) % per)];
  const s = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
/* fbm embaldosable: u,v en [0,1) */
function fbm(per, oct = 5, sem = 1) {
  const capas = []; for (let o = 0; o < oct; o++) capas.push({ n: ruido(per << o, sem + o * 31), f: per << o, a: 1 / (1 << o) });
  const tot = capas.reduce((s, c) => s + c.a, 0);
  return (u, v) => { let s = 0; for (const c of capas) s += c.n(u * c.f, v * c.f) * c.a; return s / tot; };
}

/* ---------- Lienzos y conversión a texturas ---------- */
/* los lienzos de texturas se leen pixel por pixel: viven en memoria normal (leerlos de la tarjeta de video la detiene) */
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }
function tex(cv, { color = true, rep = true } = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.userData.cache = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
/* relieve (normal map) a partir de un mapa de alturas */
function normalDe(alt, w, h, fuerza = 2) {
  const cv = lienzo(w, h), x = cv.getContext('2d'), im = x.createImageData(w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const l = alt[j * w + (i - 1 + w) % w], r = alt[j * w + (i + 1) % w], u = alt[((j - 1 + h) % h) * w + i], dn = alt[((j + 1) % h) * w + i];
    let nx = (l - r) * fuerza, ny = (dn - u) * fuerza, nz = 1; const k = 1 / Math.hypot(nx, ny, nz);
    const o = (j * w + i) * 4; d[o] = (nx * k * .5 + .5) * 255; d[o + 1] = (ny * k * .5 + .5) * 255; d[o + 2] = (nz * k * .5 + .5) * 255; d[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); return tex(cv, { color: false });
}
/* lee la luminosidad de un lienzo como alturas */
function alturas(cv) {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, a = new Float32Array(cv.width * cv.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
  return a;
}
/* aplica ruido de mugre/variación sobre un lienzo de color */
function ensuciar(cv, n, cuanto, tinte = [0, 0, 0], escalaU = 1, escalaV = 1) {
  const x = cv.getContext('2d'), im = x.getImageData(0, 0, cv.width, cv.height), d = im.data, w = cv.width, h = cv.height;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = Math.max(0, n((i / w * escalaU) % 1, (j / h * escalaV) % 1) - .45) * cuanto, o = (j * w + i) * 4;
    d[o] += (tinte[0] - d[o]) * k; d[o + 1] += (tinte[1] - d[o + 1]) * k; d[o + 2] += (tinte[2] - d[o + 2]) * k;
  }
  x.putImageData(im, 0, 0);
}

/* ======================= Tubo de la pista ======================= */
/* Un mosaico = 16 m de pista. x: a lo largo, y: alrededor (y=.5 es el piso). */
export const PISO = { y0: .34, y1: .66 };
/* tus texturas para el tubo (DRPIELZ): placa sci-fi del piso, fibra de carbono de los paneles
   bajos, franja de precaución de las orillas y calcomanías. Se cargan una vez; si alguna falta,
   el tubo usa el dibujo hecho por código. */
const IMG = {};
export const imagenesMapas = Promise.all(['placa-scifi', 'carbono', 'franja', 'calca-caution', 'calca-warning', 'calca-voltaje', 'calca-certificado'].map(k => new Promise(ok => {
  const im = new Image(); im.onload = () => { IMG[k] = im; ok(); }; im.onerror = () => ok(); im.src = 'texturas/mapas/' + k + '.webp';
})));
const conImagenes = () => !!(IMG['placa-scifi'] && IMG.carbono && IMG.franja);
function dibujarTubo(x, W, H, modo, alambre) {
  const y0 = H * PISO.y0, y1 = H * PISO.y1, alt = modo === 'alt', rug = modo === 'rug';
  const C = (col, a, r) => alt ? a : rug ? r : col;
  x.clearRect(0, 0, W, H);
  // --- malla de alambre en forma de rombos
  x.lineCap = 'round';
  const paso = 26;
  x.strokeStyle = C(alambre, '#bbb', 'rgb(0,110,230)'); x.lineWidth = alt ? 2.6 : 2.2;
  for (let i = -H; i < W + H; i += paso) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke();
    x.beginPath(); x.moveTo(i + H, 0); x.lineTo(i, H); x.stroke();
  }
  // --- costillas a lo largo y anillos de estructura
  const viga = (x0, y, w, h, col) => { x.fillStyle = col; x.fillRect(x0, y, w, h); };
  for (let k = 0; k <= 8; k++) { const y = k * H / 8; if (y > y0 - 30 && y < y1 + 30) continue; viga(0, y - 5, W, 10, C('#5a5f68', '#ddd', 'rgb(0,90,240)')); viga(0, y - 1, W, 2, C('#9aa0aa', '#fff', 'rgb(0,60,240)')); }
  for (const xx of [0, W / 2]) { const g = xx ? 10 : 22; viga(xx - g / 2, 0, g, H, C('#4a4e56', '#e8e8e8', 'rgb(0,100,240)')); viga(xx - g / 2 + 2, 0, 3, H, C('#8a9099', '#fff', 'rgb(0,60,240)')); }
  // diagonales de refuerzo en cada mitad
  x.strokeStyle = C('#4a4e56', '#ccc', 'rgb(0,100,240)'); x.lineWidth = 7;
  for (const [a, b] of [[0, H * .2], [H * .8, H]]) for (const xx of [0, W / 2]) { x.beginPath(); x.moveTo(xx, a); x.lineTo(xx + W / 2, b); x.moveTo(xx, b); x.lineTo(xx + W / 2, a); x.stroke(); }
  // --- piso de placas
  x.fillStyle = C('#5b6068', '#808080', 'rgb(0,150,90)'); x.fillRect(0, y0, W, y1 - y0);
  const img = conImagenes();
  if (img && !alt && !rug) {
    // tu placa sci-fi en mosaico (cuatro a lo largo y dos de ancho), con un toque del color del mundo
    const pz = W / 4, alto = (y1 - y0) / 2;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) x.drawImage(IMG['placa-scifi'], i * pz, y0 + j * alto, pz, alto);
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = alambre; x.globalAlpha = .35; x.fillRect(0, y0, W, y1 - y0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  } else if (!img || rug) {
  const placasX = 4, placasY = 4;
  for (let i = 0; i < placasX; i++) for (let j = 0; j < placasY; j++) {
    const px = i * W / placasX, py = y0 + j * (y1 - y0) / placasY, pw = W / placasX, ph = (y1 - y0) / placasY;
    const tono = 88 + ((i * 7 + j * 13) % 3) * 2;
    x.fillStyle = C(`rgb(${tono},${tono + 4},${tono + 10})`, '#8a8a8a', `rgb(0,${150 + (i + j) % 3 * 4},70)`); x.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    x.fillStyle = C('#22252b', '#404040', 'rgb(0,200,150)'); x.fillRect(px, py, pw, 2); x.fillRect(px, py, 2, ph);
    for (const [rx, ry] of [[8, 8], [pw - 8, 8], [8, ph - 8], [pw - 8, ph - 8], [pw / 2, 8], [pw / 2, ph - 8]]) {
      x.fillStyle = C('#9aa0a8', '#d0d0d0', 'rgb(0,60,240)'); x.beginPath(); x.arc(px + rx, py + ry, 3, 0, 7); x.fill();
    }
    // dibujo antiderrapante
    if (!rug) { x.fillStyle = C('rgba(255,255,255,.06)', 'rgba(255,255,255,.12)', ''); for (let a = 0; a < pw - 20; a += 14) for (let b = 0; b < ph - 20; b += 14) x.fillRect(px + 12 + a + ((b / 14) % 2) * 7, py + 12 + b, 6, 2); }
  }
  }
  // líneas de carril
  x.fillStyle = C('#e8e8e8', '#9a9a9a', 'rgb(0,170,0)');
  for (const f of [1 / 3, 2 / 3]) for (let i = 0; i < W; i += W / 4) x.fillRect(i + 20, y0 + (y1 - y0) * f - 3, W / 8, 6);
  // flechas amarillas
  x.fillStyle = C('#ffcf1a', '#a0a0a0', 'rgb(0,160,0)');
  const cy = (y0 + y1) / 2;
  for (const cx of [W * .12, W * .62]) for (const dy of [-1, 1]) {
    const yy = cy + dy * (y1 - y0) * .17;
    x.beginPath(); x.moveTo(cx + 70, yy); x.lineTo(cx + 18, yy - 26); x.lineTo(cx + 34, yy - 26); x.lineTo(cx + 86, yy); x.lineTo(cx + 34, yy + 26); x.lineTo(cx + 18, yy + 26); x.fill();
  }
  // paneles sólidos perforados junto al piso (en la pared baja)
  for (const [ya, yb] of [[y0 - 30 - 46, y0 - 30], [y1 + 30, y1 + 30 + 46]]) {
    x.fillStyle = C('#4a4e56', '#909090', 'rgb(0,120,200)'); x.fillRect(0, ya, W, yb - ya);
    if (img && !alt && !rug) {
      x.fillStyle = x.createPattern(IMG.carbono, 'repeat'); x.fillRect(0, ya, W, yb - ya);
      // calcomanías de advertencia pegadas en algunos paneles
      const calcas = ['calca-caution', 'calca-voltaje', 'calca-warning', 'calca-certificado'].filter(k => IMG[k]);
      calcas.forEach((k, i) => { const im = IMG[k], h = (yb - ya) - 10, w = im.width * h / im.height, cx = 60 + i * 250 + (ya > y1 ? 120 : 0); x.drawImage(im, cx, ya + 5, w, h); });
      continue;
    }
    for (let i = 0; i < W; i += 128) {
      x.fillStyle = C('#2a2d33', '#505050', 'rgb(0,200,100)'); x.fillRect(i, ya, 3, yb - ya);
      for (let gx = i + 12; gx < i + 118; gx += 10) for (let gy = ya + 10; gy < yb - 8; gy += 10) { x.fillStyle = C('#1c1e22', '#303030', 'rgb(0,220,80)'); x.fillRect(gx, gy, 5, 5); }
    }
  }
  if (!alt && !rug) {
    // marcas de llantas / quemaduras del turbo a lo largo de los carriles
    for (let k = 0; k < 14; k++) {
      const yy = y0 + (y1 - y0) * (.2 + Math.random() * .6), xx = Math.random() * W, l = 120 + Math.random() * 400;
      const g = x.createLinearGradient(xx, 0, xx + l, 0); g.addColorStop(0, 'rgba(10,8,8,0)'); g.addColorStop(.5, 'rgba(10,8,8,.35)'); g.addColorStop(1, 'rgba(10,8,8,0)');
      x.fillStyle = g; x.fillRect(xx, yy, l, 3 + Math.random() * 6); x.fillRect(xx - W, yy, l, 3 + Math.random() * 6);
    }
    // números pintados en algunas placas
    x.font = '900 22px Arial Black, Arial'; x.fillStyle = 'rgba(230,230,230,.45)';
    for (const [px, py, t] of [[40, y0 + 22, 'A-07'], [560, y1 - 30, 'B-12'], [300, y0 + 22, '07'], [820, y1 - 30, 'XP']]) x.fillText(t, px, py);
  }
  // franjas de peligro con bordillo
  for (const [ya, s] of [[y0 - 30, 1], [y1, -1]]) {
    x.fillStyle = C('#2a2d33', '#c0c0c0', 'rgb(0,80,240)'); x.fillRect(0, ya, W, 30);
    if (img && !alt && !rug) {
      x.save(); x.translate(0, ya + 4); x.fillStyle = x.createPattern(IMG.franja, 'repeat'); x.scale(.35, .35); x.fillRect(0, 0, W / .35, 22 / .35); x.restore();
      x.fillStyle = '#d0d4da'; x.fillRect(0, s > 0 ? ya : ya + 26, W, 4);
      continue;
    }
    for (let i = -40; i < W + 40; i += 40) {
      x.fillStyle = C('#f2c018', '#b0b0b0', 'rgb(0,140,0)');
      x.beginPath(); x.moveTo(i, ya + 4); x.lineTo(i + 20, ya + 4); x.lineTo(i + 20 + 22 * s, ya + 26); x.lineTo(i + 22 * s, ya + 26); x.fill();
    }
    x.fillStyle = C('#d0d4da', '#fff', 'rgb(0,40,250)'); x.fillRect(0, s > 0 ? ya : ya + 26, W, 4);
  }
}
/* mundos: el alambre cambia de color */
export function tuboTex(mundo, alambre, S = 1024) {
  return una('tubo-' + mundo + S + (conImagenes() ? '-img' : ''), () => {
    const W = S, H = S, k = S / 1024;
    const pintar = (cv, modo, al) => { const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); dibujarTubo(x, 1024, 1024, modo, al); x.setTransform(1, 0, 0, 1, 0, 0); };
    const col = lienzo(W, H); pintar(col, 'col', alambre);
    ensuciar(col, fbm(8, 5, 3), 1.1, [40, 30, 25]);
    ensuciar(col, fbm(32, 3, 5), .6, [70, 45, 30]);
    const comp = una('tubo-comp' + S, () => {
      const a = lienzo(W, H), ax = a.getContext('2d'); ax.fillStyle = '#000'; ax.fillRect(0, 0, W, H); pintar(a, 'alt', '#bbb');
      const r = lienzo(W, H), rx = r.getContext('2d'); rx.fillStyle = 'rgb(0,0,0)'; rx.fillRect(0, 0, W, H); pintar(r, 'rug', '');
      return { normal: normalDe(alturas(a), W, H, 4.5 * k), orm: tex(r, { color: false }) };
    });
    return { map: tex(col), normalMap: comp.normal, ormMap: comp.orm };
  });
}

/* ======================= Suelo de cada mundo ======================= */
export function sueloTex(mundo) {
  return una('suelo-' + mundo, () => {
    const S = 512, cv = lienzo(S, S), x = cv.getContext('2d'), im = x.createImageData(S, S), d = im.data;
    const n = fbm(4, 6, mundo.length * 5), m = fbm(16, 3, 9);
    const pal = { fabrica: [[120, 84, 60], [70, 52, 44], [150, 110, 78]], ciudad: [[140, 146, 156], [124, 130, 140], [158, 164, 174]], bosque: [[58, 82, 40], [40, 54, 28], [92, 110, 52]], aero: [[96, 196, 70], [70, 170, 56], [140, 220, 96]], aeronoche: [[14, 58, 64], [8, 40, 48], [24, 80, 90]], evil: [[74, 68, 64], [52, 44, 42], [96, 70, 60]], marino: [[216, 192, 138], [190, 168, 116], [236, 216, 170]], montana: [[74, 106, 58], [96, 96, 90], [120, 130, 80]] }[mundo] || [[120, 120, 120], [100, 100, 100], [140, 140, 140]];
    const alt = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const a = n(i / S, j / S), b = m(i / S, j / S), o = (j * S + i) * 4, k = a * .8 + b * .2;
      const c = k < .45 ? pal[1] : k > .6 ? pal[2] : pal[0], t = (b - .5) * 40;
      d[o] = c[0] + t; d[o + 1] = c[1] + t; d[o + 2] = c[2] + t; d[o + 3] = 255; alt[j * S + i] = k;
    }
    x.putImageData(im, 0, 0);
    if (mundo === 'ciudad') { x.strokeStyle = 'rgba(60,64,72,.6)'; x.lineWidth = 3; for (let i = 0; i < S; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); } }
    return { map: tex(cv), normalMap: normalDe(alt, S, S, 6) };
  });
}

/* ======================= Fachadas ======================= */
/* fábrica: lámina acanalada con óxido, ventanas en fila y franjas */
export function fachadaFabrica() {
  return una('fab', () => {
    const W = 512, H = 512, c = lienzo(W, H), x = c.getContext('2d'), e = lienzo(W, H), ex = e.getContext('2d'), a = lienzo(W, H), axx = a.getContext('2d');
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); axx.fillStyle = '#808080'; axx.fillRect(0, 0, W, H);
    x.fillStyle = '#7d7268'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W; i += 8) { x.fillStyle = i % 16 ? '#857a70' : '#6c6259'; x.fillRect(i, 0, 4, H); axx.fillStyle = i % 16 ? '#a0a0a0' : '#606060'; axx.fillRect(i, 0, 4, H); }
    for (let f = 0; f < 4; f++) {
      const y = 40 + f * 128;
      x.fillStyle = '#3a3634'; x.fillRect(0, y - 6, W, 54); axx.fillStyle = '#404040'; axx.fillRect(0, y - 6, W, 54);
      for (let i = 8; i < W; i += 40) {
        const on = Math.random() < .35;
        x.fillStyle = on ? '#ffcf7a' : '#1c2228'; x.fillRect(i, y, 30, 40);
        x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(i, y, 30, 4);
        if (on) { ex.fillStyle = '#ffb860'; ex.fillRect(i, y, 30, 40); }
        x.fillStyle = '#2a2624'; x.fillRect(i + 14, y, 2, 40); x.fillRect(i, y + 19, 30, 2);
      }
      x.fillStyle = '#c8a020'; x.fillRect(0, y + 52, W, 6);
    }
    ensuciar(c, fbm(4, 5, 21), 1.6, [110, 60, 30], 1, 1);
    ensuciar(c, fbm(16, 3, 22), .8, [40, 30, 26], 1, 1);
    return { map: tex(c), emissiveMap: tex(e), normalMap: normalDe(alturas(a), W, H, 2) };
  });
}
/* ciudad: muro cortina de vidrio con montantes y ventanas encendidas */
export function fachadaCiudad(estilo) {
  return una('ciu' + estilo, () => {
    const W = 256, H = 512, c = lienzo(W, H), x = c.getContext('2d'), e = lienzo(W, H), ex = e.getContext('2d'), r = lienzo(W, H), rx = r.getContext('2d');
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    const cols = estilo ? 8 : 6, filas = estilo ? 16 : 20, cw = W / cols, fh = H / filas;
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const v = Math.random(), base = estilo ? [120 + v * 40, 150 + v * 40, 180 + v * 40] : [70 + v * 30, 100 + v * 40, 130 + v * 40];
      const g = x.createLinearGradient(0, j * fh, 0, (j + 1) * fh); g.addColorStop(0, `rgb(${base[0] + 50},${base[1] + 50},${base[2] + 50})`); g.addColorStop(1, `rgb(${base})`);
      x.fillStyle = g; x.fillRect(i * cw, j * fh, cw, fh);
      rx.fillStyle = 'rgb(0,25,230)'; rx.fillRect(i * cw, j * fh, cw, fh);               // vidrio: liso y metálico
      if (Math.random() < .12) { ex.fillStyle = Math.random() < .7 ? '#ffe2a8' : '#bfe4ff'; ex.fillRect(i * cw + 2, j * fh + 2, cw - 4, fh - 4); }
    }
    x.fillStyle = estilo ? '#e8ecf2' : '#2a3038'; rx.fillStyle = 'rgb(0,140,60)';
    for (let i = 0; i <= cols; i++) { x.fillRect(i * cw - 2, 0, 4, H); rx.fillRect(i * cw - 2, 0, 4, H); }
    for (let j = 0; j <= filas; j++) { const g = j % 4 ? 2 : 7; x.fillRect(0, j * fh - g / 2, W, g); rx.fillRect(0, j * fh - g / 2, W, g); }
    return { map: tex(c), emissiveMap: tex(e), ormMap: tex(r, { color: false }) };
  });
}
/* corteza de árbol gigante */
export function corteza() {
  return una('corteza', () => {
    const W = 256, H = 512, c = lienzo(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, alt = new Float32Array(W * H);
    const n = fbm(4, 5, 41), m = fbm(8, 4, 42);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / W, v = j / H, sur = Math.abs(Math.sin((u * 14 + n(u, v * .25) * 3) * Math.PI)), k = Math.pow(sur, .6) * .7 + m(u, v) * .3;
      const o = (j * W + i) * 4, mus = Math.max(0, m(u, v) - .55) * 3;
      d[o] = 50 + k * 70 - mus * 20; d[o + 1] = 36 + k * 48 + mus * 30; d[o + 2] = 26 + k * 30; d[o + 3] = 255; alt[j * W + i] = k;
    }
    x.putImageData(im, 0, 0);
    return { map: tex(c), normalMap: normalDe(alt, W, H, 5) };
  });
}
/* hojas: manchas verdes con huecos (para las copas) */
export function follaje() {
  return una('follaje', () => {
    const S = 256, c = lienzo(S, S), x = c.getContext('2d');
    for (let i = 0; i < 420; i++) {
      const px = Math.random() * S, py = Math.random() * S, r = 6 + Math.random() * 12, v = Math.random();
      x.fillStyle = `rgb(${30 + v * 50},${80 + v * 80},${24 + v * 30})`;
      x.save(); x.translate(px, py); x.rotate(Math.random() * 6); x.beginPath(); x.ellipse(0, 0, r, r * .45, 0, 0, 7); x.fill(); x.restore();
    }
    return tex(c);
  });
}
/* humo, nubes y niebla: manchas suaves */
export function bocanada() {
  return una('humo', () => {
    const S = 128, c = lienzo(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data, n = fbm(4, 4, 51);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const dx = i / S - .5, dy = j / S - .5, r = Math.sqrt(dx * dx + dy * dy) * 2, a = Math.max(0, 1 - r) * (n(i / S, j / S) * 1.4 - .1);
      const o = (j * S + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.max(0, Math.min(1, a)) * 255;
    }
    x.putImageData(im, 0, 0); return tex(c, { rep: false });
  });
}
/* rayo de luz (entre los árboles y en el humo) */
export function rayoLuz() {
  return una('rayo', () => {
    const c = lienzo(64, 256), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,250,220,.0)'); g.addColorStop(.2, 'rgba(255,250,220,.55)'); g.addColorStop(1, 'rgba(255,250,220,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 256);
    const h = x.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = h; x.fillRect(0, 0, 64, 256);
    return tex(c, { rep: false });
  });
}
/* metal de los pilares y vigas */
export function metal() {
  return una('metal', () => {
    const S = 256, c = lienzo(S, S), x = c.getContext('2d');
    x.fillStyle = '#8a8f98'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < S; i += 64) { x.fillStyle = '#5a5f68'; x.fillRect(0, i, S, 3); for (let k = 8; k < S; k += 24) { x.fillStyle = '#b0b6c0'; x.beginPath(); x.arc(k, i + 10, 2.5, 0, 7); x.fill(); } }
    ensuciar(c, fbm(4, 5, 61), 1.4, [70, 50, 40]);
    return tex(c);
  });
}

/* ======================= Ciudad de noche ======================= */
export function fachadaNoche(estilo) {
  return una('noche' + estilo, () => {
    const W = 256, H = 512, c = lienzo(W, H), x = c.getContext('2d'), e = lienzo(W, H), ex = e.getContext('2d'), r = lienzo(W, H), rx = r.getContext('2d');
    x.fillStyle = estilo ? '#14161c' : '#1c1a20'; x.fillRect(0, 0, W, H); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H); rx.fillStyle = 'rgb(0,60,200)'; rx.fillRect(0, 0, W, H);
    const cols = estilo ? 10 : 7, filas = estilo ? 26 : 20, cw = W / cols, fh = H / filas;
    for (let j = 0; j < filas; j++) {
      const pisoApagado = Math.random() < .2;
      for (let i = 0; i < cols; i++) {
        const on = !pisoApagado && Math.random() < .55, tono = Math.random();
        const col = tono < .6 ? '#ffd890' : tono < .85 ? '#a8d8ff' : '#ff9ad0';
        x.fillStyle = on ? col : '#0c1018'; x.fillRect(i * cw + 3, j * fh + 3, cw - 6, fh - 5);
        if (on) { ex.globalAlpha = .55 + Math.random() * .45; ex.fillStyle = col; ex.fillRect(i * cw + 3, j * fh + 3, cw - 6, fh - 5); ex.globalAlpha = 1; }
      }
    }
    if (estilo) { ex.fillStyle = '#ff2a7a'; ex.fillRect(0, 0, W, 6); ex.fillStyle = '#2affd8'; ex.fillRect(0, H - 6, W, 6); }
    return { map: tex(c), emissiveMap: tex(e), ormMap: tex(r, { color: false }) };
  });
}
/* letrero de neón */
export function letrero(texto, color) {
  return una('neon' + texto + color, () => {
    const W = 128, H = 512, c = lienzo(W, H), x = c.getContext('2d');
    x.fillStyle = '#05060a'; x.fillRect(0, 0, W, H);
    x.strokeStyle = color; x.lineWidth = 6; x.shadowColor = color; x.shadowBlur = 18; x.strokeRect(8, 8, W - 16, H - 16);
    x.fillStyle = '#fff'; x.font = '900 64px Arial Black, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const letras = [...texto]; letras.forEach((l, i) => { x.shadowColor = color; x.shadowBlur = 24; x.fillStyle = color; x.fillText(l, W / 2, 50 + i * (H - 100) / Math.max(1, letras.length - 1)); x.shadowBlur = 0; x.fillStyle = '#fff'; x.fillText(l, W / 2, 50 + i * (H - 100) / Math.max(1, letras.length - 1)); });
    return tex(c, { rep: false });
  });
}
/* ======================= Ciudad futurista ======================= */
export function fachadaFutura() {
  return una('futura', () => {
    const W = 256, H = 512, c = lienzo(W, H), x = c.getContext('2d'), e = lienzo(W, H), ex = e.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#dfe8ee'); g.addColorStop(.5, '#ffffff'); g.addColorStop(1, '#cfd8e0'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    for (let j = 0; j < H; j += 64) {
      x.fillStyle = '#9fb0bc'; x.fillRect(0, j, W, 2);
      x.fillStyle = '#1a3a4a'; x.fillRect(0, j + 20, W, 12); ex.fillStyle = '#2affe0'; ex.fillRect(0, j + 24, W, 4);
      for (let i = 0; i < W; i += 32) { x.fillStyle = '#20323e'; x.fillRect(i + 4, j + 36, 24, 20); if (Math.random() < .3) { ex.fillStyle = '#9ff6ff'; ex.fillRect(i + 4, j + 36, 24, 20); } }
    }
    return { map: tex(c), emissiveMap: tex(e) };
  });
}
export function holograma(color) {
  return una('holo' + color, () => {
    const S = 256, c = lienzo(S, S), x = c.getContext('2d');
    for (let y = 0; y < S; y += 4) { x.fillStyle = color; x.globalAlpha = .12 + (y % 16 === 0 ? .3 : 0); x.fillRect(0, y, S, 2); }
    x.globalAlpha = .9; x.strokeStyle = color; x.lineWidth = 4; x.strokeRect(10, 10, S - 20, S - 20);
    x.beginPath(); x.arc(S / 2, S / 2, 70, 0, 7); x.stroke(); x.beginPath(); x.moveTo(S / 2 - 90, S / 2); x.lineTo(S / 2 + 90, S / 2); x.moveTo(S / 2, S / 2 - 90); x.lineTo(S / 2, S / 2 + 90); x.stroke();
    x.font = '900 34px Arial'; x.textAlign = 'center'; x.fillStyle = color; x.fillText('XP·2099', S / 2, S - 30);
    return tex(c, { rep: false });
  });
}
/* suelo de noche y futurista: calles y líneas que brillan */
export function sueloLuces(mundo) {
  return una('sueloL' + mundo, () => {
    const S = 512, c = lienzo(S, S), x = c.getContext('2d'), e = lienzo(S, S), ex = e.getContext('2d');
    ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
    if (mundo === 'noche') {
      x.fillStyle = '#16181e'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${40 + Math.random() * 30},${40 + Math.random() * 30},${50 + Math.random() * 30},.6)`; x.fillRect(Math.random() * S, Math.random() * S, 30 + Math.random() * 60, 30 + Math.random() * 60); }
      x.fillStyle = '#0a0b0e'; x.fillRect(0, 230, S, 52); x.fillRect(230, 0, 52, S);
      for (let i = 0; i < S; i += 32) { ex.fillStyle = '#ffcf7a'; ex.fillRect(i, 226, 8, 4); ex.fillRect(i, 282, 8, 4); ex.fillRect(226, i, 4, 8); ex.fillRect(282, i, 4, 8); }
      for (let i = 0; i < S; i += 24) { ex.fillStyle = 'rgba(255,60,60,.7)'; ex.fillRect(i + 6, 242, 6, 3); ex.fillStyle = 'rgba(255,250,230,.7)'; ex.fillRect(i, 266, 6, 3); }
    } else {
      x.fillStyle = '#e4ecf0'; x.fillRect(0, 0, S, S);
      x.strokeStyle = '#b8c6ce'; x.lineWidth = 2; for (let i = 0; i <= S; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
      ex.strokeStyle = '#2affe0'; ex.lineWidth = 3; ex.beginPath(); ex.moveTo(0, 256); ex.lineTo(S, 256); ex.moveTo(256, 0); ex.lineTo(256, S); ex.stroke();
      ex.beginPath(); ex.arc(256, 256, 120, 0, 7); ex.stroke();
    }
    return { map: tex(c), emissiveMap: tex(e) };
  });
}
/* ======================= Espacio ======================= */
export function planetaTex() {
  return una('planeta', () => {
    const W = 1024, H = 512, c = lienzo(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, n = fbm(4, 5, 77);
    const pal = [[214, 170, 120], [180, 120, 80], [240, 220, 190], [150, 90, 70], [200, 150, 110]];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const v = j / H, w = n(i / W, v) * .35, b = (Math.sin((v + w * .3) * 38) * .5 + .5), k = Math.floor((v * 9 + w * 4)) % pal.length, p = pal[k], q = pal[(k + 1) % pal.length];
      const o = (j * W + i) * 4; d[o] = p[0] + (q[0] - p[0]) * b; d[o + 1] = p[1] + (q[1] - p[1]) * b; d[o + 2] = p[2] + (q[2] - p[2]) * b; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    x.fillStyle = 'rgba(160,60,40,.75)'; x.beginPath(); x.ellipse(W * .62, H * .62, 50, 26, 0, 0, 7); x.fill();
    return tex(c);
  });
}
export function anillosTex() {
  return una('anillos', () => {
    const W = 512, H = 8, c = lienzo(W, H), x = c.getContext('2d');
    for (let i = 0; i < W; i++) { const a = (Math.sin(i * .21) * .5 + .5) * (Math.sin(i * .047) * .5 + .5) * (i < 30 || i > 490 ? 0 : 1); x.fillStyle = `rgba(${220 - i * .1},${200 - i * .15},${170 - i * .1},${a})`; x.fillRect(i, 0, 1, H); }
    return tex(c, { rep: false });
  });
}
export function roca() {
  return una('roca', () => {
    const S = 256, c = lienzo(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data, alt = new Float32Array(S * S), n = fbm(4, 6, 91);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = n(i / S, j / S), o = (j * S + i) * 4, v = 60 + k * 110; d[o] = v; d[o + 1] = v * .92; d[o + 2] = v * .85; d[o + 3] = 255; alt[j * S + i] = k; }
    x.putImageData(im, 0, 0); return { map: tex(c), normalMap: normalDe(alt, S, S, 8) };
  });
}

export const util = { fbm, ruido, lienzo, tex };

/* ======================= Tubo del remake (5 circuitos) =======================
   Vidrio arriba (transparente: se ve el escenario), barandales delgados, piso de rejilla
   metálica con tiras de neón en las orillas y una banda de chevrones iluminados abajo de cada
   pared. Los colores salen del estilo de cada circuito. Devuelve también el mapa de brillo
   (emissive) para que el neón y los chevrones se vean encendidos. */
export function tuboRemake(clave, E, S = 1024) {
  return una('tuboR-' + clave + S, () => {
    const W = S, H = S, k = S / 1024, y0 = H * PISO.y0, y1 = H * PISO.y1;
    const col = lienzo(W, H), cx = col.getContext('2d');
    const emi = lienzo(W, H), ex = emi.getContext('2d'); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    const alt = lienzo(W, H), ax = alt.getContext('2d'); ax.fillStyle = '#808080'; ax.fillRect(0, 0, W, H);
    const rug = lienzo(W, H), rx = rug.getContext('2d'); rx.fillStyle = 'rgb(255,140,170)'; rx.fillRect(0, 0, W, H);   // AO, rugosidad, metal
    const banda = (y, h, c, e, a, r) => { cx.fillStyle = c; cx.fillRect(0, y, W, h); if (e) { ex.fillStyle = e; ex.fillRect(0, y, W, h); } if (a) { ax.fillStyle = a; ax.fillRect(0, y, W, h); } if (r) { rx.fillStyle = r; rx.fillRect(0, y, W, h); } };
    // --- piso de rejilla
    banda(y0, y1 - y0, E.piso, null, '#707070', 'rgb(255,195,140)');   // rejilla mate: sin reflejos en placas grandes
    const paso = 30 * k, grueso = 6 * k;
    cx.fillStyle = '#07090c'; ax.fillStyle = '#383838';
    for (let x = 0; x < W; x += paso) for (let y = y0; y < y1 - paso * .5; y += paso) { cx.fillRect(x + grueso, y + grueso, paso - grueso, paso - grueso); ax.fillRect(x + grueso, y + grueso, paso - grueso, paso - grueso); }
    // brillo del metal en los travesaños y uniones de las placas
    cx.fillStyle = 'rgba(255,255,255,.07)'; for (let x = 0; x < W; x += paso) cx.fillRect(x, y0, 2 * k, y1 - y0);
    cx.fillStyle = '#2c3038'; for (let x = 0; x < W; x += W / 4) { cx.fillRect(x, y0, 5 * k, y1 - y0); ax.fillStyle = '#a0a0a0'; ax.fillRect(x, y0, 5 * k, y1 - y0); }
    // líneas de carril (discontinuas) y tiras de neón en las orillas del piso
    cx.fillStyle = '#d8dce2';
    for (const f of [1 / 3, 2 / 3]) for (let x = 0; x < W; x += W / 4) { cx.fillRect(x + 20 * k, y0 + (y1 - y0) * f - 3 * k, W / 8, 6 * k); }
    for (const y of [y0 + 4 * k, y1 - 12 * k]) { cx.fillStyle = E.neon; cx.fillRect(0, y, W, 8 * k); ex.fillStyle = E.neon; ex.fillRect(0, y, W, 8 * k); }
    // --- bordillos con tira de luz
    for (const y of [y0 - 30 * k, y1]) { banda(y, 30 * k, '#2a2e36', null, '#c0c0c0', 'rgb(255,90,240)'); cx.fillStyle = E.neon; cx.fillRect(0, y + 11 * k, W, 8 * k); ex.fillStyle = E.neon; ex.fillRect(0, y + 11 * k, W, 8 * k); }
    // --- banda de chevrones iluminados en la parte baja de cada pared
    const hb = 70 * k;
    for (const [y, sg] of [[y0 - 30 * k - hb, 1], [y1 + 30 * k, -1]]) {
      banda(y, hb, '#101216', null, '#909090', 'rgb(255,110,180)');
      cx.fillStyle = '#3a3e46'; cx.fillRect(0, y, W, 3 * k); cx.fillRect(0, y + hb - 3 * k, W, 3 * k);
      // grupos de tres chevrones con un espacio entre grupos (como las señales de la pista)
      const n = 16, w = W / n;
      for (let i = 0; i < n; i++) {
        if (i % 4 === 3) continue;
        const c = Math.floor(i / 4) % 2 ? E.chev2 : E.chev, x = i * w + w * .2, m = y + hb / 2, a = hb * .26;
        for (const ctx of [cx, ex]) {
          ctx.fillStyle = c; ctx.beginPath();
          ctx.moveTo(x, m - a); ctx.lineTo(x + w * .3, m - a); ctx.lineTo(x + w * .62, m); ctx.lineTo(x + w * .3, m + a); ctx.lineTo(x, m + a); ctx.lineTo(x + w * .32, m); ctx.closePath(); ctx.fill();
        }
      }
    }
    // --- arriba: vidrio (transparente) con barandales delgados y una línea de luz en el techo
    const riel = (y, h) => { cx.fillStyle = '#8a929e'; cx.fillRect(0, y, W, h); cx.fillStyle = '#c8d0da'; cx.fillRect(0, y, W, h * .35); ax.fillStyle = '#d0d0d0'; ax.fillRect(0, y, W, h); rx.fillStyle = 'rgb(255,70,255)'; rx.fillRect(0, y, W, h); };
    for (const y of [y0 - 30 * k - hb - 8 * k, y1 + 30 * k + hb]) riel(y, 8 * k);
    ex.globalAlpha = 1;
    for (const f of [.1, .22, .78, .9]) riel(H * f, 5 * k);
    for (const y of [0, H - 7 * k]) { cx.fillStyle = E.neon; cx.fillRect(0, y, W, 7 * k); ex.fillStyle = E.neon; ex.fillRect(0, y, W, 7 * k); }
    // marcas de llantas sobre la rejilla
    for (let i = 0; i < 10; i++) { const yy = y0 + (y1 - y0) * (.2 + Math.random() * .6), xx = Math.random() * W, l = 160 + Math.random() * 380; const g = cx.createLinearGradient(xx, 0, xx + l, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(xx, yy, l, 5 * k); }
    return { map: tex(col), emissiveMap: tex(emi), normalMap: normalDe(alturas(alt), W, H, 3.5 * k), ormMap: tex(rug, { color: false }) };
  });
}

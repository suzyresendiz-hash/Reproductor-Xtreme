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
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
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
  const placasX = 4, placasY = 4;
  for (let i = 0; i < placasX; i++) for (let j = 0; j < placasY; j++) {
    const px = i * W / placasX, py = y0 + j * (y1 - y0) / placasY, pw = W / placasX, ph = (y1 - y0) / placasY;
    const tono = 84 + ((i * 7 + j * 13) % 5) * 5;
    x.fillStyle = C(`rgb(${tono},${tono + 4},${tono + 10})`, '#8a8a8a', `rgb(0,${140 + (i + j) % 3 * 20},90)`); x.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    x.fillStyle = C('#22252b', '#404040', 'rgb(0,200,150)'); x.fillRect(px, py, pw, 2); x.fillRect(px, py, 2, ph);
    for (const [rx, ry] of [[8, 8], [pw - 8, 8], [8, ph - 8], [pw - 8, ph - 8], [pw / 2, 8], [pw / 2, ph - 8]]) {
      x.fillStyle = C('#9aa0a8', '#d0d0d0', 'rgb(0,60,240)'); x.beginPath(); x.arc(px + rx, py + ry, 3, 0, 7); x.fill();
    }
    // dibujo antiderrapante
    if (!rug) { x.fillStyle = C('rgba(255,255,255,.06)', 'rgba(255,255,255,.12)', ''); for (let a = 0; a < pw - 20; a += 14) for (let b = 0; b < ph - 20; b += 14) x.fillRect(px + 12 + a + ((b / 14) % 2) * 7, py + 12 + b, 6, 2); }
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
  // franjas de peligro con bordillo
  for (const [ya, s] of [[y0 - 30, 1], [y1, -1]]) {
    x.fillStyle = C('#2a2d33', '#c0c0c0', 'rgb(0,80,240)'); x.fillRect(0, ya, W, 30);
    for (let i = -40; i < W + 40; i += 40) {
      x.fillStyle = C('#f2c018', '#b0b0b0', 'rgb(0,140,0)');
      x.beginPath(); x.moveTo(i, ya + 4); x.lineTo(i + 20, ya + 4); x.lineTo(i + 20 + 22 * s, ya + 26); x.lineTo(i + 22 * s, ya + 26); x.fill();
    }
    x.fillStyle = C('#d0d4da', '#fff', 'rgb(0,40,250)'); x.fillRect(0, s > 0 ? ya : ya + 26, W, 4);
  }
}
/* mundos: el alambre cambia de color */
export function tuboTex(mundo, alambre) {
  return una('tubo-' + mundo, () => {
    const W = 1024, H = 1024;
    const col = lienzo(W, H); dibujarTubo(col.getContext('2d'), W, H, 'col', alambre);
    ensuciar(col, fbm(8, 5, 3), 1.1, [40, 30, 25]);
    const comp = una('tubo-comp', () => {
      const a = lienzo(W, H), ax = a.getContext('2d'); ax.fillStyle = '#000'; ax.fillRect(0, 0, W, H); dibujarTubo(ax, W, H, 'alt', '#bbb');
      const r = lienzo(W, H), rx = r.getContext('2d'); rx.fillStyle = 'rgb(0,0,0)'; rx.fillRect(0, 0, W, H); dibujarTubo(rx, W, H, 'rug', '');
      return { normal: normalDe(alturas(a), W, H, 3.2), orm: tex(r, { color: false }) };
    });
    return { map: tex(col), normalMap: comp.normal, ormMap: comp.orm };
  });
}

/* ======================= Suelo de cada mundo ======================= */
export function sueloTex(mundo) {
  return una('suelo-' + mundo, () => {
    const S = 512, cv = lienzo(S, S), x = cv.getContext('2d'), im = x.createImageData(S, S), d = im.data;
    const n = fbm(4, 6, mundo.length * 5), m = fbm(16, 3, 9);
    const pal = { fabrica: [[120, 84, 60], [70, 52, 44], [150, 110, 78]], ciudad: [[140, 146, 156], [124, 130, 140], [158, 164, 174]], bosque: [[58, 82, 40], [40, 54, 28], [92, 110, 52]] }[mundo];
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

export const util = { fbm, ruido, lienzo, tex };

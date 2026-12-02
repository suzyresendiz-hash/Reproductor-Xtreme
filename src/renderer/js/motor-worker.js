'use strict';
/* =============================================================================
   Turbina de la pantalla de espera de Tubo GP.
   Corre en su propio hilo (Web Worker con OffscreenCanvas): no comparte tiempo con
   la interfaz, el visualizador ni el motor 3D, así la selección nunca se satura.
============================================================================= */
let cv = null, x = null, W = 0, H = 0, dpr = 1, ang = 0, ult = 0, vivo = false;
const FPS = 30;
const chispas = Array.from({ length: 60 }, () => ({ a: Math.random() * 6.28, r: Math.random(), v: .2 + Math.random() * .6, z: Math.random() }));

function tamano(w, h, d) {
  W = w; H = h; dpr = Math.min(2, d || 1);
  if (cv) { cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr)); }
}
function dibujar(ahora) {
  const dt = Math.min(.1, (ahora - ult) / 1000); ult = ahora;
  if (!W || !H) return;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = ahora / 1000, giro = 5.5 + Math.sin(t * .35) * 2.5;          // acelera y desacelera, como al calentar motores
  ang += giro * dt;
  const cx = W * .75, cy = H * .5, R = Math.min(W * .27, H * .44);
  const f = x.createRadialGradient(cx, cy, R * .2, cx, cy, Math.max(W, H)); f.addColorStop(0, '#0b3a40'); f.addColorStop(.45, '#05191c'); f.addColorStop(1, '#010506');
  x.fillStyle = f; x.fillRect(0, 0, W, H);
  // resplandor de la cámara de combustión
  const pul = .75 + Math.sin(t * 3.1) * .08 + Math.sin(t * 7.3) * .04;
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * .95); g.addColorStop(0, `rgba(255,200,120,${.85 * pul})`); g.addColorStop(.35, `rgba(255,110,40,${.55 * pul})`); g.addColorStop(.7, 'rgba(90,30,140,.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * .95, 0, 6.29); x.fill();
  // aspas con estela de movimiento
  const NB = 22, r0 = R * .2, r1 = R * .86, tw = .5;
  for (let e = 3; e >= 0; e--) {
    x.globalAlpha = e ? .12 : 1;
    for (let i = 0; i < NB; i++) {
      const a = ang - e * .045 + i / NB * Math.PI * 2;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      x.quadraticCurveTo(cx + Math.cos(a + tw * .35) * (r0 + r1) * .5, cy + Math.sin(a + tw * .35) * (r0 + r1) * .5, cx + Math.cos(a + tw) * r1, cy + Math.sin(a + tw) * r1);
      x.lineTo(cx + Math.cos(a + tw + .16) * r1, cy + Math.sin(a + tw + .16) * r1);
      x.quadraticCurveTo(cx + Math.cos(a + tw * .35 + .2) * (r0 + r1) * .5, cy + Math.sin(a + tw * .35 + .2) * (r0 + r1) * .5, cx + Math.cos(a + .2) * r0, cy + Math.sin(a + .2) * r0);
      x.closePath();
      const lg = x.createLinearGradient(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a + tw) * r1, cy + Math.sin(a + tw) * r1);
      lg.addColorStop(0, '#2a3038'); lg.addColorStop(.55, i % 2 ? '#9aa6b4' : '#c8d2dc'); lg.addColorStop(1, '#5a6470');
      x.fillStyle = lg; x.fill();
      if (!e) { x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1; x.stroke(); }
    }
  }
  x.globalAlpha = 1;
  // carcasa metálica con remaches y neón
  x.lineWidth = R * .13; const ac = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R); ac.addColorStop(0, '#d8dee6'); ac.addColorStop(.5, '#4a525c'); ac.addColorStop(1, '#9aa2ac');
  x.strokeStyle = ac; x.beginPath(); x.arc(cx, cy, R * .93, 0, 6.29); x.stroke();
  x.lineWidth = 3; x.strokeStyle = `rgba(95,212,232,${.55 + Math.sin(t * 2) * .25})`; x.shadowColor = '#5fd4e8'; x.shadowBlur = 14;
  x.beginPath(); x.arc(cx, cy, R * .865, 0, 6.29); x.stroke(); x.beginPath(); x.arc(cx, cy, R, 0, 6.29); x.stroke(); x.shadowBlur = 0;
  for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; x.fillStyle = '#20262e'; x.beginPath(); x.arc(cx + Math.cos(a) * R * .93, cy + Math.sin(a) * R * .93, R * .012 + 1, 0, 6.29); x.fill(); }
  // cono central con la espiral
  const cono = x.createRadialGradient(cx - R * .05, cy - R * .06, R * .02, cx, cy, R * .21); cono.addColorStop(0, '#f4f7fa'); cono.addColorStop(.6, '#7a8490'); cono.addColorStop(1, '#262c34');
  x.fillStyle = cono; x.beginPath(); x.arc(cx, cy, R * .2, 0, 6.29); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = R * .022; x.beginPath();
  for (let k = 0; k <= 40; k++) { const q = k / 40, a = ang + q * 5.2, rr = q * R * .19, px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; k ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.stroke();
  // chispas de calor
  x.globalCompositeOperation = 'lighter';
  for (const c of chispas) {
    c.r += c.v * dt * .35; if (c.r > 1) { c.r = 0; c.a = Math.random() * 6.28; }
    const rr = R * (.25 + c.r * 1.1), px = cx + Math.cos(c.a + ang * .05) * rr, py = cy + Math.sin(c.a + ang * .05) * rr;
    x.fillStyle = `rgba(255,${150 + Math.round(c.z * 90)},80,${(1 - c.r) * .8})`; x.beginPath(); x.arc(px, py, 1 + c.z * 2, 0, 6.29); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
  x.fillStyle = v; x.fillRect(0, 0, W, H);
}
function bucle() {
  if (!vivo) return;
  const t0 = performance.now(); dibujar(t0);
  setTimeout(bucle, Math.max(4, 1000 / FPS - (performance.now() - t0)));   // 30 cuadros por segundo, en su propio hilo
}
onmessage = e => {
  const m = e.data || {};
  if (m.canvas) { cv = m.canvas; x = cv.getContext('2d'); tamano(m.w, m.h, m.dpr); ult = performance.now(); vivo = true; bucle(); }
  else if (m.tam) tamano(m.w, m.h, m.dpr);
  else if (m.parar) { vivo = false; close(); }
};

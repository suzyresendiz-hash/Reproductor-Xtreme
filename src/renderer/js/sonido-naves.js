/* =============================================================================
   Sonido de los motores de las naves (Tubo GP)
   Cada nave tiene su propio zumbido (grabaciones de DRPIELZ) en loop continuo.
   El tono sube con la velocidad: al arrancar se oye grave y va subiendo mientras
   acelera; el turbo lo empuja un poco más. Tu nave suena al centro; las 3 rivales
   más cercanas suenan a su lado (izquierda/derecha), más fuerte cuanto más cerca,
   y con efecto Doppler al rebasar (más agudo al acercarse, más grave al alejarse).
   Efectos: tu turbo (Boost), el turbo de los rivales (sfx_001) y el impulso de un rival
   que agarra mucha velocidad (Impuldr), los dos últimos sonando desde donde está la nave.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';

const ARCHIVO = { delta: 'delta07', turbogx: 'turbogx', xeno: 'xenovortex', bastion: 'bastion', aracnia: 'aracnia', zumbon: 'zumbon', cobalto: 'cobalto' };
const TONO = {};
const buffers = {}, cargando = {};
const ajuste = () => { try { const s = window.setting; return { on: s('sfxNaves') !== false, vol: (s('sfxVol') ?? .8) * 1.8 }; } catch (e) { return { on: true, vol: 1.4 }; } };

function buffer(ctx, d, archivo) {
  const f = archivo || ARCHIVO[d] || 'delta07';
  if (buffers[f]) return buffers[f];
  if (!cargando[f]) cargando[f] = fetch('sonidos/naves/' + f + '.ogg').then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(b => { buffers[f] = b; }).catch(() => { cargando[f] = null; });
  return null;
}

export function crearSonidoNaves() {
  const E = typeof Engine !== 'undefined' ? Engine : null; if (!E) return { actualizar() {}, detener() {} };
  let ctx = null, bus = null, voces = new Map(), ultimo = 0, vivo = true;
  const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion();

  function voz(clave, diseno) {
    let v = voces.get(clave);
    if (v && v.diseno !== diseno) { soltar(clave); v = null; }
    if (v) return v;
    const b = buffer(ctx, diseno); if (!b) return null;
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
    src.playbackRate.value = .7 * (TONO[diseno] || 1);
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner();
    src.connect(g); g.connect(pan); pan.connect(bus);
    src.start(0, Math.random() * b.duration);       // cada nave empieza en otro punto del loop (no suenan "en fase")
    v = { src, g, pan, diseno, dist0: null };
    voces.set(clave, v); return v;
  }
  function soltar(clave) {
    const v = voces.get(clave); if (!v) return;
    const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, .05);
    setTimeout(() => { try { v.src.stop(); v.src.disconnect(); v.g.disconnect(); v.pan.disconnect(); } catch (e) {} }, 300);
    voces.delete(clave);
  }
  // un efecto suelto: en el centro (pan 0) o del lado de la nave; dur: lo corta con desvanecido
  function disparo(archivo, vol, pan = 0, dur = 0, tono = 1) {
    (window.__sfxCuenta || (window.__sfxCuenta = {}))[archivo] = (window.__sfxCuenta[archivo] || 0) + 1;
    const b = buffer(ctx, null, archivo); if (!b) return;
    const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = tono;
    const g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime; g.gain.value = vol; p.pan.value = pan;
    src.connect(g); g.connect(p); p.connect(bus); src.start();
    if (dur) { g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur); src.stop(t + dur + .05); }
    src.onended = () => { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) {} };
  }
  let impulsoGlobal = 0;
  const previo = new Map();   // id → { vel, turbo, impulsoT }
  // tono según la velocidad (m/s): 0 → grave, ~230 (830 km/h) → agudo
  const tono = (vel, turbo, d) => (.7 + Math.min(1, Math.max(0, vel) / 230) * .78 + (turbo || 0) * .12) * (TONO[d] || 1);

  /* naves: [{ diseno, vel, turbo, pos (Vector3), yo }]; cam: la cámara de la escena */
  function actualizar(naves, cam, dt, activo) {
    if (!vivo) return;
    const A = ajuste();
    if (!ctx) { try { E.init(); } catch (e) {} ctx = E.ctx; if (!ctx) return; bus = E.sfx(); ['turbo-yo', 'turbo-rival', 'impulso'].forEach(f => buffer(ctx, null, f)); }
    const t = ctx.currentTime; ultimo = performance.now();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    bus.gain.setTargetAtTime(A.on && activo ? A.vol : 0, t, .12);
    if (!A.on) return;
    cam.getWorldPosition(_p); cam.getWorldQuaternion(_q);
    _r.set(1, 0, 0).applyQuaternion(_q);           // derecha de la cámara
    const quiero = new Set();
    const yo = naves.find(n => n.yo);
    if (yo) {
      const v = voz('yo', yo.diseno);
      if (v) {
        quiero.add('yo');
        v.src.playbackRate.setTargetAtTime(tono(yo.vel, yo.turbo, yo.diseno), t, .08);
        v.g.gain.setTargetAtTime(.32 + Math.min(1, yo.vel / 200) * .38 + (yo.turbo || 0) * .15, t, .08);
        v.pan.pan.setTargetAtTime(0, t, .1);
      }
    }
    // las 3 rivales más cercanas a la cámara
    const cerca = naves.filter(n => !n.yo).map(n => ({ n, d: n.pos.distanceTo(_p) })).filter(x => x.d < 90).sort((a, b) => a.d - b.d).slice(0, 3);
    for (const { n, d } of cerca) {
      const clave = 'r' + n.id, v = voz(clave, n.diseno); if (!v) continue;
      quiero.add(clave);
      const acerca = v.dist0 === null ? 0 : (v.dist0 - d) / Math.max(dt, 1 / 120);   // m/s hacia la cámara
      v.dist0 = d;
      const doppler = Math.min(1.25, Math.max(.8, 340 / (340 - Math.max(-150, Math.min(150, acerca)))));
      v.src.playbackRate.setTargetAtTime(tono(n.vel, n.turbo, n.diseno) * doppler, t, .1);
      v.g.gain.setTargetAtTime(Math.min(.42, 6 / (d + 6)), t, .1);
      _d.copy(n.pos).sub(_p).normalize();
      v.pan.pan.setTargetAtTime(Math.max(-.9, Math.min(.9, _d.dot(_r) * 1.2)), t, .1);
    }
    for (const k of [...voces.keys()]) if (!quiero.has(k)) soltar(k);
    // turbos e impulsos: se detectan por el cambio de un cuadro a otro
    impulsoGlobal -= dt;
    for (const n of naves) {
      const pv = previo.get(n.id) || { vel: n.vel, turbo: 0, impulsoT: 0 };
      const enciende = n.turbo > .9 && pv.turbo < .5, acel = (n.vel - pv.vel) / Math.max(dt, 1 / 120);
      pv.impulsoT -= dt;
      const d = n.yo ? 0 : n.pos.distanceTo(_p);
      const pan = n.yo ? 0 : Math.max(-.9, Math.min(.9, _d.copy(n.pos).sub(_p).normalize().dot(_r) * 1.2));
      if (enciende) {
        if (n.yo) disparo('turbo-yo', .9);
        else if (d < 80) disparo('turbo-rival', Math.min(.7, 9 / (d + 8)), pan, 1.6);
      } else if (!n.yo && !n.turbo && acel > 60 && n.vel > 120 && pv.impulsoT <= 0 && impulsoGlobal <= 0 && d < 60) {
        impulsoGlobal = .9;
        disparo('impulso', Math.min(.6, 8 / (d + 8)), pan); pv.impulsoT = 2.5;   // rival que agarra mucha velocidad
      }
      pv.vel = n.vel; pv.turbo = n.turbo; previo.set(n.id, pv);
    }
  }
  // si la escena deja de actualizarse (otra escena, ventana oculta), se apaga solo
  const vigila = setInterval(() => { if (bus && performance.now() - ultimo > 400) bus.gain.setTargetAtTime(0, ctx.currentTime, .1); }, 300);
  function detener() { vivo = false; clearInterval(vigila); if (ctx) for (const k of [...voces.keys()]) soltar(k); }
  return { actualizar, detener, get _voces() { return [...voces].map(([k, v]) => [k, v.diseno, +v.src.playbackRate.value.toFixed(2), +v.g.gain.value.toFixed(2), +v.pan.pan.value.toFixed(2)]); } };
}

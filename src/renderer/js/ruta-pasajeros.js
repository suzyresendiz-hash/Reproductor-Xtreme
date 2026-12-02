/* =============================================================================
   Ruta Xtreme · Yayo (maneja) y Basas (copiloto) dentro del Mazda 2 (modelos de DRPIELZ)
   Los dos van sentados; Yayo lleva las manos en el volante y Basas va tranquilo con el brazo
   en la puerta. Se pasan el porro: el que lo tiene le da una fumada (la mano a la boca), suelta
   el humo, y luego estira la mano hacia el centro para pasárselo al otro. De vez en cuando sale
   humo por las ventanas y se queda atrás con el viento.
   Esqueleto: el mismo armado automático de Claudengine (esqueleto.js), exportado con el modelo;
   aquí se posan los huesos (sentado + brazos por cinemática inversa de dos huesos).
   Espacio del personaje (como en el modelo): mira a +z, su izquierda es +x, pies en y=0, 1.78 m.
============================================================================= */
const JUNTAS = {
  yayo: { cad: .92, col: 1.08, pec: 1.25, cue: 1.47, cab: 1.55, top: 1.78, hx: .2, hy: 1.4, cx: .5, cy: 1.39, mx: .71, my: 1.39, mus: .9, rod: .47, tob: .09, boca: 1.575 },
  basas: { cad: .92, col: 1.08, pec: 1.25, cue: 1.47, cab: 1.55, top: 1.78, hx: .2, hy: 1.38, cx: .48, cy: 1.38, mx: .7, my: 1.38, mus: .9, rod: .5, tob: .08, boca: 1.572, palmaAbajo: true }
};
const ESC = .8;   // caben sentados bajo el techo del Mazda (estilo anime: un poco más chicos)

export function crearPasajeros({ B, scene, auto, cargar, toon, proyectaSombra, volante, giroVol = null, fisica = null, maneja = 'yayo', ancho = () => 1, cab = () => ({ z: 0, y: 0, sz: 1 }) }) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, suave = k => k * k * (3 - 2 * k);
  const COPI = maneja === 'yayo' ? 'basas' : 'yayo', esC = n => n === maneja;   // conductor (a la derecha, volante) y copiloto
  const V = (x = 0, y = 0, z = 0) => new B.Vector3(x, y, z);
  const Q = () => B.Quaternion.Identity();
  const desde = (a, b) => { const q = new B.Quaternion(); B.Quaternion.FromUnitVectorsToRef(a.normalizeToNew(), b.normalizeToNew(), q); return q; };
  const rot = (q, v) => { const m = new B.Matrix(); q.toRotationMatrix(m); return B.Vector3.TransformNormal(v, m); };
  const pj = {};   // yayo, basas
  let listo = false, vivo = true;

  /* ---------- un personaje: carga, sienta y deja listo para posar ---------- */
  async function armar(n, asiento, giro) {
    const r = await cargar(n);
    const piel = r.meshes.find(m => m.skeleton) || r.meshes.find(m => m.getTotalVertices() > 0);
    const raiz = new B.TransformNode(n, scene); r.meshes[0].parent = raiz;
    raiz.parent = auto; raiz.scaling.setAll(ESC); raiz.position.copyFrom(asiento); raiz.rotation.y = giro || 0;
    const J = JUNTAS[n], nodos = {};
    for (const t of r.transformNodes) nodos[t.name] = t;
    for (const m of r.meshes.filter(m => m.getTotalVertices() > 0)) {
      const mt = m.material; if (mt) { toon(mt); if (mt.albedoTexture) { mt.emissiveTexture = mt.albedoTexture; mt.emissiveColor = new B.Color3(.22, .22, .25); } mt.environmentIntensity = 0; mt.backFaceCulling = false; }
      m.renderOutline = true; m.outlineWidth = .012; m.outlineColor = new B.Color3(.02, .02, .05);
      m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false;
    }
    // juntas en reposo (espacio del personaje)
    const R = {};
    const pon = (k, x, y, z = 0) => R[k] = V(x, y, z);
    pon('quijada', 0, J.boca + .025, -.02);
    pon('cadera', 0, J.cad); pon('columna', 0, J.col); pon('pecho', 0, J.pec); pon('cuello', 0, J.cue); pon('cabeza', 0, J.cab);
    for (const [s, L] of [[1, 'I'], [-1, 'D']]) {
      pon('hombro' + L, s * J.hx * .45, J.hy); pon('brazo' + L, s * J.hx, J.hy); pon('ante' + L, s * J.cx, J.cy); pon('mano' + L, s * J.mx, J.my);
      pon('dedos' + L, s * (J.mx + .09), J.my - .005); pon('puntas' + L, s * (J.mx + .135), J.my - .01); pon('pulgar' + L, s * (J.mx + .015), J.my + .015, .01);
      pon('muslo' + L, s * .12, J.mus); pon('pierna' + L, s * .13, J.rod); pon('pie' + L, s * .14, J.tob);
    }
    const PADRE = { cadera: null, columna: 'cadera', pecho: 'columna', cuello: 'pecho', cabeza: 'cuello', quijada: 'cabeza' };
    for (const L of ['I', 'D']) Object.assign(PADRE, { ['hombro' + L]: 'pecho', ['brazo' + L]: 'hombro' + L, ['ante' + L]: 'brazo' + L, ['mano' + L]: 'ante' + L, ['dedos' + L]: 'mano' + L, ['puntas' + L]: 'dedos' + L, ['pulgar' + L]: 'mano' + L, ['muslo' + L]: 'cadera', ['pierna' + L]: 'muslo' + L, ['pie' + L]: 'pierna' + L });
    for (const k of Object.keys(PADRE)) { const t = nodos[k]; if (t && !t.rotationQuaternion) t.rotationQuaternion = Q(); }
    pj[n] = { raiz, nodos, R, PADRE, J, W: {}, P: {}, piel, cab: V(), boca: V(), manoW: { I: V(), D: V() }, dirMano: { I: V(), D: V() } };
  }

  /* ---------- poses: rotaciones de mundo del personaje → locales ---------- */
  // W[k]: rotación acumulada (espacio del personaje). Se ponen en orden de padres a hijos.
  function fijar(p, k, Wk) {
    const pa = p.PADRE[k], Wp = pa ? p.W[pa] : Q();
    p.W[k] = Wk;
    const L = B.Quaternion.Inverse(Wp).multiply(Wk);
    const t = p.nodos[k]; if (t) t.rotationQuaternion.copyFrom(L);
    // posición de la junta: la del padre + el hueso del padre girado
    p.P[k] = pa ? p.P[pa].add(rot(Wp, p.R[k].subtract(p.R[pa]))) : p.R[k].clone();
  }
  const local = (p, k, q) => fijar(p, k, p.W[p.PADRE[k]].multiply(q));
  // dedos: cuánto se cierran (palma hacia +z en el modelo); pulgar hacia la palma
  function agarre(p, L, a1, a2, a3) {
    if (window.__curl !== undefined) { a1 = a2 = window.__curl; }
    const s = L === 'I' ? 1 : -1;
    const eje = p.J.palmaAbajo ? B.Axis.Z : B.Axis.Y;   // Basas tiene la palma hacia abajo; Yayo hacia el frente
    local(p, 'dedos' + L, B.Quaternion.RotationAxis(eje, -s * a1));
    local(p, 'puntas' + L, B.Quaternion.RotationAxis(eje, -s * a2));
    local(p, 'pulgar' + L, B.Quaternion.RotationAxis(B.Axis.X, a3).multiply(B.Quaternion.RotationAxis(B.Axis.Y, -s * a3 * .4)));
  }
  const heredar = (p, k) => fijar(p, k, p.W[p.PADRE[k]] ? p.W[p.PADRE[k]].clone() : Q());
  const apuntar = (p, k, hijo, dir) => fijar(p, k, desde(p.R[hijo].subtract(p.R[k]), dir).multiply(Q()));
  // brazo de dos huesos hacia un objetivo (codo hacia el polo)
  function ik(p, L, objetivo, polo) {
    const s = L === 'I' ? 1 : -1;
    heredar(p, 'hombro' + L);
    const H = p.P['brazo' + L] = p.P['hombro' + L].add(rot(p.W['hombro' + L], p.R['brazo' + L].subtract(p.R['hombro' + L])));
    const a = p.R['ante' + L].subtract(p.R['brazo' + L]).length(), b = p.R['mano' + L].subtract(p.R['ante' + L]).length();
    let d = objetivo.subtract(H); const dl = Math.min(a + b - .002, Math.max(.05, d.length())); d = d.normalize();
    const cosA = (a * a + dl * dl - b * b) / (2 * a * dl), ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const n = B.Vector3.Cross(d, polo).normalize(), perp = B.Vector3.Cross(n, d).normalize();
    const codo = H.add(d.scale(Math.cos(ang) * a)).add(perp.scale(Math.sin(ang) * a));
    fijar(p, 'brazo' + L, desde(V(s, 0, 0), codo.subtract(H)));
    const fin = H.add(d.scale(dl));
    fijar(p, 'ante' + L, desde(V(s, 0, 0), fin.subtract(codo)));
    const dm = fin.subtract(codo).normalize();
    fijar(p, 'mano' + L, desde(V(s, 0, 0), dm.add(V(0, -.25, .1)).normalize()));
    p.manoW[L] = fin; p.dirMano[L] = dm;
  }
  function sentar(p, t, ritmo, recl, lado = 0, frente = 0) {
    // tronco un poco reclinado, cabeza con el ritmo; en Fuji Drift el cuerpo se va con las fuerzas (lado/frente)
    fijar(p, 'cadera', B.Quaternion.RotationAxis(B.Axis.X, .05 + recl + frente).multiply(B.Quaternion.RotationAxis(B.Axis.Z, lado)));
    heredar(p, 'columna'); heredar(p, 'pecho');
    fijar(p, 'columna', p.W.cadera.multiply(B.Quaternion.RotationAxis(B.Axis.X, -.06)));
    fijar(p, 'pecho', p.W.columna.multiply(B.Quaternion.RotationAxis(B.Axis.Z, Math.sin(t * 1.1) * .02)));
    heredar(p, 'cuello');
    // piernas: muslos al frente, rodillas dobladas, pies en el piso
    for (const L of ['I', 'D']) {
      const s = L === 'I' ? 1 : -1;
      fijar(p, 'muslo' + L, B.Quaternion.RotationAxis(B.Axis.X, -1.8).multiply(B.Quaternion.RotationAxis(B.Axis.Z, s * .1)));   // muslos un poco hacia arriba
      fijar(p, 'pierna' + L, B.Quaternion.RotationAxis(B.Axis.X, -.55));   // espinillas inclinadas: los pies van adelante, sobre el piso
      fijar(p, 'pie' + L, B.Quaternion.RotationAxis(B.Axis.X, -.25));
    }
  }
  function cabeza(p, mirarDir, cab) {
    const W = desde(V(0, 0, 1), mirarDir).multiply(B.Quaternion.RotationAxis(B.Axis.X, cab));
    fijar(p, 'cabeza', W);
    // boca y punto de la cara en el mundo (para el humo y las cámaras)
    p.cabLocal = p.P.cabeza.add(rot(W, V(0, .1, 0)));
    p.bocaLocal = p.P.cabeza.add(rot(W, V(0, .02, .1)));
  }
  // de espacio del personaje a mundo (el glTF de Babylon voltea x: la izquierda del personaje queda en -x)
  const aMundo = (p, v) => { const raizRaiz = p.raiz.getChildren()[0]; return B.Vector3.TransformCoordinates(v, raizRaiz.getWorldMatrix()); };
  const aPersonaje = (p, w) => B.Vector3.TransformCoordinates(w, B.Matrix.Invert(p.raiz.getChildren()[0].getWorldMatrix()));

  /* ---------- el porro y el humo ---------- */
  let porro = null;
  const puff = new B.Texture('texturas/carretera/humo.webp', scene, false, true); puff.hasAlpha = true;   // nube suave (archivo: siempre con su transparencia)
  const humo = (n, cap) => {
    const s = new B.ParticleSystem(n, cap, scene); s.particleTexture = puff; s.emitter = V(); s.emitRate = 0;
    s.color1 = new B.Color4(.92, .92, .96, .55); s.color2 = new B.Color4(.8, .82, .9, .4); s.colorDead = new B.Color4(.85, .85, .9, 0);
    s.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; s.minAngularSpeed = -1; s.maxAngularSpeed = 1; s.isLocal = false; s.start(); return s;
  };
  const hilo = humo('hilo', 300);   // el hilito que sube de la punta
  hilo.minSize = .015; hilo.maxSize = .04; hilo.minLifeTime = 1; hilo.maxLifeTime = 1.6; hilo.direction1 = V(-.02, .12, -.05); hilo.direction2 = V(.02, .2, -.1); hilo.minEmitPower = .3; hilo.maxEmitPower = .5;
  hilo.addSizeGradient(0, .015); hilo.addSizeGradient(1, .09);
  const bocanada = humo('bocanada', 400);
  bocanada.minSize = .04; bocanada.maxSize = .09; bocanada.minLifeTime = 1.2; bocanada.maxLifeTime = 2; bocanada.minEmitPower = .25; bocanada.maxEmitPower = .6;
  bocanada.color1 = new B.Color4(.92, .92, .96, .35); bocanada.color2 = new B.Color4(.85, .85, .9, .25);
  bocanada.addSizeGradient(0, .05); bocanada.addSizeGradient(1, .35); bocanada.addVelocityGradient(0, 1); bocanada.addVelocityGradient(1, .2);
  const ventana = humo('ventana', 220);   // humo que sale por las ventanas y se queda atrás
  ventana.minSize = .15; ventana.maxSize = .3; ventana.minLifeTime = .8; ventana.maxLifeTime = 1.3; ventana.minEmitPower = 1; ventana.maxEmitPower = 2;
  ventana.addSizeGradient(0, .15); ventana.addSizeGradient(1, 1.7);   // velo que se abre y se desvanece (no bolitas)
  ventana.color1 = new B.Color4(.95, .95, .98, .22); ventana.color2 = new B.Color4(.85, .87, .92, .14); ventana.colorDead = new B.Color4(.9, .9, .95, 0);

  // quién lo tiene y qué está haciendo
  const E = { quien: 'basas', fase: 'tiene', t: 0, dur: 2, fumadas: 0, exhala: 0, ventanaT: 6 };
  const otro = q => q === 'yayo' ? 'basas' : 'yayo';
  const manoPorro = q => esC(q) ? 'I' : 'D';   // la mano del lado del otro

  /* ---------- cuadro a cuadro ---------- */
  const tmp = V();
  function actualizar(dt, t, au, vel) {
    if (!listo) return;
    const F = fisica ? fisica() : null;   // Fuji Drift: manejo de verdad, nada de porro
    if (F) { E.fase = 'nada'; E.quien = '-'; E.t = 0; E.dur = 1e9; E.exhala = 0; E.ventanaT = 1e9; E.ventanaV = 0; if (porro) porro.setEnabled(false); hilo.emitRate = 0; }
    // inercia: los cuerpos se van hacia afuera en las curvas y adelante al frenar (resorte con su retraso)
    if (F) for (const n of ['yayo', 'basas']) {
      const p = pj[n]; if (!p) continue;
      const k = esC(n) ? .55 : 1;   // el que maneja se sostiene del volante
      const objL = clamp(F.ayF * .028 * k, -.32, .32), objF = clamp(-F.axF * .022 * k, -.18, .2);
      p.swL = p.swL || 0; p.swLv = p.swLv || 0; p.swF = p.swF || 0; p.swFv = p.swFv || 0;
      const w = 9, z = .45;
      p.swLv += (w * w * (objL - p.swL) - 2 * z * w * p.swLv) * dt; p.swL += p.swLv * dt;
      p.swFv += (w * w * (objF - p.swF) - 2 * z * w * p.swFv) * dt; p.swF += p.swFv * dt;
    }
    // hacia dónde va de verdad (el piloto mira la salida de la curva, no la trompa)
    let mirarCurva = null;
    if (F) {
      const P = F.P, q = P.idx(F.ci + 24);
      const wp = new B.Vector3(P.x[q], P.y[q] + 1.1, P.z[q]);
      const loc = B.Vector3.TransformCoordinates(wp, B.Matrix.Invert(auto.getWorldMatrix()));
      const a = clamp(Math.atan2(loc.x, Math.max(.5, loc.z)), -1.1, 1.1);
      mirarCurva = V(-Math.sin(a), -.02, Math.cos(a));   // en el personaje +x es su izquierda
    }
    // máquina del porro: tiene → fuma (a la boca) → suelta humo → … → pasa → recibe
    E.t += dt;
    if (E.t > E.dur) {
      E.t = 0;
      if (E.fase === 'tiene') { if (E.fumadas >= 1 + Math.floor(Math.random() * 2)) { E.fase = 'pasa'; E.dur = 2.4; } else { E.fase = 'fuma'; E.dur = 1.8; } }
      else if (E.fase === 'fuma') { E.fase = 'tiene'; E.dur = 2.5 + Math.random() * 2; E.fumadas++; E.exhala = 1.6; }
      else if (E.fase === 'pasa') { E.quien = otro(E.quien); E.fase = 'tiene'; E.dur = 2 + Math.random() * 2; E.fumadas = 0; }
    }
    const kFase = Math.sin(Math.min(1, E.t / E.dur) * Math.PI);   // 0→1→0 a lo largo de la fase
    const ritmo = (au.bass || 0);

    for (const n of ['yayo', 'basas']) {
      const p = pj[n]; if (!p) continue;
      p.W = {}; p.P = {};
      sentar(p, t + (esC(n) ? 0 : 1.7), F ? ritmo * .3 : ritmo, esC(n) ? .08 : .16, F ? p.swL : 0, F ? p.swF : 0);
      // cabeza: Yayo mira el camino (y de reojo al pasar el porro); Basas mira a los lados con el ritmo
      let mirar = V(0, 0, 1), inclina = Math.sin(t * 2.2 + (n === 'basas' ? 1 : 0)) * .04 * (.5 + ritmo) + (au.beat ? .06 : 0) * (esC(n) ? .7 : 1.4);
      if (!esC(n)) mirar = V(Math.sin(t * .25) * .35 - .15, .02, 1);
      if (mirarCurva) { mirar = esC(n) ? mirarCurva : B.Vector3.Lerp(V(0, 0, 1), mirarCurva, .6).add(V(Math.sin(t * .4) * .08, 0, 0)); inclina = -(p.swL || 0) * .6; }   // la cabeza se endereza contra la curva
      if (E.fase === 'pasa') mirar = mirar.add(V(esC(n) ? .4 : -.4, -.15, 0).scale(kFase));
      if (E.fase === 'fuma' && E.quien === n) inclina -= .12 * kFase;
      heredar(p, 'cuello'); cabeza(p, mirar.normalize(), inclina);
      // brazos
      const tienePorro = E.quien === n;
      for (const L of ['I', 'D']) {
        const s = L === 'I' ? 1 : -1, hy = p.R['hombro' + L].y;
        let obj, polo = V(s, -1, -.3);
        if (esC(n)) {
          // volante (10 y 2): las manos siguen al aro cuando gira
          // el aro del volante, donde quede en cada auto: sus puntos de "10 y 2" llevados al espacio del personaje
          if (volante) {
            const ang = s > 0 ? Math.PI * .83 : Math.PI * .17, rr = .18;
            const g = giroVol ? clamp(giroVol(), -1.3, 1.3) : 0;   // las manos siguen al aro hasta ~75°; más allá se acomodan
            const wm = volante.getWorldMatrix(), loc = B.Vector3.TransformCoordinates(V(Math.cos(ang) * rr, 0, -Math.sin(ang) * rr), B.Matrix.RotationY(g));
            obj = aPersonaje(p, B.Vector3.TransformCoordinates(loc, wm));
            // cambio de marcha: la mano del centro va a la palanca y regresa
            if (F && F.cambio && L === manoPorro(n)) {
              const tc = F.cambio.t, palanca = V(.44, 1.0 + (F.cambio.dir > 0 ? -.02 : .02), .3 + (tc > .15 && tc < .4 ? -F.cambio.dir * .06 * Math.sin((tc - .15) / .25 * Math.PI) : 0));
              const kk = tc < .15 ? tc / .15 : tc < .42 ? 1 : Math.max(0, 1 - (tc - .42) / .18);
              obj = B.Vector3.Lerp(obj, palanca, suave(kk)); polo = V(s * .3, -1, -.5);
            }
          } else obj = V(s * .19, hy - .05, .47);
        } else {
          // Basas: el brazo de la ventana descansa en la puerta, el otro en la pierna
          obj = L === 'I' ? V(.46 - (1 - ancho()) * 1.3, 1.13, .28) : V(-.1, 1.1, .36);   // en autos más angostos el brazo no se sale de la puerta
          if (F) {
            // copiloto en el touge: una mano en la agarradera de arriba de la puerta y la otra apoyada en el tablero
            obj = L === 'I' ? V(.4 - (1 - ancho()) * 1.3, 1.62, .12) : V(-.08, 1.36 + (p.swF || 0) * .3, .62);
            polo = L === 'I' ? V(1, -.6, -.4) : V(-.6, -1, -.3);
          }
        }
        if (tienePorro && L === manoPorro(n)) {
          const reposo = esC(n) ? V(.24, 1.15, .4) : V(-.2, 1.14, .34);
          const boca = p.bocaLocal.add(V(0, -.08, .1));
          const centro = V(esC(n) ? .48 : -.48, hy - .3, .36);   // hacia el otro, sobre la consola
          if (E.fase === 'fuma') obj = B.Vector3.Lerp(reposo, boca, kFase);
          else if (E.fase === 'pasa') obj = B.Vector3.Lerp(reposo, centro, kFase);
          else obj = reposo;
          polo = V(s * .6, -1, -.6);
        } else if (!tienePorro && E.fase === 'pasa' && L === manoPorro(n)) {
          const centro = V(esC(n) ? .48 : -.48, hy - .3, .36);
          obj = B.Vector3.Lerp(obj, centro, Math.min(1, kFase * 1.4));
        }
        ik(p, L, obj, polo.normalize());
        const conPorro = tienePorro && L === manoPorro(n);
        if (conPorro) agarre(p, L, .55, .65, .75);                     // pellizco: el porro entre índice y pulgar
        else if (esC(n)) agarre(p, L, 1.25, 1.15, .95);          // puño cerrado en el aro del volante
        else if (F && L === 'I') agarre(p, L, 1.2, 1.1, .9);           // agarrado fuerte de la agarradera
        else if (F) agarre(p, L, .15, .12, .1);                         // palma abierta contra el tablero
        else agarre(p, L, .35, .3, .2);                                // mano relajada
      }
      // cantar: la boca se abre con la voz de la canción (no mientras fuma)
      const voz = Math.min(1, (au.mid || 0) * 1.4 + (au.level || 0) * .5), sil = Math.abs(Math.sin(t * (6.5 + (n === 'basas' ? 1.3 : 0)) + (n === 'basas' ? 1 : 0)));
      const abre = (E.fase === 'fuma' && E.quien === n) ? .02 : (.04 + voz * (.35 + .65 * sil) * .26);
      p.abre = (p.abre || 0) + (abre - (p.abre || 0)) * Math.min(1, dt * 18);
      local(p, 'quijada', B.Quaternion.RotationAxis(B.Axis.X, p.abre));
      // puntos en el mundo (cámaras y humo)
      p.cab.copyFrom(aMundo(p, p.cabLocal)); p.boca.copyFrom(aMundo(p, p.bocaLocal));
    }
    // el porro en la mano del que lo tiene (entre los dedos, apuntando al frente)
    const p = pj[E.quien];
    if (porro && p) {
      const L = manoPorro(E.quien);
      const w = aMundo(p, p.manoW[L].add(p.dirMano[L].scale(.1))), w2 = aMundo(p, p.manoW[L].add(p.dirMano[L].scale(.2)).add(V(0, .02, .04)));
      // al fumar, la boquilla llega a los labios
      if (E.fase === 'fuma') { const k = Math.sin(Math.min(1, E.t / E.dur) * Math.PI); const bo = p.boca; w.copyFrom(B.Vector3.Lerp(w, bo.add(w.subtract(bo).normalize().scale(.045)), k)); w2.copyFrom(B.Vector3.Lerp(w2, w.add(w.subtract(bo).normalize()), k)); }
      porro.position.copyFrom(w);
      const d = w2.subtract(w).normalize(); porro.lookAt(w.add(d)); porro.rotationQuaternion = null;
      porro.lookAt(w.add(d));
      const punta = w.add(d.scale(.05));
      hilo.emitter = punta; hilo.emitRate = 40;
    }
    // bocanada al soltar el humo
    if (E.exhala > 0) {
      E.exhala -= dt; const q = pj[E.quien];
      if (q) { bocanada.emitter = q.boca.clone(); bocanada.direction1 = V(-.15, .05, .3); bocanada.direction2 = V(.15, .2, .6); bocanada.emitRate = E.exhala > .3 ? 70 : 0; }
    } else bocanada.emitRate = 0;
    // humo por las ventanas, de vez en cuando (se lo lleva el viento hacia atrás)
    E.ventanaT -= dt;
    if (E.ventanaT <= 0) { E.ventanaT = 6 + Math.random() * 9; E.ventanaV = 1.4; E.ventanaL = Math.random() < .5 ? -1 : 1; }
    if (E.ventanaV > 0) {
      E.ventanaV -= dt;
      ventana.emitter = V(E.ventanaL * 1.05, 1.12, -.1);
      ventana.direction1 = V(E.ventanaL * 1, .4, -vel * .5); ventana.direction2 = V(E.ventanaL * 2, .9, -vel * .7);
      ventana.emitRate = 30;
    } else ventana.emitRate = 0;
  }

  // carga los tres modelos
  (async () => {
    try {
      const a = ancho();
      const cb = cab();   // la cabina de cada auto va un poco más abajo o más atrás
      await armar(maneja, V(.37 * a, -.15 + cb.y, -.06 + cb.z));
      await armar(COPI, V(-.37 * a, -.15 + cb.y, -.06 + cb.z));
      const r = await cargar('porro');
      const malla = r.meshes.find(m => m.getTotalVertices() > 0), cont = new B.TransformNode('porro', scene);
      r.meshes[0].parent = cont; r.meshes[0].rotation = V(0, -Math.PI / 2, 0); r.meshes[0].rotationQuaternion = null;   // el modelo es largo en x
      r.meshes[0].scaling.setAll(.085 / 1.9 * (1 / (r.meshes[0].scaling.x || 1)) * (r.meshes[0].scaling.x || 1));
      const mt = malla.material; if (mt) { toon(mt); mt.environmentIntensity = 0; if (mt.albedoTexture) { mt.emissiveTexture = mt.albedoTexture; mt.emissiveColor = new B.Color3(.3, .3, .3); } }
      malla.renderOutline = true; malla.outlineWidth = .002; malla.outlineColor = new B.Color3(0, 0, 0); malla.alwaysSelectAsActiveMesh = true;
      porro = cont;
      if (vivo) listo = true;
    } catch (e) { console.warn('pasajeros', e); }
  })();

  return {
    actualizar, get listo() { return listo; },
    cabeza: n => pj[n] ? pj[n].cab : null,
    get porroPos() { return porro ? porro.position : null; },
    get _dedos() { const p = pj.basas; if (!p) return null; const t = p.nodos.dedosD, m = p.nodos.manoD; return [!!t, t && t.rotationQuaternion && t.rotationQuaternion.asArray().map(v => +v.toFixed(2)), Object.keys(p.nodos).filter(k => /dedo|punta|pulg|quij/.test(k)), p.piel && p.piel.skeleton && p.piel.skeleton.bones.filter(b => /dedo/.test(b.name)).map(b => [b.name, !!b.getTransformNode(), b.getTransformNode() && b.getTransformNode().name])]; },
    get estado() { return E.quien + ':' + E.fase; }, set _fase(f) { E.fase = f; E.dur = 400; E.t = 200; E.exhala = f === 'tiene' ? 300 : 0; },
    get _humo() { return [hilo.getActiveCount(), bocanada.getActiveCount(), ventana.getActiveCount(), bocanada.emitter && bocanada.emitter.asArray && bocanada.emitter.asArray().map(v => +v.toFixed(2))]; },
    get _porroInfo() { if (!porro) return null; const m = porro.getChildMeshes().find(x => x.getTotalVertices() > 0); const b = m.getBoundingInfo().boundingBox; return [porro.position.asArray().map(v => +v.toFixed(2)), b.extendSizeWorld.asArray().map(v => +v.toFixed(3)), m.isEnabled(), m.isVisible]; },
    detener() { vivo = false; listo = false; [hilo, bocanada, ventana].forEach(s => s.dispose()); for (const n in pj) pj[n].raiz.dispose(false, true); if (porro) porro.dispose(false, true); }
  };
}

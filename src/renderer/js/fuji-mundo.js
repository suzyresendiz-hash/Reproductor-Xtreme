/* =============================================================================
   Fuji Drift · el mundo de la montaña (Babylon), armado sobre el trazado de fuji-pista.js
   Carretera angosta de montaña (línea amarilla al centro, orillas blancas, acotamiento de grava),
   del lado de la montaña un muro de piedra y la ladera que sube; del lado del barranco el guardarriel
   y la ladera que baja hacia el lago. Bosque de sakuras, pinos y bambú, chevrones en las curvas
   cerradas, señales japonesas, estandartes de la "Fuji Speedway" y linternas que se encienden de noche.
   Todo son pocas mallas grandes (cintas a lo largo de la vuelta) e instancias: pocas llamadas de dibujo.
============================================================================= */
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function crearMundoFuji({ B, scene, P, toon, proyectaSombra, cambioTramos }) {
  const N = P.N, idx = P.idx;
  const texs = {};
  const tf = (n, alfa = false, rep = true) => {
    if (texs[n]) return texs[n];
    const t = new B.Texture('texturas/fuji/' + n + '.webp', scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE);
    t.hasAlpha = alfa; t.anisotropicFilteringLevel = 8;
    t.wrapU = t.wrapV = rep ? B.Texture.WRAP_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE;
    return texs[n] = t;
  };
  const matsMundo = [];   // [material, brillo de día] → de noche se apagan (carretera.js)
  const reg = m => { matsMundo.push([m, m.emissiveColor.clone()]); return m; };
  const matTex = (n, color = '#ffffff', brillo = .12) => {
    const m = toon(new B.StandardMaterial('f-' + n, scene));
    m.diffuseTexture = tf(n); m.diffuseColor = B.Color3.FromHexString(color); m.specularColor = new B.Color3(0, 0, 0);
    m.emissiveColor = new B.Color3(brillo, brillo, brillo); return reg(m);
  };
  const matRec = (n, brillo = .16) => {
    const m = toon(new B.StandardMaterial('fr-' + n, scene));
    m.diffuseTexture = tf(n, true, false); m.useAlphaFromDiffuseTexture = true;
    m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = .45;
    m.specularColor = new B.Color3(0, 0, 0); m.backFaceCulling = false; m.twoSidedLighting = true;
    m.emissiveColor = new B.Color3(brillo, brillo, brillo); return reg(m);
  };
  const matColor = (hex, brillo = .1) => { const m = toon(new B.StandardMaterial('fc-' + hex, scene)); m.diffuseColor = B.Color3.FromHexString(hex); m.specularColor = new B.Color3(0, 0, 0); m.emissiveColor = B.Color3.FromHexString(hex).scale(brillo); return reg(m); };

  /* ---------- perfil de cada lado: montaña (muro que sube) o barranco (guardarriel y bajada) ---------- */
  // f: 1 = montaña, 0 = barranco; suavizado para que las transiciones no sean de golpe
  const fM = [new Float32Array(N), new Float32Array(N)];   // [izquierda, derecha]
  for (let i = 0; i < N; i++) { fM[1][i] = P.lado[i] > 0 ? 1 : 0; fM[0][i] = 1 - fM[1][i]; }
  for (const f of fM) { const t = Float32Array.from(f); for (let i = 0; i < N; i++) { let s = 0; for (let j = -18; j <= 18; j++) s += t[idx(i + j)]; f[i] = s / 37; } }
  // en lo de adentro de una curva cerrada las laderas no pueden ser largas (se doblarían sobre sí mismas)
  const kS = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let j = -25; j <= 25; j++) s += P.k[idx(i + j)]; kS[i] = s / 51; }
  const alcance = (i, lado) => {   // lado: -1 izquierda, +1 derecha
    const adentro = (kS[i] > 0 && lado < 0) || (kS[i] < 0 && lado > 0);
    return adentro ? clamp(.75 / Math.max(1e-3, Math.abs(kS[i])), 8, 34) : 34;
  };
  // punto a una distancia "d" del centro (+ derecha) y altura relativa "dy"
  const punto = (i, d, dy) => [P.x[i] + P.tz[i] * d, P.y[i] + dy + d * Math.sin(P.peralte[i]), P.z[i] - P.tx[i] * d];

  /* ---------- cintas: una malla por tipo, a lo largo de toda la vuelta ---------- */
  const PASO = 2;   // un corte cada 2 m
  const cinta = (nombre, perfil, mat, vEsc = 8, { sombra = false, recibe = true } = {}) => {
    // perfil(i) → lista de [d, dy, u]; se unen en franjas
    const pos = [], uv = [], ind = [];
    let cols = 0, s = 0;
    for (let i = 0; i <= N; i += PASO) {
      const ii = idx(i), pr = perfil(ii); cols = pr.length;
      for (const [d, dy, u] of pr) { pos.push(...punto(ii, d, dy)); uv.push(u, s / vEsc); }
      s += PASO;
    }
    const filas = pos.length / 3 / cols;
    for (let r = 0; r < filas - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d2 = a + cols, e = d2 + 1;
      ind.push(a, d2, b, b, d2, e);
    }
    const m = new B.Mesh(nombre, scene), vd = new B.VertexData();
    vd.positions = pos; vd.indices = ind; vd.uvs = uv;
    const nor = []; B.VertexData.ComputeNormals(pos, ind, nor); vd.normals = nor;
    vd.applyToMesh(m); m.material = mat; m.receiveShadows = recibe; m.isPickable = false;
    mat.backFaceCulling = false; mat.twoSidedLighting = true;   // se ven y se iluminan de los dos lados
    m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true;
    if (sombra) proyectaSombra(m);
    return m;
  };
  const W = i => P.ancho[i];

  // asfalto (con la textura repetida a lo ancho)
  const asf = matTex('asf', '#d9d9de', .1); asf.diffuseTexture.uScale = 1;
  cinta('f-asfalto', i => [[-W(i) - .35, 0, 0], [W(i) + .35, 0, 2]], asf, 7);
  // piso mojado: ondas de las gotas sobre el asfalto (se ve con la lluvia)
  const mMoja = new B.StandardMaterial('f-mojado', scene); const tO = tf('ondas', true); tO.uScale = 3;
  mMoja.diffuseColor = new B.Color3(0, 0, 0); mMoja.specularColor = new B.Color3(0, 0, 0); mMoja.emissiveTexture = tO; mMoja.opacityTexture = tO; mMoja.disableLighting = true;
  mMoja.alphaMode = B.Engine.ALPHA_ADD; mMoja.disableDepthWrite = true; mMoja.zOffset = -3;
  const mojado = cinta('f-mojado', i => [[-W(i) - .3, .02, 0], [W(i) + .3, .02, 1]], mMoja, 2.2, { recibe: false });
  mojado.visibility = 0; mojado.setEnabled(false);
  let tGota = 0; const asfBase = asf.diffuseColor.clone();
  function mojar(moja, lluvia, dt, noche) {
    asf.diffuseColor.copyFrom(asfBase).scaleInPlace(1 - moja * .42);   // mojado se ve más oscuro
    const ver = moja > .05; if (mojado.isEnabled(false) !== ver) mojado.setEnabled(ver);
    if (!ver) return;
    mojado.visibility = moja * (.08 + lluvia * .14) * (1 - noche * .5);   // apenas: el brillo de las gotas, no un dibujo
    tGota += dt; if (tGota > .11) { tGota = 0; tO.uOffset = Math.random(); tO.vOffset = Math.random(); }   // gotas nuevas
  }
  // líneas pintadas (un poco encima): amarilla al centro, blancas en las orillas
  const linea = (n, color, off, ancho) => { const m = matColor(color, .35); m.zOffset = -2; return cinta(n, i => [[off(i) - ancho, .012, 0], [off(i) + ancho, .012, 1]], m, 4); };
  linea('f-centro', '#f3a91c', () => 0, .07);
  linea('f-orillaI', '#f4f4f0', i => -W(i) + .12, .07);
  linea('f-orillaD', '#f4f4f0', i => W(i) - .12, .07);
  // acotamiento de grava y la cuneta
  const grava = matTex('grava', '#bdbdb8', .1);
  for (const s of [-1, 1]) cinta('f-grava' + s, i => s < 0 ? [[-W(i) - 1.3, -.06, 0], [-W(i) - .35, 0, 1]] : [[W(i) + .35, 0, 0], [W(i) + 1.3, -.06, 1]], grava, 3);

  // muro de piedra (montaña) o talud corto (barranco) + ladera
  const muro = matTex('muro-piedra', '#d8d8d2', .14), pasto = matTex('pasto-flores', '#ffffff', .12), bosque = matTex('bosque', '#ffffff', .12);
  for (const s of [-1, 1]) {
    const F = fM[s < 0 ? 0 : 1];
    const base = i => W(i) + 1.3;
    // pared: sube hasta 6 m en la montaña; del lado del barranco es apenas el borde
    const pared = i => { const f = F[i]; return [[s * base(i), -.06, 0], [s * (base(i) + .4 + f * 1.6), -.06 + f * 6.2 - (1 - f) * .6, 1]]; };
    cinta('f-muro' + s, i => { const p = pared(i); return s < 0 ? [p[1], p[0]].map((q, k) => [q[0], q[1], k]) : p; }, muro, 5, { sombra: true });
    // ladera cercana (pasto) y lejana (bosque visto desde arriba)
    const ladera = (i, a, b) => {
      const f = F[i], al = alcance(i, s), p0 = base(i) + .4 + f * 1.6, h0 = -.06 + f * 6.2 - (1 - f) * .6;
      const d = t => p0 + (al - p0) * t, h = t => h0 + t * (f * 16 - (1 - f) * 22) + t * t * (f * 8 - (1 - f) * 10);
      const q = [[s * d(a), h(a), 0], [s * d(b), h(b), 1]];
      return s < 0 ? [q[1], q[0]].map((r, k) => [r[0], r[1], k]) : q;
    };
    cinta('f-pasto' + s, i => ladera(i, 0, .35), pasto, 6);
    cinta('f-bosque' + s, i => ladera(i, .35, 1), bosque, 14);
    // cresta: la ladera continúa (montaña: sube 30 m más; barranco: baja hasta el valle) para que no se vea el corte
    // ni el cielo por encima del muro; en lo de adentro de una curva cerrada sube/baja casi en vertical (no se dobla)
    const cresta = i => {
      const f = F[i], al = alcance(i, s), p1 = ladera(i, 1, 1)[0];
      // en lo de adentro de las curvas cerradas no hay cresta (se doblaría sobre el camino): se desvanece con el alcance
      // sólo del lado del barranco (baja hasta el valle); del lado de la montaña subiría y atravesaría los tramos de arriba
      const k = clamp((al - 26) / 8, 0, 1) * clamp((.5 - f) * 4, 0, 1), ext = 55 * k, dh = -46 * k;
      const q = [[p1[0], p1[1], 0], [s * (al + ext), p1[1] + dh, 1]];
      return s < 0 ? [q[1], q[0]].map((r2, k) => [r2[0], r2[1], k]) : q;
    };
    cinta('f-cresta' + s, cresta, bosque, 18);
  }
  // guardarriel (lámina doble) del lado del barranco, con postes
  const rielMat = matColor('#e8ebef', .25); rielMat.backFaceCulling = false;
  const postes = [];
  for (const s of [-1, 1]) {
    const F = fM[s < 0 ? 0 : 1];
    cinta('f-riel' + s, i => { const f = F[i], d = s * (W(i) + 1.0), alto = f < .5 ? 1 : 0; return [[d, .45 * alto - .6 * (1 - alto), 0], [d, .82 * alto - .6 * (1 - alto), 1]]; }, rielMat, 4, { sombra: true });
    for (let i = 0; i < N; i += 4) if (F[i] < .4) postes.push([i, s]);
  }
  const poste = B.MeshBuilder.CreateBox('f-poste', { width: .1, height: .9, depth: .1 }, scene); poste.material = matColor('#9aa1a8', .15);
  const raizDeco = new B.TransformNode('fujiDeco', scene);
  const trozos = [];   // los adornos se agrupan por tramos de 120 m: lejos se apagan
  const trozo = i => { const k = Math.floor(i / 120); return trozos[k] || (trozos[k] = Object.assign(new B.TransformNode('tramo' + k, scene), { i0: k * 120, _tramoFuji: true })); };
  for (const [i, s] of postes) { const c = poste.createInstance('pt'); c.parent = trozo(i); const p = punto(i, s * (W(i) + 1.05), .4); c.position.set(...p); }
  poste.isVisible = false;

  /* ---------- árboles (billboards) en las laderas ---------- */
  const ARB = { sakura: [7.5, 1.25], arbol: [7, 1.1], pinos: [9, 1.2], bambu: [6, 1.4] };
  const basesA = {};
  for (const n of Object.keys(ARB)) { const pl = B.MeshBuilder.CreatePlane('fa-' + n, { width: 1, height: 1 }, scene); pl.material = matRec(n, .2); pl.bakeTransformIntoVertices(B.Matrix.Translation(0, .5, 0)); pl.isVisible = false; basesA[n] = pl; }   // el origen queda al pie del árbol
  const tex = (n) => basesA[n];
  for (let i = 0; i < N; i += 2) for (const s of [-1, 1]) {
    if (Math.random() < .3) continue;
    const F = fM[s < 0 ? 0 : 1][i], al = alcance(i, s);
    const zona = Math.random(), nom = zona < .32 ? 'sakura' : zona < .62 ? 'pinos' : zona < .88 ? 'arbol' : 'bambu';
    const t = rnd(.12, 1), p0 = W(i) + 2.2 + F * 1.6, d = p0 + (al - p0) * t;
    const h0 = -.06 + F * 6.2 - (1 - F) * .6, hy = h0 + t * (F * 16 - (1 - F) * 22) + t * t * (F * 8 - (1 - F) * 10);
    if (F < .5 && t < .18) continue;   // junto al guardarriel no
    const [alto, prop] = ARB[nom], k = rnd(.75, 1.35);
    const c = tex(nom).createInstance('a'); c.parent = trozo(i);
    const p = punto(i, s * d, hy - .3);
    c.position.set(p[0], p[1], p[2]); c.scaling.set(alto * k * prop * .8, alto * k, 1);
    c.billboardMode = B.Mesh.BILLBOARDMODE_Y;
  }

  // árboles sobre las crestas (montaña arriba, barranco abajo): más bosque y sin huecos contra el cielo
  for (let i = 0; i < N; i += 3) for (const s of [-1, 1]) {
    if (Math.random() < .35) continue;
    const F = fM[s < 0 ? 0 : 1][i], al = alcance(i, s); if (F < .5 && al < 33) continue;
    const h1 = -.06 + F * 6.2 - (1 - F) * .6 + (F * 16 - (1 - F) * 22) + (F * 8 - (1 - F) * 10);
    const t = F > .5 ? rnd(-.04, .02) : rnd(.05, .8), dh = F > .5 ? 0 : -46, dx = F > .5 ? al * (1 + t) : al + 55 * t;
    const zona = Math.random(), nom = F > .5 ? (zona < .45 ? 'pinos' : zona < .75 ? 'arbol' : zona < .9 ? 'sakura' : 'bambu') : (zona < .5 ? 'arbol' : zona < .8 ? 'pinos' : 'sakura');
    const [alto, prop] = ARB[nom], k = rnd(.9, 1.6);
    const c = tex(nom).createInstance('a'); c.parent = trozo(i);
    const p = punto(i, s * dx, F > .5 ? h1 - .8 : h1 + dh * t - .4);
    c.position.set(p[0], p[1], p[2]); c.scaling.set(alto * k * prop * .8, alto * k, 1);
    c.billboardMode = B.Mesh.BILLBOARDMODE_Y;
  }
  /* ---------- matas de pasto alto en las orillas: una malla con instancias ligeras por tramo ---------- */
  const mataBase = (() => {
    const a = B.MeshBuilder.CreatePlane('mata-a', { width: 1.1, height: .75 }, scene), b = B.MeshBuilder.CreatePlane('mata-b', { width: 1.1, height: .75 }, scene);
    b.rotation.y = Math.PI / 2; const m = B.Mesh.MergeMeshes([a, b], true); m.name = 'matas';
    m.bakeTransformIntoVertices(B.Matrix.Translation(0, .33, 0)); m.material = matRec('pasto-alto', .18); m.isVisible = false; return m;
  })();
  { const porTramo = {}, mm = new B.Matrix(), q = new B.Quaternion(), sc = new B.Vector3(), tr = new B.Vector3();
    for (let i = 0; i < N; i += 1.6) for (const s of [-1, 1]) {
      if (Math.random() < .25) continue;
      const ii = Math.floor(i), F = fM[s < 0 ? 0 : 1][ii];
      // montaña: al pie del muro; barranco: tras el guardarriel
      const d = s * (W(ii) + (F > .5 ? 1.45 + Math.random() * .25 : 1.6 + Math.random() * .5));
      const p = punto(ii, d, F > .5 ? -.06 : -.1), k = .7 + Math.random() * .7;
      B.Quaternion.RotationYawPitchRollToRef(Math.random() * Math.PI, 0, 0, q); sc.set(k, k * (.8 + Math.random() * .5), k); tr.set(p[0], p[1], p[2]);
      B.Matrix.ComposeToRef(sc, q, tr, mm);
      const kk = Math.floor(ii / 120); (porTramo[kk] || (porTramo[kk] = [])).push(...mm.toArray());
    }
    /* malla horneada por tramo (las instancias ligeras dejaban triángulos gigantes con la tubería de efectos) */
    const bP = mataBase.getVerticesData('position'), bN = mataBase.getVerticesData('normal'), bU = mataBase.getVerticesData('uv'), bI = mataBase.getIndices();
    const nv = bP.length / 3, M = new B.Matrix(), v = new B.Vector3(), w = new B.Vector3();
    for (const [kk, arr] of Object.entries(porTramo)) {
      const n = arr.length / 16, pos = new Float32Array(n * nv * 3), nor = new Float32Array(n * nv * 3), uv = new Float32Array(n * nv * 2), ind = new Uint32Array(n * bI.length);
      for (let j = 0; j < n; j++) {
        B.Matrix.FromArrayToRef(arr, j * 16, M);
        for (let q2 = 0; q2 < nv; q2++) {
          v.set(bP[q2 * 3], bP[q2 * 3 + 1], bP[q2 * 3 + 2]); B.Vector3.TransformCoordinatesToRef(v, M, w); pos.set([w.x, w.y, w.z], (j * nv + q2) * 3);
          v.set(bN[q2 * 3], bN[q2 * 3 + 1], bN[q2 * 3 + 2]); B.Vector3.TransformNormalToRef(v, M, w); w.normalize(); nor.set([w.x, w.y, w.z], (j * nv + q2) * 3);
          uv[(j * nv + q2) * 2] = bU[q2 * 2]; uv[(j * nv + q2) * 2 + 1] = bU[q2 * 2 + 1];
        }
        for (let q2 = 0; q2 < bI.length; q2++) ind[j * bI.length + q2] = bI[q2] + j * nv;
      }
      const m = new B.Mesh('matas' + kk, scene), vd = new B.VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind; vd.applyToMesh(m);
      m.material = mataBase.material; m.parent = trozo(+kk * 120); m.receiveShadows = true; m.isPickable = false; m.freezeWorldMatrix();
    }
  }
  /* ---------- señales ---------- */
  // cada letrero: el frente (de un solo lado) y su reverso gris con la misma silueta, para que por detrás no se vea en espejo
  const tabla = (n, w, h, brillo = .25, espejo = false) => {
    const pl = B.MeshBuilder.CreatePlane('fs-' + n + (espejo ? '-i' : ''), { width: w, height: h }, scene), mf = matRec(n, brillo);
    mf.backFaceCulling = true; mf.twoSidedLighting = false;
    if (espejo) { const t = mf.diffuseTexture.clone(); t.wrapU = B.Texture.WRAP_ADDRESSMODE; t.uScale = -1; mf.diffuseTexture = t; }
    pl.material = mf; pl.isVisible = false;
    const dv = B.MeshBuilder.CreatePlane('fs-' + n + '-dorso', { width: w, height: h }, scene), md = matRec(n, .04);
    const td = md.diffuseTexture.clone(); td.wrapU = B.Texture.WRAP_ADDRESSMODE; td.uScale = espejo ? 1 : -1; md.diffuseTexture = td;
    md.diffuseColor = new B.Color3(.2, .21, .23); md.backFaceCulling = true; md.twoSidedLighting = false;
    dv.material = md; dv.isVisible = false; pl._dorso = dv; return pl;
  };
  const chevI = tabla('s-chevron', .9, 1.3, .25, true);   // chevrón hacia la izquierda (la textura apunta a la derecha)
  const chev = tabla('s-chevron', .9, 1.3), curvas = tabla('s-curvas', 1.1, 1.75), s139 = tabla('s-139', 1.1, 1.25), fuji = tabla('letrero-fuji', 4.2, 4.5), ban = (() => { const b2 = tabla('banner', .7, 2.6); b2._dorso.material.diffuseColor = new B.Color3(.55, .1, .12); return b2; })(), lint = (() => { const l = tabla('linterna', .8, 1.6, .35); l.material.backFaceCulling = false; l.material.twoSidedLighting = true; l._dorso.dispose(); l._dorso = null; return l; })();
  const rumbo = i => Math.atan2(P.tx[i], P.tz[i]);
  const ponerTabla = (base, i, d, y, giro = 0) => {
    // el frente de un plano mira a -Z: con el rumbo del camino queda de cara a los autos que vienen
    const c = base.createInstance('s'); c.parent = trozo(i);
    const p = punto(i, d, y); c.position.set(...p); c.rotation.y = rumbo(i) + giro;
    if (base._dorso) { const r2 = base._dorso.createInstance('sd'); r2.parent = c.parent; r2.position.copyFrom(c.position); r2.rotation.y = c.rotation.y + Math.PI; r2.scaling.copyFrom(c.scaling); c._dorso = r2; }
    return c;
  };
  // curvas cerradas: chevrones por fuera y aviso antes
  const linternas = [];
  let ultimaCurva = -999;
  for (let i = 0; i < N; i++) {
    const k = P.k[i];
    if (Math.abs(k) > 1 / 40 && i - ultimaCurva > 60) {
      // el vértice: donde la curvatura es máxima en los próximos 40 m
      let jm = i, km = 0; for (let j = i; j < i + 40; j++) if (Math.abs(P.k[idx(j)]) > km) { km = Math.abs(P.k[idx(j)]); jm = idx(j); }
      const afuera = Math.sign(P.k[jm]) > 0 ? 1 : -1;   // curva a la izquierda → afuera a la derecha
      for (let q = -3; q <= 3; q++) { const j = idx(jm + q * 4); ponerTabla(afuera > 0 ? chevI : chev, j, afuera * (W(j) + 1.25), 1.15, 0); }   // curva a la izquierda (afuera = derecha) → flecha a la izquierda
      const a = idx(i - 35); ponerTabla(curvas, a, -afuera * 0 + (W(a) + 1.6), 1.6);   // el aviso, a la derecha de quien viene
      if (km > 1 / 18) for (let q = -2; q <= 2; q++) { const j = idx(jm + q * 9); const l = ponerTabla(lint, j, -afuera * (W(j) + 1.9), 1.3); linternas.push(l); }   // horquillas: linternas por dentro
      ultimaCurva = i + 40;
    }
  }
  for (let i = 150; i < N; i += 700) ponerTabla(s139, i, W(i) + 1.7, 1.7);
  for (let i = 420; i < N; i += 1300) { const c = ponerTabla(fuji, i, -(W(i) + 2.4), 3.3); c.scaling.setAll(.9); if (c._dorso) c._dorso.scaling.setAll(.9); }
  for (let i = 60; i < N; i += 260) { const s = P.lado[i] > 0 ? 1 : -1; ponerTabla(ban, i, s * (W(i) + 1.7), 1.6, Math.PI / 2); }

  // lo que no se mueve (postes y señales) se congela: Babylon deja de recalcular su posición cada cuadro
  for (const t of trozos) if (t) for (const c of t.getChildMeshes(true)) if (!c.billboardMode) { c.computeWorldMatrix(true); c.freezeWorldMatrix(); c.doNotSyncBoundingInfo = true; }
  /* ---------- lo de abajo y lo de lejos: el lago y el bosque del valle ---------- */
  let yMin = 1e9; for (let i = 0; i < N; i++) yMin = Math.min(yMin, P.y[i]);
  const valle = B.MeshBuilder.CreateGround('f-valle', { width: 5000, height: 5000 }, scene);
  const vm = matTex('bosque', '#c8d8c8', .18); const tv = tf('bosque').clone(); tv.uScale = tv.vScale = 140; vm.diffuseTexture = tv;
  valle.material = vm; valle.position.y = yMin - 34; valle.isPickable = false;
  const lago = B.MeshBuilder.CreateGround('f-lago', { width: 1800, height: 900 }, scene);
  const lm = toon(new B.StandardMaterial('f-agua', scene)); const ta = tf('agua').clone(); ta.uScale = 60; ta.vScale = 30; lm.diffuseTexture = ta; lm.specularColor = new B.Color3(0, 0, 0); lm.emissiveColor = new B.Color3(.18, .22, .3);
  lago.material = lm; lago.position.set(900, yMin - 33.5, -1100);

  /* ---------- pétalos de sakura alrededor de la cámara ---------- */
  const petalos = new B.ParticleSystem('petalos', 260, scene);
  petalos.particleTexture = tf('petalos-sprite', true, false);
  petalos.minSize = .05; petalos.maxSize = .11; petalos.minLifeTime = 4; petalos.maxLifeTime = 7;
  petalos.emitRate = 40; petalos.minEmitBox = new B.Vector3(-18, 2, -18); petalos.maxEmitBox = new B.Vector3(18, 9, 18);
  petalos.direction1 = new B.Vector3(-.6, -.5, -.3); petalos.direction2 = new B.Vector3(.6, -.8, .3); petalos.minEmitPower = .5; petalos.maxEmitPower = 1.2;
  petalos.minAngularSpeed = -2; petalos.maxAngularSpeed = 2; petalos.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  petalos.color1 = new B.Color4(1, .85, .95, 1); petalos.color2 = new B.Color4(1, .75, .9, 1); petalos.colorDead = new B.Color4(1, .8, .9, 0);
  petalos.gravity = new B.Vector3(0, -.4, 0); petalos.emitter = new B.Vector3(0, 0, 0); petalos.start();

  /* ---------- cada cuadro: sólo lo cercano queda encendido ---------- */
  let cuadro = 0;
  function actualizar(ci, cam, noche) {
    if (cuadro++ % 15 === 0) { let hubo = false; for (const t of trozos) if (t) {
      let d = Math.abs(t.i0 + 60 - ci); d = Math.min(d, N - d);
      const on = d < 420; if (t.isEnabled(false) !== on) { t.setEnabled(on); hubo = true; }
    } if (hubo && cambioTramos) cambioTramos(); }
    petalos.emitter.copyFrom(cam.position);
    const k = .35 + noche * 1.4;
    lint.material.emissiveColor.copyFromFloats(k, k * .8, k * .6);
  }
  function detener() { petalos.dispose(); }
  return { mats: matsMundo, mojar, actualizar, detener, yMin, linternas, montana: (i, lado) => fM[lado < 0 ? 0 : 1][idx(i)] };   // 1 = muro de la montaña de ese lado
}

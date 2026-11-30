/* =============================================================================
   Reproductor Xtreme · «Buck la mosca» (DJ Club) — escena nativa de Babylon.js
   Buck (modelo de DRPIELZ) toca en la cabina: un esqueleto armado por código le
   mueve brazos, cabeza, piernas y alas al ritmo; scratchea cuando el plato se
   mueve, sube las manos en los drops y se toca los audífonos.
   Low poly con las texturas pixel del club (sin filtrado: se conserva el estilo).
   3D: paredes, mesas, cabina con tornamesas, bocinas y Buck. 2D: gente, carteles,
   bola disco, conos de luz, neones y chispas.
   Efectos: bloom + glow (neón), confeti, focos móviles con sombras, piso que
   se ilumina con el bajo y luces que tiñen los modelos.
============================================================================= */
const TX = n => 'modelos/buck/' + n + '.png';
let loaders = null;
function cargarLoaders() {
  if (window.BABYLON && BABYLON.SceneLoader && BABYLON.SceneLoader.IsPluginForExtensionAvailable && BABYLON.SceneLoader.IsPluginForExtensionAvailable('.glb')) return Promise.resolve();
  if (!loaders) loaders = new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'vendor/babylon/babylonjs.loaders.min.js'; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  return loaders;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const elegir = a => a[Math.floor(Math.random() * a.length)];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

/* articulaciones medidas sobre el modelo (metros, pies en y = 0, mirando a +z) */
const J = {
  cadera: .60, columna: .80, pecho: 1.02, cuello: 1.40, cabeza: 1.46,
  hombro: [.33, 1.28], codo: [.57, 1.28], muneca: [.78, 1.28],
  muslo: [.17, .56], rodilla: [.17, .31], tobillo: [.17, .11],
  ala: [.30, .98, -.18]
};
/* poses (radianes): brazo [x, y, z], antebrazo [x, y, z], para el lado derecho (+x); el izquierdo se refleja */
/* objetivos de las manos por gesto: [x, y, z] relativos a los pies de Buck (z = hacia la cabina); sg = lado */
const HY = .74;   // altura de la tapa de la cabina sobre los pies de Buck (se ajusta al armar)
const MANOS = {
  platos:   sg => [sg * .56, HY + .06, .46],
  scratch:  sg => sg > 0 ? [.08, HY + .05, .34] : [-.56, HY + .05, .46],
  fader:    sg => sg > 0 ? [.1, HY + .05, .5] : [-.56, HY + .06, .46],
  audifono: sg => sg > 0 ? [.26, 1.62, .02] : [-.56, HY + .06, .46],
  brazo:    sg => sg > 0 ? [.34, 2.25, .12] : [-.56, HY + .06, .46],
  manos:    sg => [sg * .5, 2.2, .14],
  senala:   sg => sg > 0 ? [.3, 1.6, .75] : [-.56, HY + .06, .46]
};
const POSES = {
  platos:   { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [.15, -.75, -1.05], anI: [0, -.75, 0], col: .26 },
  scratch:  { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [.1, -.95, -.95], anI: [0, -.95, 0], col: .3, scratch: 1 },
  fader:    { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [.1, -1.05, -1.0], anI: [0, -.6, 0], col: .3, fader: 1 },
  audifono: { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [0, -.2, .55], anI: [0, -2.3, 0], col: .14, cabezaZ: .18 },
  brazo:    { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [0, -.35, 1.05], anI: [0, -.9, 0], col: .12, puno: 1 },
  manos:    { br: [0, -.25, 1.2], an: [0, -.5, 0], brI: [0, -.25, 1.2], anI: [0, -.5, 0], col: -.05, puno: 1, alas: 1 },
  senala:   { br: [.15, -.75, -1.05], an: [0, -.75, 0], brI: [0, -1.25, .2], anI: [0, -.1, 0], col: .1 }
};

export function crearBuck({ Q }) {
  const B = window.BABYLON;
  const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
  const engine = new B.Engine(canvas, false, { preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' }, false);
  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking = true; scene.clearColor = new B.Color4(.02, .01, .04, 1);
  scene.ambientColor = new B.Color3(.18, .12, .3);
  scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogColor = new B.Color3(.05, .02, .09); scene.fogDensity = .035;
  const C = h => B.Color3.FromHexString(h), V = (x, y, z) => new B.Vector3(x, y, z);
  const NL = 8;   // luces que puede recibir cada material
  let vivo = true;

  /* ---------- cámara ---------- */
  const cam = new B.FreeCamera('cam', V(0, 2.6, 8), scene); cam.minZ = .05; cam.maxZ = 80; cam.fov = .85; cam.inputs.clear();

  /* ---------- luces ---------- */
  const amb = new B.HemisphericLight('amb', V(0, 1, 0), scene); amb.intensity = .6; amb.diffuse = C('#8a70ff'); amb.groundColor = C('#200a30'); amb.specular = B.Color3.Black();
  const clave = new B.DirectionalLight('clave', V(.25, -1, .45), scene); clave.position = V(-3, 9, -9); clave.intensity = .55; clave.diffuse = C('#c8b8ff'); clave.specular = C('#302050');
  const focos = [['#3ad8ff', -3.2], ['#c040ff', 0], ['#ffffff', 3.2]].map(([c, x], i) => {
    const l = new B.SpotLight('foco' + i, V(x, 4.4, -2.6), V(0, -1, .3), 1.0, 2, scene);
    l.diffuse = C(c); l.specular = C(c).scale(.4); l.intensity = 2.2; l.range = 16; return { l, x, c, fase: i * 2.1 };
  });
  const pisoLuz = new B.PointLight('pisoLuz', V(0, .4, 1.8), scene); pisoLuz.diffuse = C('#3a8cff'); pisoLuz.intensity = .8; pisoLuz.range = 7; pisoLuz.specular = B.Color3.Black();
  const cabLuz = new B.SpotLight('cabLuz', V(0, 3.6, -2.2), V(0, -.55, -1), 1.1, 2, scene); cabLuz.diffuse = C('#fff4fa'); cabLuz.intensity = 2.4; cabLuz.range = 9; cabLuz.specular = C('#402040');
  const contra = new B.PointLight('contra', V(0, 3.2, -6.6), scene); contra.diffuse = C('#3ad8ff'); contra.intensity = .9; contra.range = 4; contra.specular = B.Color3.Black();
  let sombras = null;
  if (Q.sombras) {
    sombras = new B.ShadowGenerator(Math.min(1024, Q.sombras), clave);
    sombras.usePercentageCloserFiltering = true; sombras.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
    sombras.bias = .002; sombras.normalBias = .02; sombras.darkness = .35;
    clave.autoUpdateExtends = false; clave.shadowMinZ = 1; clave.shadowMaxZ = 30;
    clave.orthoLeft = -9; clave.orthoRight = 9; clave.orthoTop = 9; clave.orthoBottom = -9;
  }
  const sombra = m => { if (sombras) sombras.addShadowCaster(m, false); };

  /* ---------- texturas (pixel art: sin suavizar) ---------- */
  const texs = {};
  const tx = (n, alfa = false, ru = 1, rv = 1) => {
    const k = n + ru + 'x' + rv; if (texs[k]) return texs[k];
    const t = new B.Texture(TX(n), scene, false, true, B.Texture.NEAREST_NEAREST_MIPLINEAR);
    t.anisotropicFilteringLevel = 4; t.hasAlpha = alfa;
    if (ru !== 1 || rv !== 1) { t.uScale = ru; t.vScale = rv; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; }
    else t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    return (texs[k] = t);
  };
  const mats = {};
  const mat = (n, { alfa = false, emis = 0, ru = 1, rv = 1, aditivo = false, doble = false, spec = .08 } = {}) => {
    const k = [n, alfa, emis, ru, rv, aditivo, doble].join('|'); if (mats[k]) return mats[k];
    const m = new B.StandardMaterial(n, scene), t = tx(n, alfa || aditivo, ru, rv);
    m.diffuseTexture = t; m.specularColor = new B.Color3(spec, spec, spec); m.maxSimultaneousLights = NL;
    if (emis) { m.emissiveTexture = t; m.emissiveColor = new B.Color3(emis, emis, emis); }
    if (alfa) { m.useAlphaFromDiffuseTexture = true; m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = .35; }
    if (aditivo) { m.disableLighting = true; m.emissiveTexture = t; m.emissiveColor = B.Color3.White(); m.diffuseTexture = null; m.opacityTexture = t; m.alphaMode = B.Engine.ALPHA_ADD; m.disableDepthWrite = true; }
    if (doble) m.backFaceCulling = false;
    return (mats[k] = m);
  };
  /* plano con textura; dir = hacia dónde mira su cara: 'z+', 'z-', 'x+', 'x-', 'y+' */
  const ROT = { 'z-': [0, 0], 'z+': [0, Math.PI], 'x+': [0, -Math.PI / 2], 'x-': [0, Math.PI / 2], 'y+': [Math.PI / 2, 0] };
  const estaticas = [];
  const plano = (n, w, h, x, y, z, dir = 'z+', op = {}, quieto = true) => {
    const p = B.MeshBuilder.CreatePlane(n, { width: w, height: h }, scene);
    p.position.set(x, y, z); const [rx, ry] = ROT[dir]; p.rotation.set(rx, ry, 0);
    p.material = op.material || mat(n, op); p.isPickable = false; if (quieto) estaticas.push(p); return p;
  };
  const caja = (nombre, w, h, d, x, y, z, m) => {
    const b = B.MeshBuilder.CreateBox(nombre, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z); b.material = m; b.isPickable = false; estaticas.push(b); return b;
  };
  const brillan = [];   // lo que pasa por el glow (neón)

  /* ---------- el cuarto ---------- */
  const ANCHO = 16, FONDO = -7.2, FRENTE = 7;
  // piso de concreto
  const piso = B.MeshBuilder.CreateGround('piso', { width: ANCHO, height: FRENTE - FONDO }, scene);
  piso.position.set(0, 0, (FRENTE + FONDO) / 2); piso.material = mat('concreto', { ru: 8, rv: 7 }); piso.receiveShadows = true; estaticas.push(piso);
  // pista de baile: losas que se encienden con la música
  const LOSAS = ['losa_azul', 'losa_cian', 'losa_morada', 'losa_luz'];
  const matLosa = LOSAS.map(n => { const m = new B.StandardMaterial('pista_' + n, scene); const t = tx(n); m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new B.Color3(.25, .25, .25); m.specularColor = new B.Color3(.3, .3, .3); m.maxSimultaneousLights = NL; return m; });
  const losas = [], PX = 8, PZ = 5, L = 1.05;
  for (let i = 0; i < PX; i++) for (let k = 0; k < PZ; k++) {
    const m = B.MeshBuilder.CreateGround('losa', { width: L - .03, height: L - .03 }, scene);
    m.position.set((i - (PX - 1) / 2) * L, .012, -1.6 + k * L); m.material = matLosa[(i + k) % 4]; m.receiveShadows = true; m.isPickable = false;
    losas.push({ m, i, k }); estaticas.push(m);
  }
  // pared del fondo: el escenario «DJ CLUB»
  plano('escenario', 11.5, 7.1, 0, 3.55, FONDO + .02, 'z+', { emis: .55 });
  caja('paredF', ANCHO, 7.2, .3, 0, 3.6, FONDO - .14, mat('concreto', { ru: 6, rv: 3 }));
  // paredes laterales (3D) en tramos, con sus texturas
  const TRAMOS = ['pared_lampara', 'pared_neon', 'pared_dino', 'rejilla', 'pared_lampara', 'banner_morado', 'pared_neon'];
  for (const sg of [-1, 1]) {
    TRAMOS.forEach((n, i) => {
      const z = FONDO + 1 + i * 2, w = 2;
      const b = caja('pared', .3, 4.6, w, sg * (ANCHO / 2 + .15), 2.3, z, mat(n, { emis: n === 'banner_morado' || n === 'pared_neon' ? .45 : .12 }));
      b.receiveShadows = true;
    });
    // franja de concreto arriba y viga
    caja('vigaL', .3, 2.6, FRENTE - FONDO, sg * (ANCHO / 2 + .15), 5.9, (FRENTE + FONDO) / 2, mat('viga', { ru: 7, rv: 1 }));
  }
  // carteles en las paredes (2D)
  const carteles = [
    ['poster_dino', 1.5, 2, -1, -4.6], ['banner_dj', .8, 2.2, -1, -.6], ['banner_eq', .8, 2.2, -1, 3.4],
    ['banner_bola', .8, 2.2, 1, -4.6], ['poster_dino2', 1.1, 1.9, 1, -.6], ['banner_dj', .8, 2.2, 1, 3.4]
  ];
  for (const [n, w, h, sg, z] of carteles) plano(n, w, h, sg * (ANCHO / 2 - .02), 2.5, z, sg < 0 ? 'x+' : 'x-', { emis: .5 });
  // neones verticales (glow)
  const neones = [];
  [['neon_cian', -1, -2.6], ['neon_morado', -1, 1.4], ['neon_rosa', -1, 5.2], ['neon_rosa', 1, -2.6], ['neon_cian', 1, 1.4], ['neon_morado', 1, 5.2],
   ['neon_morado', -1, -6.4], ['neon_cian', 1, -6.4]].forEach(([n, sg, z]) => {
    const p = plano(n, .22, 2.4, sg * (ANCHO / 2 - .03), 2.2, z, sg < 0 ? 'x+' : 'x-', { emis: 1 }); neones.push(p); brillan.push(p);
  });
  // techo: viga y truss
  const techo = B.MeshBuilder.CreatePlane('techo', { width: ANCHO, height: FRENTE - FONDO }, scene);
  techo.rotation.x = -Math.PI / 2; techo.position.set(0, 7.2, (FRENTE + FONDO) / 2); techo.material = mat('franjas', { ru: 4, rv: 8, emis: .15 }); estaticas.push(techo);
  for (const z of [-2.6, 1.6, 5]) {
    const t = caja('truss', ANCHO - .6, .42, .42, 0, 4.6, z, mat('truss', { ru: 4, rv: 1, emis: .1 })); sombra(t);
  }

  /* ---------- escenario y cabina (3D) ---------- */
  const ESC_Z = -5.2, ESC_Y = .5;
  const esc = caja('escenario3d', 9.4, ESC_Y, 3.4, 0, ESC_Y / 2, ESC_Z, mat('tile_metal', { ru: 8, rv: 1 })); esc.receiveShadows = true;
  const tapaEsc = plano('ajedrez', 9.4, 3.4, 0, ESC_Y + .004, ESC_Z, 'y+', { ru: 4, rv: 2 }); tapaEsc.receiveShadows = true;
  const flechas = plano('flechas', 9.4, .26, 0, ESC_Y - .14, ESC_Z + 1.705, 'z+', { emis: .9, ru: 3, rv: 1 }); brillan.push(flechas);
  plano('rayas', 9.4, .2, 0, ESC_Y - .38, ESC_Z + 1.705, 'z+', { ru: 4, rv: 1, emis: .2 });
  plano('baranda', 2.4, .55, -3.6, ESC_Y + .28, ESC_Z + 1.6, 'z+', { alfa: true, doble: true });
  plano('baranda', 2.4, .55, 3.6, ESC_Y + .28, ESC_Z + 1.6, 'z+', { alfa: true, doble: true });
  // cabina
  const CAB_Z = -4.6, CAB_W = 3, CAB_H = .86, CAB_D = .7, TOPE = ESC_Y + CAB_H;
  const cab = caja('cabina', CAB_W, CAB_H, CAB_D, 0, ESC_Y + CAB_H / 2, CAB_Z, mat('tile_metal', { ru: 3, rv: 1 })); sombra(cab); cab.receiveShadows = true;
  const frente = plano('cabina_frente', CAB_W + .04, CAB_H, 0, ESC_Y + CAB_H / 2, CAB_Z + CAB_D / 2 + .005, 'z+', { emis: .55 }); brillan.push(frente);
  plano('cabina_tapa', CAB_W + .3, .34, 0, TOPE + .05, CAB_Z + CAB_D / 2 + .02, 'z+', { emis: .5, alfa: true });
  // tapa: tira | plato A | mezcladora | plato B | tira
  const DW = .8, MW = .5, TW = (CAB_W - 2 * DW - MW) / 2;
  const tapa = (n, w, x) => plano(n, w, CAB_D, x, TOPE + .002, CAB_Z, 'y+', { emis: .35 });
  tapa('tira_lado', TW, -CAB_W / 2 + TW / 2); tapa('deck_izq', DW, -MW / 2 - DW / 2); tapa('mezcladora', MW, 0); tapa('deck_der', DW, MW / 2 + DW / 2); tapa('tira_lado', TW, CAB_W / 2 - TW / 2);
  // vinilos que giran con cada plato (centro medido sobre la textura)
  const matVin = mat('vinilo', { alfa: true, emis: .3, spec: .35 });
  const vinilos = [-1, 1].map(sg => {
    const d = B.MeshBuilder.CreateDisc('vinilo', { radius: .342 * DW, tessellation: 20 }, scene);
    const x0 = sg < 0 ? -MW / 2 - DW : MW / 2;
    d.position.set(x0 + .442 * DW, TOPE + .012, CAB_Z + CAB_D / 2 - .477 * CAB_D); d.rotation.x = Math.PI / 2; d.material = matVin; d.isPickable = false; return d;
  });
  // bocinas (3D) y pantallas de leds
  const bocinas = [];
  for (const sg of [-1, 1]) {
    const x = sg * 2.6, z = ESC_Z - .2;
    const cuerpo = caja('bocina', .9, 1.7, .7, x, ESC_Y + .85, z, mat('tile_metal')); sombra(cuerpo); cuerpo.receiveShadows = true;
    const f = plano('bocina1', .9, 1.7, x, ESC_Y + .85, z + .355, 'z+', { spec: .2 }, false);
    const cuerpo2 = caja('bocina2c', .7, 1.0, .6, x, ESC_Y + 2.2, z, mat('tile_metal')); sombra(cuerpo2);
    const f2 = plano('bocina2', .7, 1.0, x, ESC_Y + 2.2, z + .305, 'z+', { spec: .2 }, false);
    const led = plano('tile_led', .16, 1.7, x - sg * .52, ESC_Y + .85, z + .2, 'z+', { emis: 1 }); brillan.push(led);
    bocinas.push({ f, f2, y: ESC_Y + .85, y2: ESC_Y + 2.2 });
  }
  const pantalla = plano('pantalla_eq', 3.4, .68, 0, 3.15, ESC_Z - 1.1, 'z+', { emis: .5 }); brillan.push(pantalla);
  const leds = plano('leds', 9.4, .32, 0, 4.18, -2.39, 'z+', { emis: 1, ru: 3, rv: 1 }); brillan.push(leds);

  /* ---------- mesas Dino Burgers (3D, octagonales) ---------- */
  const matMesaTapa = mat('mesa_tapa', { emis: .25, spec: .3 }), matMesaLado = mat('mesa_lado', { emis: .9, ru: 4, rv: 1 }), matPie = mat('mesa_pie', { emis: .15 });
  const mesas = [];
  [[-6.2, -1.2], [-6.2, 2.6], [6.2, -1.2], [6.2, 2.6], [-6.4, 5.4], [6.4, 5.4]].forEach(([x, z], i) => {
    const r = .62, h = .78;
    const top = B.MeshBuilder.CreateDisc('mesaT', { radius: r, tessellation: 8 }, scene); top.rotation.x = Math.PI / 2; top.rotation.y = Math.PI / 8; top.position.set(x, h + .045, z); top.material = matMesaTapa;
    const canto = B.MeshBuilder.CreateCylinder('mesaC', { diameter: 2 * r * Math.cos(Math.PI / 8) / Math.cos(Math.PI / 8), height: .09, tessellation: 8, cap: B.Mesh.NO_CAP }, scene); canto.rotation.y = Math.PI / 8; canto.position.set(x, h, z); canto.material = matMesaLado;
    const pie = B.MeshBuilder.CreateCylinder('mesaP', { diameterTop: .22, diameterBottom: .32, height: h - .05, tessellation: 8 }, scene); pie.position.set(x, (h - .05) / 2, z); pie.material = matPie;
    const base = B.MeshBuilder.CreateCylinder('mesaB', { diameterTop: .5, diameterBottom: .7, height: .1, tessellation: 8 }, scene); base.position.set(x, .05, z); base.material = matMesaLado;
    for (const m of [top, canto, pie, base]) { m.isPickable = false; sombra(m); estaticas.push(m); }
    top.receiveShadows = true; brillan.push(canto); mesas.push(top);
  });

  /* ---------- la gente (2D): de frente hacia la cabina y de espaldas hacia la sala ---------- */
  const gente = [];
  const fila = (cara, espalda, z, w, h, partes = 3, dobleCara = false) => {
    for (const [n, dir] of [[cara, 'z-'], [espalda, 'z+']]) {
      if (!n) continue;
      const m = mat(n, { alfa: true, doble: dobleCara, spec: 0 }); m.emissiveColor = new B.Color3(.18, .14, .3);
      for (let i = 0; i < partes; i++) {
        const p = B.MeshBuilder.CreatePlane('gente', { width: w / partes, height: h }, scene);
        const u0 = i / partes, u1 = (i + 1) / partes;
        // de espaldas el orden se invierte (la textura se ve desde el otro lado)
        p.setVerticesData(B.VertexBuffer.UVKind, dir === 'z-' ? [u0, 0, u1, 0, u1, 1, u0, 1] : [u0, 0, u1, 0, u1, 1, u0, 1]);
        const x = (dir === 'z-' ? -1 : 1) * ((i + .5) / partes * w - w / 2);
        p.position.set(dir === 'z-' ? -x : x, h / 2 + .02, z + (dir === 'z-' ? -.01 : .01)); p.rotation.y = ROT[dir][1];
        p.material = m; p.isPickable = false; sombra(p);
        gente.push({ p, y0: h / 2 + .02, fase: Math.random() * 6.28, k: rnd(.6, 1.2), z });
      }
    }
  };
  fila('gente2', 'gente4', -.2, 8.6, 1.5);
  fila('gente3', 'gente4', 1.3, 9.2, 1.55);
  fila('gente2', 'gente4', 2.8, 9.8, 1.6, 4);
  fila('gente1', null, 4.4, 11, 1.7, 4, true);

  /* ---------- bola disco (2D) y focos móviles con conos de luz (2D) ---------- */
  const bola = plano('bola', 1.1, 1.1, 0, 5.4, -.4, 'z+', { alfa: true, emis: .9 }, false); bola.billboardMode = B.Mesh.BILLBOARDMODE_ALL; brillan.push(bola);
  const conos = focos.map((f, i) => {
    const raiz = new B.TransformNode('cabezaFoco' + i, scene); raiz.position.set(f.x, 4.35, -2.6);
    const n = ['foco_azul', 'foco_morado', 'foco_blanco'][i];
    const cuerpo = B.MeshBuilder.CreateCylinder('focoC', { diameterTop: .26, diameterBottom: .34, height: .34, tessellation: 8 }, scene); cuerpo.parent = raiz; cuerpo.material = mat('tile_metal'); cuerpo.isPickable = false;
    const planos = [0, Math.PI / 2].map(ry => { const p = B.MeshBuilder.CreatePlane('cono', { width: 1.5, height: 4.2 }, scene); p.parent = raiz; p.position.y = -2.15; p.rotation.y = ry; p.material = mat(n, { aditivo: true }); p.isPickable = false; return p; });
    return { raiz, planos };
  });

  /* ---------- partículas: confeti y chispas ---------- */
  const texConfeti = new B.DynamicTexture('confeti', { width: 16, height: 16 }, scene, false); { const c = texConfeti.getContext(); c.fillStyle = '#fff'; c.fillRect(2, 5, 12, 6); texConfeti.update(); }
  const nConf = Math.round(900 * (Q.densidad || 1));
  const confetis = [['#c040ff', '#3ad8ff'], ['#ff4fd8', '#ffd23a']].map(([a, b]) => {
    const ps = new B.ParticleSystem('confeti', nConf, scene);
    ps.particleTexture = texConfeti; ps.emitter = V(0, 6.6, .6);
    ps.minEmitBox = V(-5, 0, -3.5); ps.maxEmitBox = V(5, 0, 3.5);
    ps.color1 = B.Color4.FromHexString(a + 'ff'); ps.color2 = B.Color4.FromHexString(b + 'ff'); ps.colorDead = new B.Color4(.2, .1, .3, 0);
    ps.minSize = .09; ps.maxSize = .17; ps.minLifeTime = 4; ps.maxLifeTime = 7;
    ps.emitRate = 10; ps.gravity = V(0, -.9, 0); ps.direction1 = V(-.6, -.2, -.6); ps.direction2 = V(.6, 0, .6);
    ps.minAngularSpeed = -6; ps.maxAngularSpeed = 6; ps.minEmitPower = .2; ps.maxEmitPower = 1;
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.updateSpeed = 1 / 60;
    ps.start(); return ps;
  });
  const chispas = new B.ParticleSystem('chispas', 120, scene);
  chispas.particleTexture = tx('estrella', true); chispas.emitter = bola; chispas.minEmitBox = V(-.6, -.6, -.6); chispas.maxEmitBox = V(.6, .6, .6);
  chispas.color1 = new B.Color4(.6, .8, 1, 1); chispas.color2 = new B.Color4(1, .5, 1, 1); chispas.colorDead = new B.Color4(0, 0, 0, 0);
  chispas.minSize = .12; chispas.maxSize = .3; chispas.minLifeTime = .2; chispas.maxLifeTime = .6; chispas.emitRate = 18;
  chispas.blendMode = B.ParticleSystem.BLENDMODE_ADD; chispas.minEmitPower = 0; chispas.maxEmitPower = .3; chispas.start();

  /* ---------- brillo: glow para los neones + bloom suave ---------- */
  let glow = null, fx = null;
  if (Q.bloom) {
    try {
      glow = new B.GlowLayer('neon', scene, { mainTextureRatio: .4, blurKernelSize: 24 });
      glow.intensity = .5; for (const m of brillan) glow.addIncludedOnlyMesh(m);
    } catch (e) { glow = null; }
  }
  try {
    fx = new B.DefaultRenderingPipeline('club', true, scene, [cam]);
    fx.samples = 1; fx.fxaaEnabled = false;   // pixel art: sin suavizar bordes
    fx.bloomEnabled = !!Q.bloom; fx.bloomThreshold = .72; fx.bloomWeight = .3; fx.bloomKernel = 48; fx.bloomScale = .5;
    fx.imageProcessingEnabled = true; fx.imageProcessing.toneMappingEnabled = false;
    fx.imageProcessing.exposure = 1.15; fx.imageProcessing.contrast = 1.12;
    fx.imageProcessing.vignetteEnabled = true; fx.imageProcessing.vignetteWeight = 1.8; fx.imageProcessing.vignetteColor = new B.Color4(.05, 0, .1, 0);
  } catch (e) { fx = null; }

  /* ---------- Buck ---------- */
  let buck = null, buckMat = null;
  cargarLoaders().then(() => B.SceneLoader.ImportMeshAsync('', 'modelos/', 'buck.glb', scene)).then(r => {
    if (!vivo) { r.meshes.forEach(m => m.dispose()); return; }
    const m = r.meshes.find(x => x.getTotalVertices && x.getTotalVertices() > 0);
    m.setParent(null); m.bakeCurrentTransformIntoVertices(); r.meshes.forEach(x => { if (x !== m) x.dispose(); });
    buck = armarBuck(m);
  }).catch(e => console.warn('Buck', e));

  function armarBuck(m) {
    // pies en el piso, centrado
    const P = m.getVerticesData(B.VertexBuffer.PositionKind), n = P.length / 3;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i * 3]); x1 = Math.max(x1, P[i * 3]); y0 = Math.min(y0, P[i * 3 + 1]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (let i = 0; i < n; i++) { P[i * 3] -= cx; P[i * 3 + 1] -= y0; P[i * 3 + 2] -= cz; }
    m.setVerticesData(B.VertexBuffer.PositionKind, P, false); m.refreshBoundingInfo();
    // ¿mira a +z? el logo de la camiseta está al frente: se busca con el color naranja… basta con la forma: las alas están atrás (z negativa)
    let atras = 0; for (let i = 0; i < n; i++) { const ax = Math.abs(P[i * 3]), y = P[i * 3 + 1]; if (ax > .45 && ax < .66 && y > .6 && y < 1.1) atras += P[i * 3 + 2]; }
    const signoZ = atras < 0 ? 1 : -1;   // alas en -z → mira a +z
    // esqueleto
    const skel = new B.Skeleton('buck', 'buck', scene);
    const hueso = (nombre, w, padre) => {
      const loc = padre ? w.subtract(padre._w) : w;
      const b = new B.Bone(nombre, skel, padre || null, B.Matrix.Translation(loc.x, loc.y, loc.z)); b._w = w; b._r = V(0, 0, 0); return b;
    };
    const raizH = hueso('raiz', V(0, 0, 0));
    const cadera = hueso('cadera', V(0, J.cadera, 0), raizH), columna = hueso('columna', V(0, J.columna, 0), cadera), pecho = hueso('pecho', V(0, J.pecho, 0), columna);
    const cuello = hueso('cuello', V(0, J.cuello, 0), pecho), cabeza = hueso('cabeza', V(0, J.cabeza, 0), cuello);
    const lado = sg => ({
      sg,
      brazo: null, ante: null, mano: null, muslo: null, pierna: null, pie: null, ala: null
    });
    const Ls = [1, -1].map(sg => {
      const o = lado(sg);
      o.brazo = hueso('brazo', V(sg * J.hombro[0], J.hombro[1], 0), pecho); o.ante = hueso('ante', V(sg * J.codo[0], J.codo[1], 0), o.brazo); o.mano = hueso('mano', V(sg * J.muneca[0], J.muneca[1], 0), o.ante);
      o.muslo = hueso('muslo', V(sg * J.muslo[0], J.muslo[1], 0), cadera); o.pierna = hueso('pierna', V(sg * J.rodilla[0], J.rodilla[1], 0), o.muslo); o.pie = hueso('pie', V(sg * J.tobillo[0], J.tobillo[1], 0), o.pierna);
      o.ala = hueso('ala', V(sg * J.ala[0], J.ala[1], signoZ * J.ala[2]), pecho);
      return o;
    });
    const idx = b => skel.bones.indexOf(b);
    const MI = new Float32Array(n * 4), MW = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2] * signoZ, ax = Math.abs(x), Lg = Ls[x > 0 ? 0 : 1], w = new Map();
      const pon = (b, k) => { if (k > 1e-3) w.set(b, (w.get(b) || 0) + k); };
      const tronco = k => {
        const a1 = sst(.66, .74, y), a2 = sst(.9, 1.0, y), a3 = sst(1.36, 1.41, y), a4 = sst(1.41, 1.47, y);
        pon(cadera, k * (1 - a1)); pon(columna, k * (a1 - a2)); pon(pecho, k * (a2 - a3)); pon(cuello, k * (a3 - a4)); pon(cabeza, k * a4);
      };
      const ala = sst(.3, .4, ax) * sst(-.1, -.17, z) * sst(.5, .58, y) * (1 - sst(1.18, 1.24, y));
      const brazo = (1 - ala) * sst(.31, .4, ax) * sst(1.13, 1.2, y);
      const pierna = (1 - ala) * (1 - sst(.52, .66, y));
      if (ala > 0) pon(Lg.ala, ala);
      if (brazo > 0) { const e = sst(.52, .62, ax), mm = sst(.73, .8, ax); pon(Lg.brazo, brazo * (1 - e)); pon(Lg.ante, brazo * (e - mm)); pon(Lg.mano, brazo * mm); }
      if (pierna > 0) { const r = sst(.25, .36, y), t = sst(.08, .14, y); pon(Lg.pie, pierna * (1 - t)); pon(Lg.pierna, pierna * (t - r)); pon(Lg.muslo, pierna * r); }
      tronco(Math.max(0, 1 - ala - brazo - pierna));
      const lista = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4); let tot = 0; lista.forEach(e => tot += e[1]);
      lista.forEach((e, k) => { MI[v * 4 + k] = idx(e[0]); MW[v * 4 + k] = e[1] / (tot || 1); });
    }
    m.setVerticesData(B.VertexBuffer.MatricesIndicesKind, MI, false, 4);
    m.setVerticesData(B.VertexBuffer.MatricesWeightsKind, MW, false, 4);
    m.skeleton = skel; m.numBoneInfluencers = 4; m.isPickable = false;
    { /* material del club: su textura, iluminado por los focos (el PBR sin entorno se veía negro) */
      const pbr = m.material, sm = new B.StandardMaterial('buckMat', scene);
      sm.diffuseTexture = pbr && (pbr.albedoTexture || pbr.baseTexture); sm.bumpTexture = pbr && pbr.bumpTexture; if (sm.bumpTexture) sm.bumpTexture.level = .6;
      if (sm.diffuseTexture) { sm.emissiveTexture = sm.diffuseTexture; sm.emissiveColor = new B.Color3(.5, .48, .55); }
      sm.specularColor = new B.Color3(.25, .25, .3); sm.specularPower = 24; sm.backFaceCulling = false; sm.maxSimultaneousLights = NL;
      m.material = sm; buckMat = sm; if (pbr) pbr.dispose(false, false);
    }
    const nodo = new B.TransformNode('buckRaiz', scene); m.parent = nodo;
    nodo.position.set(0, ESC_Y + .12, CAB_Z - CAB_D / 2 - .2);
    { const t = caja('tarima', 1.6, .12, .9, 0, ESC_Y + .06, CAB_Z - CAB_D / 2 - .4, mat('tile_rayas2', { emis: .3 })); t.receiveShadows = true; t.freezeWorldMatrix(); } nodo.rotation.y = signoZ > 0 ? 0 : Math.PI;
    sombra(m); m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true;
    /* cinemática inversa: cada mano sigue un objetivo (plato, fader, audífono, el aire…) */
    for (const L of Ls) {
      L.obj = new B.TransformNode('manoObj', scene); L.obj.parent = nodo;
      L.polo = new B.TransformNode('codoPolo', scene); L.polo.parent = nodo; L.polo.position.set(L.sg * 1.2, .9, -.7);
      L.l1 = Math.abs(J.codo[0] - J.hombro[0]); L.l2 = Math.abs(J.muneca[0] - J.codo[0]) + .06;
      L.p = V(L.sg * .5, 1.0, .4);
    }
    return { m, nodo, skel, cadera, columna, pecho, cuello, cabeza, Ls, est: {} };
  }

  /* ---------- animación de Buck ---------- */
  let gesto = 'platos', gT = 0, gDur = 4, ultimoDrop = -9, energia = 0, lenta = 0, nod = 0, latido = 0, periodo = .48, ultBeat = 0, golpeBeat = 0;
  const gira = [0, 0];
  const ang = {};
  const meta = (k, v, vel, dt) => { ang[k] = lerp(ang[k] ?? v, v, Math.min(1, dt * vel)); return ang[k]; };
  const rot = (b, x, y, z) => { b._r.set(x, y, z); b.setRotation(b._r, B.Space.LOCAL); };
  function animarBuck(dt, au, t, scr) {
    const bk = buck; if (!bk) return;
    const P = POSES[gesto] || POSES.platos, f = latido / Math.max(.25, periodo), bote = Math.pow(1 - Math.min(1, f), 2);
    // cuerpo: rebota con las rodillas, se inclina hacia los platos
    const baja = .04 + bote * .05 * (.5 + (au.bass || 0));
    bk.cadera.setPosition(V(0, J.cadera - baja, 0), B.Space.LOCAL);
    rot(bk.cadera, 0, Math.sin(t * 1.3) * .08, Math.sin(t * Math.PI / periodo) * .03);
    rot(bk.columna, meta('col', P.col, 4, dt) + bote * .05, Math.sin(t * .9) * .06, 0);
    rot(bk.pecho, .04, -Math.sin(t * 1.3) * .05, 0);
    nod = Math.max(0, nod - dt * 5); if (au.beat) nod = 1;
    rot(bk.cuello, .05 + nod * .16, Math.sin(t * .47) * .12, 0);
    rot(bk.cabeza, nod * .05, Math.sin(t * .31) * .1, meta('cabZ', P.cabezaZ || 0, 5, dt));
    for (const L of bk.Ls) {
      const sg = L.sg, der = sg > 0, o = (MANOS[gesto] || MANOS.platos)(sg);
      let x = o[0], y = o[1], z = o[2];
      if (gesto === 'scratch' && !der) z += Math.sin(t * (scr > .3 ? 20 : 13)) * .09;          // la mano sobre el disco: adelante y atrás
      if (gesto === 'scratch' && der) x += Math.sin(t * 6.5) * .07;                            // la otra con el crossfader
      if (gesto === 'fader' && der) z += Math.sin(t * 4) * .06;
      if ((gesto === 'brazo' && der) || gesto === 'manos') y += Math.sin(Math.min(1, f) * Math.PI) * .12 - bote * .08;
      if (gesto === 'platos' || (!der && gesto !== 'manos')) { x += Math.sin(t * 1.7 + sg) * .03; z += Math.cos(t * 2.1 + sg) * .03; }
      const k = Math.min(1, dt * 7); L.p.set(lerp(L.p.x, x, k), lerp(L.p.y, y, k), lerp(L.p.z, z, k));
      L.obj.position.copyFrom(L.p);
      // piernas: flexiona con el rebote
      rot(L.muslo, -baja * 3, 0, 0); rot(L.pierna, baja * 6, 0, 0); rot(L.pie, -baja * 3, 0, 0);
      // alas: zumban con los agudos, se abren en los drops
      const zumba = Math.sin(t * 60 + sg) * (.05 + (au.treble || 0) * .25 + (P.alas ? .25 : 0));
      rot(L.ala, 0, sg * (meta('alaA' + sg, P.alas ? -.5 : -.1, 4, dt) + zumba), 0);
    }
    bk.skel.computeAbsoluteMatrices(true);
    for (const L of bk.Ls) { ik(bk, L); rot(L.mano, 0, 0, L.sg * (P.puno ? -.3 : .2)); }
  }

  /* IK de dos huesos (hombro-codo-muñeca): el codo queda en el plano que marca el «polo» (afuera, abajo y atrás) */
  const qP = new B.Quaternion(), qI = new B.Quaternion(), qL = new B.Quaternion(), qW = new B.Quaternion(), vA = V(0, 0, 0), vB = V(0, 0, 0), vR = V(0, 0, 0), vE = V(0, 0, 0), vT = V(0, 0, 0), vS = V(0, 0, 0), vPo = V(0, 0, 0), vU = V(0, 0, 0), vV = V(0, 0, 0);
  function apuntar(hueso, padreRotW, dirW, sg, salidaRotW) {
    // rotación local que lleva su eje de reposo (±x) a la dirección pedida, en el marco del padre
    qI.copyFrom(padreRotW); qI.conjugateInPlace();
    dirW.rotateByQuaternionToRef(qI, vA); vA.normalize();
    vR.set(sg, 0, 0);
    B.Quaternion.FromUnitVectorsToRef(vR, vA, qL);
    hueso.setRotationQuaternion(qL, B.Space.LOCAL);
    if (salidaRotW) padreRotW.multiplyToRef(qL, salidaRotW);
  }
  function ik(bk, L) {
    const m = bk.m;
    L.brazo.getAbsolutePositionToRef(m, vS); L.obj.getAbsolutePosition().subtractToRef(vS, vT);   // vT = hombro → objetivo
    let d = vT.length(); const l1 = L.l1, l2 = L.l2; d = Math.min(l1 + l2 - .002, Math.max(Math.abs(l1 - l2) + .01, d));
    vU.copyFrom(vT).normalize();
    L.polo.getAbsolutePosition().subtractToRef(vS, vPo); vV.copyFrom(vPo).subtractInPlace(vU.scale(B.Vector3.Dot(vPo, vU))); if (vV.lengthSquared() < 1e-6) vV.set(0, -1, 0); vV.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    vE.copyFrom(vU).scaleInPlace(a).addInPlace(vV.scaleInPlace(h));              // hombro → codo
    // rotación del pecho en el mundo (sin escala)
    bk.pecho.getRotationQuaternionToRef(B.Space.WORLD, m, qP);
    apuntar(L.brazo, qP, vE, L.sg, qW);
    vB.copyFrom(vU).scaleInPlace(d).subtractInPlace(vE);                          // codo → muñeca
    apuntar(L.ante, qW, vB, L.sg, null);
  }

  /* ---------- tomas de cámara ---------- */
  const TOMAS = {
    sala:      { pos: [0, 2.7, 8.2], mira: [0, 1.7, -4.8], mov: [1.6, .3, -.8], dur: [7, 11] },
    buck:      { pos: [.8, 2.1, -3.4], mira: [0, 1.9, -5.4], mov: [-1.4, .15, .2], dur: [5, 8] },
    retrato:   { pos: [0, 2.15, -3.0], mira: [0, 1.65, -5.4], mov: [0, 0, 0], dur: [999, 999], prueba: 1 },
    platos:    { pos: [.5, 2.5, -3.7], mira: [0, 1.45, -4.6], mov: [-.9, -.1, 0], dur: [4, 7] },
    espalda:   { pos: [-.7, 2.9, -6.6], mira: [0, 1.2, 3], mov: [1.4, .1, 0], dur: [5, 8] },
    lado:      { pos: [6.2, 2.3, -1.6], mira: [0, 1.7, -4.8], mov: [-.6, .2, -1], dur: [6, 9] },
    gente:     { pos: [0, 1.35, -3.95], mira: [0, 1.3, 3.5], mov: [2, .1, 0], dur: [4, 7] },
    mesa:      { pos: [-5.2, 1.6, 4.4], mira: [0, 1.8, -4.5], mov: [.8, .2, -.6], dur: [5, 8] }
  };
  let toma = 'sala', enToma = 0, durToma = 8;
  const ponerToma = k => { toma = k; enToma = 0; durToma = rnd(...TOMAS[k].dur); };
  const camPos = V(0, 2.7, 8.2), camMira = V(0, 1.7, -4.8), tmpA = V(0, 0, 0), tmpB = V(0, 0, 0);

  /* ---------- lo que pasa en las tornamesas (si el tema DJ está activo) ---------- */
  function platos() {
    try {
      if (typeof DJ === 'undefined' || !DJ._decks) return null;
      return DJ._decks().map(d => ({ suena: !!d.playing, rate: d.P ? d.P.get('rate').value : 1 }));
    } catch (e) { return null; }
  }

  let patron = 0, tPat = 0, strobe = 0;
  function update(dt, au, t) {
    if (!vivo) return;
    const bass = au.bass || 0, lvl = au.level || 0;
    latido += dt; if (au.beat) { const d = t - ultBeat; if (d > .25 && d < 1.2) periodo += (d - periodo) * .3; ultBeat = t; latido = 0; golpeBeat = 1; }
    golpeBeat = Math.max(0, golpeBeat - dt * 4);
    // drop: el bajo sube fuerte después de un rato más tranquilo
    energia = lerp(energia, lvl, Math.min(1, dt * 4)); lenta = lerp(lenta, lvl, Math.min(1, dt * .35));
    const drop = au.beat && bass > .62 && energia > lenta + .12 && t - ultimoDrop > 8;
    if (drop) {
      ultimoDrop = t; strobe = 1;
      for (const c of confetis) c.manualEmitCount = Math.round(nConf * .5);
      gesto = 'manos'; gT = 0; gDur = periodo * 8;
      if (Math.random() < .6) ponerToma(elegir(['sala', 'buck', 'gente']));
    }
    strobe = Math.max(0, strobe - dt * 2.5);
    // tornamesas
    const pl = platos(); let scr = 0;
    vinilos.forEach((v, i) => { const p = pl && pl[i]; const vel = p ? (p.suena ? p.rate : 0) : (lvl > .02 ? 1 : 0); gira[i] += vel * dt * Math.PI * 2 * (33.3 / 60); v.rotation.y = gira[i]; if (p && p.suena && Math.abs(p.rate - 1) > .25) scr = 1; });
    // gestos de Buck
    gT += dt;
    if (scr && gesto !== 'manos') { if (gesto !== 'scratch') { gesto = 'scratch'; gT = 0; gDur = 1.2; } else gDur = Math.max(gDur, gT + .5); }
    else if (gT > gDur && au.beat) {
      const op = [['platos', 4], ['fader', 2], ['audifono', 1.5], ['brazo', energia > .35 ? 2 : .5], ['senala', 1], ['scratch', .8]];
      let s = 0; for (const o of op) s += o[1]; let r = Math.random() * s; for (const [g, w] of op) { r -= w; if (r <= 0) { gesto = g; break; } }
      gT = 0; gDur = periodo * (gesto === 'platos' ? 8 : 4) * (Math.random() < .5 ? 1 : 2);
    }
    animarBuck(dt, au, t, scr);
    // piso: cambia de patrón cada compás, brilla con el bajo
    tPat += dt; if (au.beat && tPat > periodo * 3.5) { tPat = 0; patron = (patron + 1) % 4; }
    if (au.beat) for (const L of losas) {
      const k = patron === 0 ? (L.i + L.k + Math.floor(t / periodo)) % 4 : patron === 1 ? (L.k + Math.floor(t / periodo)) % 4 : patron === 2 ? (Math.abs(L.i - 3.5) | 0) % 4 : Math.floor(Math.random() * 4);
      L.m.material = matLosa[k];
    }
    const eP = .1 + bass * .35 + golpeBeat * .2 + strobe * .3;
    for (const m of matLosa) m.emissiveColor.set(eP, eP, eP);
    pisoLuz.intensity = .5 + bass * 1.4; pisoLuz.diffuse = matLosa[patron].name.includes('morada') ? C('#c040ff') : C('#3a9cff');
    cabLuz.intensity = 2.1 + golpeBeat * .8 + strobe; contra.intensity = .6 + bass * .8;
    // focos móviles: barren el escenario y la gente; los conos 2D siguen a cada luz
    focos.forEach((f, i) => {
      const a = t * (.5 + i * .13) + f.fase, bx = Math.sin(a) * .55, bz = Math.cos(a * .7) * .45 - .05;
      f.l.direction.set(bx, -1, bz + .25); f.l.intensity = 1.6 + golpeBeat * 1.6 + strobe * 2;
      const c = conos[i]; c.raiz.rotation.set(-(bz + .25) * .75, 0, bx * .75);
      for (const p of c.planos) p.visibility = (.16 + golpeBeat * .14 + strobe * .2) * (i === 2 ? .55 : 1);
    });
    clave.intensity = .45 + strobe * .8;
    // bocinas: los conos empujan con el bajo
    for (const b of bocinas) { const s = 1 + bass * .035 + golpeBeat * .02; b.f.scaling.set(s, s, 1); b.f2.scaling.set(s, s, 1); }
    // gente: brinca al ritmo, cada grupo a su tiempo
    const fb = Math.min(1, latido / Math.max(.25, periodo));
    for (const g of gente) { const sal = Math.max(0, Math.sin((fb + g.fase * .05) * Math.PI)) * (.05 + energia * .22) * g.k; g.p.position.y = g.y0 + sal; }
    bola.rotation.z = Math.sin(t * .5) * .05; bola.scaling.setAll(1 + golpeBeat * .04);
    if (glow) glow.intensity = .4 + bass * .35 + strobe * .3;
    if (fx) fx.bloomWeight = .25 + bass * .15 + strobe * .25;
    for (const c of confetis) c.emitRate = 6 + energia * 40;
    chispas.emitRate = 10 + golpeBeat * 60;
    // cámara
    enToma += dt; if (enToma > durToma) ponerToma(elegir(Object.keys(TOMAS).filter(k => k !== toma && !TOMAS[k].prueba)));
    const T = TOMAS[toma], u = Math.min(1, enToma / durToma), uu = u * u * (3 - 2 * u);
    tmpA.set(T.pos[0] + T.mov[0] * uu, T.pos[1] + T.mov[1] * uu + golpeBeat * .015, T.pos[2] + T.mov[2] * uu);
    tmpB.set(T.mira[0], T.mira[1], T.mira[2]);
    if (enToma < dt * 1.5) { camPos.copyFrom(tmpA); camMira.copyFrom(tmpB); }
    else { B.Vector3.LerpToRef(camPos, tmpA, Math.min(1, dt * 3), camPos); B.Vector3.LerpToRef(camMira, tmpB, Math.min(1, dt * 3), camMira); }
    cam.position.copyFrom(camPos); cam.setTarget(camMira);
  }

  // lo que no se mueve no se recalcula
  for (const m of estaticas) { m.freezeWorldMatrix(); }
  scene.blockMaterialDirtyMechanism = false;

  /* ---------- dibujar con resolución adaptable ---------- */
  let escalaHW = 1, ventanaT = performance.now(), ventanaN = 0, malas = 0, buenas = 0, ultimoCambio = 0;
  const ESCALONES = [1, 1.25, 1.5, 2];
  function dibujar(w, h) {
    if (canvas.width !== w || canvas.height !== h) engine.setSize(w, h, true);
    ventanaN++;
    const ahora = performance.now();
    if (ahora - ventanaT > 2000) {
      const fps = ventanaN * 1000 / (ahora - ventanaT); ventanaT = ahora; ventanaN = 0;
      if (fps < 40) { malas++; buenas = 0; } else if (fps > 57) { buenas++; malas = 0; } else malas = buenas = 0;
      const k = ESCALONES.indexOf(escalaHW);
      if (ahora - ultimoCambio > 8000) {
        let nueva = escalaHW;
        if (malas >= 2 && k < ESCALONES.length - 1) nueva = ESCALONES[k + 1]; else if (buenas >= 5 && k > 0) nueva = ESCALONES[k - 1];
        if (nueva !== escalaHW) { escalaHW = nueva; engine.setHardwareScalingLevel(escalaHW); ultimoCambio = ahora; malas = buenas = 0; }
      }
    }
    scene.render();
    return canvas;
  }
  return {
    nativo: true, motor: 'babylon', ao: null,
    get listo() { return !!buck; },
    get _scene() { return scene; },
    set toma(k) { ponerToma(typeof k === 'string' ? k : Object.keys(TOMAS)[k % 7]); }, get toma() { return toma + ':' + enToma.toFixed(1); }, set _enToma(v) { enToma = v; },
    set _gesto(g) { gesto = g; gT = 0; gDur = 999; }, get _gesto() { return gesto; },
    get _buck() { if (!buck) return null; buck.m.refreshBoundingInfo(true); const P = buck.m.getVerticesData(B.VertexBuffer.PositionKind); const extra = { v: [...P.slice(0, 6)].map(v => +v.toFixed(3)), esc: buck.m.scaling.asArray(), abs: buck.m.absolutePosition.asArray(), vis: buck.m.isVisible, en: buck.m.isEnabled(), mat: buck.m.material && buck.m.material.getClassName(), alpha: buck.m.material && buck.m.material.alpha, act: scene.getActiveMeshes().data.includes(buck.m) }; const bi = buck.m.getBoundingInfo().boundingBox; return { min: bi.minimumWorld.asArray().map(v => +v.toFixed(2)), max: bi.maximumWorld.asArray().map(v => +v.toFixed(2)), nodo: buck.nodo.position.asArray(), rot: buck.nodo.rotation.y, huesos: buck.skel.bones.length, mano: buck.Ls[0].mano.getAbsolutePosition(buck.m).asArray().map(v => +v.toFixed(2)), cab: buck.cabeza.getAbsolutePosition(buck.m).asArray().map(v => +v.toFixed(2)), ...extra }; },
    set _rojo(v) { if (buckMat) { buckMat.disableLighting = !!v; buckMat.emissiveColor = v ? new B.Color3(1, 0, 0) : new B.Color3(.22, .2, .3); buckMat.emissiveTexture = v ? null : buckMat.diffuseTexture; } },
    get _mat() { const m = buck.m; return { w: [...m.getWorldMatrix().m].map(v => +v.toFixed(3)), rq: m.rotationQuaternion && m.rotationQuaternion.asArray(), pos: m.position.asArray(), frozen: m.isWorldMatrixFrozen, nodoW: [...buck.nodo.getWorldMatrix().m].map(v => +v.toFixed(3)), bake: m.getVerticesData(B.VertexBuffer.PositionKind).slice(0, 3) }; },
    get _diag() { if (!buck) return null; const m = buck.m, vb = m.getVertexBuffer(B.VertexBuffer.PositionKind); return { cls: m.getClassName(), ind: m.getTotalIndices(), sub: m.subMeshes && m.subMeshes.length, vtx: m.getTotalVertices(), listo: m.isReady(true), matListo: m.material && m.material.isReady(m), tipo: vb && vb.type, norm: vb && vb.normalized, tam: vb && vb.byteStride, inst: m.hasThinInstances, kinds: m.getVerticesDataKinds(), lay: m.layerMask, grupo: m.renderingGroupId, vis: m.visibility, ruta: m.parent && m.parent.name, worldPos: m.getAbsolutePosition().asArray() }; },
    _prueba(k) { const m = buck.m; if (k & 1) { m.skeleton = null; m.removeVerticesData(B.VertexBuffer.MatricesIndicesKind); m.removeVerticesData(B.VertexBuffer.MatricesWeightsKind); } if (k & 2) { const r = new B.StandardMaterial('r', scene); r.emissiveColor = new B.Color3(1, 0, 0); r.disableLighting = true; m.material = r; } if (k & 4) { buck.nodo.position.set(0, 0, 1); } if (k & 8) { m.parent = null; m.position.set(0, 0, 1); } if (k & 16) { const b = B.MeshBuilder.CreateBox('sonda', { size: .4 }, scene); b.position.set(0, 1.6, -5.42); const r = new B.StandardMaterial('r2', scene); r.emissiveColor = new B.Color3(0, 1, 0); r.disableLighting = true; b.material = r; } return 'ok'; },
    set _oculto(v) { if (buck) buck.m.isVisible = !v; },
    get _quien() { const r = scene.pick(engine.getRenderWidth() / 2, engine.getRenderHeight() / 2, m => true, false, cam); return r && r.pickedMesh ? r.pickedMesh.name + '@' + r.distance.toFixed(2) : null; },
    set _sinHuesos(v) { if (buck) buck.m.skeleton = v ? null : buck.skel; },
    _drop() { ultimoDrop = -99; lenta = 0; },
    get mundo() { return 'DJ Club'; }, get mundoClave() { return 'buck'; }, get clima() { return 'despejado'; },
    setColores() {}, irMapa() {}, onTrack() {},
    _info() { return { motor: 'Babylon.js ' + B.Engine.Version + ' (nativo)', fps: Math.round(engine.getFps()), mallas: scene.getActiveMeshes().length, escala: escalaHW, buck: !!buck, gesto }; },
    update, dibujar,
    dispose() { vivo = false; try { scene.dispose(); engine.dispose(); } catch (e) {} }
  };
}

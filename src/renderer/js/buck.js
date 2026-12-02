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
const TX = n => n.includes('/') ? 'modelos/' + n + '.png' : 'modelos/buck/' + n + '.png';   /* 'playa/…' = texturas de la playa */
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

export function crearBuck({ Q, mapa = 'club' }) {
  const PLAYA = mapa === 'playa';   /* mismo visualizador, otro lugar: el club (noche) o la playa (día, Frutiger Aero) */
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
  const cam = new B.FreeCamera('cam', V(0, 2.6, 8), scene); cam.minZ = .05; cam.maxZ = PLAYA ? 400 : 80; cam.fov = .85; cam.inputs.clear();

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
  if (PLAYA) {   /* de día: cielo, sol que viene de atrás del escenario (sobre el mar) y rebote de la arena */
    amb.intensity = 1.05; amb.diffuse = C('#cfeaff'); amb.groundColor = C('#e8d2a0');
    clave.direction = V(.35, -.75, .55).normalize(); clave.position = V(-8, 18, -16); clave.intensity = 1.35; clave.diffuse = C('#fff3dc'); clave.specular = C('#ffffff');
    for (const f of focos) { f.l.intensity = 1.2; f.l.range = 12; }
    pisoLuz.intensity = .2; contra.diffuse = C('#7fe8ff');
  }
  const CLAVE0 = PLAYA ? 1.35 : .4, NIEBLA = PLAYA ? [.0035, .002] : [.03, .012];
  let sombras = null;
  if (Q.sombras) {
    sombras = new B.ShadowGenerator(Math.min(1024, Q.sombras), clave);
    sombras.usePercentageCloserFiltering = true; sombras.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
    sombras.bias = .002; sombras.normalBias = .02; sombras.darkness = .35;
    clave.autoUpdateExtends = false; clave.shadowMinZ = 1; clave.shadowMaxZ = 30;
    const E = PLAYA ? 16 : 9; clave.orthoLeft = -E; clave.orthoRight = E; clave.orthoTop = E; clave.orthoBottom = -E; if (PLAYA) clave.shadowMaxZ = 50;
  }
  const sombra = m => { if (sombras) sombras.addShadowCaster(m, false); };

  /* ---------- texturas (pixel art: sin suavizar) ---------- */
  const texs = {};
  const tx = (n, alfa = false, ru = 1, rv = 1) => {
    const k = n + ru + 'x' + rv; if (texs[k]) return texs[k];
    const t = new B.Texture(TX(n), scene, false, true, n.startsWith('playa/') ? B.Texture.TRILINEAR_SAMPLINGMODE : B.Texture.NEAREST_NEAREST_MIPLINEAR);   /* la playa es pintada: suave; el club es pixel art: nítido */
    t.anisotropicFilteringLevel = 4; t.hasAlpha = alfa;
    if (ru !== 1 || rv !== 1) { t.uScale = ru; t.vScale = rv; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; }
    else t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    return (texs[k] = t);
  };
  const mats = {}, pulsan = [];
  const mat = (n, { alfa = false, emis = 0, ru = 1, rv = 1, aditivo = false, doble = false, spec = .08 } = {}) => {
    const k = [n, alfa, emis, ru, rv, aditivo, doble].join('|'); if (mats[k]) return mats[k];
    const m = new B.StandardMaterial(n, scene), t = tx(n, alfa || aditivo, ru, rv);
    m.diffuseTexture = t; m.specularColor = new B.Color3(spec, spec, spec); m.maxSimultaneousLights = NL;
    if (emis) { m.emissiveTexture = t; m.emissiveColor = new B.Color3(emis, emis, emis); pulsan.push({ m, base: emis, i: pulsan.length, neon: n.startsWith('neon') || n === 'leds' || n === 'flechas' || n === 'tile_led' || n === 'mesa_lado' }); }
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

  const matLosa = [], losas = [], gente = [];
  if (!PLAYA) {
  /* ---------- el cuarto ---------- */
  const ANCHO = 16, FONDO = -7.2, FRENTE = 7;
  // piso de concreto
  const piso = B.MeshBuilder.CreateGround('piso', { width: ANCHO, height: FRENTE - FONDO }, scene);
  piso.position.set(0, 0, (FRENTE + FONDO) / 2); piso.material = mat('concreto', { ru: 8, rv: 7 }); piso.receiveShadows = true; estaticas.push(piso);
  // pista de baile: losas que se encienden con la música
  const LOSAS = ['losa_azul', 'losa_cian', 'losa_morada', 'losa_luz'];
  matLosa.push(...LOSAS.map(n => { const m = new B.StandardMaterial('pista_' + n, scene); const t = tx(n); m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new B.Color3(.25, .25, .25); m.specularColor = new B.Color3(.3, .3, .3); m.maxSimultaneousLights = NL; return m; }));
  const PX = 8, PZ = 5, L = 1.05;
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

  }   /* fin del cuarto */

  /* ---------- escenario y cabina (3D) ---------- */
  const ESC_Z = -5.2, ESC_Y = .5;
  const blancoAero = (() => { const m = new B.StandardMaterial('aeroBlanco', scene); m.diffuseColor = C('#f4fbff'); m.specularColor = C('#ffffff'); m.specularPower = 64; m.emissiveColor = C('#9fd6ff').scale(.25); m.maxSimultaneousLights = NL; return m; })();
  const esc = caja('escenario3d', 9.4, ESC_Y, 3.4, 0, ESC_Y / 2, ESC_Z, PLAYA ? blancoAero : mat('tile_metal', { ru: 8, rv: 1 })); esc.receiveShadows = true;
  const tapaEsc = plano(PLAYA ? 'playa/agua_b1' : 'ajedrez', 9.4, 3.4, 0, ESC_Y + .004, ESC_Z, 'y+', PLAYA ? { ru: 3, rv: 1, emis: .45, spec: .9 } : { ru: 4, rv: 2 }); tapaEsc.receiveShadows = true;
  if (PLAYA) { const tira = plano('playa/agua_d3', 9.4, .3, 0, ESC_Y - .15, ESC_Z + 1.705, 'z+', { emis: .9, ru: 4, rv: 1 }); brillan.push(tira); }
  else {
    const flechas = plano('flechas', 9.4, .26, 0, ESC_Y - .14, ESC_Z + 1.705, 'z+', { emis: .9, ru: 3, rv: 1 }); brillan.push(flechas);
    plano('rayas', 9.4, .2, 0, ESC_Y - .38, ESC_Z + 1.705, 'z+', { ru: 4, rv: 1, emis: .2 });
    plano('baranda', 2.4, .55, -3.6, ESC_Y + .28, ESC_Z + 1.6, 'z+', { alfa: true, doble: true });
    plano('baranda', 2.4, .55, 3.6, ESC_Y + .28, ESC_Z + 1.6, 'z+', { alfa: true, doble: true });
  }
  // cabina
  const CAB_Z = -4.6, CAB_W = 3, CAB_H = .86, CAB_D = .7, TOPE = ESC_Y + CAB_H;
  const cab = caja('cabina', CAB_W, CAB_H, CAB_D, 0, ESC_Y + CAB_H / 2, CAB_Z, PLAYA ? blancoAero : mat('tile_metal', { ru: 3, rv: 1 })); sombra(cab); cab.receiveShadows = true;
  const frente = PLAYA ? plano('playa/logo_tropical', CAB_W * .78, CAB_H * .78, 0, ESC_Y + CAB_H / 2, CAB_Z + CAB_D / 2 + .005, 'z+', { emis: .6, alfa: true }) : plano('cabina_frente', CAB_W + .04, CAB_H, 0, ESC_Y + CAB_H / 2, CAB_Z + CAB_D / 2 + .005, 'z+', { emis: .55 }); brillan.push(frente);
  if (!PLAYA) plano('cabina_tapa', CAB_W + .3, .34, 0, TOPE + .05, CAB_Z + CAB_D / 2 + .02, 'z+', { emis: .5, alfa: true });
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
  if (!PLAYA) {
  const pantalla = plano('pantalla_eq', 3.4, .68, 0, 3.15, ESC_Z - 1.1, 'z+', { emis: .5 }); brillan.push(pantalla);
  const leds = plano('leds', 9.4, .32, 0, 4.18, -2.39, 'z+', { emis: 1, ru: 3, rv: 1 }); brillan.push(leds);

  }
  /* ---------- mesas Dino Burgers (3D, octagonales) ---------- */
  if (!PLAYA) {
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

  }
  /* ---------- la gente (2D): de frente hacia la cabina y de espaldas hacia la sala ---------- */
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
  if (!PLAYA) {
  fila('gente2', 'gente4', -.2, 8.6, 1.5);
  fila('gente3', 'gente4', 1.3, 9.2, 1.55);
  fila('gente2', 'gente4', 2.8, 9.8, 1.6, 4);
  fila('gente1', null, 4.4, 11, 1.7, 4, true);
  }

  /* ---------- bola disco (2D) y focos móviles con conos de luz (2D) ---------- */
  const matSol = PLAYA ? (() => { const m = new B.StandardMaterial('sol', scene), t = tx('playa/sol2', true); m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new B.Color3(1.25, 1.2, 1.1); m.useAlphaFromDiffuseTexture = true; m.disableLighting = true; m.fogEnabled = false; m.backFaceCulling = false; m.transparencyMode = B.Material.MATERIAL_ALPHABLEND; return m; })() : null;
  const bola = PLAYA ? plano('playa/sol2', 30, 30, 26, 34, -160, 'z+', { material: matSol }, false) : plano('bola', 1.1, 1.1, 0, 5.4, -.4, 'z+', { alfa: true, emis: .9 }, false); bola.billboardMode = B.Mesh.BILLBOARDMODE_ALL; if (PLAYA) { bola.material.fogEnabled = false; bola.applyFog = false; } else brillan.push(bola);
  const conos = focos.map((f, i) => {
    const raiz = new B.TransformNode('cabezaFoco' + i, scene); raiz.position.set(f.x, 4.35, -2.6);
    const n = ['foco_azul', 'foco_morado', 'foco_blanco'][i];
    const cuerpo = B.MeshBuilder.CreateCylinder('focoC', { diameterTop: .26, diameterBottom: .34, height: .34, tessellation: 8 }, scene); cuerpo.parent = raiz; cuerpo.material = mat('tile_metal'); cuerpo.isPickable = false; if (PLAYA) cuerpo.isVisible = false;   /* en la playa no hay truss: la luz es del escenario */
    const planos = [0, Math.PI / 2].map(ry => { const p = B.MeshBuilder.CreatePlane('cono', { width: 1.5, height: 4.2 }, scene); p.parent = raiz; p.position.y = -2.15; p.rotation.y = ry; p.material = mat(n, { aditivo: true }); p.isPickable = false; return p; });
    return { raiz, planos };
  });

  /* =====================================================================
     LA PLAYA (Frutiger Aero): cielo, mar, orilla animada (tu GIF), arena,
     ciudad de cristal a lo lejos, palmeras que se mecen, choza COCO,
     sombrillas, salvavidas, tablas… y la gente bailando cada quien por su lado
  ===================================================================== */
  const animPlaya = [], disparar = {};   // cosas que se mueven con la música (se llaman en cada cuadro)
  if (PLAYA) {
    scene.clearColor = new B.Color4(.55, .8, 1, 1);
    scene.fogColor = new B.Color3(.78, .9, 1);
    const P = n => 'playa/' + n;
    const sinNiebla = m => { m.fogEnabled = false; return m; };
    // --- cielo: cilindro enorme por dentro con el panorama (espejado para que no se note la unión) ---
    { const t = new B.Texture(TX(P('cielo_pano')), scene, false, true, B.Texture.LINEAR_LINEAR_MIPLINEAR); t.wrapU = B.Texture.WRAP_ADDRESSMODE; t.wrapV = B.Texture.CLAMP_ADDRESSMODE; t.uScale = 5;   /* panorama continuo: sin líneas */
      const m = new B.StandardMaterial('cielo', scene); m.emissiveTexture = t; m.disableLighting = true; m.backFaceCulling = false; m.fogEnabled = false;
      const c = B.MeshBuilder.CreateCylinder('cielo', { diameter: 520, height: 170, tessellation: 64, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.BACKSIDE }, scene);
      c.position.y = 66; c.material = m; c.isPickable = false; c.infiniteDistance = false; estaticas.push(c);
      const tapa = B.MeshBuilder.CreateDisc('cieloArriba', { radius: 262, tessellation: 48, sideOrientation: B.Mesh.DOUBLESIDE }, scene); tapa.rotation.x = Math.PI / 2; tapa.position.y = 151;
      const mt = new B.StandardMaterial('cieloArriba', scene); mt.emissiveColor = C('#024bd2'); mt.disableLighting = true; mt.fogEnabled = false; tapa.material = mt; estaticas.push(tapa); }
    // --- mar: dos capas de agua que corren en sentidos distintos + destellos ---
    const matMar = (() => { const m = new B.StandardMaterial('mar', scene); const t = tx(P('agua_d2'), false, 60, 30); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; m.diffuseTexture = t;
      const t2 = new B.Texture(TX(P('agua_c1')), scene, false, true, B.Texture.LINEAR_LINEAR_MIPLINEAR); t2.uScale = 40; t2.vScale = 20; t2.wrapU = t2.wrapV = B.Texture.WRAP_ADDRESSMODE; m.emissiveTexture = t2; m.emissiveColor = C('#5fb8e8');
      m.specularColor = C('#ffffff'); m.specularPower = 96; m.maxSimultaneousLights = NL; return m; })();
    const mar = B.MeshBuilder.CreateGround('mar', { width: 520, height: 260 }, scene); mar.position.set(0, -.05, -11 - 130); mar.material = matMar; mar.receiveShadows = false; estaticas.push(mar);
    animPlaya.push((dt, t, I) => { const a = matMar.diffuseTexture, b = matMar.emissiveTexture; a.uOffset += dt * .004; a.vOffset += dt * (.006 + I * .01); b.uOffset -= dt * .006; b.vOffset += dt * (.003 + I * .006); matMar.emissiveColor.set(.3 + I * .15 + golpeBeat * .15, .62 + I * .12, .85); });
    // --- arena ---
    const arena = B.MeshBuilder.CreateGround('arena', { width: 300, height: 28.5 }, scene); arena.position.set(0, 0, -9 + 14.25);
    arena.material = mat(P('arena_d'), { ru: 98, rv: 9.3, spec: .05 }); arena.material.diffuseTexture.wrapU = arena.material.diffuseTexture.wrapV = B.Texture.WRAP_ADDRESSMODE; arena.receiveShadows = true; estaticas.push(arena);
    // --- la orilla: los 8 cuadros de tu GIF, a lo largo de toda la playa ---
    const orillaT = [...Array(8)].map((_, k) => { const t = new B.Texture(TX(P('orilla' + k)), scene, false, true, B.Texture.NEAREST_NEAREST_MIPLINEAR); t.hasAlpha = true; t.uScale = 24; t.vScale = -1; t.wrapU = B.Texture.MIRROR_ADDRESSMODE; return t; });   /* el agua hacia el mar, la arena hacia la playa */
    const matOrilla = new B.StandardMaterial('orilla', scene); matOrilla.diffuseTexture = orillaT[0]; matOrilla.useAlphaFromDiffuseTexture = true; matOrilla.emissiveColor = C('#3a4a55'); matOrilla.specularColor = C('#6a7a88'); matOrilla.specularPower = 48; matOrilla.maxSimultaneousLights = NL;
    const orilla = B.MeshBuilder.CreateGround('orilla', { width: 140, height: 140 / 24 * 265 / 539 }, scene); orilla.position.set(0, .02, -10.2); orilla.material = matOrilla; orilla.receiveShadows = true; estaticas.push(orilla);
    let cuadro = 0, tCuadro = 0;
    animPlaya.push((dt, t, I) => { tCuadro += dt * (1 + I * .8); if (tCuadro > .18) { tCuadro = 0; cuadro = (cuadro + 1) % 8; matOrilla.diffuseTexture = orillaT[cuadro]; } });
    // --- un estándar 2D (planito con alfa) ---
    const recorte = (n, alto, x, z, op = {}) => {
      const t = tx(P(n), true), ancho = alto * (op.asp || 1);
      const m = mats['P|' + n + (op.emis || 0)] || (() => { const mm = new B.StandardMaterial(n, scene); mm.diffuseTexture = t; mm.useAlphaFromDiffuseTexture = true; mm.transparencyMode = B.Material.MATERIAL_ALPHATEST; mm.alphaCutOff = .4; mm.backFaceCulling = false; mm.specularColor = C('#202020'); mm.maxSimultaneousLights = NL; mm.emissiveColor = new B.Color3(op.emis || .18, op.emis || .18, op.emis || .2); if (op.lejos) mm.disableLighting = true, mm.emissiveTexture = t, mm.emissiveColor = new B.Color3(1, 1, 1); return (mats['P|' + n + (op.emis || 0)] = mm); })();
      const p = B.MeshBuilder.CreatePlane(n, { width: ancho, height: alto }, scene);
      p.setPivotPoint(V(0, -alto / 2, 0)); p.position.set(x, alto / 2 + (op.y || 0), z); p.material = m; p.isPickable = false;
      if (op.mira) p.billboardMode = B.Mesh.BILLBOARDMODE_Y; else p.rotation.y = op.ry ?? Math.PI;
      if (op.sombra !== false) sombra(p); return p;
    };
    const asp = {};   // proporción ancho/alto de cada recorte (se mide al cargar)
    const medir = (n, cb) => { const im = new Image(); im.onload = () => cb(im.width / im.height); im.src = TX(P(n)); };
    const poner = (n, alto, x, z, op = {}) => medir(n, a => { if (!vivo) return; const p = recorte(n, alto, x, z, Object.assign({ asp: a }, op)); if (op.alListo) op.alListo(p); });
    // --- la ciudad de cristal a lo lejos (de los dos lados de la bahía y detrás de la gente) ---
    const EDIF = ['edif_c1', 'edif_c2', 'edif_c3', 'edif_c4', 'edif_c5', 'edif_c6', 'edif_d1', 'edif_d2', 'edif_d3', 'edif_d4', 'edif_d5', 'edif_d6', 'edif_d7', 'domo', 'ciudad_b', 'cartel_future'];
    let k = 0;
    /* los de la bahía (en el agua): giran siempre hacia la cámara para que no se vean planos */
    for (const [x0, x1, z0, z1] of [[-150, -62, -95, -35], [62, 150, -95, -35]]) {
      for (let i = 0; i < 8; i++) { const n = EDIF[k++ % EDIF.length], x = x0 + (x1 - x0) * (i + .5) / 8 + rnd(-3, 3), z = rnd(z0, z1); poner(n, rnd(24, 40), x, z, { mira: true, lejos: true, sombra: false }); }
    }
    /* la ciudad detrás de la playa: más lejos y bien plantada en su suelo */
    for (let fila = 0; fila < 2; fila++) for (let i = 0; i < 13; i++) { const n = EDIF[(k++) % EDIF.length]; poner(n, rnd(28, 52) + fila * 10, -132 + i * 22 + rnd(-5, 5) + fila * 11, 105 + fila * 38 + rnd(0, 14), { mira: true, lejos: true, sombra: false }); }
    // --- nubes que avanzan despacio ---
    const nubes = [];
    for (let i = 0; i < 14; i++) poner('nube' + (1 + i % 4), rnd(10, 22), rnd(-160, 160), rnd(-200, -90), { y: rnd(45, 85), mira: true, lejos: true, sombra: false, alListo: p => { p.material.fogEnabled = false; nubes.push(p); } });
    animPlaya.push((dt, t, I) => { for (const n of nubes) { n.position.x += dt * (1.2 + I * .8); if (n.position.x > 180) n.position.x = -180; } });
    // --- palmeras (dos planos cruzados para que tengan volumen) que se mecen con la música ---
    const palmas = [];
    const palma = (x, z, alto) => { const n = elegir(['palma_c1', 'palma_c2', 'palma_c3', 'palma_d1', 'palma_d2', 'palma_d3', 'palma_d4']);
      medir(n, a => { if (!vivo) return; const nodo = new B.TransformNode('palma', scene); nodo.position.set(x, 0, z);
        for (const ry of [0, Math.PI / 2]) { const p = recorte(n, alto, 0, 0, { asp: a, ry }); p.parent = nodo; }
        palmas.push({ nodo, fase: Math.random() * 6, k: rnd(.6, 1.2) }); }); };
    for (const [x, z, h] of [[-7.5, -6.8, 7.5], [7.6, -6.6, 8], [-10, -3, 6.5], [10.5, -2.5, 7], [-13, 2, 8.5], [13.5, 3, 7.5], [-12, 8, 6.5], [12, 9, 8], [-17, -5, 9], [18, -4, 9.5], [-20, 6, 8], [20, 7, 7], [-15, 13, 7.5], [16, 14, 8.5], [-25, 0, 10], [25, 1, 9]]) palma(x, z, h);
    animPlaya.push((dt, t, I) => { for (const p of palmas) { const b = Math.sin(t * .8 + p.fase) * .025 + Math.sin(compasF * Math.PI + p.fase) * (.012 + I * .035) * p.k; p.nodo.rotation.z = b; p.nodo.rotation.x = b * .4; } });
    // --- la choza COCO, salvavidas, sombrillas, camastros, tablas, letreros, rocas y flores ---
    poner('choza_coco', 5.2, 12.5, 6, { ry: Math.PI * 1.15, emis: .25 });
    poner('salvavidas', 4.2, -12.5, -5.5, { ry: Math.PI * .85 });
    poner('banderas', 3.5, 6.2, -7.4, { ry: Math.PI });
    poner('letreros', 2.2, -6.2, 9.5, { mira: true });
    poner('letrero_flecha', 1.8, 9, 12, { mira: true });
    for (const [n, x, z, h] of [['sombrilla_b', -9, 9.5, 2.6], ['sombrilla_c', 9.2, 11.5, 2.4], ['sombrilla_b', -16, 4.5, 2.6], ['sombrilla_c', 17, -1, 2.4], ['camastro_b', -8, 10.4, .9], ['camastro_d', 15.8, -.2, 1.1], ['camastro_b', 10.5, 12.2, .9]]) poner(n, h, x, z, { mira: true });
    for (const [n, x, z, h] of [['tabla1', -11, 1.5, 2], ['tabla2', -11.6, 1.2, 1.9], ['tabla3', 11.4, 0, 2.1], ['rocas_d', -15, -7.5, 2.2], ['rocas_b', 16, -7.2, 1.6], ['plantas', -8.5, -7.6, 1.8], ['arbusto_flor', 8.8, -7.4, 1.4], ['hibisco', 6.5, -7.9, .9], ['arbusto', -5.8, -7.9, 1.1], ['mesa_madera', 10.6, 8.3, 1.2]]) poner(n, h, x, z, { mira: true });
    poner('coco5', .45, 10.3, 8.4, { mira: true, y: 1.05 }); poner('bebida1', .45, 10.9, 8.2, { mira: true, y: 1.05 });
    // --- pantallas de LED a los lados del escenario (laten con la música) ---
    for (const [n, x] of [['cartel_palma', -5.6], ['cartel_future', 5.6]]) poner(n, 3.8, x, ESC_Z - .3, { ry: Math.PI, emis: .3, alListo: p => { pulsan.push({ m: p.material, base: .3, i: pulsan.length, neon: false }); } });
    // --- la gente: cada quien por su lado, bailando (no en filas) ---
    const PERS = ['p_b1', 'p_b2', 'p_b3', 'p_b4', 'p_b5', 'p_b6', 'p_c1', 'p_c2', 'p_c3', 'p_c4', 'p_c5', 'p_c6', 'p_d1', 'p_d2', 'p_d3', 'p_d4', 'p_d5', 'p_d6'];
    const lugares = []; let intentos = 0;
    while (lugares.length < PERS.length * 2 && intentos++ < 4000) { const x = rnd(-8.5, 8.5), z = rnd(-1.8, 12); if (Math.abs(x) < 1.2 && z < 0) continue; if (lugares.every(([a, b]) => Math.hypot(a - x, b - z) > 1.55)) lugares.push([x, z]); }
    lugares.forEach(([x, z], i) => { const n = PERS[i % PERS.length], alto = rnd(1.62, 1.82);
      poner(n, alto, x, z, { mira: true, alListo: p => gente.push({ p, y0: alto / 2, x0: x, fase: Math.random() * 6.28, k: rnd(.6, 1.25), z, paso: rnd(.15, .35) }) }); });
    // --- olas que revientan en la orilla (en el compás) y una pelota que brinca entre la gente ---
    const olas = [];
    for (let i = 0; i < 6; i++) poner('ola' + (1 + i % 4), 2.2, rnd(-30, 30), -11.8, { ry: Math.PI, emis: .45, sombra: false, alListo: p => { p.visibility = 0; olas.push({ p, t: -1 }); } });
    let ultOla = 0;
    animPlaya.push((dt, t, I) => { for (const o of olas) { if (o.t >= 0) { o.t += dt / (1.6 - I * .6); const u = o.t; o.p.visibility = u < .3 ? u / .3 : Math.max(0, 1 - (u - .3) / .7); o.p.scaling.set(.6 + u * .6, .4 + Math.sin(Math.min(1, u) * Math.PI) * .9, 1); if (u >= 1) { o.t = -1; o.p.visibility = 0; } } }
      if (nBeat !== ultOla && nBeat % (I > .7 ? 2 : 4) === 0) { ultOla = nBeat; const o = olas.find(q => q.t < 0); if (o) { o.t = 0; o.p.position.x = rnd(-30, 30); } } });
    poner('pelota', .55, 0, 4, { mira: true, alListo: p => { const pel = { p, x: 0, z: 4, vx: .9, vz: .6 };
      animPlaya.push((dt, t, I) => { pel.x += pel.vx * dt; pel.z += pel.vz * dt; if (Math.abs(pel.x) > 7) pel.vx *= -1; if (pel.z < -1 || pel.z > 11) pel.vz *= -1;
        const alt = Math.abs(Math.sin(compasF * Math.PI)) * (.8 + I * 1.6); p.position.set(pel.x, .27 + alt, pel.z); }); } });

    /* ===== detrás de la playa: paseo, carretera con autos, estacionamiento y el suelo de la ciudad =====
       (no venían texturas para esto: se dibujan aquí mismo, limpias y en el mismo estilo Aero) */
    const lienzo = (nombre, w, h, pinta, ru = 1, rv = 1) => { const t = new B.DynamicTexture(nombre, { width: w, height: h }, scene, true); pinta(t.getContext(), w, h); t.update(); t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.uScale = ru; t.vScale = rv; t.anisotropicFilteringLevel = 8; return t; };
    const ruido = (c, w, h, base, var_, n) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const v = (Math.random() - .5) * var_; c.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } };
    const piso = (nombre, w, d, x, z, tex, spec = .05, alto = .01) => { const g = B.MeshBuilder.CreateGround(nombre, { width: w, height: d }, scene); g.position.set(x, alto, z); const m = new B.StandardMaterial(nombre, scene); m.diffuseTexture = tex; m.specularColor = new B.Color3(spec, spec, spec); m.maxSimultaneousLights = NL; g.material = m; g.receiveShadows = true; g.isPickable = false; estaticas.push(g); return g; };
    const ROAD_Z = 26;
    // pasto de la ciudad (verde Aero)
    piso('pasto', 420, 270, 0, 32.5 + 135, lienzo('pasto', 256, 256, (c, w, h) => { ruido(c, w, h, '#5fbf3a', .35, 9000); for (let i = 0; i < 2500; i++) { c.fillStyle = Math.random() < .5 ? '#7bd84a' : '#3f9a2a'; c.fillRect(Math.random() * w, Math.random() * h, 1, 3); } }, 140, 90));
    // paseo blanco junto a la arena y la banqueta del otro lado
    const banqueta = lienzo('banqueta', 256, 64, (c, w, h) => { ruido(c, w, h, '#eef4f8', .12, 2000); }, 60, 1);
    piso('paseo', 300, 2, 0, 20.5, banqueta, .2, .03); piso('banqueta2', 300, 2, 0, 31.5, banqueta, .2, .03);
    // la carretera: asfalto, orillas blancas y línea central amarilla punteada
    piso('carretera', 300, 9, 0, ROAD_Z, lienzo('asfalto', 512, 256, (c, w, h) => {
      ruido(c, w, h, '#3d4248', .25, 12000);
      c.fillStyle = '#f4f4f4'; c.fillRect(0, h * .05, w, h * .025); c.fillRect(0, h * .925, w, h * .025);
      c.fillStyle = '#ffcc22'; c.fillRect(0, h * .49, w * .55, h * .025);
    }, 37, 1), .15, .025);
    // estacionamiento con sus cajones
    const EST = { x: 27, z: 41, w: 26, d: 15 };
    piso('estacionamiento', EST.w, EST.d, EST.x, EST.z, lienzo('cajones', 512, 300, (c, w, h) => {
      ruido(c, w, h, '#454a51', .22, 9000); c.fillStyle = '#ffffff';
      for (let i = 0; i <= 10; i++) { const x = i * w / 10; c.fillRect(x - 2, 0, 4, h * .36); c.fillRect(x - 2, h * .64, 4, h * .36); }
      c.fillRect(0, h * .355, w, 4); c.fillRect(0, h * .64, w, 4);
    }), .1, .04);
    // --- autos: el modelo de la Ruta, con material del día (los PBR sin entorno se ven negros) ---
    const autos = [];
    cargarLoaders().then(() => B.SceneLoader.LoadAssetContainerAsync('modelos/ruta/', 'mazda2.glb', scene)).then(cont => {
      if (!vivo) return;
      const pbr = cont.materials.find(m => m.albedoTexture), texAuto = pbr && pbr.albedoTexture;
      if (texAuto) { cont.textures.splice(cont.textures.indexOf(texAuto), 1); scene.addTexture(texAuto); }   /* la textura del auto pasa a la escena (se comparte entre todos) */
      const TINTES = ['#e8f4ff', '#3a9cff', '#ff4a4a', '#ffd23a', '#2fd8ff', '#7cff6a', '#ffffff', '#ff7ad0'];
      const nuevo = (x, z, ang, tinte) => {
        const inst = cont.instantiateModelsToScene(n => n, false, { doNotInstantiate: true });   /* copias reales: una «instancia» ignora su propio material */
        const raiz = new B.TransformNode('auto', scene), giro = new B.TransformNode('autoGiro', scene); giro.parent = raiz; giro.rotation.y = -Math.PI / 2;
        for (const r of inst.rootNodes) r.parent = giro;
        const sm = new B.StandardMaterial('autoDia', scene); sm.diffuseTexture = texAuto; sm.diffuseColor = new B.Color3(1.4, 1.4, 1.4); sm.specularColor = new B.Color3(.7, .7, .75); sm.specularPower = 64; sm.emissiveColor = C(tinte).scale(.34); sm.useEmissiveAsIllumination = true;   /* el modelo es negro: el color de cada auto se le suma como tono */ sm.maxSimultaneousLights = NL; sm.backFaceCulling = false;
        for (const mm of raiz.getChildMeshes()) { mm.isPickable = false; sombra(mm); mm.material = sm; mm.useVertexColors = false; }
        // a tamaño real: el modelo viene chiquito (≈1.9 m); un auto mide ≈4.3 m
        const bb = raiz.getHierarchyBoundingVectors(true), largo = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
        if (largo > .1) raiz.scaling.setAll(4.3 / largo);
        raiz.position.set(x, 0, z); raiz.rotation.y = ang;
        const bb2 = raiz.getHierarchyBoundingVectors(true); raiz.position.y -= bb2.min.y - .02;   // ruedas en el piso
        return raiz;
      };
      // circulando: dos carriles en sentidos contrarios
      for (let i = 0; i < 6; i++) { const ida = i % 2 === 0, z = ROAD_Z + (ida ? -2.2 : 2.2); const a = nuevo(rnd(-120, 120), z, ida ? Math.PI / 2 : -Math.PI / 2, TINTES[i % TINTES.length]); autos.push({ a, v: (ida ? 1 : -1) * rnd(11, 17) }); }
      // estacionados
      for (let i = 0; i < 9; i++) { const fila = i % 2, col = (i * 3 + fila) % 10; if (Math.random() < .15) continue;
        nuevo(EST.x - EST.w / 2 + (col + .5) * EST.w / 10, EST.z + (fila ? 4.6 : -4.6), fila ? Math.PI : 0, TINTES[(i + 3) % TINTES.length]); }
    }).catch(e => console.warn('autos', e));
    animPlaya.push((dt, t, I) => { for (const c of autos) { c.a.position.x += c.v * dt; if (c.a.position.x > 150) c.a.position.x = -150; else if (c.a.position.x < -150) c.a.position.x = 150; } });

    /* ===== la ballena (low poly): de vez en cuando salta al fondo y levanta agua ===== */
    const ballena = new B.TransformNode('ballena', scene); ballena.scaling.setAll(1.35);
    { const lomo = new B.StandardMaterial('ballenaLomo', scene); lomo.diffuseColor = C('#2e4d70'); lomo.specularColor = new B.Color3(.4, .45, .5); lomo.specularPower = 32; lomo.emissiveColor = C('#0f1c2c');
      const panza = new B.StandardMaterial('ballenaPanza', scene); panza.diffuseColor = C('#dbe6ee'); panza.specularColor = new B.Color3(.3, .3, .3); panza.emissiveColor = C('#2a3540');
      const pieza = (m, mat_) => { m.material = mat_; m.parent = ballena; m.isPickable = false; m.convertToFlatShadedMesh(); return m; };
      const cuerpo = pieza(B.MeshBuilder.CreateSphere('bCuerpo', { segments: 5, diameter: 1 }, scene), lomo); cuerpo.scaling.set(3.2, 2.8, 13);
      const vientre = pieza(B.MeshBuilder.CreateSphere('bPanza', { segments: 4, diameter: 1 }, scene), panza); vientre.scaling.set(2.6, 1.6, 11); vientre.position.set(0, -.75, .6);
      const cola = pieza(B.MeshBuilder.CreateCylinder('bCola', { diameterTop: .5, diameterBottom: 1.8, height: 4.5, tessellation: 6 }, scene), lomo); cola.rotation.x = Math.PI / 2; cola.position.z = -7.5;
      for (const sg of [-1, 1]) {
        const aleta = pieza(B.MeshBuilder.CreateBox('bAleta', { width: 2.8, height: .25, depth: 1.5 }, scene), lomo); aleta.position.set(sg * 1.9, 0, -9.6); aleta.rotation.y = sg * .5;
        const pec = pieza(B.MeshBuilder.CreateBox('bPec', { width: 3.2, height: .2, depth: 1 }, scene), panza); pec.position.set(sg * 2.2, -.8, 2.5); pec.rotation.set(0, sg * -.4, sg * -.5);
      }
      ballena.getChildMeshes().forEach(m => m.setEnabled(false)); }
    const splash = []; for (let i = 0; i < 2; i++) poner('salpica', 9, 0, -80, { mira: true, emis: .5, sombra: false, alListo: p => { p.visibility = 0; splash.push({ p, t: -1 }); } });
    const gotas = new B.ParticleSystem('gotas', 400, scene); gotas.particleTexture = tx(P('gota'), true); gotas.emitter = V(0, 0, -80); gotas.minEmitBox = V(-2, 0, -2); gotas.maxEmitBox = V(2, 0, 2);
    gotas.color1 = new B.Color4(1, 1, 1, 1); gotas.color2 = new B.Color4(.8, .95, 1, 1); gotas.colorDead = new B.Color4(1, 1, 1, 0); gotas.minSize = .25; gotas.maxSize = .7; gotas.minLifeTime = 1; gotas.maxLifeTime = 2;
    gotas.direction1 = V(-4, 9, -4); gotas.direction2 = V(4, 16, 4); gotas.gravity = V(0, -12, 0); gotas.minEmitPower = 1; gotas.maxEmitPower = 1.6; gotas.emitRate = 0; gotas.start();
    const salpicar = (x, z) => { const q = splash.find(o => o.t < 0) || splash[0]; if (q) { q.t = 0; q.p.position.set(x, 4.5, z); } gotas.emitter = V(x, 0, z); gotas.manualEmitCount = 260; };
    disparar.ballena = () => { proxBallena = 0; }; disparar.autos = () => autos.map(c => [c.a.position.x.toFixed(1), c.a.getChildMeshes().length, (() => { const b = c.a.getHierarchyBoundingVectors(); return b.max.subtract(b.min).asArray().map(v => +v.toFixed(2)); })()]);
    let ballenaT = -1, proxBallena = 12, bx = 0, bz = -80, bang = 0;
    animPlaya.push((dt, t, I) => {
      for (const q of splash) if (q.t >= 0) { q.t += dt / 1.8; q.p.visibility = q.t < .2 ? q.t / .2 : Math.max(0, 1 - (q.t - .2) / .8); q.p.scaling.set(.5 + q.t * .9, .4 + Math.sin(Math.min(1, q.t) * Math.PI) * 1, 1); if (q.t >= 1) { q.t = -1; q.p.visibility = 0; } }
      if (ballenaT < 0) { proxBallena -= dt; if (proxBallena <= 0) { ballenaT = 0; bx = rnd(-30, 30); bz = rnd(-75, -52); bang = (Math.random() < .5 ? 1 : -1) * Math.PI / 2 + rnd(-.3, .3); ballena.getChildMeshes().forEach(m => m.setEnabled(true)); salpicar(bx, bz); } return; }
      ballenaT += dt / 3.4; const u = ballenaT;
      const adelante = (u - .5) * 16, y = -9 + Math.sin(Math.min(1, u) * Math.PI) * 19;
      ballena.position.set(bx + Math.sin(bang) * adelante, y, bz + Math.cos(bang) * adelante);
      ballena.rotation.set(-1.15 + u * 2.1, bang, Math.sin(u * Math.PI) * .6);
      if (u > .86 && u - dt / 3.4 <= .86) salpicar(ballena.position.x, ballena.position.z);
      if (u >= 1) { ballenaT = -1; proxBallena = rnd(22, 48); ballena.getChildMeshes().forEach(m => m.setEnabled(false)); }
    });

    /* ===== avioneta (low poly) que cruza de vez en cuando jalando la manta «Tropical Paradise» ===== */
    const avion = new B.TransformNode('avioneta', scene); avion.scaling.setAll(1.4);
    { const blanco = new B.StandardMaterial('avBlanco', scene); blanco.diffuseColor = C('#f6fbff'); blanco.specularColor = C('#ffffff'); blanco.specularPower = 64; blanco.emissiveColor = C('#2a3a48');
      const azul = new B.StandardMaterial('avAzul', scene); azul.diffuseColor = C('#2a8ad8'); azul.specularColor = C('#9fd6ff'); azul.emissiveColor = C('#0c2a48');
      const pieza = (m, mat_) => { m.material = mat_; m.parent = avion; m.isPickable = false; m.convertToFlatShadedMesh(); return m; };
      const fus = pieza(B.MeshBuilder.CreateCylinder('avFus', { diameterTop: .5, diameterBottom: 1.1, height: 6.5, tessellation: 8 }, scene), blanco); fus.rotation.z = Math.PI / 2;
      const nariz = pieza(B.MeshBuilder.CreateCylinder('avNariz', { diameterTop: 0, diameterBottom: 1.1, height: 1.2, tessellation: 8 }, scene), azul); nariz.rotation.z = -Math.PI / 2; nariz.position.x = 3.8;
      pieza(B.MeshBuilder.CreateBox('avAla', { width: 1.6, height: .14, depth: 10 }, scene), azul).position.set(.6, .35, 0);
      pieza(B.MeshBuilder.CreateBox('avCola', { width: 1, height: .1, depth: 3.4 }, scene), azul).position.set(-3, .2, 0);
      const der = pieza(B.MeshBuilder.CreateBox('avDeriva', { width: 1.2, height: 1.5, depth: .12 }, scene), azul); der.position.set(-3, .9, 0);
      avion.helice = B.MeshBuilder.CreateBox('avHelice', { width: .08, height: 2.2, depth: .18 }, scene); avion.helice.parent = avion; avion.helice.position.x = 4.45; avion.helice.material = blanco;
      const cuerda = B.MeshBuilder.CreateBox('avCuerda', { width: 9, height: .04, depth: .04 }, scene); cuerda.parent = avion; cuerda.position.x = -7.8; cuerda.material = blanco;
      const manta = B.MeshBuilder.CreatePlane('avManta', { width: 14, height: 3.6, sideOrientation: B.Mesh.DOUBLESIDE }, scene); manta.parent = avion; manta.position.set(-19.5, 0, 0);
      const mm = new B.StandardMaterial('avManta', scene); const tm = tx(P('logo_tropical'), true); mm.diffuseTexture = tm; mm.emissiveTexture = tm; mm.emissiveColor = new B.Color3(.6, .6, .6); mm.useAlphaFromDiffuseTexture = true; mm.backFaceCulling = false; manta.material = mm; avion.manta = manta;
      avion.getChildMeshes().forEach(m => m.setEnabled(false)); }
    disparar.avion = () => { proxAvion = 0; }; disparar.avionMedio = () => { if (avionT < 0) { proxAvion = 0; } setTimeout(() => { avionT = .45; }, 50); };
    let avionT = -1, proxAvion = 25, avY = 45, avZ = -40, avDir = 1;
    animPlaya.push((dt, t, I) => {
      if (avionT < 0) { proxAvion -= dt; if (proxAvion <= 0) { avionT = 0; avY = rnd(22, 32); avZ = rnd(-34, -14); avDir = Math.random() < .5 ? 1 : -1; avion.getChildMeshes().forEach(m => m.setEnabled(true)); } return; }
      avionT += dt / 26; const x = (avionT * 2 - 1) * 260 * avDir;
      avion.position.set(x, avY + Math.sin(t * .7) * 1.2, avZ); avion.rotation.set(Math.sin(t * .9) * .06, avDir > 0 ? 0 : Math.PI, 0);
      avion.helice.rotation.x += dt * 60; avion.manta.rotation.x = Math.sin(t * 6) * .12;
      if (avionT >= 1) { avionT = -1; proxAvion = rnd(40, 80); avion.getChildMeshes().forEach(m => m.setEnabled(false)); }
    });
  }

  /* ---------- partículas: confeti y chispas ---------- */
  const texConfeti = new B.DynamicTexture('confeti', { width: 16, height: 16 }, scene, false); { const c = texConfeti.getContext(); c.fillStyle = '#fff'; c.fillRect(2, 5, 12, 6); texConfeti.update(); }
  const nConf = Math.round(900 * (Q.densidad || 1));
  const confetis = (PLAYA ? [['#ffffff', '#bff0ff'], ['#dff8ff', '#9fe8ff']] : [['#c040ff', '#3ad8ff'], ['#ff4fd8', '#ffd23a']]).map(([a, b]) => {
    const ps = new B.ParticleSystem('confeti', nConf, scene);
    ps.particleTexture = PLAYA ? tx('playa/burbuja', true) : texConfeti; ps.emitter = PLAYA ? V(0, .3, 4) : V(0, 6.6, .6);
    ps.minEmitBox = V(-5, 0, -3.5); ps.maxEmitBox = V(5, 0, 3.5);
    ps.color1 = B.Color4.FromHexString(a + 'ff'); ps.color2 = B.Color4.FromHexString(b + 'ff'); ps.colorDead = new B.Color4(.2, .1, .3, 0);
    ps.minSize = .09; ps.maxSize = .17; ps.minLifeTime = 4; ps.maxLifeTime = 7;
    ps.emitRate = 10; ps.gravity = V(0, -.9, 0); ps.direction1 = V(-.6, -.2, -.6); ps.direction2 = V(.6, 0, .6);
    ps.minAngularSpeed = -6; ps.maxAngularSpeed = 6; ps.minEmitPower = .2; ps.maxEmitPower = 1;
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.updateSpeed = 1 / 60;
    if (PLAYA) {   /* burbujas que suben de la arena y se mecen */
      ps.minEmitBox = V(-9, 0, -6); ps.maxEmitBox = V(9, 0, 8); ps.minSize = .12; ps.maxSize = .42; ps.gravity = V(0, .35, 0); ps.direction1 = V(-.3, .6, -.2); ps.direction2 = V(.3, 1.2, .2);
      ps.minAngularSpeed = 0; ps.maxAngularSpeed = 0; ps.minLifeTime = 3; ps.maxLifeTime = 6; ps.colorDead = new B.Color4(1, 1, 1, 0); ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    }
    ps.start(); return ps;
  });
  const chispas = new B.ParticleSystem('chispas', 120, scene);
  chispas.particleTexture = PLAYA ? tx('playa/destello') : tx('estrella', true); chispas.emitter = PLAYA ? V(0, .15, -30) : bola;
  if (PLAYA) { chispas.minEmitBox = V(-60, 0, -25); chispas.maxEmitBox = V(60, 0, 18); chispas.minSize = .6; chispas.maxSize = 1.6; } else { chispas.minEmitBox = V(-.6, -.6, -.6); chispas.maxEmitBox = V(.6, .6, .6); }
  chispas.color1 = new B.Color4(.6, .8, 1, 1); chispas.color2 = new B.Color4(1, .5, 1, 1); chispas.colorDead = new B.Color4(0, 0, 0, 0);
  if (!PLAYA) { chispas.minSize = .12; chispas.maxSize = .3; } chispas.minLifeTime = .2; chispas.maxLifeTime = .6; chispas.emitRate = 18;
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
    fx.imageProcessing.exposure = PLAYA ? 1.02 : 1.15; fx.imageProcessing.contrast = PLAYA ? 1.08 : 1.12;
    if (PLAYA) { fx.bloomThreshold = .82; fx.bloomWeight = .22; fx.imageProcessing.vignetteWeight = .8; fx.imageProcessing.vignetteColor = new B.Color4(.1, .25, .45, 0); }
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
    const I = Math.max(.22, inten), ola = Math.sin(fase * Math.PI * 2), ola2 = Math.sin(fase * Math.PI);   // fase: 0→1 en cada tiempo
    // cuerpo: rebota con las rodillas (más hondo y seco si la canción va arriba), se mece y se tuerce con el ritmo
    const baja = .035 + bote * (.04 + I * .09) * (.7 + (au.bass || 0) * .6) + ola2 * .02;
    bk.cadera.setPosition(V(Math.sin(fase * Math.PI) * 0, J.cadera - baja, 0), B.Space.LOCAL);
    const vaiven = Math.sin(compasF * Math.PI) * (.06 + I * .12);   // de lado a lado cada dos tiempos
    rot(bk.cadera, 0, vaiven, vaiven * .35);
    rot(bk.columna, meta('col', P.col, 4, dt) + bote * (.03 + I * .08), -vaiven * .6, 0);
    rot(bk.pecho, .04 + bote * I * .05, -vaiven * .4, -vaiven * .2);
    nod = Math.max(0, nod - dt * (4 + I * 4)); if (au.beat) nod = 1;
    rot(bk.cuello, .03 + nod * (.08 + I * .2), vaiven * .5, 0);
    rot(bk.cabeza, nod * (.03 + I * .06), Math.sin(t * .31) * .08, meta('cabZ', P.cabezaZ || 0, 5, dt) + vaiven * .25);
    for (const L of bk.Ls) {
      const sg = L.sg, der = sg > 0, o = (MANOS[gesto] || MANOS.platos)(sg);
      let x = o[0], y = o[1], z = o[2];
      if (gesto === 'scratch' && !der) z += Math.sin(t * (scr > .3 ? 20 : 10 + I * 8)) * .09;        // la mano sobre el disco: adelante y atrás
      if (gesto === 'scratch' && der) x += Math.sin(fase * Math.PI * 2) * .07;                         // crossfader a tiempo
      if (gesto === 'fader' && der) z += Math.sin(compasF * Math.PI) * .06;
      if ((gesto === 'brazo' && der) || gesto === 'manos') { y += ola2 * (.06 + I * .14) - bote * .08; x += sg * Math.sin(compasF * Math.PI) * .08 * I; }
      if (gesto === 'platos' || (!der && gesto !== 'manos')) { x += Math.sin(compasF * Math.PI + sg) * (.02 + I * .03); z += ola * (.015 + I * .025); y += bote * .02; }
      const k = Math.min(1, dt * (6 + I * 6)); L.p.set(lerp(L.p.x, x, k), lerp(L.p.y, y, k), lerp(L.p.z, z, k));
      L.obj.position.copyFrom(L.p);
      // piernas: flexiona con el rebote
      rot(L.muslo, -baja * 3, 0, sg * vaiven * .1); rot(L.pierna, baja * 6, 0, 0); rot(L.pie, -baja * 3, 0, 0);
      // alas: zumban más fuerte y rápido cuanto más intensa va la canción; se abren en los drops
      const zumba = Math.sin(t * (30 + I * 50) + sg) * (.03 + (au.treble || 0) * .2 + I * .15 + (P.alas ? .25 : 0));
      rot(L.ala, 0, sg * (meta('alaA' + sg, P.alas ? -.5 : -.08 - I * .15, 4, dt) + zumba), 0);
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
  const TOMAS = PLAYA ? {
    sala:      { pos: [0, 2.9, 14.5], mira: [0, 2.2, -6], mov: [2.2, .4, -1.5], dur: [7, 11] },
    buck:      { pos: [.8, 2.1, -3.4], mira: [0, 1.9, -5.4], mov: [-1.4, .15, .2], dur: [5, 8] },
    platos:    { pos: [.5, 2.5, -3.7], mira: [0, 1.45, -4.6], mov: [-.9, -.1, 0], dur: [4, 7] },
    espalda:   { pos: [0, 4.3, -8.6], mira: [0, .8, 12], mov: [1.2, .2, 0], dur: [5, 8] },
    lado:      { pos: [9, 2.4, 1.5], mira: [0, 1.8, -5.2], mov: [-1.2, .3, -1.2], dur: [6, 9] },
    gente:     { pos: [0, 1.4, -3.9], mira: [0, 1.4, 10], mov: [2.4, .1, 0], dur: [4, 7] },
    orilla:    { pos: [-4.2, 1.0, -9.7], mira: [2.5, 1.6, -5.6], mov: [2.2, .15, .2], dur: [5, 8] },
    aerea:     { pos: [-6, 13, 20], mira: [0, 0, -5], mov: [12, -2, -4], dur: [7, 10] },
    choza:     { pos: [7, 1.9, 11], mira: [0, 2, -5.5], mov: [-1.5, .2, -.5], dur: [5, 8] },
    carretera: { pos: [-3, 3.4, 18.6], mira: [14, .8, 38], mov: [9, .3, 0], dur: [5, 8] },
    mar:       { pos: [0, 2.6, -6.8], mira: [0, 6, -90], mov: [-3, .3, 0], dur: [6, 9] },
    retrato:   { pos: [0, 2.15, -3.0], mira: [0, 1.65, -5.4], mov: [0, 0, 0], dur: [999, 999], prueba: 1 }
  } : {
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
  const ponerToma = k => { toma = k; enToma = 0; durToma = rnd(...TOMAS[k].dur) * (1.25 - inten * .6); };
  const camPos = V(0, 2.7, 8.2), camMira = V(0, 1.7, -4.8), tmpA = V(0, 0, 0), tmpB = V(0, 0, 0);

  /* ---------- lo que pasa en las tornamesas (si el tema DJ está activo) ---------- */
  function platos() {
    try {
      if (typeof DJ === 'undefined' || !DJ._decks) return null;
      return DJ._decks().map(d => ({ suena: !!d.playing, rate: d.P ? d.P.get('rate').value : 1 }));
    } catch (e) { return null; }
  }

  let tEsc = 0, pico = .3, patron = 0, tPat = 0, strobe = 0, inten = .3, fase = 0, compasF = 0, nBeat = 0, paleta = 0;
  const PALETAS = [['#3ad8ff', '#c040ff', '#ffffff'], ['#ff4fd8', '#3a6cff', '#ffd23a'], ['#4affb4', '#c040ff', '#3ad8ff'], ['#ff3a3a', '#ffd23a', '#ff4fd8'], ['#3aff6a', '#3ad8ff', '#ffffff'], ['#ff8a1a', '#c040ff', '#3a6cff'], ['#ffffff', '#ff4fd8', '#3ad8ff'], ['#ffe03a', '#3affd8', '#ff3a9a']].map(p => p.map(C));
  const arco = new B.Color3(), tono = (h, s = 1, v = 1) => { B.Color3.HSVtoRGBToRef(((h % 360) + 360) % 360, s, v, arco); return arco; };
  const blancos = focos.map(f => f.l.diffuse.clone()), metaF = focos.map(() => ({ x: 0, z: 0, x0: 0, z0: 0 }));
  function update(dt, au, t) {
    if (!vivo) return;
    const bass = au.bass || 0, lvl = au.level || 0, mid = au.mid || 0, tre = au.treble || 0;
    latido += dt; if (au.beat) { const d = t - ultBeat; if (d > .25 && d < 1.2) periodo += (d - periodo) * .3; ultBeat = t; latido = 0; golpeBeat = 1; nBeat++; }
    if (latido > periodo * 1.02) { latido -= periodo; nBeat++; golpeBeat = Math.max(golpeBeat, .45); }   // si no se oye el golpe, el reloj sigue: nunca se queda quieto
    golpeBeat = Math.max(0, golpeBeat - dt * (3 + inten * 3));
    // reloj musical: fase dentro del tiempo y dentro de cada par de tiempos (sigue andando aunque falte un golpe)
    fase = Math.min(1, latido / Math.max(.25, periodo)); compasF = ((nBeat % 2) + fase);
    // intensidad de la canción (0 = tranquila, 1 = a tope): energía, bajo y si va subiendo respecto a su promedio
    energia = lerp(energia, lvl, Math.min(1, dt * 4)); tEsc += dt; lenta = lerp(lenta, lvl, Math.min(1, dt * (tEsc < 5 ? 1.5 : .35)));   // al arrancar aprende rápido el nivel de la canción
    pico = Math.max(energia, pico - dt * .02); const rel = energia / Math.max(.05, pico);
    const objI = Math.max(0, Math.min(1, energia * .35 + rel * rel * .45 + bass * .1 + (energia - lenta) * 2.5));   // respecto a la propia canción: sube en drops, baja en pausas
    inten = lerp(inten, objI, Math.min(1, dt * (objI > inten ? 2.5 : .8)));   // sube rápido, baja despacio
    const I = Math.max(.22, inten);   // un mínimo: siempre hay algo de baile y de luz
    // drop: el bajo sube fuerte después de un rato más tranquilo
    const drop = au.beat && bass > .62 && energia > lenta + .12 && t - ultimoDrop > 8;
    if (drop) {
      ultimoDrop = t; strobe = 1; paleta = (paleta + 1) % PALETAS.length;
      for (const c of confetis) c.manualEmitCount = Math.round(nConf * .5);
      gesto = 'manos'; gT = 0; gDur = periodo * 8;
      if (Math.random() < .6) ponerToma(elegir(['sala', 'buck', 'gente']));
    }
    strobe = Math.max(0, strobe - dt * 2.5);
    if (au.beat && I > .82 && nBeat % 2 === 0) strobe = Math.max(strobe, .45);   // a tope: destellos cada dos tiempos
    if (au.beat && nBeat % (I > .6 ? 8 : 16) === 0) paleta = (paleta + 1) % PALETAS.length;   // las luces cambian de color por frases
    // tornamesas
    const pl = platos(); let scr = 0;
    vinilos.forEach((v, i) => { const p = pl && pl[i]; const vel = p ? (p.suena ? p.rate : 0) : (lvl > .02 ? 1 : 0); gira[i] += vel * dt * Math.PI * 2 * (33.3 / 60); v.rotation.y = gira[i]; if (p && p.suena && Math.abs(p.rate - 1) > .25) scr = 1; });
    // gestos de Buck: tranquila → platos y audífonos; a tope → brazos arriba, más cambios
    gT += dt;
    if (scr && gesto !== 'manos') { if (gesto !== 'scratch') { gesto = 'scratch'; gT = 0; gDur = 1.2; } else gDur = Math.max(gDur, gT + .5); }
    else if (gT > gDur && au.beat) {
      const op = [['platos', 4 - I * 2.5], ['fader', 2], ['audifono', 2 - I * 1.5], ['brazo', .3 + I * 3], ['manos', I > .7 ? 1.2 : 0], ['senala', .5 + I], ['scratch', .5 + I]];
      let s = 0; for (const o of op) s += o[1]; let r = Math.random() * s; for (const [g, w] of op) { r -= w; if (r <= 0) { gesto = g; break; } }
      gT = 0; gDur = periodo * (gesto === 'platos' ? 8 : 4) * (I > .65 ? 1 : Math.random() < .5 ? 1 : 2);
    }
    animarBuck(dt, au, t, scr);
    // piso: patrón nuevo cada compás (a tope, cada tiempo); brilla con el bajo y la intensidad
    tPat += dt; if (au.beat && tPat > periodo * (I > .7 ? .9 : I > .4 ? 1.9 : 3.5)) { tPat = 0; patron = (patron + 1) % 5; }
    if (au.beat) for (const L of losas) {
      const b = nBeat, k = patron === 0 ? (L.i + L.k + b) % 4 : patron === 1 ? (L.k + b) % 4 : patron === 2 ? ((Math.abs(L.i - 3.5) | 0) + b) % 4 : patron === 3 ? ((L.i + b) % 2) * 2 + (L.k % 2) : Math.floor(Math.random() * 4);
      L.m.material = matLosa[k];
    }
    const eP = .06 + I * .2 + bass * .3 * (.5 + I) + golpeBeat * (.1 + I * .25) + strobe * .3;
    matLosa.forEach((m, j) => { const c = tono(t * (20 + I * 60) + j * 90 + nBeat * 35, .7 + I * .3); m.emissiveColor.set(eP * (.3 + c.r * 1.1), eP * (.3 + c.g * 1.1), eP * (.3 + c.b * 1.1)); });
    const pal = PALETAS[paleta];
    pisoLuz.intensity = (PLAYA ? .1 : .3) + bass * (.6 + I * 1.4) * (PLAYA ? .3 : 1) + golpeBeat * I; pisoLuz.diffuse.copyFrom(tono(t * 25 + nBeat * 30, .9));
    cabLuz.intensity = 1.8 + golpeBeat * (.4 + I * .8) + strobe; contra.intensity = .4 + bass * (.4 + I) + golpeBeat * I * .8; contra.diffuse.copyFrom(tono(t * 18 + 200 + nBeat * 20, .85));
    if (!PLAYA) { amb.diffuse.copyFrom(tono(250 + Math.sin(t * .2) * 60 + nBeat * 3, .55, 1)); amb.intensity = .5 + golpeBeat * .15 * I; } else amb.intensity = 1 + golpeBeat * .06 * I;
    cabLuz.diffuse.copyFrom(B.Color3.Lerp(C('#fff4fa'), tono(t * 20 + 300, .6), .35));
    // focos móviles: tranquila → barrido lento; a tope → saltan a otro punto en cada tiempo
    focos.forEach((f, i) => {
      const M = metaF[i], vel = .45 + I * 1.6;
      if (I > .55 && au.beat && (nBeat + i) % (I > .8 ? 1 : 2) === 0) { M.x0 = rnd(-.75, .75); M.z0 = rnd(-.5, .55); }
      const sx = Math.sin(t * vel * (.8 + i * .17) + f.fase) * .6, sz = Math.cos(t * vel * .63 + f.fase) * .45;
      const mez = sst(.45, .75, I);
      M.x = lerp(M.x, lerp(sx, M.x0, mez), Math.min(1, dt * (2 + I * 10))); M.z = lerp(M.z, lerp(sz, M.z0, mez), Math.min(1, dt * (2 + I * 10)));
      f.l.direction.set(M.x, -1, M.z + .25);
      const h = t * (20 + I * 70) + i * 120 + nBeat * (I > .5 ? 50 : 15);
      B.Color3.LerpToRef(pal[i], tono(h), .5 + I * .35, f.l.diffuse);
      const parpadeo = I > .7 ? (fase < .5 ? 1 : .25) : 1;
      f.l.intensity = (.9 + I * 1.3 + golpeBeat * (.4 + I * 1.8) + strobe * 2) * parpadeo;
      const c = conos[i]; c.raiz.rotation.set(-(M.z + .25) * .75, 0, M.x * .75);
      { const cm = c.planos[0].material; cm.emissiveColor.set(.35 + f.l.diffuse.r * .9, .35 + f.l.diffuse.g * .9, .35 + f.l.diffuse.b * .9); }
      for (const p of c.planos) p.visibility = PLAYA ? 0 : (.08 + I * .14 + golpeBeat * (.05 + I * .15) + strobe * .2) * (i === 2 ? .55 : 1) * parpadeo * (PLAYA ? .45 : 1);
    });
    clave.intensity = CLAVE0 + strobe * (PLAYA ? .35 : .9);
    // neones, carteles y leds: laten con el beat; a tope hacen persecución de luces
    for (const q of pulsan) {
      const chase = q.neon ? Math.max(0, Math.sin((fase + q.i * .21) * Math.PI * 2)) * I * .6 : 0;
      const parp = q.neon && I > .75 && tre > .5 && Math.random() < .04 ? .3 : 1;   // un parpadeo de neón de vez en cuando
      const v = q.base * (.55 + I * .35 + golpeBeat * (.15 + I * .35) + chase + strobe * .3) * parp;
      if (q.neon) { const c = tono(t * 45 + q.i * 47 + nBeat * 30, .6 + I * .3); q.m.emissiveColor.set(v * (.35 + c.r * .9), v * (.35 + c.g * .9), v * (.35 + c.b * .9)); } else q.m.emissiveColor.set(v, v, v);
    }
    // bocinas: los conos empujan con el bajo
    for (const b of bocinas) { const s = 1 + bass * (.02 + I * .04) + golpeBeat * (.01 + I * .03); b.f.scaling.set(s, s, 1); b.f2.scaling.set(s, s, 1); }
    // gente: tranquila se mece; a tope brinca en cada tiempo, cada grupo a su tiempo
    for (const g of gente) {
      const ph = fase + g.fase * .04, salto = Math.max(0, Math.sin(ph * Math.PI)) * (.04 + I * I * .3) * g.k;
      const mece = Math.sin((compasF + g.fase) * Math.PI) * (.08 + (1 - I) * .05);
      g.p.position.y = g.y0 + salto; if (g.x0 != null) g.p.position.x = g.x0 + mece * g.paso * 2; else g.p.rotation.z = mece * .12;
      const sq = 1 - Math.max(0, Math.cos(ph * Math.PI * 2)) * I * .04; g.p.scaling.y = sq;
    }
    { const c = tono(t * 30 + nBeat * 40, .8); for (const n of ['gente1', 'gente2', 'gente3', 'gente4']) { const m = mats[[n, true, 0, 1, 1, false, n === 'gente1'].join('|')]; if (m) m.emissiveColor.set(.08 + c.r * .3, .08 + c.g * .3, .1 + c.b * .3); } }
    // bola disco: gira más rápido con la intensidad
    bola.rotation.z += dt * (.2 + I * 2.2) * (PLAYA ? .05 : .3); bola.scaling.setAll(1 + golpeBeat * (.02 + I * .06));
    for (const f of animPlaya) f(dt, t, I);
    if (glow) glow.intensity = .3 + I * .3 + bass * .25 + golpeBeat * I * .3 + strobe * .3;
    if (fx) fx.bloomWeight = .2 + I * .12 + bass * .12 + strobe * .25;
    scene.fogDensity = NIEBLA[0] + (1 - I) * NIEBLA[1] + golpeBeat * I * NIEBLA[1] * .6;
    for (const c of confetis) c.emitRate = PLAYA ? 4 + I * 30 + golpeBeat * I * 40 : 3 + I * I * 70;
    chispas.emitRate = 6 + I * 25 + golpeBeat * (20 + I * 60);
    // cámara: a tope, tomas cortas que cortan en el tiempo, movimiento más rápido y un golpe en cada bombo
    enToma += dt;
    const corta = I > .6 && au.beat && nBeat % 4 === 0 && enToma > durToma * (.55 - (I - .6));
    if (enToma > durToma || corta) ponerToma(elegir(Object.keys(TOMAS).filter(k => k !== toma && !TOMAS[k].prueba)));
    const T = TOMAS[toma], u = Math.min(1, enToma / durToma), uu = u * u * (3 - 2 * u), am = .7 + I * .8;
    tmpA.set(T.pos[0] + T.mov[0] * uu * am + Math.sin(t * .7) * .1 * I, T.pos[1] + T.mov[1] * uu + golpeBeat * (.005 + I * .03), T.pos[2] + T.mov[2] * uu * am);
    tmpB.set(T.mira[0] + Math.sin(compasF * Math.PI) * .12 * I, T.mira[1] + golpeBeat * I * .03, T.mira[2]);
    if (enToma < dt * 1.5) { camPos.copyFrom(tmpA); camMira.copyFrom(tmpB); }
    else { const kk = Math.min(1, dt * (2.5 + I * 3)); B.Vector3.LerpToRef(camPos, tmpA, kk, camPos); B.Vector3.LerpToRef(camMira, tmpB, kk, camMira); }
    cam.position.copyFrom(camPos); cam.setTarget(camMira);
    cam.fov = .85 - golpeBeat * I * .035 - strobe * .02;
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
    const pix = true;   /* Buck siempre lleva su pixelado suave */
    if (pix && escalaHW !== 1) { escalaHW = 1; engine.setHardwareScalingLevel(1); }   /* con pixelado, cuadritos parejos: sin escala automática */
    if (!pix && ahora - ventanaT > 2000) {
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
    set _apunta(v) { TOMAS.prueba2 = { pos: v[0], mira: v[1], mov: [0, 0, 0], dur: [999, 999], prueba: 1 }; ponerToma('prueba2'); },
    _disparar(k) { return disparar[k] ? disparar[k]() : null; },
    get _dbg() { return { bola, scene, B, cam }; },
    get _sol() { const b = bola; return { act: scene.getActiveMeshes().data.includes(b), pos: b.absolutePosition.asArray().map(v => +v.toFixed(1)), vis: b.isVisible, en: b.isEnabled(), mat: b.material && b.material.name, alfa: b.material && b.material.alphaMode, op: !!(b.material && b.material.opacityTexture), listo: b.material && b.material.isReady(b) }; },
    get _buck() { if (!buck) return null; buck.m.refreshBoundingInfo(true); const P = buck.m.getVerticesData(B.VertexBuffer.PositionKind); const extra = { v: [...P.slice(0, 6)].map(v => +v.toFixed(3)), esc: buck.m.scaling.asArray(), abs: buck.m.absolutePosition.asArray(), vis: buck.m.isVisible, en: buck.m.isEnabled(), mat: buck.m.material && buck.m.material.getClassName(), alpha: buck.m.material && buck.m.material.alpha, act: scene.getActiveMeshes().data.includes(buck.m) }; const bi = buck.m.getBoundingInfo().boundingBox; return { min: bi.minimumWorld.asArray().map(v => +v.toFixed(2)), max: bi.maximumWorld.asArray().map(v => +v.toFixed(2)), nodo: buck.nodo.position.asArray(), rot: buck.nodo.rotation.y, huesos: buck.skel.bones.length, mano: buck.Ls[0].mano.getAbsolutePosition(buck.m).asArray().map(v => +v.toFixed(2)), cab: buck.cabeza.getAbsolutePosition(buck.m).asArray().map(v => +v.toFixed(2)), ...extra }; },
    set _rojo(v) { if (buckMat) { buckMat.disableLighting = !!v; buckMat.emissiveColor = v ? new B.Color3(1, 0, 0) : new B.Color3(.22, .2, .3); buckMat.emissiveTexture = v ? null : buckMat.diffuseTexture; } },
    get _mat() { const m = buck.m; return { w: [...m.getWorldMatrix().m].map(v => +v.toFixed(3)), rq: m.rotationQuaternion && m.rotationQuaternion.asArray(), pos: m.position.asArray(), frozen: m.isWorldMatrixFrozen, nodoW: [...buck.nodo.getWorldMatrix().m].map(v => +v.toFixed(3)), bake: m.getVerticesData(B.VertexBuffer.PositionKind).slice(0, 3) }; },
    get _diag() { if (!buck) return null; const m = buck.m, vb = m.getVertexBuffer(B.VertexBuffer.PositionKind); return { cls: m.getClassName(), ind: m.getTotalIndices(), sub: m.subMeshes && m.subMeshes.length, vtx: m.getTotalVertices(), listo: m.isReady(true), matListo: m.material && m.material.isReady(m), tipo: vb && vb.type, norm: vb && vb.normalized, tam: vb && vb.byteStride, inst: m.hasThinInstances, kinds: m.getVerticesDataKinds(), lay: m.layerMask, grupo: m.renderingGroupId, vis: m.visibility, ruta: m.parent && m.parent.name, worldPos: m.getAbsolutePosition().asArray() }; },
    _prueba(k) { const m = buck.m; if (k & 1) { m.skeleton = null; m.removeVerticesData(B.VertexBuffer.MatricesIndicesKind); m.removeVerticesData(B.VertexBuffer.MatricesWeightsKind); } if (k & 2) { const r = new B.StandardMaterial('r', scene); r.emissiveColor = new B.Color3(1, 0, 0); r.disableLighting = true; m.material = r; } if (k & 4) { buck.nodo.position.set(0, 0, 1); } if (k & 8) { m.parent = null; m.position.set(0, 0, 1); } if (k & 16) { const b = B.MeshBuilder.CreateBox('sonda', { size: .4 }, scene); b.position.set(0, 1.6, -5.42); const r = new B.StandardMaterial('r2', scene); r.emissiveColor = new B.Color3(0, 1, 0); r.disableLighting = true; b.material = r; } return 'ok'; },
    set _oculto(v) { if (buck) buck.m.isVisible = !v; },
    get _quien() { const r = scene.pick(engine.getRenderWidth() / 2, engine.getRenderHeight() / 2, m => true, false, cam); return r && r.pickedMesh ? r.pickedMesh.name + '@' + r.distance.toFixed(2) : null; },
    set _sinHuesos(v) { if (buck) buck.m.skeleton = v ? null : buck.skel; },
    _drop() { ultimoDrop = -99; lenta = 0; },
    get _inten() { return [+inten.toFixed(2), +energia.toFixed(2), +lenta.toFixed(2), +pico.toFixed(2)]; }, set _inten(v) { inten = v; },
    get mundo() { return PLAYA ? 'Playa' : 'DJ Club'; }, get mundoClave() { return PLAYA ? 'buckplaya' : 'buck'; }, get clima() { return 'despejado'; },
    setColores() {}, irMapa() {}, onTrack() {},
    _info() { return { motor: 'Babylon.js ' + B.Engine.Version + ' (nativo)', fps: Math.round(engine.getFps()), mallas: scene.getActiveMeshes().length, escala: escalaHW, buck: !!buck, gesto }; },
    update, dibujar,
    dispose() { vivo = false; try { scene.dispose(); engine.dispose(); } catch (e) {} }
  };
}

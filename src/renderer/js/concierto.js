/* =============================================================================
   Concierto de rock (visualizador exclusivo del tema Héroes de Guitarra)
   La banda (concierto-musicos.js) toca en un escenario de estadio al estilo de
   consola de 128 bits: luces con haces que barren el humo, pantalla LED, público
   que salta y levanta las manos, pirotecnia en los coros, y la letra subtitulada en
   español. Un "director" cambia de toma al compás según quién se luce.
============================================================================= */
import * as THREE from '../vendor/three.module.min.js';
import { crearBanda } from './concierto-musicos.js';
import { crearOido } from './concierto-oido.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HACES = ['#ffd84a', '#a85aff', '#ffffff', '#ffd84a', '#7a8aff', '#ffffff', '#a85aff', '#ffd84a'].map(c => new THREE.Color(c));
const COLORES_SECC = [['#3a5bff', '#9a3aff'], ['#ff3a2a', '#ffb02a'], ['#ff2a8a', '#ffd23a'], ['#ff1a1a', '#ffffff'], ['#2a7bff', '#2affd0'], ['#ffb02a', '#ff3a2a']];

function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; }

export function crearConcierto({ Q, sprite, renderer, brillo, portada }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07040c');
  scene.fog = new THREE.FogExp2('#120c22', .021);
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, .1, 300); scene.add(cam);
  const sombras = !!Q.sombras;
  const oido = crearOido();
  const banda = crearBanda({ scene, sombras });
  const PISO = banda.PISO;

  /* ---------------- reflejos (como en las consolas de la generación de Xbox 360) ----------------
     un domo oscuro con las luces del estadio y del escenario: el metal, las guitarras y el piso brillan con ellas */
  if (renderer) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#0a0818'); g.addColorStop(.45, '#2a1c4a'); g.addColorStop(.55, '#3a1a2a'); g.addColorStop(1, '#0c0808'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = ['#fff6d8', '#ffd84a', '#a85aff', '#ff3a2a'][i % 4]; x.beginPath(); x.arc(Math.random() * 512, 40 + Math.random() * 60, 2 + Math.random() * 4, 0, 7); x.fill(); }
    x.fillStyle = '#ff5a2a'; x.fillRect(180, 110, 150, 18); x.fillStyle = '#fff2c8'; for (let i = 0; i < 8; i++) x.fillRect(190 + i * 18, 70, 8, 8);
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const s2 = new THREE.Scene(); s2.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s2, 0, .1, 200).texture; pm.dispose(); t.dispose();
    scene.environmentIntensity = .7;
  }

  /* ---------------- luz general ---------------- */
  const hemi = new THREE.HemisphereLight('#6a5aa0', '#120808', .35); scene.add(hemi);
  // luz que baña al público desde el escenario (para que se vea la gente)
  const bano = new THREE.DirectionalLight('#8a7aff', .5); bano.position.set(0, 10, -2); bano.target.position.set(0, 0, 14); scene.add(bano, bano.target);
  // luces del estadio: desde atrás del público (se ven las espaldas y las gradas)
  const estadio = new THREE.DirectionalLight('#b8c4ff', 1.4); estadio.position.set(0, 26, 40); estadio.target.position.set(0, 0, 0); scene.add(estadio, estadio.target);
  const estadio2 = new THREE.HemisphereLight('#7a74c8', '#1a1420', .55); scene.add(estadio2);
  // luces principales sobre cada músico (de frente y arriba)
  const focos = {};
  for (const [n, col] of [['basas', '#fff1dc'], ['teto', '#ffd6e6'], ['pancho', '#dcffe0'], ['yayo', '#ffe2c0']]) {
    const s = new THREE.SpotLight(col, 60, 22, .38, .6, 1.6);
    const p = banda.lugar[n]; s.position.set(p.x * .7, 9, p.z + 7); s.target.position.set(p.x, p.y + 1, p.z); scene.add(s, s.target);
    if (sombras) { s.castShadow = true; s.shadow.mapSize.set(Q.sombras, Q.sombras); s.shadow.bias = -.0004; s.shadow.normalBias = .02; s.shadow.radius = 3; s.shadow.camera.near = 3; s.shadow.camera.far = 20; }
    focos[n] = s;
  }
  // contraluces de color (atrás del escenario): dibujan el contorno de la banda
  const contras = [];
  for (let i = 0; i < 3; i++) { const l = new THREE.PointLight('#ff3a2a', 28, 14, 1.6); l.position.set(-4 + i * 4, PISO + 4.5, -3.2); scene.add(l); contras.push(l); }

  /* ---------------- el escenario (texturas de DRPIELZ) ---------------- */
  const cargaTex = new THREE.TextureLoader(), TX = {};
  const tx = (n, rx = 1, ry = 1) => {
    const k = n + rx + 'x' + ry; if (TX[k]) return TX[k];
    const t = cargaTex.load('modelos/concierto/esc/' + n + '.webp'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    return TX[k] = t;
  };
  const mat = (n, rx, ry, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ map: tx(n, rx, ry), roughness: .85, metalness: 0 }, extra));
  const oscuro = new THREE.MeshStandardMaterial({ color: '#121014', roughness: .9 });
  const caja = (w, h, d, frente, resto = oscuro) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [resto, resto, resto, resto, frente, resto]);
  // tarima: piso de placa diamantada, frente de lámina con franjas de precaución
  const tarima = new THREE.Mesh(new THREE.BoxGeometry(14, PISO, 7.6), [oscuro, oscuro, mat('piso-diamante', 7, 4, { roughness: .45, metalness: .35 }), oscuro, mat('placa', 10, 1), oscuro]);
  tarima.position.set(0, PISO / 2, -.4); tarima.receiveShadow = true; scene.add(tarima);
  const franja = new THREE.Mesh(new THREE.PlaneGeometry(14, .16), mat('franjas', 30, 1)); franja.position.set(0, PISO - .1, 3.41); scene.add(franja);
  const neon = new THREE.Mesh(new THREE.BoxGeometry(14.05, .05, .05), new THREE.MeshBasicMaterial({ color: '#ff2a1a' })); neon.position.set(0, PISO + .01, 3.42); scene.add(neon);
  // piso de la arena (concreto) y valla con carteles
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('concreto', 14, 14, { roughness: .95 })); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; scene.add(suelo);
  const CARTELES = ['cartel-rock', 'cartel-metal', 'cartel-live', 'cartel-guitarra'];
  for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.05), mat(CARTELES[i % 4])); c.position.set(-6.65 + i * 1.9, .56, 4.77); scene.add(c); }
  const valla = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, .12), new THREE.MeshStandardMaterial({ color: '#2a2a30', metalness: .6, roughness: .5 })); valla.position.set(0, .55, 4.7); scene.add(valla);

  // al fondo: el gran estandarte de la calavera y dos de guitarras en llamas (con un telón rojo detrás)
  const telon = new THREE.Mesh(new THREE.PlaneGeometry(14, 8.2), mat('telon', 5, 1)); telon.position.set(0, PISO + 4.1, -4.25); scene.add(telon);
  const ondea = (m, fuerza) => { m.userData.onda = fuerza; const g = m.geometry; m.userData.base = Float32Array.from(g.attributes.position.array); return m; };
  const calavera = ondea(new THREE.Mesh(new THREE.PlaneGeometry(7.2, 6.2, 16, 12), mat('banner-calavera', 1, 1, { side: THREE.DoubleSide })), .05); calavera.position.set(0, PISO + 3.95, -4.05); scene.add(calavera);
  const lados = [-1, 1].map(s => { const b = ondea(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.85, 6, 10), mat('banner-guitarra', 1, 1, { side: THREE.DoubleSide })), .07); b.position.set(s * 4.95, PISO + 4.55, -3.75); scene.add(b); return b; });
  const telas = [calavera, ...lados];

  // estructura de truss: dos torres, el marco de arriba y las vigas a lo hondo
  const trussH = (largo) => mat('truss-h', Math.max(1, Math.round(largo / 3.2)), 1, { roughness: .5, metalness: .6 });
  const viga = (largo, alto = .55) => new THREE.Mesh(new THREE.BoxGeometry(largo, alto, alto), trussH(largo));
  const torreM = mat('truss-v', 1, 5, { roughness: .5, metalness: .6 });
  for (const s of [-1, 1]) for (const z of [1.1, -3.7]) { const t = new THREE.Mesh(new THREE.BoxGeometry(.6, 9.2, .6), torreM); t.position.set(s * 7.3, 4.6, z); scene.add(t); }
  const vigaF = viga(15.2); vigaF.position.set(0, 9.2, 1.1); scene.add(vigaF);
  const vigaA = viga(15.2); vigaA.position.set(0, 9.2, -3.7); scene.add(vigaA);
  for (const s of [-1, 1]) { const v = viga(4.8); v.rotation.y = Math.PI / 2; v.position.set(s * 7.3, 9.2, -1.3); scene.add(v); }
  const vigaM = viga(15.2, .4); vigaM.position.set(0, 8.7, -1.3); scene.add(vigaM);
  // torres de bocinas a los lados del escenario
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const b = caja(1.5, 1.25, 1, mat('bocina-2x12')); b.position.set(s * 8.4, .63 + i * 1.27, 2.4); b.rotation.y = -s * .18; scene.add(b); }
    const ch = caja(1.1, 1.3, .9, mat('bocina-chica')); ch.position.set(s * 8.4, 4.47, 2.4); ch.rotation.y = -s * .18; scene.add(ch);
    // line array colgado
    for (let i = 0; i < 5; i++) { const b = caja(1.2, .34, .8, mat('bocina-chica')); b.position.set(s * 9.1, 8.1 - i * .36, 1.4); b.rotation.set(.05 * i, -s * .2, 0); scene.add(b); }
  }
  // amplificadores Marshall detrás de Teto y Pancho, cajas de transporte junto a la batería
  const marshall = mat('amp-marshall'), cab = mat('bocina-2x12');
  for (const x of [-3.3, -2.25, 2.25, 3.3]) {
    const a = caja(1, .9, .55, cab); a.position.set(x, PISO + .45, -3.35); a.castShadow = true; scene.add(a);
    const h = caja(1, .55, .5, marshall); h.position.set(x, PISO + 1.18, -3.35); h.castShadow = true; scene.add(h);
  }
  for (const [x, z, r] of [[-2.2, -2.9, .3], [2.3, -2.6, -.2], [-5.6, -3.2, .1]]) { const c = caja(1.2, .7, .7, mat('case')); c.position.set(x, PISO + .35, z); c.rotation.y = r; scene.add(c); }
  // monitores al frente
  for (const x of [-2.4, 0, 2.4]) { const m = caja(.75, .4, .5, mat('bocina-chica')); m.position.set(x, PISO + .2, 3); m.rotation.x = -.5; scene.add(m); }
  // focos sobre el truss (como en la referencia)
  for (let i = 0; i < 8; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, .38, 10), new THREE.MeshStandardMaterial({ color: '#1a1a1a', metalness: .6 })); f.rotation.x = .9; f.position.set(-5.6 + i * 1.6, 8.75, 1.1); scene.add(f); }

  // el estadio: gradas llenas alrededor de la arena (la gente de las gradas se mueve)
  const tGrada = { value: 0 };
  const gradaMat = mat('gente1', 6, 9, { roughness: 1, emissive: '#ffffff', emissiveIntensity: .45 }); gradaMat.emissiveMap = gradaMat.map;
  gradaMat.onBeforeCompile = sh => { sh.uniforms.tG = tGrada; sh.fragmentShader = 'uniform float tG;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
    vec2 gu = vMapUv; float fila = floor(gu.y); gu.y += sin(tG * 7. + fila * 1.7 + floor(gu.x * 3.) * 2.1) * .03 * step(.5, fract(fila * .37 + .2));
    vec4 sampledDiffuseColor = texture2D(map, gu); diffuseColor *= sampledDiffuseColor;`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, gu).rgb;'); };
  gradaMat.customProgramCacheKey = () => 'grada';
  const R0 = 26, NSEG = 14;
  for (let i = 0; i < NSEG; i++) {
    // ángulo 0 = detrás del escenario: ahí no hay gradas (va el estandarte)
    const paso = Math.PI * 1.56 / (NSEG - 1), a = Math.PI * .22 + i * paso;
    const g = new THREE.Group();
    const ancho = 2 * R0 * Math.tan(paso / 2) * 1.03;
    // en el grupo: +z mira al centro de la arena; las gradas suben hacia -z
    const grada = new THREE.Mesh(new THREE.PlaneGeometry(ancho, 18), gradaMat); grada.position.set(0, 1.6 + 9 * Math.cos(.62), -9 * Math.sin(.62)); grada.rotation.x = -.62; g.add(grada);
    const muro = new THREE.Mesh(new THREE.PlaneGeometry(ancho, 1.8), mat(CARTELES[i % 4], 3, 1)); muro.position.set(0, .9, .3); g.add(muro);
    const techo = new THREE.Mesh(new THREE.BoxGeometry(ancho, .5, 5), oscuro); techo.position.set(0, 17.6, -11); g.add(techo);
    g.position.set(Math.sin(a) * -R0, 0, Math.cos(a) * -R0 + 2);
    g.lookAt(0, 0, 2); scene.add(g);
    for (let k = 0; k < 3; k++) { const s = sprite('#fff6d8', 1.8); s.position.set(rnd(-ancho / 2, ancho / 2), 17.2, -8.8); g.add(s); }
  }
  // cielo de noche y torres de luz del estadio
  { const g = new THREE.SphereGeometry(140, 24, 12), c = [], P = g.attributes.position, a = new THREE.Color('#05050f'), b = new THREE.Color('#2a1a55');
    for (let i = 0; i < P.count; i++) { const k = clamp((P.getY(i) + 10) / 90, 0, 1); const cc = b.clone().lerp(a, k); c.push(cc.r, cc.g, cc.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }))); }
  for (const [x, z] of [[-24, -14], [24, -14], [-26, 18], [26, 18]]) {
    const poste = new THREE.Mesh(new THREE.BoxGeometry(.8, 30, .8), mat('truss-v', 1, 12)); poste.position.set(x, 15, z); scene.add(poste);
    for (let i = 0; i < 6; i++) { const s = sprite('#fffbe8', 3.2); s.position.set(x + (i % 3 - 1) * 1.1, 30 + Math.floor(i / 3) * 1.1, z); scene.add(s); }
  }
  // espectacular de Guitar Player (izquierda) y pantalla con el show (derecha)
  const anuncio = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.3), new THREE.MeshBasicMaterial({ map: tx('banner-gp'), toneMapped: false }));
  anuncio.position.set(-11.6, 10.5, .5); anuncio.rotation.y = .45; scene.add(anuncio);
  const marcoA = new THREE.Mesh(new THREE.BoxGeometry(6.7, 5.6, .3), oscuro); marcoA.position.set(-11.68, 10.5, .35); marcoA.rotation.y = .45; scene.add(marcoA);
  const posteA = new THREE.Mesh(new THREE.BoxGeometry(.6, 8, .6), mat('truss-v', 1, 4)); posteA.position.set(-11.7, 4, .2); scene.add(posteA);
  const led = canvasTex(512, 224);
  const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.8), new THREE.MeshBasicMaterial({ map: led.t, toneMapped: false }));
  pantalla.position.set(11.6, 10.2, .5); pantalla.rotation.y = -.45; scene.add(pantalla);
  const marcoP = new THREE.Mesh(new THREE.BoxGeometry(6.7, 3.1, .3), oscuro); marcoP.position.set(11.68, 10.2, .35); marcoP.rotation.y = -.45; scene.add(marcoP);
  const posteP = new THREE.Mesh(new THREE.BoxGeometry(.6, 8.6, .6), mat('truss-v', 1, 4)); posteP.position.set(11.7, 4.3, .2); scene.add(posteP);

  /* ---------------- luces del show ---------------- */
  // haces de luz (cabezas móviles): conos aditivos que se desvanecen a lo largo
  const matHaz = () => new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color('#ffffff') }, op: { value: .25 } },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 col; uniform float op; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float borde = pow(abs(dot(vN, vV)), 1.6); float a = op * pow(vY, 1.8) * borde; gl_FragColor = vec4(col * a, 1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const geoHaz = new THREE.CylinderGeometry(.08, 1.7, 13, 20, 1, true); geoHaz.translate(0, -6.5, 0);   // la punta en el origen, abre hacia -y
  const cabezas = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(); g.position.set(-6.3 + i * 1.8, 8.75, .8);
    const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(.32, .38, .32), new THREE.MeshStandardMaterial({ color: '#1a1a1a' })); g.add(cuerpo);
    const haz = new THREE.Mesh(geoHaz, matHaz()); g.add(haz);
    const lente = sprite('#ffffff', 1.2); lente.position.y = -.2; g.add(lente);
    scene.add(g); cabezas.push({ g, haz, lente, fase: i * .7, lado: i < 4 ? -1 : 1 });
  }
  // luces par (fijas) atrás, que parpadean con el ritmo
  const pares = [];
  for (let i = 0; i < 12; i++) { const s = sprite('#ff3a2a', 1.4); s.position.set(-6.6 + i * 1.2, 8.35, -3.4); scene.add(s); pares.push(s); }
  // estrobos
  const estrobos = []; for (const x of [-5, 0, 5]) { const s = sprite('#ffffff', .1); s.position.set(x, 9.3, .8); scene.add(s); estrobos.push(s); }

  /* ---------------- humo ---------------- */
  const humoTex = (() => { const { c, x, t } = canvasTex(128, 128); const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return t; })();
  const humos = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: humoTex, color: '#9a8ab0', transparent: true, opacity: .16, depthWrite: false }));
    s.scale.setScalar(rnd(3, 6)); s.position.set(rnd(-7, 7), PISO + rnd(.2, 2.5), rnd(-3.5, 3)); s.userData.v = V(rnd(-.15, .15), rnd(.01, .05), rnd(-.05, .1));
    scene.add(s); humos.push(s);
  }

  // bruma sobre el público (la luz de los haces se ve en el aire)
  const brumas = [];
  for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: humoTex, color: '#8a80b8', transparent: true, opacity: .07, depthWrite: false })); s.scale.setScalar(rnd(7, 12)); s.position.set(rnd(-14, 14), rnd(2.5, 5), rnd(5, 22)); s.userData.v = rnd(-.25, .25); scene.add(s); brumas.push(s); }

  /* ---------------- pirotecnia ---------------- */
  const fuegos = [];
  for (const x of [-6.2, -3.4, 3.4, 6.2]) {
    const g = new THREE.Group(); g.position.set(x, PISO, 3.2);
    const llamas = []; for (let i = 0; i < 7; i++) { const s = sprite(i % 2 ? '#ffb02a' : '#ff4a1a', 1); s.material.opacity = 0; g.add(s); llamas.push(s); }
    const luz = new THREE.PointLight('#ff7a2a', 0, 12, 1.5); luz.position.y = 1.5; g.add(luz);
    scene.add(g); fuegos.push({ g, llamas, luz, t: 9 });
  }
  const NCH = 500, chispas = (() => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(NCH * 3), col = new Float32Array(NCH * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: .16, map: brillo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    p.userData = { vel: new Float32Array(NCH * 3), vida: new Float32Array(NCH), i: 0 }; p.frustumCulled = false; scene.add(p); return p;
  })();
  function lanzar(x, y, z, n, col, vel = 6) {
    const u = chispas.userData, P = chispas.geometry.attributes.position.array, C = chispas.geometry.attributes.color.array, c = new THREE.Color(col);
    for (let k = 0; k < n; k++) { const i = u.i++ % NCH; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; u.vel[i * 3] = rnd(-1, 1) * vel * .25; u.vel[i * 3 + 1] = rnd(.6, 1) * vel; u.vel[i * 3 + 2] = rnd(-1, 1) * vel * .25; u.vida[i] = rnd(.8, 1.6); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; }
  }
  // confeti en el primer coro grande
  const NCF = 600, confeti = (() => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(NCF * 3), col = new Float32Array(NCF * 3);
    for (let i = 0; i < NCF; i++) { pos[i * 3 + 1] = -50; const c = new THREE.Color().setHSL(Math.random(), .9, .6); col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: .09, vertexColors: true })); p.frustumCulled = false; scene.add(p); p.userData.activo = 0; return p;
  })();

  /* ---------------- el público ---------------- */
  const NP = Math.round(clamp(320 * (Q.densidad || 1), 120, 520));
  // gente con formas redondeadas: torso, cadera y piernas, cabeza con cabello, brazos con manga y puño
  const pieza = (geo, x, y, z, col, rx = 0) => { const g = (geo.index ? geo.toNonIndexed() : geo); if (rx) g.rotateX(rx); g.translate(x, y, z); const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const CIL = (r1, r2, h, n = 10) => new THREE.CylinderGeometry(r1, r2, h, n), ESF = (r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b);
  const persona = mergeGeos([
    pieza(CIL(.2, .17, .58), 0, 1.13, 0, '#ffffff'), pieza(ESF(.2, 10, 6).scale(1, .5, .8), 0, 1.41, 0, '#ffffff'),   // torso y hombros (la playera)
    pieza(CIL(.17, .16, .16), 0, .8, 0, '#2a3348'), pieza(CIL(.085, .07, .78, 8), .09, .4, 0, '#2a3348'), pieza(CIL(.085, .07, .78, 8), -.09, .4, 0, '#2a3348'),
    pieza(ESF(.08, 8, 5).scale(1, .6, 1.5), .09, .03, .04, '#151515'), pieza(ESF(.08, 8, 5).scale(1, .6, 1.5), -.09, .03, .04, '#151515')]);
  const cabezaG = mergeGeos([pieza(CIL(.06, .065, .12, 8), 0, 1.5, 0, '#e0b090'), pieza(ESF(.125, 12, 9).scale(.95, 1.08, 1), 0, 1.64, 0, '#e0b090'),
    pieza(new THREE.SphereGeometry(.132, 12, 6, 0, Math.PI * 2, 0, Math.PI * .55).scale(1, 1.05, 1.05), 0, 1.655, -.012, '#2a1a10')]);
  const brazoG = (s) => [pieza(CIL(.06, .055, .3, 8), s * .25, .15, 0, '#d8d8d8'), pieza(CIL(.05, .042, .34, 8), s * .25, .47, 0, '#e0b090'), pieza(ESF(.06, 8, 6), s * .25, .67, 0, '#e0b090')];
  const brazos = mergeGeos([...brazoG(1), ...brazoG(-1)]);
  const matGente = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .8 });
  const gente = new THREE.InstancedMesh(persona, matGente, NP), cabezasG = new THREE.InstancedMesh(cabezaG, matGente, NP), manos = new THREE.InstancedMesh(brazos, matGente, NP);
  const datos = [];
  for (let i = 0; i < NP; i++) {
    // en semicírculo frente al escenario (más gente adelante), cada quien mirando hacia la banda
    const r = 4.2 + Math.sqrt(Math.random()) * 16, ang = rnd(-1, 1) * (1.15 - r * .012), x = Math.sin(ang) * r * 1.15, z = 1.2 + Math.cos(ang) * r;
    if (z < 5.3) { i--; continue; }
    const playera = new THREE.Color().setHSL(rnd(0, 1), rnd(.15, .6), rnd(.12, .45)), piel = new THREE.Color().setHSL(.07, .4, rnd(.35, .85));
    gente.setColorAt(i, Math.random() < .35 ? new THREE.Color('#1a1a1e') : playera); cabezasG.setColorAt(i, piel.clone().lerp(new THREE.Color('#fff'), .3)); manos.setColorAt(i, piel.clone().lerp(new THREE.Color('#fff'), .3));
    datos.push({ x, z, fase: rnd(0, 1), animo: rnd(.4, 1), alto: rnd(.92, 1.08), giro: Math.atan2(-x * .85 + rnd(-1, 1), 1.2 - z) + rnd(-.15, .15), salto: 0, brazos: rnd(0, 1), cel: Math.random() < .12 });
  }
  for (const m of [gente, cabezasG, manos]) m.frustumCulled = false;   // su caja es la de una sola persona: si no, desaparecen
  scene.add(gente, cabezasG, manos);
  const celulares = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)), new THREE.PointsMaterial({ size: .1, color: '#d8ecff', map: brillo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  celulares.frustumCulled = false; scene.add(celulares);
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pp = V(), ss = V(1, 1, 1);

  /* ---------------- subtítulos (pegados a la cámara) ---------------- */
  const sub = canvasTex(1024, 168);
  const subMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, .164), new THREE.MeshBasicMaterial({ map: sub.t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  subMesh.renderOrder = 999; cam.add(subMesh);
  let subClave = '';
  function dibujarSub(s, aviso) {
    const clave = s ? s.txt + '|' + (s.k > .92) : aviso || '';
    if (clave === subClave) return; subClave = clave;
    const x = sub.x; x.clearRect(0, 0, 1024, 168);
    if (aviso && !s) { x.font = '600 26px Bahnschrift, "Arial Narrow", Arial'; x.textAlign = 'left'; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(aviso, 16, 150); sub.t.needsUpdate = true; return; }
    if (!s) { sub.t.needsUpdate = true; return; }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    let tam = 54; const txt = s.txt;
    x.font = `700 ${tam}px Bahnschrift, "Arial Narrow", Arial`;
    while (x.measureText(txt).width > 960 && tam > 26) { tam -= 2; x.font = `700 ${tam}px Bahnschrift, "Arial Narrow", Arial`; }
    x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = 'rgba(0,0,0,.9)'; x.strokeText(txt, 512, 84);
    const g = x.createLinearGradient(0, 50, 0, 118); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffd9a8'); x.fillStyle = g; x.fillText(txt, 512, 84);
    sub.t.needsUpdate = true;
  }

  /* ---------------- pantalla LED: portada, barras y el nombre del show ---------------- */
  let ledT = 0;
  function dibujarLed(t, secc, en, cols) {
    const x = led.x, W = 512, H = 224;
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, cols[0]); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // barras de la música (con lo que se separó)
    const ks = ['bombo', 'tarola', 'plat', 'bajo', 'gtr', 'voz'];
    for (let i = 0; i < 24; i++) { const k = ks[i % 6], v = oido.env(k, oido.t - i * .015); const h = v * H * .55; x.fillStyle = i % 2 ? cols[1] : cols[0]; x.globalAlpha = .55; x.fillRect(i * 21.3 + 2, H - h, 17, h); }
    x.globalAlpha = 1;
    const pt = portada && portada();
    if (pt && pt.image) { const s = 132 + en * 18; x.save(); x.shadowColor = cols[1]; x.shadowBlur = 24; x.drawImage(pt.image, W / 2 - s / 2, 26 + (150 - s) / 2, s, s); x.restore(); }
    else { x.save(); x.translate(W / 2, 100); x.rotate(t * .4); x.strokeStyle = cols[1]; x.lineWidth = 6; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(0, 0, 20 + i * 14 + en * 10, i, i + 2.4); x.stroke(); } x.restore(); }
    x.font = '900 30px Impact, "Arial Black", Arial'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#000'; x.strokeText('HÉROES DE GUITARRA', W / 2, 206); x.fillStyle = '#fff'; x.fillText('HÉROES DE GUITARRA', W / 2, 206);
    // líneas de pixeles (pantalla LED)
    x.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1);
    led.t.needsUpdate = true;
  }

  /* ---------------- director de cámaras ---------------- */
  const TOMAS = ['general', 'frente', 'basas', 'teto', 'pancho', 'yayo', 'grua', 'lateral', 'publico', 'tetoCara'];
  let toma = 'general', enToma = 0, durToma = 6, ultCompas = -1, compasesToma = 2, lado = 1;
  const camPos = V(0, 4, 18), camMira = V(0, 2.5, 0), camPosR = V(), camMiraR = V();
  let primeraVez = true;
  function elegir(sec, extra) {
    const voz = oido.env('voz'), g = oido.env('gtr'), toms = oido.densidad('toms', oido.t, 2), solo = g > .55 && voz < .3 && oido.densidad('gtrAg', oido.t, 1.5) > 3;
    const pesos = { general: 2, frente: 1.5, basas: voz > .35 ? 4 : .6, teto: solo ? 5 : 1.6, tetoCara: solo ? 2 : 1.1, pancho: 1.1, yayo: toms > 2.5 ? 5 : 1, grua: sec === 3 ? 3 : 1, lateral: 1, publico: sec === 3 ? 2 : .8 };
    if (sec === 4 || sec === 0) { pesos.general += 2; pesos.publico += 1.5; pesos.lateral += 1; }
    pesos[toma] = 0;
    let s = 0; for (const k in pesos) s += pesos[k];
    let r = Math.random() * s; for (const k in pesos) { r -= pesos[k]; if (r <= 0) return k; }
    return 'general';
  }
  function ponerToma(k) { toma = k; enToma = 0; lado = Math.random() < .5 ? -1 : 1; primeraVez = true; }
  function encuadre(dt, t) {
    const B = banda, cab = n => B.cabeza(n), u = sst(0, 1, enToma / Math.max(1, durToma));
    let p = V(), m = V();
    switch (toma) {
      case 'general': p.set(lado * (2 - u * 4), 4.2 + u * .5, 17 - u * 3); m.set(0, 2.6, -.5); break;
      case 'frente': p.set(lado * (1.5 - u * 3), 1.6, 6.3); m.copy(cab('basas')).add(V(0, -.2, 0)); break;
      case 'basas': { const c = cab('basas'); p.set(c.x + lado * (.9 - u * .5), c.y + .05, c.z + 2.6 - u * .5); m.copy(c).add(V(0, -.18, 0)); break; }
      case 'teto': { const c = cab('teto'); p.set(c.x + lado * .6 - .6, c.y - .1, c.z + 3.1 - u * .6); m.copy(c).add(V(-.05, -.42, 0)); break; }
      case 'tetoCara': { const c = cab('teto'); p.set(c.x - .45 + lado * .2, c.y + .06, c.z + 1.25 - u * .2); m.copy(c).add(V(0, .02, 0)); break; }
      case 'pancho': { const c = cab('pancho'); p.set(c.x + lado * .7 + .5, c.y - .05, c.z + 3 - u * .5); m.copy(c).add(V(.05, -.4, 0)); break; }
      case 'yayo': { const c = cab('yayo'); p.set(c.x + lado * 1.8, c.y + .9 - u * .3, c.z + 2.4); m.copy(c).add(V(0, -.45, .5)); break; }
      case 'grua': p.set(Math.sin(u * 2.2 - 1.1) * 9, 3 + Math.sin(u * Math.PI) * 5, 13 - u * 2); m.set(0, 2.3, 0); break;
      case 'lateral': p.set(lado * 11.5, 3.4, 6.5 + u * 1.5); m.set(-lado * .8, 2.4, .6); break;
      case 'publico': p.set(lado * (1.6 - u * 1.2), PISO + 3.4, -3.9); m.set(lado * -.5, .9, 11); break;
    }
    // cámara en mano: un temblorcito vivo (más en los coros)
    const sec = oido.seccion(), temb = toma === 'general' || toma === 'grua' ? .02 : .035 + (sec === 3 ? .02 : 0);
    p.x += Math.sin(t * 1.3) * temb + Math.sin(t * 3.1) * temb * .4; p.y += Math.sin(t * 1.7 + 1) * temb;
    if (window.__ghCam) { p.set(...window.__ghCam.p); m.set(...window.__ghCam.m); primeraVez = true; }   // revisión: cámara fija
    if (primeraVez) { camPosR.copy(p); camMiraR.copy(m); primeraVez = false; }
    camPosR.lerp(p, Math.min(1, dt * 3)); camMiraR.lerp(m, Math.min(1, dt * 4));
    cam.position.copy(camPosR); cam.lookAt(camMiraR);
    cam.fov = toma === 'tetoCara' ? 30 : toma === 'general' || toma === 'grua' ? 46 : 38; cam.updateProjectionMatrix();
  }

  /* ---------------- animación ---------------- */
  let tLed = 0, golpeLuz = 0, estrobo = 0, seccAnt = -1, primerCoro = false, flashCrash = 0;
  const colA = new THREE.Color(), colB = new THREE.Color();

  const api = {
    scene, cam, tono: true, expo: 1, maxAncho: 1280,
    bloom: { fuerza: .42, radio: .55, umbral: .78 },
    lente: { vel: 0, gotas: 0, destello: 0, aberr: .0006, vineta: .3 },
    update(dt, au, t) {
      oido.tick(dt, au);
      const tc = oido.t, sec = oido.seccion(), en = oido.energia(), pul = oido.pulso();
      const cols = COLORES_SECC[sec] || COLORES_SECC[1]; colA.set(cols[0]); colB.set(cols[1]);
      // la banda
      banda.update(dt, tc, oido, au, cam);
      // director: cambia de toma al empezar compás (más seguido en los coros)
      enToma += dt;
      const compas = oido.listo ? pul.compas : Math.floor(t / 2);
      if (compas !== ultCompas) {
        ultCompas = compas;
        if (--compasesToma <= 0) { ponerToma(elegir(sec)); compasesToma = sec === 3 ? (Math.random() < .5 ? 1 : 2) : sec === 4 || sec === 0 ? 4 : 2 + Math.floor(Math.random() * 2); durToma = compasesToma * (oido.listo ? oido.analisis.ritmo.barra : 2); }
      }
      if (window.__ghToma) { if (toma !== window.__ghToma) ponerToma(window.__ghToma); }
      encuadre(dt, t);
      // cambio de sección: pirotecnia al entrar a un coro fuerte
      if (sec !== seccAnt) {
        if (sec === 3 && seccAnt !== -1) { fuegos.forEach((f, i) => { f.t = -i * .06; }); estrobo = .6; if (!primerCoro) { primerCoro = true; confeti.userData.activo = 8; const P = confeti.geometry.attributes.position.array; for (let i = 0; i < NCF; i++) { P[i * 3] = rnd(-8, 8); P[i * 3 + 1] = rnd(9, 13); P[i * 3 + 2] = rnd(-2, 14); } } }
        seccAnt = sec;
      }
      // golpes: platillos fuertes → destello; tarola → luces par
      oido.entre('tarola', tc - dt, tc, (tt, f) => { golpeLuz = Math.max(golpeLuz, f); });
      oido.entre('plat', tc - dt, tc, (tt, f) => { if (f > .85 && sec === 3) flashCrash = 1; });
      if (!oido.listo && au.beat) golpeLuz = 1;
      golpeLuz *= Math.exp(-dt * 7); flashCrash *= Math.exp(-dt * 6); estrobo = Math.max(0, estrobo - dt);
      // haces: barren al compás; en los coros se abren y se cruzan
      cabezas.forEach((c, i) => {
        const vel = .35 + en * .5 + (sec === 3 ? .5 : 0), a = t * vel + c.fase;
        const pan = Math.sin(a) * (.5 + (sec === 3 ? .35 : .1)) * c.lado + (sec === 3 ? Math.sin(t * 2 + i) * .2 : 0);
        const tilt = .35 + Math.sin(a * .7 + i) * .25 + (sec === 4 ? .3 : 0);
        c.g.rotation.set(-tilt, 0, pan);
        // los colores de la referencia: amarillo, morado y blanco (en los coros, los de la sección)
        const col = sec === 3 ? (i % 2 ? colB : colA) : HACES[i % HACES.length]; c.haz.material.uniforms.col.value.copy(col);
        c.haz.material.uniforms.op.value = (.05 + en * .08 + golpeLuz * .06) * (sec === 0 ? .6 : 1);
        c.lente.material.color.copy(col);
      });
      pares.forEach((s, i) => { s.material.color.copy(i % 2 ? colA : colB); s.material.opacity = .35 + golpeLuz * .65 * ((i + pul.beat) % 2 ? 1 : .4); s.scale.setScalar(1.2 + golpeLuz * 1.4); });
      estrobos.forEach(s => { const on = estrobo > 0 && Math.random() < .5; s.scale.setScalar(on ? 9 : .01); });
      contras.forEach((l, i) => { l.color.copy(i % 2 ? colB : colA); l.intensity = 7 + golpeLuz * 14 + flashCrash * 18; });
      // focos: siguen a los músicos; el de quien se luce brilla más
      const voz = oido.env('voz');
      for (const n in focos) {
        const f = focos[n], c = banda.cabeza(n); f.target.position.lerp(V(c.x, c.y - .6, c.z), Math.min(1, dt * 3));
        f.intensity = (n === 'basas' ? 30 + voz * 18 : n === 'teto' ? 32 + oido.env('gtr') * 16 : 34) + flashCrash * 26;
      }
      hemi.intensity = .45 + flashCrash * .5 + golpeLuz * .15;
      bano.color.copy(colB).lerp(colA, .5); bano.intensity = .35 + golpeLuz * .9 + flashCrash * 1.2 + en * .3;
      neon.material.color.copy(colA).multiplyScalar(.6 + golpeLuz * .8);
      // pirotecnia
      fuegos.forEach(f => {
        f.t += dt; const vivo = f.t > 0 && f.t < 1.4, k = vivo ? Math.sin(Math.min(1, f.t / 1.4) * Math.PI) : 0;
        f.llamas.forEach((s, i) => { const y = ((f.t * 4 + i / 7) % 1); s.position.set(rnd(-.08, .08), y * 3.2 * k, 0); s.scale.setScalar((1.3 - y * .7) * 1.6 * k + .001); s.material.opacity = k * (1 - y); });
        f.luz.intensity = k * 30;
        if (vivo && Math.random() < .5) lanzar(f.g.position.x, PISO + .3, f.g.position.z, 3, Math.random() < .5 ? '#ffd27a' : '#ff6a2a', 7);
      });
      { const u = chispas.userData, P = chispas.geometry.attributes.position.array;
        for (let i = 0; i < NCH; i++) { if (u.vida[i] <= 0) { P[i * 3 + 1] = -50; continue; } u.vida[i] -= dt; u.vel[i * 3 + 1] -= 9 * dt; P[i * 3] += u.vel[i * 3] * dt; P[i * 3 + 1] += u.vel[i * 3 + 1] * dt; P[i * 3 + 2] += u.vel[i * 3 + 2] * dt; }
        chispas.geometry.attributes.position.needsUpdate = true; }
      if (confeti.userData.activo > 0) { confeti.userData.activo -= dt; const P = confeti.geometry.attributes.position.array; for (let i = 0; i < NCF; i++) { P[i * 3] += Math.sin(t * 3 + i) * dt * .6; P[i * 3 + 1] -= dt * (1.2 + (i % 5) * .2); if (P[i * 3 + 1] < 0) P[i * 3 + 1] = confeti.userData.activo > 2 ? rnd(9, 12) : -50; } confeti.geometry.attributes.position.needsUpdate = true; }
      // las gradas se mueven y los estandartes ondean con el aire
      tGrada.value = t;
      for (const m of telas) { const P = m.geometry.attributes.position, B = m.userData.base; for (let i = 0; i < P.count; i++) { const x = B[i * 3], y = B[i * 3 + 1]; P.array[i * 3 + 2] = Math.sin(x * 1.3 + t * 1.6) * Math.cos(y * .7 + t * 1.1) * m.userData.onda * (1 + en); } P.needsUpdate = true; m.geometry.computeVertexNormals(); }
      brumas.forEach(b => { b.position.x += b.userData.v * dt; if (Math.abs(b.position.x) > 16) b.userData.v *= -1; b.material.color.copy(colB).lerp(new THREE.Color('#8a80b8'), .7); });
      // humo
      humos.forEach(h => { h.position.addScaledVector(h.userData.v, dt); if (h.position.y > PISO + 4 || Math.abs(h.position.x) > 8) { h.position.set(rnd(-7, 7), PISO + .2, rnd(-3.5, 3)); } h.material.color.copy(colA).lerp(colB, .5).lerp(new THREE.Color('#888'), .5); h.material.opacity = .1 + en * .1; });
      // público: saltan con el ritmo, levantan las manos en los coros, celulares en las partes tranquilas
      const sP = celulares.geometry.attributes.position.array, salta = sec === 3 ? 1 : en > .6 ? .55 : sec === 4 || sec === 0 ? 0 : .25;
      for (let i = 0; i < NP; i++) {
        const d = datos[i], fase = (pul.beat + pul.fase + d.fase * .3);
        const h = Math.max(0, Math.sin(fase * Math.PI)) * .28 * salta * d.animo;
        const arriba = sec === 3 ? 1 : en > .7 ? .6 : (Math.sin(t * .3 + d.fase * 9) > .7 ? .5 : 0);
        d.brazos += ((arriba * d.animo > .4 ? 1 : 0) - d.brazos) * Math.min(1, dt * 3);
        ee.set(0, d.giro, Math.sin(t * 1.5 + d.fase * 6) * .05); qq.setFromEuler(ee); pp.set(d.x, h, d.z); ss.set(1, d.alto, 1);
        m4.compose(pp, qq, ss); gente.setMatrixAt(i, m4);
        // la cabeza asiente con el ritmo
        ee.set(Math.pow(1 - pul.fase, 2) * .25 * salta * d.animo, d.giro, 0); qq.setFromEuler(ee); pp.set(d.x, h, d.z); m4.compose(pp, qq, ss); cabezasG.setMatrixAt(i, m4);
        // los brazos giran en los hombros: abajo (colgando) o arriba con el puño, sacudiéndolo con el ritmo
        const ang = Math.PI * (1 - d.brazos) * .95 + (d.brazos > .5 ? Math.sin(fase * Math.PI * 2) * .25 : 0);
        ee.set(ang, d.giro, 0, 'YXZ'); qq.setFromEuler(ee); pp.set(d.x, h + 1.4 * d.alto, d.z);
        m4.compose(pp, qq, ss); manos.setMatrixAt(i, m4);
        if (d.cel && (sec === 4 || sec === 0)) { sP[i * 3] = d.x + Math.sin(t + d.fase * 9) * .2; sP[i * 3 + 1] = h + 2.05 * d.alto; sP[i * 3 + 2] = d.z - .1; } else sP[i * 3 + 1] = -50;
      }
      gente.instanceMatrix.needsUpdate = true; cabezasG.instanceMatrix.needsUpdate = true; manos.instanceMatrix.needsUpdate = true; celulares.geometry.attributes.position.needsUpdate = true;
      // pantalla LED a 15 cuadros por segundo
      tLed += dt; if (tLed > 1 / 15) { tLed = 0; dibujarLed(t, sec, en, cols); }
      // subtítulos en español, abajo al centro
      const W = 2 * Math.tan(cam.fov * Math.PI / 360), a = cam.aspect;
      const ancho = Math.min(W * a * .92, W * 1.5);
      // arriba: abajo quedan los controles del tema (púas, barra y botones) en el modo escenario
      subMesh.position.set(0, W * .5 - ancho * .164 * .7, -1); subMesh.scale.set(ancho, ancho, 1);
      const s = oido.subtitulo();
      dibujarSub(s, !s && oido.progreso > 0 && oido.progreso < 1 ? `La banda escucha la canción… ${Math.round(oido.progreso * 100)}%` : '');
      api.lente.vineta = .3 + flashCrash * .1;
    },
    dispose() { oido.dispose(); }
  };
  ponerToma('general');
  window.__concierto = { banda, oido, toma: k => ponerToma(k) };
  return api;
}

/* une varias geometrías no indexadas en una */
function mergeGeos(lista) {
  const gs = lista.map(g => g.index ? g.toNonIndexed() : g);
  const n = gs.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = gs.every(g => g.attributes.color) ? new Float32Array(n * 3) : null;
  let o = 0; for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (col) col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (col) r.setAttribute('color', new THREE.BufferAttribute(col, 3)); return r;
}

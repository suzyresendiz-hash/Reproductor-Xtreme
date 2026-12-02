/* =============================================================================
   ClaEngineMobile · naves
   Mientras llegan los modelos nuevos, usa las naves hechas por código de las
   primeras versiones. Cada una se junta en UNA figura con el color en sus
   vértices (1 dibujo por nave); las flamas siguen aparte y se quitan estelas
   de puntos y destellos.
============================================================================= */
import * as THREE from '../../vendor/three.module.min.js';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _c = new THREE.Color();
export function navePS2(nave, esJugador = false) {
  const u = nave.userData; if (u.__ps2 || !u.cuerpo) return;
  u.__ps2 = true;
  const cuerpo = u.cuerpo; cuerpo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(cuerpo.matrixWorld).invert(), geos = [], usadas = [], quitar = [];
  cuerpo.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const m = Array.isArray(o.material) ? null : o.material;
    if (!m || m.isShaderMaterial || m.blending !== THREE.NormalBlending) return;      // las flamas (que se suman) quedan aparte
    if (m.transparent) { quitar.push(o); return; }                                    // calcas transparentes: fuera (cada una era un dibujo)
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
    const base = m.color ? m.color.clone() : new THREE.Color(1, 1, 1);
    if (m.metalness > .5) base.multiplyScalar(1.15);
    if (m.emissive) base.add(_c.copy(m.emissive).multiplyScalar(Math.min(1, m.emissiveIntensity ?? 1)));
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([Math.min(1, base.r), Math.min(1, base.g), Math.min(1, base.b)], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g); usadas.push(o);
  });
  if (geos.length) {
    const junta = mergeGeometries(geos, false); geos.forEach(g => g.dispose());
    if (junta) {
      const pieza = new THREE.Mesh(junta, new THREE.MeshLambertMaterial({ vertexColors: true }));
      pieza.name = 'nave-ps2'; cuerpo.add(pieza);
      usadas.forEach(o => { o.parent.remove(o); });
    }
  }
  quitar.forEach(o => { if (o.parent) o.parent.remove(o); });
  // rivales: sus flamas en una sola figura fija (1 dibujo); la tuya sigue animada con el ritmo
  if (!esJugador) {
    const fl = [], usadasF = [];
    cuerpo.updateMatrixWorld(true);
    cuerpo.traverse(o => {
      if (!o.isMesh || !o.visible || !o.material || Array.isArray(o.material) || o.material.blending !== THREE.AdditiveBlending || o.material.isShaderMaterial) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      g.applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
      const c = (o.material.color || new THREE.Color(1, .6, .3)).clone().multiplyScalar(o.material.opacity ?? 1), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); fl.push(g); usadasF.push(o);
    });
    if (fl.length > 1) {
      const j = mergeGeometries(fl, false); fl.forEach(g => g.dispose());
      if (j) {
        const m = new THREE.Mesh(j, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        m.name = 'flamas-ps2'; cuerpo.add(m);
        usadasF.forEach(o => { o.material = o.material.clone(); o.material.visible = false; });   // la nave las sigue animando, pero ya no se dibujan
      }
    }
  }
  // estelas de puntos y destellos: fuera
  nave.traverse(o => { if ((o.isPoints || o.isSprite) && o.material) { o.material = o.material.clone(); o.material.visible = false; } });
}

/* sombra pintada bajo la nave */
let texMancha = null, geoMancha = null;
export function manchaNave(nave) {
  const u = nave.userData; if (u.__mancha) return;
  if (!texMancha) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    texMancha = new THREE.CanvasTexture(c); geoMancha = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }
  const esc = u.cuerpo && u.cuerpo.scale ? u.cuerpo.scale.x : 1;
  const m = new THREE.Mesh(geoMancha, new THREE.MeshBasicMaterial({ map: texMancha, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.scale.set((u.hw || .9) * 3 * esc, 1, (u.largo || 5) * 1.15 * esc);
  m.position.y = -((u.hb || .5) + .2) * esc; m.renderOrder = 2; m.frustumCulled = false;
  nave.add(m); u.__mancha = m;
}

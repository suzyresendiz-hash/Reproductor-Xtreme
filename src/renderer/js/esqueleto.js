/* Reproductor Xtreme · esqueleto automático para personajes quietos (modelos de DRPIELZ hechos en Meshy)
   Código hecho por Claude · Idea por DRPIELZ.
   Recibe la malla ya parada (pies en y=0, mirando a +z, su izquierda en +x) y una lista de huesos con sus
   juntas. Cada vértice sigue a los huesos más cercanos (hasta 4), con mezcla suave; unas reglas evitan los
   errores típicos: un brazo no se lleva el otro lado del cuerpo, el centro del torso no sigue a los brazos
   aunque estén pegados, y las piernas no jalan la panza. */
import * as THREE from '../vendor/three.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = V(), ab = V(), ap = V();
function distSegmento(p, a, b) {
  ab.subVectors(b, a); ap.subVectors(p, a);
  const t = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return tmp.copy(a).addScaledVector(ab, t).distanceTo(p);
}

/**
 * def.huesos: [nombre, padre, junta [x,y,z], punta [x,y,z], lado (1 izq, -1 der, 0 centro), grupo ('tronco'|'brazo'|'pierna'|'cabeza')]
 * def.torsoX: medio ancho del torso (lo de adentro no sigue a los brazos); def.caderaY: altura de la cadera
 */
export function armarEsqueleto(geo, material, def, sombras) {
  const g = geo.index ? geo : geo; const P = g.attributes.position, n = P.count;
  const huesos = [], porNombre = {}, datos = [];
  for (const [nombre, padre, junta, punta, lado, grupo, radio, caja] of def.huesos) {
    const b = new THREE.Bone(); b.name = nombre;
    const J = V(...junta), T = V(...punta), pa = padre ? porNombre[padre] : null;
    if (pa) { b.position.copy(J).sub(pa.userData.junta); pa.add(b); } else b.position.copy(J);
    b.userData = { junta: J, punta: T, lado, grupo, radio: radio || 0, caja: caja || null, reposo: V().subVectors(T, J).normalize() };
    huesos.push(b); porNombre[nombre] = b; datos.push(b.userData);
  }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = V(), d = new Float32Array(huesos.length);
  const torsoX = def.torsoX || .2, caderaY = def.caderaY || .9;
  for (let v = 0; v < n; v++) {
    p.set(P.getX(v), P.getY(v), P.getZ(v));
    for (let k = 0; k < datos.length; k++) {
      const h = datos[k];
      if (h.lado && p.x * h.lado < -.015) { d[k] = 1e9; continue; }
      if (h.caja && (p.x < h.caja[0] || p.y < h.caja[1] || p.z < h.caja[2] || p.x > h.caja[3] || p.y > h.caja[4] || p.z > h.caja[5])) { d[k] = 1e9; continue; }   // sólo dentro de su caja (quijada, dedos)                         // el otro lado del cuerpo
      let dist = distSegmento(p, h.junta, h.punta);
      // fuera del grosor de un brazo o pierna su influencia baja poco a poco (sin cortes: los cortes hacen picos)
      if (h.radio && dist > h.radio) dist *= 1 + (dist - h.radio) / h.radio * 3;
      if (h.grupo === 'brazo' && Math.abs(p.x) < torsoX && p.y < h.junta.y) dist *= 2.4;  // el torso no sigue a los brazos
      if (h.grupo === 'pierna' && p.y > caderaY + .04) dist *= 3;                          // la panza no sigue a las piernas
      if (h.grupo === 'tronco' && Math.abs(p.x) > torsoX * 1.25 && p.y < caderaY + .55 && p.y > caderaY - .1) dist *= 1.6;
      d[k] = dist;
    }
    // los 4 más cercanos, con peso 1/d^6 (suave en las articulaciones, firme lejos de ellas)
    const orden = [...d.keys()].filter(k => d[k] < 1e8).sort((a, b) => d[a] - d[b]).slice(0, 4);
    if (!orden.length) orden.push(0);
    let tot = 0; const w = orden.map(k => { const x = 1 / (Math.pow(d[k] + .004, 6)); tot += x; return x; });
    orden.forEach((k, i) => { si[v * 4 + i] = k; sw[v * 4 + i] = w[i] / tot; });
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const malla = new THREE.SkinnedMesh(g, material); malla.castShadow = !!sombras; malla.receiveShadow = !!sombras; malla.frustumCulled = false;
  malla.add(huesos[0]); malla.bind(new THREE.Skeleton(huesos));
  const raiz = new THREE.Group(); raiz.add(malla);
  return { raiz, malla, huesos: porNombre };
}

/** Clona un personaje ya armado (comparte geometría y material: muchas hormigas cuestan casi lo mismo que una) */
export function clonarEsqueleto(base) {
  const huesos = [], porNombre = {};
  const copia = (b, padre) => { const c = b.clone(false); c.userData = b.userData; if (padre) padre.add(c); huesos.push(c); porNombre[c.name] = c; b.children.forEach(h => { if (h.isBone) copia(h, c); }); return c; };
  const r0 = copia(base.malla.skeleton.bones[0], null);
  const orden = base.malla.skeleton.bones.map(b => porNombre[b.name]);
  const malla = new THREE.SkinnedMesh(base.malla.geometry, base.malla.material); malla.castShadow = base.malla.castShadow; malla.receiveShadow = base.malla.receiveShadow; malla.frustumCulled = false;
  malla.add(r0); malla.bind(new THREE.Skeleton(orden), base.malla.bindMatrix);
  const raiz = new THREE.Group(); raiz.add(malla);
  return { raiz, malla, huesos: porNombre };
}

/** Pone la malla de un modelo de Meshy de pie: aplica su escala interna, gira (grados) para que mire a +z,
 *  centra en x/z, pies en y=0 y la deja de la altura pedida. Devuelve la geometría lista y el material. */
export function pararModelo(gltfScene, giroGrados, alto) {
  gltfScene.updateMatrixWorld(true);
  let geo = null, mat = null;
  gltfScene.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry.clone().applyMatrix4(o.matrixWorld); mat = o.material; } });
  if (!geo) return null;
  geo.rotateY(giroGrados * Math.PI / 180); geo.computeBoundingBox();
  const b = geo.boundingBox, k = alto / (b.max.y - b.min.y);
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geo.scale(k, k, k);
  geo.computeBoundingBox(); geo.computeBoundingSphere();   // las normales del modelo se respetan (recalcularlas marca las costuras)
  return { geo, mat };
}

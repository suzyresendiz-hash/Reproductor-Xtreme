// Coches de Rally 64 a baja calidad: ~1 500 triángulos, sin textura, con el color pintado en cada vértice.
// El color se toma del modelo original, sólo de su cara de afuera (los Meshy traen caras internas oscuras).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
const META = +process.argv[2] || 1600;
const lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
for (const [src, dst] of [['carro1', 'rally-a'], ['carro2', 'rally-b']]) {
  const doc = await io.read('/home/claude/carros/' + src + '.glb');
  const root = doc.getRoot(), mat = root.listMaterials()[0], p = root.listMeshes()[0].listPrimitives()[0];
  const { data, info } = await sharp(Buffer.from(mat.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), n = pos.getCount(), e = [];
  const P = new Float32Array(n * 3), U = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { pos.getElement(i, e); P.set(e, i * 3); uv.getElement(i, e); U[i * 2] = e[0]; U[i * 2 + 1] = e[1]; }
  let mn = Infinity, mx = -Infinity; for (let i = 0; i < n; i++) { mn = Math.min(mn, P[i * 3]); mx = Math.max(mx, P[i * 3]); }
  const esc = 1.9 / (mx - mn);
  // caras del original: centro, normal y color
  const I0 = p.getIndices().getArray(), nf = I0.length / 3, CEL = .06;
  const F = new Float32Array(nf * 9), mapa = new Map(), clave = (x, y, z) => Math.floor(x / CEL) + ',' + Math.floor(y / CEL) + ',' + Math.floor(z / CEL);
  for (let f = 0; f < nf; f++) {
    const a = I0[f * 3], b = I0[f * 3 + 1], c = I0[f * 3 + 2];
    const ax = P[a*3]*esc, ay = P[a*3+1]*esc, az = P[a*3+2]*esc, bx = P[b*3]*esc, by = P[b*3+1]*esc, bz = P[b*3+2]*esc, cx = P[c*3]*esc, cy = P[c*3+1]*esc, cz = P[c*3+2]*esc;
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const u = (U[a*2] + U[b*2] + U[c*2]) / 3, v = (U[a*2+1] + U[b*2+1] + U[c*2+1]) / 3;
    const px = Math.min(W - 1, Math.max(0, Math.round(u * (W - 1)))), py = Math.min(H - 1, Math.max(0, Math.round(v * (H - 1)))), k = (py * W + px) * 3;
    const ox = (ax + bx + cx) / 3, oy = (ay + by + cy) / 3, oz = (az + bz + cz) / 3;
    F.set([ox, oy, oz, nx, ny, nz, lin(data[k]), lin(data[k + 1]), lin(data[k + 2])], f * 9);
    const kk = clave(ox, oy, oz); let L = mapa.get(kk); if (!L) mapa.set(kk, L = []); L.push(f);
  }
  // simplificar
  const [I1] = MeshoptSimplifier.simplifySloppy(new Uint32Array(I0), P, 3, null, META * 3, 1);
  // normales de la versión simple
  const N1 = new Float32Array(n * 3);
  for (let t = 0; t < I1.length; t += 3) {
    const a = I1[t], b = I1[t + 1], c = I1[t + 2];
    const ax = P[a*3], ay = P[a*3+1], az = P[a*3+2];
    const nx = (P[b*3+1] - ay) * (P[c*3+2] - az) - (P[b*3+2] - az) * (P[c*3+1] - ay), ny = (P[b*3+2] - az) * (P[c*3] - ax) - (P[b*3] - ax) * (P[c*3+2] - az), nz = (P[b*3] - ax) * (P[c*3+1] - ay) - (P[b*3+1] - ay) * (P[c*3] - ax);
    for (const v of [a, b, c]) { N1[v*3] += nx; N1[v*3+1] += ny; N1[v*3+2] += nz; }
  }
  // color de cada vértice: caras de afuera cercanas que miran hacia el mismo lado
  const col = new Float32Array(n * 4);
  const usados = new Set(I1);
  for (const v of usados) {
    let nx = N1[v*3], ny = N1[v*3+1], nz = N1[v*3+2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const x = P[v*3]*esc, y = P[v*3+1]*esc, z = P[v*3+2]*esc; let r = 0, g = 0, b = 0, w = 0;
    for (let rad = 1; rad <= 3 && w < 1; rad++) {
      for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) for (let dz = -rad; dz <= rad; dz++) {
        const L = mapa.get(clave(x + dx * CEL, y + dy * CEL, z + dz * CEL)); if (!L) continue;
        for (const f of L) {
          const o = f * 9, dot = F[o+3] * nx + F[o+4] * ny + F[o+5] * nz; if (dot < .35) continue;
          const d2 = (F[o] - x) ** 2 + (F[o+1] - y) ** 2 + (F[o+2] - z) ** 2, k = dot / (d2 + .0004);
          r += F[o+6] * k; g += F[o+7] * k; b += F[o+8] * k; w += k;
        }
      }
    }
    if (w > 0) { col[v*4] = r / w; col[v*4+1] = g / w; col[v*4+2] = b / w; } else { col[v*4] = col[v*4+1] = col[v*4+2] = .5; }
    col[v*4+3] = 1;
    N1.set([nx, ny, nz], v * 3);
  }
  // estilo consola vieja: colores planos. Se suaviza el color entre vecinos y se clasifica cada vértice en
  // carrocería (blanca, se pinta del color de cada corredor), vidrio, llanta/defensa y calavera roja
  const vec = new Map(); for (let t = 0; t < I1.length; t += 3) for (let j = 0; j < 3; j++) { const a = I1[t + j]; if (!vec.has(a)) vec.set(a, new Set()); vec.get(a).add(I1[t + (j + 1) % 3]); vec.get(a).add(I1[t + (j + 2) % 3]); }
  for (let it = 0; it < 2; it++) { const c2 = col.slice(); for (const [v, L] of vec) { let r = col[v*4], g = col[v*4+1], b = col[v*4+2], m = 1; for (const o of L) { r += col[o*4]; g += col[o*4+1]; b += col[o*4+2]; m++; } c2[v*4] = r / m; c2[v*4+1] = g / m; c2[v*4+2] = b / m; } col.set(c2); }
  let y0 = Infinity, y1 = -Infinity; for (const v of usados) { y0 = Math.min(y0, P[v*3+1]); y1 = Math.max(y1, P[v*3+1]); }
  // colores planos por zonas (como los juguetes y los juegos de la época): la forma decide, no la textura
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const v of usados) { x0 = Math.min(x0, P[v*3]); x1 = Math.max(x1, P[v*3]); z0 = Math.min(z0, P[v*3+2]); z1 = Math.max(z1, P[v*3+2]); }
  const C = { carro: [1, 1, 1], vidrio: [.03, .045, .075], goma: [.03, .03, .033], roja: [1, .06, .03], faro: [1, .95, .75] };
  for (const v of usados) {
    const h = (P[v*3+1] - y0) / (y1 - y0), fx = (P[v*3] - x0) / (x1 - x0), fz = Math.abs((P[v*3+2] - (z0 + z1) / 2) / ((z1 - z0) / 2));
    let nx = N1[v*3], ny = N1[v*3+1];
    let k = 'carro';
    if (h < .1 || (h < .4 && fz > .5 && (Math.abs(fx - .2) < .11 || Math.abs(fx - .79) < .11))) k = 'goma';   // llantas y bajos
    else if (h > .56 && ny < .9 && fx > .1 && fx < .93) k = 'vidrio';     // ventanas alrededor de la cabina (también el medallón y el parabrisas)
    else if (fx > .95 && h > .35 && h < .7 && fz > .4) k = 'roja';            // calaveras (atrás = +X)
    else if (fx < .045 && h > .35 && h < .6 && fz > .4) k = 'faro';             // faros (adelante)
    col.set(C[k], v * 4);
  }
  p.getIndices().setArray(new Uint32Array(I1));
  p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(col).setBuffer(root.listBuffers()[0]));
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N1).setBuffer(root.listBuffers()[0]));
  p.setAttribute('TEXCOORD_0', null);
  mat.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.7).setDoubleSided(false);
  compactPrimitive(p);
  await doc.transform(dedup(), prune());
  await io.write('/home/claude/rxp3/src/renderer/modelos/' + dst + '.glb', doc);
  console.log(dst, nf, '->', I1.length / 3, 'triángulos');
}

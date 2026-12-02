// Pancho para el Paseo Frutiger Aero: de 281 000 a ~META triángulos, textura de 512 px sólo de color.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, compactPrimitive, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
const META = +process.argv[2] || 12000, MODO = process.argv[3] || 'normal';
const doc = await io.read('/home/claude/carros/pancho.glb');
const root = doc.getRoot(), mat = root.listMaterials()[0];
const n = mat.getNormalTexture(), mr = mat.getMetallicRoughnessTexture();
mat.setNormalTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.8).setDoubleSided(false);
n && n.dispose(); mr && mr.dispose();
const p = root.listMeshes()[0].listPrimitives()[0], idx = p.getIndices(), pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0');
const antes = idx.getCount() / 3;
let nuevo;
if (MODO === 'sloppy') [nuevo] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, null, META * 3, 1);
else {
  // con el UV como atributo, para que la textura no se revuelva
  const nv = pos.getCount(), A = new Float32Array(nv * 2), e = [];
  for (let i = 0; i < nv; i++) { uv.getElement(i, e); A[i * 2] = e[0]; A[i * 2 + 1] = e[1]; }
  if (MeshoptSimplifier.simplifyWithAttributes) [nuevo] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, A, 2, [1, 1], null, META * 3, .08, []);
  else [nuevo] = MeshoptSimplifier.simplify(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, META * 3, .08, []);
}
idx.setArray(new Uint32Array(nuevo)); compactPrimitive(p);
await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }));
await io.write('/home/claude/rxp3/src/renderer/modelos/pancho.glb', doc);
console.log('pancho', antes, '->', nuevo.length / 3, 'triángulos', MODO, !!MeshoptSimplifier.simplifyWithAttributes);

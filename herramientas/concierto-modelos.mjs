import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [, , ent, sal, tam] = process.argv;
const doc = await io.read(ent);
for (const m of doc.getRoot().listMaterials()) {
  const n = m.getNormalTexture(), mr = m.getMetallicRoughnessTexture();
  m.setNormalTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(.75);
}
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+tam, +tam], quality: 86 }));
await io.write(sal, doc);
console.log(sal, 'ok');

// Packs the model layers for the web: meshopt compression (EXT_meshopt_compression + KHR_mesh_quantization).
//
//   node model3d/pack.mjs <work dir> <out dir> [layer ...]
//
// Reads <work>/<layer>_web.glb (written by the layer scripts, uncompressed), writes <out>/<layer>.glb.
// _FEATURE_ID stays an exact unsigned integer: quantization only touches positions, normals and texcoords.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const [work, out, ...only] = process.argv.slice(2);
if (!work || !out) {
  console.error('usage: node model3d/pack.mjs <work dir> <out dir> [layer ...]');
  process.exit(1);
}
const LAYERS = only.length ? only : ['transit', 'ground', 'landcover', 'parcels', 'trees', 'buildings'];

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

fs.mkdirSync(out, { recursive: true });
let total = 0;
for (const layer of LAYERS) {
  const src = path.join(work, `${layer}_web.glb`);
  if (!fs.existsSync(src)) {
    console.warn(`skip ${layer}: ${src} missing`);
    continue;
  }
  const doc = await io.read(src);
  await doc.transform(
    dedup(),
    weld(),
    meshopt({
      encoder: MeshoptEncoder,
      level: 'medium',
      // positions to 16 bits over each mesh (1 km / 65 535 = 1.5 cm), _FEATURE_ID left as it is
      quantizePosition: 16,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
      quantizationVolume: 'mesh',
      pattern: /^(?!_)/,
    }),
    prune(),
  );
  const dst = path.join(out, `${layer}.glb`);
  await io.write(dst, doc);
  const size = fs.statSync(dst).size;
  total += size;
  const before = fs.statSync(src).size;
  console.log(`${layer.padEnd(10)} ${(before / 1e6).toFixed(1).padStart(6)} MB -> ${(size / 1e6).toFixed(2).padStart(6)} MB`);
}
console.log(`total ${(total / 1e6).toFixed(2)} MB`);

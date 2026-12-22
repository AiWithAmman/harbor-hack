// Shrinks the Blender exports for the web. Run: node tools/pack.mjs <folder with source models>
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, reorder, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync } from 'node:fs';

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const from = process.argv[2] ?? 'models';
const jobs = [
  ['public/world/campus.glb', 'public/world/campus.glb', false],
  ['public/world/props.glb', 'public/world/props.glb', false],
  ...['oak', 'bush', 'shrub'].map((n) => [`${from}/${n}.glb`, `public/world/${n}.glb`, false]),
  [`${from}/scan.glb`, 'public/world/scan.glb', true],
];
for (const [src, out, textured] of jobs) {
  const doc = await io.read(src);
  const steps = [dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE] }), prune({ keepAttributes: true, keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.BUFFER] }), weld(), reorder({ encoder: MeshoptEncoder }),
    quantize({ pattern: /^NORMAL$/, quantizeNormal: 10 })];
  if (textured) steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }));
  await doc.transform(...steps);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(out, doc);
  console.log(out, (statSync(out).size / 1e6).toFixed(2), 'MB');
}

// distant versions: simplified bodies and trunks, one leaf card in three drawn larger
await MeshoptSimplifier.ready;
// 'far' is used from about 70 m, 'tiny' from about 200 m; cards: keep one leaf card in this many, drawn this much larger
const levels = {
  far: { share: { sedan: 0.16, suv: 0.16, pickup: 0.16, oak: 0.12, bush: 0.06, shrub: 0 }, trim: 0.5, cards: 3, grow: 1.62 },
  tiny: { share: { sedan: 0.05, suv: 0.05, pickup: 0.05, oak: 0.03, bush: 0, shrub: 0 }, trim: 0.25, cards: 9, grow: 2.7 },
};
for (const [level, { share: targets, trim, cards: every, grow }] of Object.entries(levels))
for (const file of ['props', 'oak', 'bush', 'shrub']) {
  const doc = await io.read(`public/world/${file}.glb`);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const kind = file === 'props' ? node.getParentNode()?.getName() : file;
    const share = targets[kind];
    if (share === undefined) continue;
    for (const prim of mesh.listPrimitives()) {
      const name = prim.getMaterial().getName();
      const position = prim.getAttribute('POSITION');
      const points = new Float32Array(position.getArray());
      const index = new Uint32Array(prim.getIndices().getArray());
      let out;
      if (name.startsWith('leaf')) {
        const owner = new Map(), cards = [];
        for (let i = 0; i < index.length; i += 3) {
          const tri = [index[i], index[i + 1], index[i + 2]];
          let card = tri.map((v) => owner.get(v)).find(Boolean);
          if (!card) cards.push((card = { index: [], verts: new Set() }));
          card.index.push(...tri);
          for (const v of tri) { owner.set(v, card); card.verts.add(v); }
        }
        out = [];
        cards.forEach((card, n) => {
          if (n % every) return;
          const verts = [...card.verts], mid = [0, 1, 2].map((a) => verts.reduce((s, v) => s + points[v * 3 + a], 0) / verts.length);
          for (const v of verts) for (const a of [0, 1, 2]) points[v * 3 + a] = mid[a] + (points[v * 3 + a] - mid[a]) * grow;
          out.push(...card.index);
        });
        prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(points).setBuffer(doc.getRoot().listBuffers()[0]));
      } else if (name.startsWith('frond')) out = [...index];
      else {
        const goal = Math.floor((index.length * share) / 3) * 3;
        out = goal ? [...MeshoptSimplifier.simplifySloppy(index, points, 3, null, name === 'trim' ? Math.floor((goal * trim) / 3) * 3 : goal, level === 'tiny' ? 0.6 : 0.2)[0]] : [];
      }
      if (!out.length) { prim.dispose(); continue; }
      prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)).setBuffer(doc.getRoot().listBuffers()[0]));
      console.log(level, kind, name, index.length / 3, '->', out.length / 3);
    }
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR] }), weld());
  await io.write(`public/world/${file}_${level}.glb`, doc);
}

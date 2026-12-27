// Quanto a sola de cada pata passa do chão (negativo = afunda), em unidades do jogo (0,48 = 1 cm).
// Roda sem navegador: node tools/estudio/passada.mjs [bicho]. RAIZ = outra versão do game3d, para o "antes".
import { build } from 'esbuild';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), raiz = path.resolve(process.env.RAIZ || aqui);
const bicho = process.argv[2] || 'onca';
const BICHOS = {
  onca: ['bicho-onca.glb', { length: 120, walk: 85, run: 420, galopa: true, crouch: true }, [0, 40, 85, 120, 180, 250, 420]],
  capivara: ['bicho-capivara.glb', { length: 60, walk: 38, run: 200, galopa: true }, [0, 38, 90, 200]],
  amazon: ['bicho-amazonssauro.glb', { length: 600, walk: 55, run: 130 }, [0, 30, 55, 90, 130]],
};
globalThis.self = globalThis;
const { outputFiles } = await build({
  stdin: { contents: "export * as THREE from 'three'; export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; export { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'; export { RigBody } from './rigs.js';", resolveDir: path.join(raiz, 'src') },
  nodePaths: [path.join(aqui, 'node_modules')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error',
});
const tmp = await mkdtemp(path.join(os.tmpdir(), 'passada-'));
await writeFile(path.join(tmp, 'm.mjs'), outputFiles[0].text);
const { THREE, GLTFLoader, MeshoptDecoder, RigBody } = await import(pathToFileURL(path.join(tmp, 'm.mjs')));
await rm(tmp, { recursive: true });

// tira as texturas do arquivo: aqui só interessam ossos e malha
const [arq, sp, vels] = BICHOS[bicho], glb = await readFile(path.join(raiz, 'www/assets', arq));
const n = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + n).toString());
json.materials = json.materials.map((m) => ({ name: m.name })); delete json.textures; delete json.images; delete json.samplers;
for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) json[k] = json[k].filter((e) => !/texture/i.test(e));
let t = JSON.stringify(json); while (t.length % 4 || Buffer.byteLength(t) % 4) t += ' ';
const jb = Buffer.from(t), cab = Buffer.alloc(20); glb.copy(cab, 0, 0, 20); cab.writeUInt32LE(jb.length, 12); cab.writeUInt32LE(20 + jb.length + glb.length - 20 - n, 8);
const novo = Buffer.concat([cab, jb, glb.subarray(20 + n)]);
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(novo.buffer.slice(novo.byteOffset, novo.byteOffset + novo.length), '');

const v = new THREE.Vector3(), q = (a, f) => +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(1);
for (const [nome, chao] of [['plano', () => 0], ['ladeira', (x, y) => 0.18 * x + 5 * Math.sin(y / 40)]]) for (const vel of vels) {
  const B = new RigBody(new THREE.Scene(), gltf, sp);
  const d = { sp, x: 0, y: 0, z: 0, a: 0.7, id: 1, t: 0, speed: vel, scale: 1, rest: 0, swim: 0, state: vel ? 'walk' : 'idle', timer: 1, olha: null };
  const mundo = { floorAt: chao }, malhas = [], solas = B.legs.map(() => []);
  B.root.traverse((o) => { if (o.isSkinnedMesh) malhas.push(o); });
  for (const o of malhas) {
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    const ids = B.legs.map((l) => o.skeleton.bones.indexOf(l.chain[l.chain.length - 1]));
    for (let i = 0; i < si.count; i++) ids.forEach((id, p) => { let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === id) w += sw.getComponent(i, c); if (w > 0.5) solas[p].push([o, i]); });
  }
  const alt = B.legs.map(() => []), corpo = [];
  for (let k = 0; k < 260; k++) {
    d.t += 1 / 60; d.z = chao(d.x, d.y); d.x += Math.cos(d.a) * vel / 60; d.y += Math.sin(d.a) * vel / 60;
    B.update(d, mundo, true, 1 / 60);
    if (k < 80) continue;
    B.group.updateMatrixWorld(true); for (const o of malhas) o.skeleton.update();
    solas.forEach((L, p) => { let m = 1e9; for (const [o, i] of L) { v.fromBufferAttribute(o.geometry.attributes.position, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); m = Math.min(m, v.y - chao(v.x, v.z)); } alt[p].push(m); });
    corpo.push(B.root.position.y * B.scale);
  }
  const baixo = alt[0].map((_, k) => Math.min(...alt.map((a) => a[k])));
  console.log(nome.padEnd(8), String(vel).padStart(3), 'mais fundo por pata', JSON.stringify(alt.map((a) => q(a, 0))), '| apoio (25%)', JSON.stringify(alt.map((a) => q(a, 0.25))), '| mais alto', JSON.stringify(alt.map((a) => q(a, 1))), '| pata mais baixa', q(baixo, 0), q(baixo, 0.5), q(baixo, 1), '| corpo sobe/desce', +(q(corpo, 1) - q(corpo, 0)).toFixed(1));
}

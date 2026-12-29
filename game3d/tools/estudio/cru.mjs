// Abre módulos e modelos do jogo no Node, sem navegador: só ossos e malha, sem textura.
import { build } from 'esbuild';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const raiz = path.resolve(process.env.RAIZ || aqui); // RAIZ = outra versão do game3d, para o "antes"
globalThis.self ??= globalThis;
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };

/** Junta THREE, o carregador e os módulos pedidos: await abre("export { PersonMesh } from './pessoa3d.js';") */
export async function abre(modulos) {
  const { outputFiles } = await build({
    stdin: { contents: `export * as THREE from 'three'; export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; export { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'; ${modulos}`, resolveDir: path.join(raiz, 'src') },
    nodePaths: [path.join(aqui, 'node_modules')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error',
  });
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'cru-'));
  await writeFile(path.join(tmp, 'm.mjs'), outputFiles[0].text);
  const m = await import(pathToFileURL(path.join(tmp, 'm.mjs')));
  await rm(tmp, { recursive: true });
  return m;
}

/** Lê um .glb de www/ sem as texturas. */
export async function modelo({ GLTFLoader, MeshoptDecoder }, arq) {
  const glb = await readFile(path.join(raiz, 'www', arq)), n = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + n).toString());
  json.materials = json.materials.map((m) => ({ name: m.name }));
  delete json.textures; delete json.images; delete json.samplers;
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (json[k]) json[k] = json[k].filter((e) => !/texture/i.test(e));
  let t = JSON.stringify(json);
  while (Buffer.byteLength(t) % 4) t += ' ';
  const jb = Buffer.from(t), cab = Buffer.alloc(20);
  glb.copy(cab, 0, 0, 20);
  cab.writeUInt32LE(20 + jb.length + glb.length - 20 - n, 8); cab.writeUInt32LE(jb.length, 12);
  const novo = Buffer.concat([cab, jb, glb.subarray(20 + n)]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(novo.buffer.slice(novo.byteOffset, novo.byteOffset + novo.length), '');
}

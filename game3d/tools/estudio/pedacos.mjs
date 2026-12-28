// Prova da montagem do mapa em volta do jogador, sem navegador: quanto cada quadro gasta e a que distância do
// jogador ainda falta chão, mato ou a malha fina. Anda, corre, vira de repente e volta pelo mesmo caminho.
// node tools/estudio/pedacos.mjs   (RAIZ = outra versão do game3d, para o "antes")
import { build } from 'esbuild';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), raiz = path.resolve(process.env.RAIZ || aqui);
// o mínimo de navegador para os módulos carregarem
const nada = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'style' ? {} : nada()), set: () => true, apply: () => nada() });
Object.assign(globalThis, {
  self: globalThis, window: globalThis, addEventListener() {}, document: { createElement: nada, createElementNS: nada, head: nada(), body: nada(), addEventListener() {} },
  ImageData: class { constructor(a, b, c) { Object.assign(this, typeof a === 'number' ? { width: a, height: b, data: new Uint8ClampedArray(a * b * 4) } : { data: a, width: b, height: c }); } },
});
const { outputFiles } = await build({
  stdin: { contents: "export * as THREE from 'three'; export { World3D } from './src/world3d.js'; export { CHUNK } from './src/terrain3d.js';", resolveDir: raiz },
  nodePaths: [path.join(aqui, 'node_modules')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error',
});
const pasta = await mkdtemp(path.join(os.tmpdir(), 'pedacos-')), arq = path.join(pasta, 'm.mjs');
await writeFile(arq, outputFiles[0].text);
const { THREE, World3D, CHUNK } = await import(pathToFileURL(arq));
await rm(pasta, { recursive: true, force: true });

const W = new World3D(new THREE.Scene(), {}), S = W.streamer, HZ = 60;
const metros = (u) => (u / 48).toFixed(0) + ' m';
// distância do jogador até a beira do pedaço mais próximo que não atende
const beira = (x, y, serve) => {
  let m = Infinity; const ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK);
  for (let j = cj - 8; j <= cj + 8; j++) for (let i = ci - 8; i <= ci + 8; i++) {
    const c = S.chunks.get(i + ',' + j); if (c && serve(c)) continue;
    m = Math.min(m, Math.hypot(Math.max(i * CHUNK - x, 0, x - (i + 1) * CHUNK), Math.max(j * CHUNK - y, 0, y - (j + 1) * CHUNK)));
  }
  return m;
};
for (const [nome, v] of [['andando', 150], ['correndo', 330], ['correndo muito', 520]]) {
  S.clear(); let x = 500, y = 900, a = 0.4;
  for (let k = 0; k < 4000; k++) { W.update(1 / HZ, x, y); if (k > 5 && !S.stats.queue) break; }
  const q = [], m = [], pior = { chao: Infinity, mato: Infinity, fina: Infinity };
  for (let k = 0; k < HZ * 60; k++) {
    if (k % 420 === 419) a += [2.2, -1.5, Math.PI, 0.9][Math.floor(k / 420) % 4]; else a += Math.sin(k / 90) * 0.01;
    x += (Math.cos(a) * v) / HZ; y += (Math.sin(a) * v) / HZ;
    const t = performance.now(); S.update(x, y); const t2 = performance.now(); W.update(0, x, y); q.push(t2 - t); m.push(performance.now() - t);
    pior.chao = Math.min(pior.chao, beira(x, y, () => true));
    pior.mato = Math.min(pior.mato, beira(x, y, (c) => c.lod < 2));
    pior.fina = Math.min(pior.fina, beira(x, y, (c) => c.lod < 1));
  }
  q.sort((p, r) => r - p); m.sort((p, r) => r - p);
  console.log(`${nome}: montar ${q.slice(0, 4).map((n) => n.toFixed(0)).join(' ')} ms, com as plantas ${m.slice(0, 4).map((n) => n.toFixed(0)).join(' ')} ms, ${m.filter((n) => n > 8).length} quadros acima de 8 ms | mais perto que já faltou: chão ${metros(pior.chao)}, mato ${metros(pior.mato)}, malha fina ${metros(pior.fina)}`);
}

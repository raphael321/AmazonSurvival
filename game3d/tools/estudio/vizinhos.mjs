// As buscas por vizinhos com casas e com guarda devolvem o mesmo que a varredura completa? (Node, sem navegador)
import { abre } from './cru.mjs';
const { THREE, World3D, CHUNK } = await abre("export { World3D } from './world3d.js'; export { CHUNK } from './terrain3d.js';");
const W = new World3D(new THREE.Scene(), {}), S = W.streamer; let x = 500, y = 900;
for (let k = 0; k < 4000; k++) { W.update(1 / 60, x, y); if (k > 5 && !S.stats.queue) break; }
const tudo = (x, y, r) => { const o = [], ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK); for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (const p of S.chunks.get(i + ',' + j)?.props.list || []) if (Math.abs(p.x - x) < r && Math.abs(p.y - y) < r) o.push(p); return o; };
let erros = 0, n = 0, achadas = 0;
for (let k = 0; k < 3000; k++) {
  const a = x + (Math.random() - 0.5) * 2500, b = y + (Math.random() - 0.5) * 2500, r = [60, 160, 260, 660, 1000][k % 5], c = new Set(tudo(a, b, r)), d = S.propsNear(a, b, r); n++; achadas += c.size;
  if (d.length !== c.size || d.some((p) => !c.has(p))) erros++;
  // o mesmo ponto andando devagar, para usar a lista guardada
  const fis = [...c].filter((p) => p.phys), g = W.physics.solidos(a, b, r).filter((p) => Math.abs(p.x - a) < r && Math.abs(p.y - b) < r); if (g.length !== fis.length) erros++;
}
console.log(n, 'buscas,', achadas, 'plantas,', erros, 'diferenças'); process.exit(erros ? 1 : 0);

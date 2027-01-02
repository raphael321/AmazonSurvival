// Nadando, a cabeça fica fora d'água na seca e na cheia: node tools/estudio/nado.mjs
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { RIO, poeNivel } from './nivel.js';");
const { THREE, PersonMesh, RIO, poeNivel } = M, g = await modelo(M, 'assets/pessoa-m.glb'); let ruim = 0; const ref = {};
for (const nivel of [0, -20, 26]) for (const [nome, v, corre] of [['parado', 0, false], ['devagar', 60, false], ['depressa', 120, true]]) {
  poeNivel(nivel); const P = new PersonMesh(new THREE.Scene()), itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca', 'picareta']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = 'm'; P.monta(g, { scene: itens }); P.chao = () => -200;
  const p = { x: 0, y: 0, z: nivel - 56, vx: v, vy: 0, vz: 0, angle: 0, swimming: true, swimT: 0, grounded: true, running: corre, weapon: 'facao' }, L = [], q = new THREE.Vector3();
  for (let i = 0; i < 300; i++) { p.x += v / 60; p.swimT += 1 / 60; P.update(p, 1 / 60); if (i > 120) { P.group.updateMatrixWorld(true); L.push((P.raiz.getObjectByName('Head').getWorldPosition(q).y - RIO.z) / 0.48); } }
  const lo = Math.min(...L), hi = Math.max(...L); if (!nivel) ref[nome] = [lo, hi]; const ok = Math.abs(lo - ref[nome][0]) < 2 && Math.abs(hi - ref[nome][1]) < 2 && hi > 0; if (!ok) ruim++;
  console.log(ok ? 'ok    ' : 'FALHOU', `rio a ${nivel}`.padEnd(10), nome.padEnd(9), `base da cabeça de ${lo.toFixed(0)} a ${hi.toFixed(0)} cm da linha d'água`);
}
process.exit(ruim ? 1 : 0);

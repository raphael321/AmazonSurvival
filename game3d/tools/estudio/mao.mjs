// A mão chega no que vai pegar? Sem navegador: node tools/estudio/mao.mjs [m|f]
// Beber agachado, com a água a várias distâncias e alturas: mede a distância da mão ao ponto da água enquanto ela pega.
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { gesto } from './gestos-vida.js';"), { THREE, PersonMesh, gesto } = M, V = THREE.Vector3, dt = 1 / 60;
const corpos = process.argv.slice(2).filter((a) => /^[mf]$/.test(a)), detalhe = process.argv.includes('--detalhe');
let ruim = 0; const TETO = 8; // cm
for (const corpo of corpos.length ? corpos : ['m', 'f']) for (const r of [18, 21, 24]) for (const alto of [-6, -2, 3, 7]) {
  const P = new PersonMesh(new THREE.Scene()), itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = corpo; P.monta(await modelo(M, `assets/pessoa-${corpo}.glb`), { scene: itens }); P.chao = () => alto;
  const g = gesto('beber', 'facao');
  const p = { x: 0, y: 0, z: alto, vx: 0, vy: 0, vz: 0, angle: 0, weapon: 'facao', grounded: true, moving: false, attack: null };
  for (let i = 0; i < 40; i++) P.update(p, dt);
  p.attack = { t: 0, hit: true, zuniu: true, golpe: g, aim: 0, ponto: { x: r, y: 0, z: -1 }, segura: [] };
  const L = []; for (; p.attack.t < g.comeco + 1.3; p.attack.t += dt) { P.update(p, dt); const t = p.attack.t - g.comeco; if (t < 0.84) continue; const w = P.maos.pega.d.getWorldPosition(new V()), o = P.raiz.getObjectByName('RightArm').getWorldPosition(new V()); L.push([Math.hypot(w.x - r, w.y + 1, w.z) / 0.48, [w.x - r, w.z, w.y + 1].map((v) => (v / 0.48).toFixed(1)), o.distanceTo(new V(r, -1, 0)) / 0.48]); }
  const q = L.map((l) => l[0]).sort((a, b) => a - b); const ok = q[q.length >> 1] < TETO; if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', corpo, 'água a', (r / 0.48).toFixed(0), 'cm, chão', (alto / 0.48).toFixed(0), 'cm: mão a', q[q.length >> 1].toFixed(1), 'cm', detalhe ? `falta x,y,alto ${L[L.length >> 1][1]} alta ${P.passo.alta.toFixed(3)} baixa ${P.passo.baixa.toFixed(3)} ombro a ${L[L.length >> 1][2].toFixed(0)}` : '');
}
console.log(ruim ? `${ruim} fora do limite` : 'a mão chega na água'); process.exit(ruim ? 1 : 0);

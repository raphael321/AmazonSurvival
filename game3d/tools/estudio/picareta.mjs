// O bico da picareta toca o minério? Toca o golpe em várias alturas e mede, no instante da pancada, onde a ponta está.
// Uso: node tools/estudio/picareta.mjs   (sai com erro se errar por mais de TETO centímetros)
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { GOLPES } from './golpes.js'; export { golpeNaAltura, BICO } from './picareta.js';"), { THREE } = M, V = THREE.Vector3, TETO = 6;
let ruim = 0;
for (const corpo of ['m', 'f']) {
  const P = new M.PersonMesh(new THREE.Scene()), g = await modelo(M, `assets/pessoa-${corpo}.glb`), itens = new THREE.Group();
  for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
  for (const h of [0.5, 0.65, 0.8, 0.95, 1.1, 1.25]) {
    const G = M.golpeNaAltura(M.GOLPES.picareta, h, corpo), p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'picareta', attack: null }; P.attack = null;
    for (let t = 0; t < 1; t += 1 / 60) P.update(p, 1 / 60);
    p.attack = { t: 0, golpe: G }; let antes = null, vel = null;
    while (p.attack.t < G.toca - 1e-6) { const dt = Math.min(1 / 60, G.toca - p.attack.t); p.attack.t += dt; P.update(p, dt); P.group.updateMatrixWorld(true); const q = P.armas.picareta.localToWorld(new V(...M.BICO)).divideScalar(48); if (antes) vel = q.clone().sub(antes).divideScalar(dt); antes = q; }
    const e = [antes.x - G.longe, antes.y - h, antes.z - G.lado].map((v) => v * 100), mau = Math.hypot(...e) > TETO; if (mau) ruim++;
    console.log(`${mau ? 'FALHOU' : 'ok    '} ${corpo} pede ${h.toFixed(2)} m · bico a ${antes.x.toFixed(3)} à frente, ${antes.y.toFixed(3)} de altura, ${antes.z.toFixed(3)} de lado · erro ${Math.hypot(...e).toFixed(1)} cm · chega a ${vel.length().toFixed(1)} m/s (${vel.toArray().map((v) => v.toFixed(1))})`);
  }
}
process.exitCode = ruim ? 1 : 0;

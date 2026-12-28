// Prova de passar por cima do tronco, sem navegador: node tools/estudio/salto.mjs [m|f]
// Troncos de várias alturas, andando e correndo, com cada arma. Mede: tranco nas juntas (graus por quadro), quanto a mão
// fica longe da casca enquanto apoia (cm) e se algum pé entra no tronco (cm). Sai com erro se passar do combinado.
import { abre, modelo } from './cru.mjs';

const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { comeca, avanca } from './transpor.js'; export * from './esqueleto.js';"), { THREE } = M, V = THREE.Vector3;
// a mão pode chegar um instante antes de o ombro baixar: daí os 18 cm, que valem para um ou dois quadros
const TETO = { tranco: 46, mao: 18, pe: 4 }, METRO = 48, dt = 1 / 60, corpos = process.argv.slice(2).filter((a) => /^[mf]$/.test(a));
let ruim = 0;
for (const corpo of corpos.length ? corpos : ['m', 'f']) {
  const g = await modelo(M, `assets/pessoa-${corpo}.glb`);
  for (const [modo, R, arma] of [['anda', 18, 'facao'], ['anda', 24, 'machado'], ['anda', 30, 'arco'], ['corre', 21, 'espada'], ['corre', 26, 'lanca'], ['corre', 32, 'arco'], ['pula', 16, 'facao'], ['pula', 18, 'lanca']]) {
    const itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
    const P = new M.PersonMesh(new THREE.Scene()); P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
    const corre = modo !== 'anda', v = (corre ? 4.8 : 1.5) * METRO, X = corre ? 420 : 180, E = R - 6; // tronco redondo, um pouco enterrado
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: arma, running: corre }, antes = {}, pior = { tranco: [0], mao: [0], pe: [0] }, nota = (k, x, ...q) => { if (x > pior[k][0]) pior[k] = [x, ...q]; };
    let foi = false;
    for (let i = 0; i < 300; i++) {
      if (p.salta) M.avanca(p, dt);
      else {
        p.vx += (v - p.vx) * (1 - Math.exp(-dt * 14)); p.x += p.vx * dt;
        const perto = X - R - p.x, longe = X + R - p.x;
        if (!foi && perto <= (corre ? 70 : 18)) { foi = true; const x0 = p.x; M.comeca(p, { perto, longe, topo: E + R, modo, fim: longe + { anda: 27, corre: 50, pula: 58 }[modo], chao: 0, dx: 1, dy: 0, cascaDe: (s) => E + Math.sqrt(Math.max(0, R * R - (x0 + s - X) ** 2)) }); }
      }
      P.update(p, dt);
      const T = p.salta ? p.salta.t.toFixed(2) : foi ? 'depois' : 'antes', S = P.passo.salto;
      for (const n of M.OSSOS) { const q = P.passo.e.o[n].quaternion; if (antes[n] && i > 60) nota('tranco', THREE.MathUtils.radToDeg(antes[n].angleTo(q)), n, T); antes[n] = q.clone(); }
      if (!p.salta) continue;
      if (S.k > 0.99 && P.passo.plano.larga === undefined) nota('mao', S.falta * 100, T);
      P.group.updateMatrixWorld(true);
      for (const n of ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']) { const w = P.raiz.getObjectByName(n).getWorldPosition(new V()); if (p.salta.t > 0.06) nota('pe', ((R - Math.hypot(w.x - X, w.y - E)) / METRO) * 100, n, T); }
    }
    const mau = Object.keys(TETO).filter((k) => pior[k][0] > TETO[k]);
    if (mau.length) ruim++;
    console.log(`${mau.length ? 'FALHOU' : 'ok    '} ${corpo} ${modo.padEnd(6)} topo ${((E + R) / METRO).toFixed(2)} m ${arma.padEnd(8)} ${Object.entries(pior).map(([k, [x, ...q]]) => `${k} ${x.toFixed(1)} ${q.join(' ')}`).join(' · ')}`);
  }
}
console.log(ruim ? `${ruim} travessia(s) fora do combinado` : 'travessias dentro do combinado');
process.exitCode = ruim ? 1 : 0;

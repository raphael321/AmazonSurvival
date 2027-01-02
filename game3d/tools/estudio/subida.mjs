// Prova de subir em tronco, pedra e barranco, sem navegador: node tools/estudio/subida.mjs [m|f]
// Mede: tranco nas juntas (graus por quadro), quanto a mão fica longe da beira (cm) e se pé, joelho, bacia ou peito entram na matéria (cm).
import { abre, modelo } from './cru.mjs';

const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { escala, avanca } from './transpor.js'; export * from './esqueleto.js';"), { THREE } = M, V = THREE.Vector3;
const TETO = { tranco: 40, mao: 13, dentro: 9, chute: 0 }, METRO = 48, dt = 1 / 60, corpos = process.argv.slice(2).filter((a) => /^[mf]$/.test(a));
// formas: superfície vista de cima (m) e se o ponto está dentro da matéria
const tronco = (r, topo) => ({ alto: (x) => (Math.abs(x - 3) < r ? topo - r + Math.sqrt(r * r - (x - 3) ** 2) : -Infinity), dentro: (x, y) => r - Math.hypot(x - 3, y - topo + r) });
const pedra = (topo, incl = 0) => ({ alto: (x) => (x < 2.5 ? -Infinity : x > 5 ? -Infinity : topo + (x - 2.5) * incl), dentro: (x, y) => Math.min(x - 2.5, topo + (x - 2.5) * incl - y) });
const FORMAS = { 'tronco 0,9': tronco(0.55, 0.9), 'tronco 1,3': tronco(0.5, 1.3), 'tronco 1,7 no ar': tronco(0.45, 1.7), 'embaixo do tronco': { ...tronco(0.45, 1.97), rente: -0.15 }, 'tronco 2,1': tronco(0.75, 2.1), 'pedra 0,8': pedra(0.8), 'pedra 1,2': pedra(1.2, 0.1), 'pedra 1,8': pedra(1.8), 'pedra 2,3': pedra(2.3, 0.05) };
let ruim = 0;
for (const corpo of corpos.length ? corpos : ['m', 'f']) {
  const g = await modelo(M, `assets/pessoa-${corpo}.glb`);
  let vez = 0;
  for (const [nome, F] of Object.entries(FORMAS)) {
    const arma = ['espada', 'facao', 'machado', 'lanca', 'arco'][vez++ % 5];
    const itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
    const P = new M.PersonMesh(new THREE.Scene()); P.pedido = corpo; P.monta(g, { scene: itens });
    const chao = (x) => Math.max(0, F.alto(x / METRO) * METRO);
    P.chao = (x, y, z) => { const h = chao(x); return h <= z + 24 ? h : 0; };
    const world = { field: { H: () => 0 }, noTronco: () => false, physics: { bodiesNear: () => [{}], barra: () => false, alturaEm: (b, x) => F.alto(x / METRO) * METRO } };
    let frente = 0; while (!(F.alto(frente) > 0.55)) frente += 0.01;
    const p = { x: (frente - (F.rente ?? 0.32)) * METRO, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: arma }, antes = {}, pior = { tranco: [0], mao: [0], dentro: [0], chute: [0] }, nota = (k, x, ...q) => { if (x > pior[k][0]) pior[k] = [x, ...q]; };
    let foi = false, dura = 0;
    for (let i = 0; i < 260; i++) {
      if (i === 70) { foi = M.escala(world, p, [1, 0]); if (!foi) break; dura = p.salta.dura; }
      if (p.salta) M.avanca(p, dt);
      P.update(p, dt);
      const T = p.salta ? p.salta.t.toFixed(2) : foi ? 'depois' : 'antes';
      for (const n of M.OSSOS) { const q = P.passo.e.o[n].quaternion; if (antes[n] && i > 66) nota('tranco', THREE.MathUtils.radToDeg(antes[n].angleTo(q)), n, T); antes[n] = q.clone(); }
      if (i < 70) continue;
      if (p.salta && p.salta.t > 0.25 && p.salta.t < 0.61) nota('mao', P.passo.salto.falta * 100, T);
      P.group.updateMatrixWorld(true);
      for (const [n, raio] of [['LeftFoot', 0.02], ['RightFoot', 0.02], ['LeftToeBase', 0.01], ['RightToeBase', 0.01], ['LeftLeg', 0.05], ['RightLeg', 0.05], ['Hips', 0.1], ['Spine2', 0.1], ['LeftForeArm', 0.02], ['RightForeArm', 0.02]]) { const w = P.raiz.getObjectByName(n).getWorldPosition(new V()); if (!(F.rente < 0.2 && p.salta && p.salta.t < 0.15)) nota('dentro', (F.dentro(w.x / METRO, w.y / METRO) + raio) * 100, n, T); }
      // começando, os pés ficam embaixo do corpo: nada de chutar o ar
      if (p.salta && p.salta.t < 0.3) { const y = (n) => P.raiz.getObjectByName(n).getWorldPosition(new V()).y / METRO; for (const n of ['LeftFoot', 'RightFoot']) nota('chute', (y(n) - y('Hips') + 0.35) * 100, n, T); }
      if (process.env.PASSOS && i % 6 === 0) console.log(T, 'raiz', (p.x / METRO - frente).toFixed(2), (p.z / METRO).toFixed(2), ...['Hips', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'Head'].map((n) => { const w = P.raiz.getObjectByName(n).getWorldPosition(new V()); return `${n} ${(w.x / METRO - frente).toFixed(2)},${(w.y / METRO).toFixed(2)}`; }));
    }
    const mau = foi ? Object.keys(TETO).filter((k) => pior[k][0] > TETO[k]) : ['não subiu'];
    if (mau.length) ruim++;
    console.log(`${mau.length ? 'FALHOU' : 'ok    '} ${corpo} ${nome.padEnd(16)} ${arma.padEnd(8)} ${foi ? `${dura.toFixed(2)} s, fica a ${(p.z / METRO).toFixed(2)} m · ` + Object.entries(pior).map(([k, [x, ...q]]) => `${k} ${x.toFixed(1)} ${q.join(' ')}`).join(' · ') : 'não subiu'}`);
  }
}
console.log(ruim ? `${ruim} subida(s) fora do combinado` : 'subidas dentro do combinado');
process.exitCode = ruim ? 1 : 0;

// Prova de subir por corda e cipó, sem navegador: node tools/estudio/escalada.mjs [m|f]
// Entra do chão, sobe, para, desce e volta ao chão. Mede: a mão fechada fora da corda (cm), mão e pé apoiados que
// escorregam (cm), a bola do pé longe da pedra ou dentro dela (cm), quanto a junta passaria do limite (graus), o maior
// giro de junta num quadro (graus) e joelho, peito ou cabeça dentro da parede (cm).
import { abre, modelo } from './cru.mjs';

const M = await abre("export { PersonMesh } from './pessoa3d.js'; export * from './pendura.js'; export * from './esqueleto.js';"), { THREE } = M, V = THREE.Vector3;
const TETO = { mao: 2, correMao: 1.5, correPe: 1.5, vao: 3, dentro: 3, limite: 14, tranco: 20, corpo: 0 }, METRO = 48, dt = 1 / 60, corpos = process.argv.slice(2).filter((a) => /^[mf]$/.test(a));
const suave = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// paredes: distância da pedra até o prumo da corda (m, negativo = a pedra recua) numa altura
const FORMAS = { lisa: () => -0.02, inclinada: (y) => -0.02 + 0.10 * (4.5 - y) / 2, 'com degraus': (y) => -0.05 + 0.07 * Math.sin(y * 3.1) + 0.03 * Math.sin(y * 7.7), funda: (y) => -0.02 - 0.16 * suave((y - 1) / 0.6) * suave((3.2 - y) / 0.6) };
let ruim = 0;
for (const corpo of corpos.length ? corpos : ['m', 'f']) {
  const g = await modelo(M, `assets/pessoa-${corpo}.glb`);
  for (const [nome, parede] of Object.entries(FORMAS)) {
    const itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
    const P = new M.PersonMesh(new THREE.Scene()); P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
    const L = M.CICLO, topo = 4.5, PUXA = 0.17, prumo = Array.from({ length: 70 }, (_, i) => i * 0.08).map((y) => { let m = -9; for (let q = Math.min(y, topo); q <= topo; q += 0.08) m = Math.max(m, parede(q)); return m; }), rente = (y) => { let a = 0, w = 0; for (let k = -7; k <= 7; k++) { const i = Math.max(0, y / 0.08 + k), j = Math.min(68, i | 0), v = prumo[j] + (prumo[j + 1] - prumo[j]) * Math.min(1, i - j); a += v * (8 - Math.abs(k)); w += 8 - Math.abs(k); } return a / w + 0.02; }, corda = (y) => rente(y) + Math.min(PUXA, Math.max(0, topo - y) * 0.3), raiz = (y) => [-0.3, 0, 0.3].reduce((a, q) => a + Math.max(0, rente(y + 0.9 + q)), 0) / 3 + M.CORPO, base = -M.altura(M.DESCANSO, L);
    const p = { x: -raiz(0) * METRO, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao' }, antes = {}, firme = {}, pior = Object.fromEntries(Object.keys(TETO).map((k) => [k, [0]])), nota = (k, x, ...q) => { if (x > pior[k][0]) pior[k] = [x, ...q]; };
    let k = 0, fase = M.DESCANSO, v = 0; const onde = (n) => { const w = P.raiz.getObjectByName(n).getWorldPosition(new V()).divideScalar(METRO); return w; };
    for (let i = 0; i < 700; i++) {
      const t = i / 60 - 0.6; let quer = 0;
      if (t > 0) {
        if (t < 1.05) k = t / 1.05; else if (t < 8.9) { k = 1; quer = t < 4 ? 0.8 : t < 5 ? 0 : t < 8.6 ? -1 : 0; if (!quer) quer = Math.max(-0.8, Math.min(0.8, (M.DESCANSO + Math.round((fase - M.DESCANSO) * 2) / 2 - fase) * 7)); } else k = Math.max(0, 1 - (t - 8.9) / 0.85);
        v += Math.max(-4.5 * dt, Math.min(4.5 * dt, quer - v)); fase = Math.max(M.DESCANSO, fase + v * dt); if (fase === M.DESCANSO) v = Math.max(0, v);
        const y = base + M.altura(fase, L), s = raiz(y); p.x = -s * METRO; p.z = y * METRO;
        p.escalada = k > 0 ? { fase, L, base, topo, chao: 0, s0: s, k, vai: Math.abs(v) < 0.12 ? 0 : Math.sign(v), olha: 0, corda, parede } : null; p.grounded = k < 1;
      }
      P.update(p, dt); P.group.updateMatrixWorld(true);
      const T = `t ${t.toFixed(2)} f ${fase.toFixed(2)}`, e = P.passo.e, N = P.passo.pendura;
      for (const n of M.OSSOS) { const q = e.o[n].quaternion; if (antes[n] && i > 30) nota('tranco', THREE.MathUtils.radToDeg(antes[n].angleTo(q)), n, T); antes[n] = q.clone(); }
      if (k < 1) { for (const q in firme) delete firme[q]; continue; }
      for (const l of ['Left', 'Right']) {
        nota('mao', N.erro[l] * 100, l, T);
        for (const [q, f] of [['Hand', 'correMao'], ['Foot', 'correPe']]) {
          const id = l + q, a = M.ponta(id, fase), w = q === 'Hand' ? onde(id).add(e.pega[l].p.clone().applyQuaternion(P.raiz.getObjectByName(id).getWorldQuaternion(new THREE.Quaternion()))) : onde(l + 'ToeBase');
          if (a.ar) { delete firme[id]; continue; } if (firme[id]?.n !== a.n) firme[id] = { n: a.n, w }; nota(f, Math.hypot(w.x - firme[id].w.x, w.y - firme[id].w.y, w.z - firme[id].w.z) * 100, l, T);
        }
        const b = onde(l + 'ToeBase'), s = -b.x - parede(b.y); if (!M.ponta(l + 'Foot', fase).ar) nota('vao', (s - 0.06) * 100, l, T); nota('dentro', (0.005 - s) * 100, l, T);
        const j = onde(l + 'Leg'); nota('corpo', (0.055 + parede(j.y) + j.x) * 100, l + ' joelho', T);
      }
      for (const [n, r] of [['Spine2', 0.14], ['Head', 0.12], ['Hips', 0.13]]) { const w = onde(n); nota('corpo', (r + parede(w.y) + w.x) * 100, n, T); }
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) nota('limite', N.erro[n], n, T);
      if (process.env.PASSOS && i % 8 === 0) console.log(T, ...['Hips', 'Head', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftHand', 'RightHand'].map((n) => { const w = onde(n); return `${n} ${(-w.x).toFixed(2)},${(w.y - p.z / METRO).toFixed(2)}`; }), 'pe', N.erro.Foot.toFixed(0), N.erro.ToeBase.toFixed(0));
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) N.erro[n] = 0;
    }
    const mau = Object.keys(TETO).filter((q) => pior[q][0] > TETO[q]); if (mau.length) ruim++;
    console.log(`${mau.length ? 'FALHOU' : 'ok    '} ${corpo} ${nome.padEnd(12)} ` + Object.entries(pior).map(([q, [x, ...r]]) => `${q} ${x.toFixed(1)}${x > TETO[q] ? ' ' + r.join(' ') : ''}`).join(' · '));
  }
}
console.log(ruim ? `${ruim} subida(s) fora do combinado` : 'subidas por corda dentro do combinado');
process.exitCode = ruim ? 1 : 0;

// O que voa crava onde deve? node tools/estudio/projetil.mjs
// Mundo de mentira: chão, rio, caverna 20 m abaixo do terreno e uma parede. Flecha e lança, a 20 e a 144 quadros por segundo.
import { abre } from './cru.mjs';
const M = await abre("export * from './projetil.js'; export { MeshBVH } from 'three-mesh-bvh';"), { THREE, MeshBVH, voa, TIPOS, lanca } = M, V = THREE.Vector3;
let ruim = 0; const diz = (ok, t) => { if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', t); };
const corpo = (geo, extra = {}) => ({ bvh: new MeshBVH(geo), m: new THREE.Matrix4(), inv: new THREE.Matrix4(), ...extra });
const salao = corpo(new THREE.BoxGeometry(1200, 300, 1200).translate(0, -1000, 0), { cave: true }), parede = corpo(new THREE.BoxGeometry(10, 200, 600).translate(500, 100, 0), { madeira: true });
const mundo = (H, corpos) => ({ field: { H, A: H }, cut: new Set(), physics: { bodiesNear: () => corpos }, streamer: { propsNear: () => [] }, pool: {}, cave: { ready: true, mouthBody: null, inHole: () => false } });
function lancaUma(w, tipo, de, vel, { gruta = false, hz = 60, bichos = [] } = {}) {
  const g = new THREE.Object3D(); g.position.copy(de); const cena = new THREE.Scene(); cena.add(g); const bate = [], agua = [];
  const l = { g, vel: vel.clone(), tipo, gruta, presa: false, de: new THREE.Quaternion(), t: 0, dano: 30, origem: de.clone() }, ctx = { world: w, cena, bichos, acerta: (b) => bate.push('acertou'), impacto: (t) => bate.push(t), agua: () => agua.push(1) };
  let caminho = 0, antes = de.clone(); for (let i = 0; i < hz * 8 && !l.fim; i++) { voa(l, 1 / hz, ctx); if (!l.presa) caminho += g.position.distanceTo(antes); antes = g.position.clone(); if (l.presa && !l.bicho && l.t > 1) break; }
  return { l, bate, agua, p: g.position, caminho };
}
for (const hz of [20, 144]) for (const tipo of ['flecha', 'lanca']) {
  const v = TIPOS[tipo].veloc, plano = mundo(() => 0, []), d = (x, y) => new V(x, y, 0).normalize().multiplyScalar(v);
  let r = lancaUma(plano, tipo, new V(0, 70, 0), d(1, -0.3), { hz }); diz(r.l.presa && r.bate.join() === 'terra' && Math.abs(r.p.y) < TIPOS[tipo].ponta, `${hz} q/s ${tipo}: crava no chão a ${(r.p.x / 48).toFixed(1)} m`);
  r = lancaUma(mundo(() => 0, [parede]), tipo, new V(0, 70, 0), d(1, 0.05), { hz }); diz(r.l.presa && r.bate.join() === 'madeira' && r.p.x < 495, `${hz} q/s ${tipo}: crava na parede da casa, não atravessa`);
  r = lancaUma(mundo(() => 0, [parede]), tipo, new V(490, 70, 0), d(1, 0), { hz }); diz(r.p.x < 495, `${hz} q/s ${tipo}: encostado na parede também não atravessa (${r.bate})`);
  r = lancaUma(mundo(() => 0, [salao]), tipo, new V(0, -1080, 0), d(1, 0.02), { hz, gruta: true }); diz(r.bate[0] === 'pedra' && r.caminho > 480 && r.l.presa && Math.abs(r.p.y + 1150) < 6, `${hz} q/s ${tipo}: na caverna voa ${(r.caminho / 48).toFixed(1)} m, bate na pedra e cai no chão dela`);
  r = lancaUma(mundo(() => -200, []), tipo, new V(0, 70, 0), d(1, -0.3), { hz }); diz(r.agua.length === 1 && r.l.boia && r.p.y > -3, `${hz} q/s ${tipo}: no rio fundo entra na água uma vez e boia`);
  const bicho = { pelvis: [300, 0, 50], mouth: [380, 0, 60], bodyR: 30 }; r = lancaUma(plano, tipo, new V(0, 60, 0), d(1, 0.03), { hz, bichos: [bicho] }); diz(r.bate.join() === 'carne,acertou', `${hz} q/s ${tipo}: acerta o bicho uma vez só`);
  r = lancaUma(mundo(() => 0, [corpo(new THREE.BoxGeometry(10, 300, 600).translate(200, 100, 0), { madeira: true })]), tipo, new V(0, 60, 0), d(1, 0.03), { hz, bichos: [bicho] }); diz(r.bate.join() === 'madeira', `${hz} q/s ${tipo}: bicho atrás da parede não é acertado`);
}
{ // a mira: o arco da queda passa no ponto pedido
  const olha = new V(1, 0.05, 0).normalize(), cam = { getWorldDirection: (v) => v.copy(olha) };
  for (const [tipo, D] of [['flecha', 480], ['flecha', 1800], ['lanca', 700]]) { const T = TIPOS[tipo], de = new V(0, 60, 0), alvo = de.clone().addScaledVector(olha, D), v = lanca(de, alvo, cam, T.veloc, T.g, T.max), t = (alvo.x - de.x) / v.x, y = de.y + v.y * t - 0.5 * T.g * t * t; diz(Math.abs(y - alvo.y) < 12, `${tipo} a ${(D / 48).toFixed(0)} m passa a ${(Math.abs(y - alvo.y) / 48 * 100).toFixed(0)} cm do ponto da mira`); }
}
process.exit(ruim ? 1 : 0);

// A arma atravessa o corpo? node tools/estudio/arma.mjs [m|f] [--so=corrida] [--tudo] [--baixo=0.5]
// Aproxima o corpo por cápsulas (uma por osso, com o raio medido na malha) e mede, quadro a quadro, quanto a lâmina
// entra em cada uma. O braço que segura a arma não conta. Fora do golpe, mede também quanto a arma
// gira de um quadro para o outro. Sai com erro se passar de TETO centímetros ou de TRANCO graus por quadro (60 por segundo).
import { abre, modelo } from './cru.mjs';

const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { GOLPES, ARREMESSO, golpeBaixo } from './golpes.js';"), { THREE, PersonMesh } = M, V = THREE.Vector3;
const METRO = 48, TETO = 1.5, TRANCO = 25, so = process.argv.find((a) => a.startsWith('--so='))?.slice(5), tudo = process.argv.includes('--tudo'), BAIXO = +(process.argv.find((a) => a.startsWith('--baixo='))?.slice(8) || 0); // --baixo=0.5: os golpes mirados num bicho com o meio do corpo a 0,5 m
const PARTES = [['Hips', 'Spine1', 'quadril'], ['Spine1', 'Neck', 'peito'], ['Neck', 'Head', 'pescoço'], ['Head', null, 'cabeça'],
  ...['Left', 'Right'].flatMap((L) => [[L + 'UpLeg', L + 'Leg', 'coxa'], [L + 'Leg', L + 'Foot', 'canela']]), ['LeftArm', 'LeftForeArm', 'braço esq.'], ['LeftForeArm', 'LeftHand', 'antebraço esq.'], ['LeftHand', null, 'mão esq.']];
const COMP = { tocha: [-0.1, 0.5], facao: [-0.07, 0.57], machado: [-0.12, 0.62], picareta: [-0.12, 0.6], espada: [-0.13, 0.82], arco: [-0.75, 0.75], lanca: [-0.62, 1.38] }; // trecho da arma no eixo do cabo (m)

async function pessoa(corpo) {
  const P = new PersonMesh(new THREE.Scene()), g = await modelo(M, `assets/pessoa-${corpo}.glb`), itens = new THREE.Group();
  for (const n of Object.keys(COMP)) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
  P.group.updateMatrixWorld(true);
  const osso = (n) => P.raiz.getObjectByName(n), w = (n) => osso(n).getWorldPosition(new V()), v = new V();
  // raio: mediana da distância dos pontos da malha até o osso que mais manda neles
  const partes = PARTES.map(([a, b, nome]) => {
    const A = w(a), B = b ? w(b) : nome === 'cabeça' ? A.clone().add(new V(0, 0.16 * METRO, 0)) : A.clone(), d = [];
    P.raiz.traverse((o) => {
      if (!o.isSkinnedMesh || /cabelo|barba/.test(o.material.name)) return;
      const S = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight;
      for (let i = 0; i < S.count; i += 2) {
        let k = 0; for (let j = 1; j < 4; j++) if (W.getComponent(i, j) > W.getComponent(i, k)) k = j;
        if (o.skeleton.bones[S.getComponent(i, k)].name !== a && !(nome === 'peito' && o.skeleton.bones[S.getComponent(i, k)].name === 'Spine2')) continue;
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        const l = A.distanceToSquared(B) < 1e-6 ? null : new THREE.Line3(A, B); d.push((l ? l.closestPointToPoint(v, true, new V()) : A).distanceTo(v));
      }
    });
    d.sort((x, y) => x - y);
    return { a, b, nome, raio: (d[Math.floor(d.length * 0.5)] || 2) / METRO, alto: nome === 'cabeça' ? osso(a).worldToLocal(B.clone()) : null };
  });
  return { P, partes, osso };
}
// menor distância entre dois segmentos, por amostragem do primeiro
const _l = new THREE.Line3(), _q = new V(), _p = new V();
function dist(a, b, c, d) { let m = 1e9; _l.set(c, d); const ponto = c.distanceToSquared(d) < 1e-6; for (let i = 0; i <= 12; i++) { _p.lerpVectors(a, b, i / 12); m = Math.min(m, ponto ? c.distanceTo(_p) : _l.closestPointToPoint(_p, true, _q).distanceTo(_p)); } return m; }

const perto = (t, a) => Math.abs(t - a) < 1 / 121, golpe = (P, p, t) => { // todos os golpes da arma em seguida, emendados e com um respiro no fim
  if (t < 1) { P.fila = [...M.GOLPES[p.weapon].map((g) => (BAIXO ? M.golpeBaixo(g, p.weapon, BAIXO) : g)), ...(p.weapon === 'lanca' ? [M.ARREMESSO] : []), null, M.GOLPES[p.weapon][0]]; p.attack = null; return; }
  if (p.attack && (p.attack.t += 1 / 60) > (P.fila[0] ? p.attack.golpe.solta : p.attack.golpe.dura)) p.attack = null;
  if (!p.attack && P.fila.length) { const g = P.fila.shift(); if (g) p.attack = { t: 0, golpe: g }; }
};
const cenas = {
  parado: { v: () => 0 }, 'andar 0,8': { v: () => 0.8 }, 'andar 1,3': { v: () => 1.3 }, 'trote 2,4': { v: () => 2.4 }, 'corrida 4,8': { v: () => 4.8 }, 'arranca e para': { v: (t) => (t < 1.5 ? 0 : t < 3 ? 4.8 : 0) },
  curvas: { v: () => 2.4, giro: (t) => Math.sin(t * 2) * 1.4 }, 'golpe parado': { v: () => 0, faz: golpe }, 'golpe trotando': { v: () => 2.4, faz: golpe }, 'golpe correndo': { v: () => 4.8, faz: golpe },
  pulo: { v: () => 4.8, faz: (P, p, t) => { const s = t - 2; p.grounded = !(s > 0 && s < 0.48); p.vz = p.grounded ? 0 : 360 - 1500 * s; p.z = p.grounded ? 0 : Math.max(0, 360 * s - 750 * s * s); } },
};
let ruim = 0;
const corpos = process.argv.slice(2).filter((a) => /^[mf]$/.test(a));
const soArma = process.argv.slice(2).find((a) => /^--arma=/.test(a))?.slice(7);
for (const corpo of corpos.length ? corpos : ['m', 'f']) for (const arma of ['facao', 'machado', 'picareta', 'espada', 'lanca', 'arco', 'tocha']) for (const [nome, c] of Object.entries(cenas)) {
  if ((soArma && arma !== soArma) || (so && !nome.includes(so)) || (arma === 'arco' && c.faz === golpe)) continue;
  const { P, partes, osso } = await (pessoa[corpo] ||= pessoa(corpo)), p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: arma }, dt = 1 / 60, pior = {};
  let n = 0, fora = 0, gira = 0, cede = 0, antes = null;
  P.attack = null;
  for (let t = 0; t < 5; t += dt) {
    const v = c.v(t) * METRO, g = c.giro ? c.giro(t) : 0, k = 1 - Math.exp(-dt * 14);
    p.vx += (Math.cos(g) * v - p.vx) * k; p.vy += (Math.sin(g) * v - p.vy) * k; p.angle += Math.atan2(Math.sin(g - p.angle), Math.cos(g - p.angle)) * (1 - Math.exp(-dt * 12));
    p.x += p.vx * dt; p.y += p.vy * dt; c.faz?.(P, p, t); P.update(p, dt);
    if (t < 0.9) continue;
    P.group.updateMatrixWorld(true);
    const o = P.armas[arma], [y0, y1] = COMP[arma], A = o.localToWorld(new V(0, y0, 0)), B = o.localToWorld(new V(0, y1, 0));
    const eixo = B.clone().sub(A).normalize().applyAxisAngle(new V(0, 1, 0), -P.group.rotation.y);
    if (antes && !p.attack) gira = Math.max(gira, (antes.angleTo(eixo) * 180) / Math.PI);
    antes = eixo;
    cede = Math.max(cede, P.empunha.cede);
    let q = 0;
    const solta = p.attack?.golpe === M.ARREMESSO && p.attack.t > M.ARREMESSO.toca; // a lança já saiu da mão
    for (const s of solta ? [] : partes) {
      if (P.passo.gesto.cabo > 0.3 && /esq/.test(s.nome) && !/coxa|canela/.test(s.nome)) continue; // a mão que segura o cabo encosta nele
      const a = osso(s.a).getWorldPosition(new V()), b = s.b ? osso(s.b).getWorldPosition(new V()) : s.alto ? osso(s.a).localToWorld(s.alto.clone()) : a;
      const e = 100 * (s.raio - dist(A, B, a, b) / METRO);
      if (e > (pior[s.nome]?.[0] || 0)) pior[s.nome] = [e, t, P.fase];
      q = Math.max(q, e);
    }
    n++; if (q > TETO) fora++;
  }
  const L = Object.entries(pior).sort((a, b) => b[1][0] - a[1][0]), mau = (L.length && L[0][1][0] > TETO) || gira > TRANCO;
  if (mau) ruim++;
  if (mau || tudo) console.log(`${mau ? 'FALHOU' : 'ok    '} ${corpo} ${arma.padEnd(8)} ${nome.padEnd(16)} gira até ${gira.toFixed(0)}°/quadro, ${cede.toFixed(0)}° dentro da mão · ${mau ? `${((100 * fora) / n).toFixed(0)}% dos quadros · ` : ''}${L.slice(0, 4).map(([k, [e, t, f]]) => `${k} ${e.toFixed(1)} cm (t ${t.toFixed(2)} s, fase ${f.toFixed(2)})`).join(', ')}`);
}
// trocar de arma no meio de um golpe (o jogador aperta 1 a 5 quando quer): a pose não pode quebrar
if (!so && !soArma) for (const corpo of corpos.length ? corpos : ['m', 'f']) {
  const { P } = await (pessoa[corpo] ||= pessoa(corpo)), armas = ['facao', 'machado', 'picareta', 'espada', 'lanca', 'tocha']; let quebrou = '';
  for (const de of armas) for (const para of [...armas, 'arco']) for (const quando of [0, 0.1, 0.3]) {
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: de, attack: { t: 0, golpe: M.GOLPES[de][0] } };
    try { for (let t = 0; t < 1.2; t += 1 / 60) { if (t >= quando) p.weapon = para; if (p.attack && (p.attack.t += 1 / 60) > p.attack.golpe.dura) p.attack = null; P.attack = p.attack; P.update(p, 1 / 60); } if (!P.passo.gesto.vec.every(Number.isFinite)) quebrou = `${de} para ${para}: pose inválida`; } catch (e) { quebrou = `${de} para ${para} em ${quando} s: ${e.message}`; }
  }
  if (quebrou) ruim++; console.log(`${quebrou ? 'FALHOU' : 'ok    '} ${corpo} troca de arma no meio do golpe ${quebrou}`);
}
console.log(ruim ? `${ruim} situações com a arma dentro do corpo` : 'nenhuma arma entra no corpo');
process.exitCode = ruim ? 1 : 0;

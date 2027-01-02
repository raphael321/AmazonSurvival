// Amacia os pesos da pele numa região: onde a coxa encontra a barriga, a escultura troca de osso de um vértice
// para o outro e a dobra rasga quando a perna abre. Média entre vizinhos, com as costuras da textura soldadas.
import * as THREE from 'three';

const p = new THREE.Vector3();

/** Orelhas que se mexem: a escultura as prende à cabeça. Um osso novo para cada uma, na base, com o peso crescendo até a ponta.
 *  cena: a do modelo, antes de copiar; lista: [base x, y, z, ponta x, y, z] em frações do comprimento, no mesmo eixo de 'olhos'. */
export function poeOrelhas(cena, lista, comp) {
  cena.updateMatrixWorld(true);
  const malhas = []; cena.traverse((o) => { if (o.isSkinnedMesh) malhas.push(o); });
  const esq = malhas[0].skeleton, iC = esq.bones.findIndex((b) => /Head_2$/.test(b.name)), cabeca = esq.bones[iC];
  const D = new THREE.Matrix4().multiplyMatrices(cabeca.matrixWorld, esq.boneInverses[iC]), n0 = esq.bones.length, a = new THREE.Vector3(), eixo = new THREE.Vector3(), q = new THREE.Vector3();
  const novos = lista.map((l, i) => {
    const o = new THREE.Bone(); o.name = 'Orelha_' + i; o.position.copy(cabeca.worldToLocal(a.set(l[0], l[1], l[2]).multiplyScalar(comp))); cabeca.add(o); o.updateMatrixWorld(true);
    return [o, o.matrixWorld.clone().invert().multiply(D)];
  });
  for (const s of new Set(malhas.map((o) => o.skeleton))) for (const [o, inv] of novos) { s.bones.push(o); s.boneInverses.push(inv.clone()); }
  for (const s of new Set(malhas.map((o) => o.skeleton))) { s.boneMatrices = new Float32Array(s.bones.length * 16); s.boneTexture = null; }
  for (const g of new Set(malhas.map((o) => o.geometry))) {
    const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, M = malhas.find((o) => o.geometry === g);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(M.bindMatrix).applyMatrix4(D).divideScalar(comp);
      lista.forEach((l, k) => {
        a.set(l[0], l[1], l[2]); eixo.set(l[3], l[4], l[5]).sub(a); const L = eixo.length(); eixo.divideScalar(L); q.copy(p).sub(a);
        const t = q.dot(eixo) / L, fora = q.addScaledVector(eixo, -t * L).length(); if (t < -0.1 || t > 1.4 || fora > L * 0.85) return;
        const w = THREE.MathUtils.smoothstep(t, -0.05, 0.45) * (1 - THREE.MathUtils.smoothstep(fora, L * 0.6, L * 0.85)); if (w < 0.01) return;
        let menor = 0; for (let c = 1; c < 4; c++) if (SW.getComponent(i, c) < SW.getComponent(i, menor)) menor = c;
        for (let c = 0; c < 4; c++) SW.setComponent(i, c, c === menor ? w : SW.getComponent(i, c) * (1 - w)); SI.setComponent(i, menor, n0 + k);
      });
    }
    SI.needsUpdate = SW.needsUpdate = true;
  }
}

/** centro e raio no espaço da malha, em pose de descanso. O efeito some na borda da região. */
export function amaciaPesos(malha, centro, raio, voltas = 36) {
  const g = malha.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, nb = malha.skeleton.bones.length;
  const solda = new Map(), dono = new Int32Array(P.count).fill(-1), pontos = [], passo = raio * 1e-3;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i); const d = p.distanceTo(centro); if (d > raio * 1.15) continue;
    const ch = `${Math.round(p.x / passo)},${Math.round(p.y / passo)},${Math.round(p.z / passo)}`;
    let n = solda.get(ch); if (n === undefined) { solda.set(ch, (n = pontos.length)); pontos.push({ v: [], viz: new Set(), f: 1 - THREE.MathUtils.smoothstep(d, raio * 0.6, raio), w: new Float32Array(nb) }); for (let k = 0; k < 4; k++) pontos[n].w[SI.getComponent(i, k)] += SW.getComponent(i, k); }
    dono[i] = n; pontos[n].v.push(i);
  }
  const I = g.index.array;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = dono[I[t + k]], b = dono[I[t + ((k + 1) % 3)]]; if (a >= 0 && b >= 0 && a !== b) { pontos[a].viz.add(b); pontos[b].viz.add(a); } }
  for (let r = 0; r < voltas; r++) {
    const novo = pontos.map((o) => {
      if (!o.f || !o.viz.size) return o.w;
      const w = new Float32Array(nb); for (const v of o.viz) for (let b = 0; b < nb; b++) w[b] += pontos[v].w[b];
      for (let b = 0; b < nb; b++) w[b] = o.w[b] + (w[b] / o.viz.size - o.w[b]) * 0.6 * o.f; return w;
    });
    pontos.forEach((o, i) => { o.w = novo[i]; });
  }
  for (const o of pontos) {
    if (!o.f) continue;
    const ord = [...o.w.keys()].sort((a, b) => o.w[b] - o.w[a]).slice(0, 4), soma = ord.reduce((s, b) => s + o.w[b], 0) || 1;
    for (const i of o.v) ord.forEach((b, k) => { SI.setComponent(i, k, b); SW.setComponent(i, k, o.w[b] / soma); });
  }
  SI.needsUpdate = SW.needsUpdate = true;
}

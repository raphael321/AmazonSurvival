// Amacia os pesos da pele numa região: onde a coxa encontra a barriga, a escultura troca de osso de um vértice
// para o outro e a dobra rasga quando a perna abre. Média entre vizinhos, com as costuras da textura soldadas.
import * as THREE from 'three';

const p = new THREE.Vector3();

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

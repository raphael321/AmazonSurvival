// O bicho que leva um golpe, sem navegador: o corpo cede para longe de quem bateu, sem salto de um quadro para o outro, as patas ficam no chão e ele volta.
// Uso: node tools/estudio/golpe-bicho.mjs
import { abre, modelo } from './cru.mjs';
const M = await abre("export { RigBody } from './rigs.js'; export { Dino, SPECIES } from './dinos.js';"), { THREE, RigBody, Dino, SPECIES } = M, DT = 1 / 60, V = THREE.Vector3;
let semente = 7; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const W = { floorAt: () => 0, groundZ: () => 0, field: { H: () => 50, A: () => 50, slope: () => 0 } }; let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok    ' : 'FALHOU', t); };
for (const kind of ['onca', 'cutia', 'paca', 'amazon']) {
  const g = await modelo(M, `assets/bicho-${kind === 'amazon' ? 'amazonssauro' : kind}.glb`);
  for (const [lado, rx, ry] of [['da esquerda', 0, 1], ['da direita', 0, -1], ['de frente', -1, 0]]) {
    const corre = (bate) => { // a mesma cena com e sem golpe: a diferença é só o golpe
      semente = 7; const d = new Dino(kind, 0, 0, W), B = new RigBody(new THREE.Scene(), g, d.sp), L = []; d.a = 0; d.scale = 1; d.body = B; d.state = 'idle'; d.timer = 99; d.t = 3;
      for (let i = 0; i < 100; i++) { if (bate && i === 30) { d.fisgada = 1; d.recuo = [rx, ry, 0.8]; } d.fisgada = (d.fisgada || 0) * Math.exp(-DT * 9); B.update(d, W, true, DT); B.group.updateMatrixWorld(true); const w = (n) => B.bones[n]?.getWorldPosition(new V()); L.push({ cab: w('Head_2') || w('Head_1') || w('Head_0'), corpo: w('Spine_2') || w('Spine_1'), pes: B.quatro ? B.quatro.pernas.map((p) => { const b = p.pata; return b.getWorldPosition(new V()); }) : [], tudo: Object.values(B.bones).map((b) => b.getWorldPosition(new V())) }); }
      return { L, k: B.len * B.scale };
    };
    const { L: A } = corre(false), { L: C, k } = corre(true), dif = (f) => A.map((a, i) => f(C[i]).clone().sub(f(a))), corpo = dif((q) => q.corpo), cab = dif((q) => q.cab), para = (v) => v.x * rx + v.z * ry;
    const [maior, qual] = C.slice(1).reduce((m, q, i) => { q.tudo.forEach((p, j) => { const s = p.distanceTo(C[i].tudo[j]); if (s > m[0]) m = [s, j + ' q' + (i - 29)]; }); return m; }, [0]); if (process.env.V) console.log('   ', maior.toFixed(1), qual);
    const pico = corpo.reduce((m, v, i) => (para(v) > para(corpo[m]) ? i : m), 0), salto = Math.max(...C.slice(1).map((q, i) => Math.max(...q.tudo.map((p, j) => p.distanceTo(C[i].tudo[j]))))), chao = Math.min(...C.flatMap((q) => q.tudo.map((p) => p.y))) - Math.min(...A.flatMap((q) => q.tudo.map((p) => p.y)));
    const pes = C[0].pes.length && C[0].pes[0] ? Math.max(...C.map((q, i) => Math.max(...q.pes.map((p, j) => p.distanceTo(A[i].pes[j]))))) : NaN;
    console.log(`  ${kind} ${lado}: corpo ${para(corpo[pico]).toFixed(1)} u no quadro ${pico - 30}, cabeça ${para(cab[pico]).toFixed(1)} u, sobra no fim ${corpo.at(-1).length().toFixed(2)}, maior passo num quadro ${((100 * salto) / k).toFixed(1)}% do corpo, pés ${pes.toFixed(2)} u, chão ${chao.toFixed(2)}`);
    ok(para(corpo[pico]) > Math.min(3, k * 0.01) && para(cab[pico]) > -k * 0.02 && corpo.at(-1).length() < k * 0.006 && pes < k * 0.02 && salto < k * 0.07 && chao > -k * 0.02, `${kind} ${lado}: cede para longe, sem salto, e volta`);
  }
}
console.log(erros ? erros + ' falha(s)' : 'tudo certo'); process.exitCode = erros ? 1 : 0;

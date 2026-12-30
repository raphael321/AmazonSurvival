// A onça e o tronco: não entra nele, não para no vazio em volta e passa onde a árvore já foi cortada. Uso: node tools/estudio/tronco-bichos.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, TRONCOS, FAIXAS } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { TRONCOS, FAIXAS } from './troncos.js'; import './cavelife.js';");
let semente = 9; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const W = new World3D(new THREE.Scene(), {}), H = (x, y) => W.field.H(x, y), DT = 1 / 60; let ruim = 0;
const enche = (x, y) => { W.streamer.clear(); for (let i = 0; i < 400; i++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; } };
// distância da beira do tronco de verdade na altura do corpo (negativa: dentro)
const beira = (p, x, y, z) => { const F = TRONCOS[p.sp]; if (!F) return Math.hypot(x - p.x, y - p.y) - p.collider; const k = 48 * p.s, c = Math.cos(p.rot), s = Math.sin(p.rot), h = (z + 45 - p.z) / k; let i = FAIXAS.findIndex((f) => h < f); if (i < 0) i = FAIXAS.length - 1; let m = 1e9; for (let q = 0, l = F[i]; q < l.length; q += 3) m = Math.min(m, Math.hypot(x - p.x - (l[q] * c + l[q + 1] * s) * p.s, y - p.y - (l[q + 1] * c - l[q] * s) * p.s) - l[q + 2] * p.s); return m; };
for (const especie of ['sumauma', 'outras', 'cortada']) {
  const A = []; for (let k = 0; A.length < 8 && k < 60; k++) { const x = 3000 + (k % 8) * 1900, y = -6000 + (k >> 3) * 1900; enche(x, y); const p = W.streamer.propsNear(x, y, 1100).find((q) => q.kind === 'tree' && q.collider > 14 && (q.sp === 'sumauma') === (especie !== 'outras') && H(q.x, q.y) > 20 && W.field.slope(q.x, q.y) < 0.3); if (p) A.push(p); }
  let fundo = 0, longe = 0, mord = 0, preso = 0, n = 0;
  for (const p of A) for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + 0.3; let r = 20; while (r < 300 && beira(p, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, H(p.x, p.y)) < 22) r += 4; // encostado na casca, do outro lado da onça
    if (especie === 'cortada') { W.cut.add(p.id); r = 0; }
    const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, P = { x, y, z: H(x, y), hp: 100, dead: false }, b = a + Math.PI, D = new Dinos(new THREE.Scene(), W); D.spotFor = () => null; enche(p.x, p.y);
    const d = D.spawn('onca', p.x + Math.cos(b) * 420, p.y + Math.sin(b) * 420); if (!d.okGround(W, d.x, d.y)) continue; n++;
    for (let i = 0; i < 30 * 60; i++) {
      d.angry = 5; d.bodyR = 20; d.pelvis = null; d.chest = d.mouth = [d.x + Math.cos(d.a) * 21, d.y + Math.sin(d.a) * 21, d.z + 30]; const ev = []; P.x = x; P.y = y; D.update(DT, P, ev); mord += ev.length;
      if (especie !== 'cortada') { const e = beira(p, d.x, d.y, d.z); fundo = Math.min(fundo, e); }
      if (d.travado > 0.5) preso += DT;
    }
    if (especie === 'cortada') W.cut.delete(p.id);
  }
  const ok = fundo > -2 && mord > n; if (!ok) ruim++;
  console.log(ok ? 'ok  ' : 'NÃO ', especie.padEnd(8), `${n} rodadas de 30 s: ${mord} mordidas, entrou ${(-fundo / 48 * 100).toFixed(0)} cm no tronco, parada ${(preso / n).toFixed(1)} s por rodada`);
}
process.exit(ruim ? 1 : 0);

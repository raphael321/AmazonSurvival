// A forma da caverna, sem navegador: quanto demora, quantas faces, se dá para andar da boca até o fundo de cada galeria,
// se algo sai pela superfície e se todo minério fica ao alcance. Uso: node tools/estudio/gruta.mjs [planta.svg]
import { writeFile } from 'node:fs/promises';
import { abre } from './cru.mjs';

const M = await abre("export { World3D } from './world3d.js'; export { DEFAULTS3D } from './field.js'; export { Cave } from './cave.js'; export { Waterfall } from './waterfall.js'; export * as MIN from './minerio.js';");
const { THREE } = M, cena = new THREE.Scene(), W = new M.World3D(cena, { ...M.DEFAULTS3D });
const wf = new M.Waterfall(cena, W), wl = wf.find(0, 0); wf.build(wl); W.clearZones = wf.clearZones; const sp = wf.viewpoint() || W.findSpawn(0, 0);
for (let k = 0; k <= 6; k++) W.clearZones.push({ x: sp[0] + (wf.top[0] - sp[0]) * (k / 6), y: sp[1] + (wf.top[1] - sp[1]) * (k / 6), r: 170, corredor: true });
const C = new M.Cave(cena, W), t0 = performance.now(); C.build(C.find(...sp), null);
const G = C.gruta, faz = performance.now() - t0; let ruim = 0; const falha = (t) => { ruim++; console.log('FALHA', t); };
console.log('montou em', Math.round(faz), 'ms; faces', C.corpo.index.count / 3, '; galerias', G.galerias.length, '; blocos', G.blocos.length, '; volume', G.volume?.lados.join('x') ?? C.volume.lados.join('x'));
console.log('boca', Math.round(C.mouth.x), Math.round(C.mouth.y), 'salão', Math.round(C.hall.x), Math.round(C.hall.y), 'piso', Math.round(C.hall.floor));

// teto sempre debaixo da terra, menos no começo do túnel
{ const P = C.corpo.attributes.position; let n = 0, p = 1e9; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getZ(i), z = P.getY(i); if (Math.hypot(x - G.caminho[0].x, y - G.caminho[0].y) < 700) continue; const f = W.field.H(x, y) - z; p = Math.min(p, f); if (f < 15) n++; } console.log('menor espessura de terra por cima', Math.round(p)); if (n) falha(n + ' vértices saem do chão'); }

// anda de verdade, com a física do jogo, por todos os pontos de um caminho
const anda = (nome, pts) => {
  const e = { x: pts[0].x, y: pts[0].y, z: pts[0].floor + 6, grounded: true }; let i = 1, preso = 0, pior = 0;
  for (let n = 0; n < 6000 && i < pts.length; n++) {
    const dx = pts[i].x - e.x, dy = pts[i].y - e.y, l = Math.hypot(dx, dy); if (l < 26) { i++; preso = 0; continue; }
    const desvia = preso > 40 ? Math.sin(preso / 40) * 1.3 : 0, a = Math.atan2(dy, dx) + desvia, ax = e.x, ay = e.y; e.x += Math.cos(a) * 115 / 60; e.y += Math.sin(a) * 115 / 60;
    W.physics.pushOut(e, 12, 88, W.physics.bodiesNear(e.x, e.y)); W.physics.stepZ(e, 1 / 60); preso = Math.hypot(e.x - ax, e.y - ay) > 1.2 && !preso ? 0 : preso + 1; pior = Math.max(pior, preso);
    if (preso > 700) break;
  }
  if (i < pts.length) falha(`${nome}: parou no ponto ${i} de ${pts.length} em ${[e.x, e.y, e.z].map(Math.round)}`); else console.log('andou', nome);
};
W.cave = C;
const meio = { x: C.hall.x - Math.cos(G.entra + 2.92) * 90, y: C.hall.y - Math.sin(G.entra + 2.92) * 90, floor: C.hall.floor };
anda('da boca ao salão', [...G.caminho.slice(1), meio]); anda('do salão à boca', [meio, ...G.caminho.slice(1).reverse()]);
G.galerias.forEach((g, i) => { anda('galeria ' + i, [meio, ...g.pts, g.cam]); anda('volta da galeria ' + i, [g.cam, ...g.pts.slice().reverse(), meio]); });

if (C.minerios) for (const v of C.minerios.veios) {
  const c = G.chao(v.x + v.n[0] * 45, v.y + v.n[1] * 45, v.z + 10);
  if (c === null) falha('minério sem chão na frente: ' + v.tipo); else console.log(v.tipo.padEnd(12), 'altura', Math.round(v.z - c), 'pedaços', v.pedacos.length);
}
if (process.argv[2]) { // planta a 45 do piso, e o corte do salão
  const s = 3, { x, y, r } = C.hall, R = 1100, at = (X, Y, Z) => { const d = G.d(X, Y, Z); return d < 0; }; let o = '';
  const h = 12; for (let i = -R; i < R; i += h) for (let j = -R; j < R; j += h) { let pe = C.hall.floor + 45; if (at(x + i, y + j, pe)) o += `<rect x="${(i + R) / s}" y="${(j + R) / s}" width="4.2" height="4.2" fill="#e8d8b8"/>`; }
  for (let i = -r; i < r; i += 8) for (let z = -40; z < 460; z += 8) if (at(x + Math.cos(G.entra) * i, y + Math.sin(G.entra) * i, C.hall.floor + z)) o += `<rect x="${(i + r) / 2 + 760}" y="${300 - z / 2}" width="4.2" height="4.2" fill="#c8b8f8"/>`;
  await writeFile(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1340" height="740"><rect width="1340" height="740" fill="#333"/>${o}</svg>`);
}
console.log(ruim ? ruim + ' falhas' : 'tudo certo'); process.exit(ruim ? 1 : 0);

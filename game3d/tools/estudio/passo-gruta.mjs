// Velocidade de quem anda na caverna, com o mesmo caminho do jogo (resolve e depois stepZ): mostra onde o chão ou a parede freia.
// Uso: node tools/estudio/passo-gruta.mjs
import { abre } from './cru.mjs';
const M = await abre("export { World3D } from './world3d.js'; export { DEFAULTS3D } from './field.js'; export { Cave } from './cave.js'; export { Waterfall } from './waterfall.js';");
const cena = new M.THREE.Scene(), W = new M.World3D(cena, { ...M.DEFAULTS3D });
const wf = new M.Waterfall(cena, W); wf.build(wf.find(0, 0)); W.clearZones = wf.clearZones; const sp = wf.viewpoint() || W.findSpawn(0, 0);
for (let k = 0; k <= 6; k++) W.clearZones.push({ x: sp[0] + (wf.top[0] - sp[0]) * (k / 6), y: sp[1] + (wf.top[1] - sp[1]) * (k / 6), r: 170, corredor: true });
const C = new M.Cave(cena, W); C.build(C.find(...sp), null); W.cave = C; const G = C.gruta;
let ruim = 0;
const anda = (nome, pts, V, lado = 0, fps = 60) => {
  const e = { x: pts[0].x, y: pts[0].y, z: pts[0].floor + 6, grounded: true, height: 88 }, dt = 1 / fps, lento = [], R = []; let i = 1, tudo = 0, n = 0;
  for (; n < 5000 && i < pts.length; n++) {
    const q = pts[i], b = pts[i - 1], h = Math.atan2(q.y - b.y, q.x - b.x), dx = q.x - Math.sin(h) * lado - e.x, dy = q.y + Math.cos(h) * lado - e.y, l = Math.hypot(dx, dy);
    if (l < 30 || (dx * Math.cos(h) + dy * Math.sin(h)) < 0) { i++; continue; }
    const px = e.x, py = e.y, pz = e.z; e.x += (dx / l) * V * dt; e.y += (dy / l) * V * dt;
    W.resolve(e, 12, px, py); W.stepZ(e, dt);
    const v = Math.hypot(e.x - px, e.y - py) / dt / V; tudo += v; R.push([v, e.x, e.y, e.z, (e.z - pz) / dt, i, e.grounded]);
  }
  const m = 12; for (let k = 0; k + m <= R.length; k += m) { const f = R.slice(k, k + m), v = f.reduce((a, r) => a + r[0], 0) / m; if (v < 0.75) lento.push(`${Math.round(v * 100)}% em ${f[0].slice(1, 4).map(Math.round)} (ponto ${f[0][5]}, sobe ${Math.round(f[0][4])}/s${f.every((r) => r[6]) ? '' : ', no ar'})`); }
  console.log(`${nome} lado ${lado} V ${V} ${fps} Hz: média ${Math.round(100 * tudo / n)}%${i < pts.length ? ' PAROU no ponto ' + i : ''}`, lento.slice(0, 6).join(' | ')); if (lento.length || i < pts.length) ruim++;
};
const P = G.caminho; console.log('túnel', P.map((p) => [p.x, p.y, p.floor, p.R].map(Math.round).join('/')).join(' '));
for (const V of [115, 230]) for (const l of [0, -45, 45]) { anda('desce', P, V, l); anda('sobe', P.slice().reverse(), V, l); }
anda('desce', P, 115, 0, 144);
G.galerias.forEach((g, i) => anda('galeria ' + i, [...g.pts, g.cam], 115));
console.log(ruim ? ruim + ' caminhos com trecho lento' : 'tudo certo'); process.exit(ruim ? 1 : 0);

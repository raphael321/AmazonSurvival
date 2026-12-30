// Uso: node tools/estudio/nichos.mjs <parte> <partes> [giro 0..1]   (rode as partes juntas)
// lugares baixos ao pé da parede: entra andando e não sai em nenhum dos 16 rumos
import { abre } from './cru.mjs';
const M = await abre("export { World3D } from './world3d.js'; export { DEFAULTS3D } from './field.js'; export { Cave } from './cave.js'; export { Waterfall } from './waterfall.js';");
const cena = new M.THREE.Scene(), W = new M.World3D(cena, { ...M.DEFAULTS3D }), wf = new M.Waterfall(cena, W); wf.build(wf.find(0, 0)); W.clearZones = wf.clearZones; const sp = wf.viewpoint() || W.findSpawn(0, 0);
for (let k = 0; k <= 6; k++) W.clearZones.push({ x: sp[0] + (wf.top[0] - sp[0]) * (k / 6), y: sp[1] + (wf.top[1] - sp[1]) * (k / 6), r: 170, corredor: true });
const C = new M.Cave(cena, W); C.build(C.find(...sp), null); W.cave = C;
 const G = C.gruta, P = +(process.argv[2] || 0), N = +(process.argv[3] || 1), GIRO = +(process.argv[4] || 0), T0 = performance.now();
const tenta = (x0, y0, z0) => { for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, e = { x: x0, y: y0, z: z0, height: 88, grounded: true, vz: 0, subsolo: true }; for (let i = 0; i < 70; i++) { const px = e.x, py = e.y; e.x += Math.cos(a) * 115 / 60; e.y += Math.sin(a) * 115 / 60; W.resolve(e, 12, px, py); W.stepZ(e, 1 / 60); } if (Math.hypot(e.x - x0, e.y - y0) > 60) return true; } return false; };
const L = [...C.path.slice(4).map((p) => [p.x, p.y, p.floor]), ...G.galerias.flatMap((g) => g.pts.map((p) => [p.x, p.y, p.floor])), ...G.camaras.flatMap((c) => [0, 1, 2, 3, 4, 5].map((i) => [c.x + Math.cos(i) * c.W * 0.5, c.y + Math.sin(i) * c.W * 0.5, c.floor])), ...Array.from({ length: 40 }, (_, i) => [C.hall.x + Math.cos(i / 40 * 6.283) * 330, C.hall.y + Math.sin(i / 40 * 6.283) * 330, C.hall.floor])];
let andou = 0, presos = []; const vistos = new Set();
for (let i = P; i < L.length; i += N) for (let r = 0; r < 24; r++) { if (performance.now() - T0 > 75000) { console.log('tempo', i); i = 1e9; break; }
  const [x, y, z] = L[i], a = (r + (i % 3) / 3 + GIRO) / 24 * 6.283, e = { x, y, z: z + 6, height: 88, grounded: true, vz: 0, subsolo: true }; if (G.d(x, y, z + 50) > -14) continue; andou++;
  for (let q = 0; q < 150; q++) { const px = e.x, py = e.y; e.x += Math.cos(a) * 200 / 60; e.y += Math.sin(a) * 200 / 60; W.resolve(e, 12, px, py); W.stepZ(e, 1 / 60); }
  const c = [e.x, e.y, e.z].map((v) => Math.round(v / 12)).join(); if (vistos.has(c)) continue; vistos.add(c);
  if (!tenta(e.x, e.y, e.z)) presos.push([e.x, e.y, e.z].map(Math.round).join('/') + ' cabeça ' + G.d(e.x, e.y, e.z + 84).toFixed(0)); }
console.log(P, 'passeios', andou, 'presos', presos.length, presos.join(' ; ')); process.exit(presos.length ? 1 : 0);

// Fugas sorteadas na beira do rio, com alguém correndo atrás: nenhuma caça pequena pode ficar parada mais de 2,5 s.
// Uso: node tools/estudio/fugas.mjs [semente] [quantas] [paca|cutia]
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, CLIMA } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { CLIMA } from './clima.js';"), HZ = 60; CLIMA.noite = 1;
let maior = 0; let s = +(process.argv[2] || 1); Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const W = new World3D(new THREE.Scene(), {}), f = W.field, N = +(process.argv[3] || 400); let ruins = 0, voltas = 0;
const B = []; for (let y = -2600; y <= 3000; y += 60) for (let x = -2600; x <= 3000; x += 60) { const h = f.H(x, y); if (h < 10 || h > 60) continue; const k = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => f.H(x + Math.cos(k * 0.785) * 300, y + Math.sin(k * 0.785) * 300) < -40); if (k !== undefined) B.push([x, y, k * 0.785]); }
for (let n = 0; n < N; n++) {
  const D = new Dinos(null, W); D.spotFor = () => null; const [x, y, r] = B[Math.floor(Math.random() * B.length)];
  const c = D.spawn(process.argv[4] || 'paca', x, y);  voltas++; const a = r + Math.PI + (Math.random() - 0.5) * 1.6, P = { x: x + Math.cos(a) * 500, y: y + Math.sin(a) * 500, z: 40 }; let an = [x, y]; let p = 0, pior = 0, L = [], anel = [];
  for (let i = 0; i < 25 * HZ; i++) { const dx = c.x - P.x, dy = c.y - P.y, d = Math.hypot(dx, dy); if (d > 60) { P.x += dx / d * 120 / HZ; P.y += dy / d * 120 / HZ; } D.update(1 / HZ, P, []); const h = f.H(c.x, c.y);
    if (i % (HZ / 2) === HZ / 2 - 1) { p = c.state === 'flee' && Math.hypot(c.x - an[0], c.y - an[1]) < 4 ? p + 0.5 : 0; an = [c.x, c.y]; } if (i % (HZ / 3 | 0) === 0) { anel.push(`${(i / HZ).toFixed(1)}s v${c.speed | 0} h${h.toFixed(0)} incl${f.slope(c.x, c.y).toFixed(1)} esc${c.escala.toFixed(1)} rio${c.rio ? Math.hypot(c.rio[0] - c.x, c.rio[1] - c.y) | 0 : c.rio} pr${(c.preso || 0).toFixed(1)} fora${!!c.fora} ok${c.okGround(W, c.x, c.y)} d${d | 0} (${c.x | 0},${c.y | 0})`); if (anel.length > 14) anel.shift(); } if (p > pior) { pior = p; if (p > 2.5 && !L.length) L = [...anel]; } }
  maior = Math.max(maior, pior); if (pior > 2.5) { ruins++; if (ruins < 5) console.log('caso', n, 'parada', pior.toFixed(1), 's\n   ' + L.join('\n   ')); } }
console.log('fugas', voltas, 'com parada acima de 2,5 s:', ruins, 'maior', maior);

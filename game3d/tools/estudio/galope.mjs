// Galopando de frente para uma árvore, a capivara passa ao lado em vez de parar: node tools/estudio/galope.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Montaria, Capybara } = await abre("export { World3D } from './world3d.js'; export { Montaria } from './montaria.js'; export { Capybara } from '../../game/src/entities/capybara.js';");
const W = new World3D(new THREE.Scene(), {}), DT = 1 / 60, SEM = process.argv.includes('sem'); W.pool.models ||= {};
const enche = (x, y) => { W.streamer.clear(); for (let i = 0; i < 400; i++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; } };
let n = 0, passou = 0, parou = 0, menor = [], torce = 0;
for (let k = 0; n < 40 && k < 80; k++) {
  const X = 3000 + (k % 8) * 1900, Y = -6000 + (k >> 3) * 1900; enche(X, Y);
  const p = W.streamer.propsNear(X, Y, 900).find((q) => q.kind === 'tree' && q.collider > 10 && !q.__f && W.field.A(q.x, q.y) > 30); if (!p) continue;
  for (let j = 0; j < 4; j++) {
    const a = j * 1.57 + 0.4, x = p.x - Math.cos(a) * 330, y = p.y - Math.sin(a) * 330; if (!W.isFree(x, y, 30)) continue; n++;
    const c = new Capybara(x, y), P = { x, y, z: 0, vx: 0, vy: 0, hp: 100 }; c.z = W.groundZ(x, y); c.angle = a; c.grounded = true;
    const T = new Montaria({ world: W, player: P, capy: c, mesh: {}, vida: {}, avisa() {}, som() {}, tranco() {} }); T.estado = 'montado'; T.u = 1; T.v = 290; if (SEM) T.desvio = () => 0;
    let mv = 1e9, g = 0; for (let i = 0; i < 150; i++) { const a0 = c.angle; T.bicho(DT, Math.cos(a), Math.sin(a), true, false); g = Math.max(g, Math.abs(c.angle - a0) / DT); if ((c.x - p.x) * Math.cos(a) + (c.y - p.y) * Math.sin(a) > 60) break; mv = Math.min(mv, T.v); }
    const foi = (c.x - p.x) * Math.cos(a) + (c.y - p.y) * Math.sin(a) > 60; foi ? passou++ : parou++; menor.push(mv); torce = Math.max(torce, g);
  }
}
// tora atravessada e canto de pedra com tora: barreira posta à mão num lugar plano, atacada de frente em pontos diferentes
let bar = [0, 0, 0, 0], segs = [];
{
  let lugar = null; for (let k = 0; k < 4000 && !lugar; k++) { const X = 2000 + (k % 60) * 260, Y = -7000 + ((k / 60) | 0) * 260; let lo = 1e9, hi = -1e9; for (let a = 0; a < 6.28; a += 0.5) for (const r of [120, 300, 520]) { const h = W.field.H(X + Math.cos(a) * r, Y + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo > 60 && hi - lo < 90) lugar = [X, Y]; }
  const [X, Y] = lugar; W.streamer.clear();
  const pertoDe = ([ax, ay, bx, by], x, y) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return [ax + dx * t, ay + dy * t]; };
  const resolve = W.resolve.bind(W); W.resolve = (e, r, ...z) => { resolve(e, r, ...z); for (let v = 0; v < 3; v++) for (const g of segs) { const [qx, qy] = pertoDe(g, e.x, e.y), d = Math.hypot(e.x - qx, e.y - qy) || 1e-3, R = 24 + r; if (d < R) { e.x = qx + ((e.x - qx) / d) * R; e.y = qy + ((e.y - qy) / d) * R; } } };
  for (const canto of [0, 1]) for (const ao of [-190, -120, -50, 20, 90, 170]) for (const torto of [-0.35, 0, 0.35]) {
    segs = [[X, Y - 260, X, Y + 260]]; if (canto) segs.push([X, Y + 260, X - 200, Y + 260]);
    const x = X - 330, y = Y + ao, c = new Capybara(x, y), P = { x, y, z: 0, vx: 0, vy: 0, hp: 100 }; c.z = W.groundZ(x, y); c.angle = torto; c.grounded = true;
    const T = new Montaria({ world: W, player: P, capy: c, mesh: {}, vida: {}, avisa() {}, som() {}, tranco() {} }); T.estado = 'montado'; T.u = 1; T.v = 290; if (SEM) T.desvio = () => 0;
    let par = 0, i = 0; for (; i < 360; i++) { const q = Math.atan2(Y + ao - c.y, X + 700 - c.x); T.bicho(DT, Math.cos(q), Math.sin(q), true, false); if (T.v < 40) par++; if (c.x > X + 50) break; }
    bar[canto * 2]++; if (c.x > X + 50 && par < 45) bar[canto * 2 + 1]++; else if (process.argv.includes('ver')) console.log(canto ? 'canto' : 'tora', ao, torto, 'parada', (par / 60).toFixed(1), 's; ficou em', Math.round(c.x - X), Math.round(c.y - Y));
  }
}
menor.sort((a, b) => a - b);
const ok = passou > n * 0.85 && bar[1] > bar[0] * 0.85 && bar[3] > bar[2] * 0.7; console.log(`tora atravessada: contornou ${bar[1]} de ${bar[0]}; canto: ${bar[3]} de ${bar[2]}`); console.log(ok ? 'ok    ' : 'FALHOU', `${n} galopes contra árvores: passou em ${passou}, não passou em ${parou}; menor velocidade, mediana ${Math.round(menor[menor.length >> 1])} de 290; maior giro ${(torce * 57.3).toFixed(0)}°/s`);
process.exit(ok ? 0 : 1);

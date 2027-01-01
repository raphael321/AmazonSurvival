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
menor.sort((a, b) => a - b);
const ok = passou > n * 0.85; console.log(ok ? 'ok    ' : 'FALHOU', `${n} galopes contra árvores: passou em ${passou}, não passou em ${parou}; menor velocidade, mediana ${Math.round(menor[menor.length >> 1])} de 290; maior giro ${(torce * 57.3).toFixed(0)}°/s`);
process.exit(ok ? 0 : 1);

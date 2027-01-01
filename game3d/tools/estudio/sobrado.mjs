// Sobe do térreo ao segundo andar pela escada de dentro e volta, com a física do jogo: node tools/estudio/sobrado.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Obras, Casa } = await abre("export { World3D } from './world3d.js'; export { Obras } from './obras.js'; export { Casa } from './casa.js';");
const W = new World3D(new THREE.Scene(), {}), f = W.field, DT = 1 / 60, M = 48, vazio = () => new THREE.BoxGeometry();
const O = new Obras(new THREE.Scene(), W, { aviso() {}, som() {}, relva: { tapete: { apaga() {} } }, impactos: { solta() {} }, fogo: { x: 1e6, y: 1e6, z: 0, cinza: { geometry: vazio() }, base: { geometry: vazio() } } });
W.pool.models ||= {}; O.mostra = () => {}; O.malha = () => new THREE.Object3D();
const c = { x: -850, y: 785, z: Math.max(f.H(-850, 785) + 19, 36) + 30, ang: 0, r: 192, casa: new Casa() }; O.casas.push(c);
const poe = (t, ...v) => { const p = c.casa.poe(t, v, 0); if (!p) { console.log('sem vaga', t, v.join()); process.exit(1); } O.ergue(c, p, true); };
for (const i of [0, 1]) poe('fundacao', i, 0, 0, -1);
for (const v of [[0, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [1, 0, 0, 0], [1, 1, 0, 0], [2, 0, 0, 1]]) poe('parede', ...v);
poe('piso', 0, 0, 1, -1); poe('escada', 1, 0, 1, 1); poe('cerca', 0, 0, 1, 1);
for (let i = 0; i < 300; i++) { W.streamer.update(c.x, c.y); if (!W.streamer.stats.queue) break; }
let ruim = 0;
const anda = (nome, de, rota, zFim, vel) => {
  const p = { x: c.x + de[0] * M, y: c.y + de[1] * M, z: c.z + de[2] * M, vx: 0, vy: 0, vz: 0, height: 80, grounded: true }; let k = 0, maior = 0, t = 0;
  for (; t < 12 && k < rota.length; t += DT) {
    const dx = c.x + rota[k][0] * M - p.x, dy = c.y + rota[k][1] * M - p.y, l = Math.hypot(dx, dy); if (l < 8) { k++; continue; }
    const ox = p.x, oy = p.y, oz = p.z; p.vx = (dx / l) * vel; p.vy = (dy / l) * vel; p.x += p.vx * DT; p.y += p.vy * DT;
    W.resolve(p, 12, ox, oy); p.z = W.stepZ(p, DT); maior = Math.max(maior, Math.abs(p.z - oz));
  }
  const ok = k === rota.length && Math.abs(p.z - c.z - zFim * M) < 4 && maior < 8; if (!ok) ruim++;
  console.log(ok ? 'ok    ' : 'FALHOU', nome, `${t.toFixed(1)} s, chegou a ${((p.z - c.z) / M).toFixed(2)} m, maior salto de altura num quadro ${(maior / M * 100).toFixed(0)} cm`, k < rota.length ? 'parou em ' + [(p.x - c.x) / M, (p.y - c.y) / M].map((q) => q.toFixed(2)) : '');
};
const SOBE = [[4.1, 1.1], [4.1, 0], [2, 0], [0.3, 0]];
for (const v of [95, 150, 230]) { anda(`sobe a ${v}`, [3, 1.1, 0], SOBE, 2.8, v); anda(`desce a ${v}`, [0.3, 0, 2.8], [...SOBE].reverse(), 0, v); }
process.exit(ruim ? 1 : 0);

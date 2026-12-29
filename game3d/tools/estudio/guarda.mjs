// O corpo abatido some na hora de d.guarda? Roda no Node, sem malha. uso: node tools/estudio/guarda.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; import './cavelife.js';");
const W = new World3D(new THREE.Scene(), {}), P = { x: 0, y: 0, z: 0, hp: 100, dead: false }; let ruim = 0;
for (const [kind, guarda, solta] of [['onca'], ['amazon'], ['onca', 90], ['onca', Infinity, 60]]) {
  const D = new Dinos(new THREE.Scene(), W), d = D.spawn(kind, 60, 60), relogio = d.t; d.damage(1e6); if (guarda) d.guarda = guarda;
  let t = 0; while (D.todos.includes(d) && t < 200) { D.update(1 / 60, P, []); t += 1 / 60; if (solta && t >= solta) d.guarda = 0; }
  const certo = solta || guarda || 40, ok = Math.abs(t - certo) < 0.1 && d.t === relogio; if (!ok) ruim++;
  console.log(ok ? 'ok  ' : 'RUIM', kind, 'guarda', guarda ?? 'padrão', solta ? 'solta aos ' + solta + ' s' : '', '| sumiu aos', t.toFixed(1), 's | relógio do corpo parado:', d.t === relogio);
}
process.exit(ruim ? 1 : 0);

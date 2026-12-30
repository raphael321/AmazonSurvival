// Os peixes de um igarapé: não encalham, não viram de um quadro para o outro e não nadam um dentro do outro. Sem navegador.
import { abre } from './cru.mjs';
const { THREE, World3D, Fish } = await abre("export { World3D } from './world3d.js'; export { Fish } from './fish.js';");
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
const W = new World3D(new THREE.Scene(), {}), H = (x, y) => W.field.H(x, y);
Fish.prototype.carrega = async () => {};
for (const [nome, X, Y] of [['igarapé', -3987, 699], ['lago', 9600, 1650]]) for (const fps of [30, 60, 144]) {
  const F = new Fish(new THREE.Scene(), W), dt = 1 / fps; F.small = F.leve = F.big = { setMatrixAt() {}, instanceMatrix: {} };
  let giro = 0, seco = 0, passo = 0, junto = 0, n = 0, parado = 0; const v = new Map();
  for (let i = 0; i < 40 * fps; i++) {
    F.update(dt, i * dt, X, Y);
    for (const f of F.fish) {
      if (!f.alive) continue;
      const a = v.get(f), g = a && Math.hypot(f.x - a[0], f.y - a[1]) < 60 ? a : null; n++;
      if (g) { giro = Math.max(giro, Math.abs(Math.atan2(Math.sin(f.ang - g[2]), Math.cos(f.ang - g[2]))) / dt); passo = Math.max(passo, Math.hypot(f.x - g[0], f.y - g[1]) / dt); }
      if (H(f.x, f.y) > -8) seco++;
      if (i % fps === 0 && !f.big) { if (a?.[3] && Math.hypot(f.x - a[3], f.y - a[4]) < 4) parado++; for (const o of F.fish) if (o !== f && o.alive && !o.big && Math.hypot(o.x - f.x, o.y - f.y) < (o.size + f.size) * 0.35) junto++; v.set(f, [f.x, f.y, f.ang, f.x, f.y]); } else v.set(f, [f.x, f.y, f.ang, a?.[3], a?.[4]]);
    }
  }
  const s = n / fps;
  ok(giro < 9 && seco === 0 && passo < 190 && junto / s < 0.03 && parado / s < 0.03, `${nome}, ${fps} quadros: giro ${giro.toFixed(1)} rad/s, mais rápido ${passo.toFixed(0)}, no seco ${seco}, um dentro do outro ${(100 * junto / s).toFixed(1)}%, parado ${(100 * parado / s).toFixed(1)}%`);
}
console.log(erros ? erros + ' problema(s)' : 'tudo certo'); process.exit(erros ? 1 : 0);

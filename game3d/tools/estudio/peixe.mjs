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
// alguém nadando no meio deles: ninguém passa por dentro, nem respira embaixo dele
for (const fps of [30, 60]) {
  const F = new Fish(new THREE.Scene(), W), dt = 1 / fps, X = 9600, Y = 1650; F.small = F.leve = F.big = { setMatrixAt() {}, instanceMatrix: {} };
  let salto = 0, dentro = 0, n = 0, perto = 0, giro = 0, passo = 0; const v = new Map(), P = { x: X, y: Y, r: 34 };
  for (let i = 0; i < 60 * fps; i++) {
    // nada em oito, a 90 por segundo, dentro da parte funda; a cada 10 s um pirarucu vem de frente
    const a = i * dt * 0.45, x = X + Math.sin(a) * 200, y = Y + Math.sin(a * 2) * 100; if (H(x, y) < -40) { if (Math.hypot(x - P.x, y - P.y) > 10) salto = i; P.x = x; P.y = y; } // reapareceu do outro lado de um raso: não conta por 1 s
    F.gente = P; const f0 = F.fish[F.fish.length - 1];
    if (i % (10 * fps) === 0 && f0.alive) for (let k = 0; k < 12; k++) { const b = k * 0.52, fx = P.x + Math.cos(b) * 170, fy = P.y + Math.sin(b) * 170; if (H(fx, fy) < -44) { f0.x = fx; f0.y = fy; f0.ang = b + Math.PI; f0.ar = 7; v.delete(f0); break; } }
    F.update(dt, i * dt, X, Y);
    for (const f of F.fish) {
      if (!f.alive) continue; const c = Math.cos(f.ang), m = Math.sin(f.ang), s = Math.max(-1.1, Math.min(1.1, ((P.x - f.x) * c + (P.y - f.y) * m) / f.size)) * f.size, d = Math.hypot(f.x + c * s - P.x, f.y + m * s - P.y);
      n++; if (d < 90) perto++; if (i - salto > fps && d < 18 + f.size * 0.2) dentro++;
      const u = v.get(f); if (u && Math.hypot(f.x - u[0], f.y - u[1]) < 60) { giro = Math.max(giro, Math.abs(Math.atan2(Math.sin(f.ang - u[2]), Math.cos(f.ang - u[2]))) / dt); passo = Math.max(passo, Math.hypot(f.x - u[0], f.y - u[1]) / dt); } v.set(f, [f.x, f.y, f.ang]);
    }
  }
  ok(perto > 0 && dentro / fps < 0.2 && giro < 12 && passo < 320, `gente nadando, ${fps} quadros: por dentro ${(dentro / fps).toFixed(2)} s, perto ${(perto / fps).toFixed(0)} s, giro ${giro.toFixed(1)}, mais rápido ${passo.toFixed(0)}`);
}
console.log(erros ? erros + ' problema(s)' : 'tudo certo'); process.exit(erros ? 1 : 0);

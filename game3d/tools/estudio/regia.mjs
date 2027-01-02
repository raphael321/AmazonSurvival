// Vitória-régia: o corpo nunca fica dentro da folha, ela volta ao lugar e não treme. Sem navegador.
import { abre } from './cru.mjs';
const { Regias } = await abre("export { Regias } from './regia.js';");
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (const [nome, vel, margem] of [['andando na água', 70, 1e9], ['nadando', 110, 1e9], ['nadando rente à margem', 110, 60]]) for (const fps of [30, 60, 144]) {
  const props = []; for (let i = -3; i < 12; i++) for (let j = -4; j < 4; j++) if (r() < 0.3) props.push({ id: i + ',' + j, sp: 'vitoria', x: (i + r()) * 64, y: (j + r()) * 64, s: 0.6 + r() * 0.7 });
  const W = { streamer: { propsNear: () => props }, field: { H: (x, y) => (y > margem ? 5 : -30), A: (x, y) => (y > margem ? 5 : -30) } }, R = new Regias(W), dt = 1 / fps;
  let dentro = 0, n = 0, pior = 0, pulo = 0, x = -260; const o = new Map();
  for (let t = 0; x < 760; t += dt) {
    x += vel * dt; const y = Math.sin(t * 0.7) * 30;
    R.corpo(x, y, 22, vel, 0); R.update(dt, x, y);
    for (const f of R.folhas.values()) { const d = f.r - Math.hypot(f.x + f.ox - x, f.y + f.oy - y); n++; if (d > 4 && f.desce < 8) dentro++; if (f.desce < 8) pior = Math.max(pior, d); const a = o.get(f); if (a) pulo = Math.max(pulo, Math.hypot(f.ox - a[0], f.oy - a[1]) / dt); o.set(f, [f.ox, f.oy]); }
  }
  for (let t = 0; t < 14; t += dt) R.update(dt, 760, 0);
  const resto = Math.max(...[...R.folhas.values()].map((f) => Math.hypot(f.ox, f.oy)));
  ok(dentro / n < 0.004 && resto < 1.5 && pulo < 265, `${nome}, ${fps} quadros: folha dentro do corpo ${dentro} de ${n} (pior ${pior.toFixed(0)}), mais rápida ${pulo.toFixed(0)} por segundo, sobra depois de 14 s ${resto.toFixed(2)}`);
}
console.log(erros ? erros + ' problema(s)' : 'tudo certo'); process.exit(erros ? 1 : 0);

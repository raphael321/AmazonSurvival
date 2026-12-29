// Prova do comportamento da cutia, sem navegador: node tools/estudio/cutia.mjs
// De que distância ela foge de quem vem parado, andando e correndo, se foge também da onça, e se o jogador a alcança.
import { abre } from './cru.mjs';
const { Dinos } = await abre("export { Dinos } from './dinos.js';"), HZ = 60;
const mundo = { groundZ: () => 40, floorAt: () => 40, naRocha: () => false, streamer: { propsNear: () => [] }, field: { H: () => 40, slope: () => 0, forest: () => true } };
const media = (a) => a.reduce((s, x) => s + x, 0) / a.length, f0 = (x) => Math.round(x);
let falhou = 0; const confere = (nome, ok, txt) => { if (!ok) falhou++; console.log(`${ok ? 'ok ' : 'NÃO'} ${nome}: ${txt}`); };
function cena(vel, seg = 60, quem = 'jogador') {
  const D = new Dinos(null, mundo), P = { x: 0, y: 0, z: 40 }, c = D.spawn('cutia', 0, 0); D.spotFor = () => null;
  let o = null; if (quem === 'onca') { o = D.spawn('onca', 1100, 0); o.medo = 1e9; P.x = 5000; } else { P.x = 1100; }
  const Q = o || P, r = { fugiu: null, perto: 1e9, vigiou: false, fim: 0 };
  for (let i = 0; i < seg * HZ; i++) {
    const a = Math.atan2(c.y - Q.y, c.x - Q.x), d = Math.hypot(c.x - Q.x, c.y - Q.y);
    if (o) o.a = a; else if (d > 30) { Q.x += Math.cos(a) * vel / HZ; Q.y += Math.sin(a) * vel / HZ; }
    D.update(1 / HZ, P, []); if (o) { o.speed = vel; o.setState('idle', 9); }
    if (c.state === 'vigia' && r.fugiu === null) r.vigiou = true;
    if (c.state === 'flee' && r.fugiu === null) r.fugiu = d;
    r.perto = Math.min(r.perto, d); r.fim = d;
  }
  return r;
}
const N = 12, varias = (...a) => Array.from({ length: N }, () => cena(...a));
const resumo = (L) => { const F = L.filter((r) => r.fugiu !== null); return { n: F.length, d: F.length ? media(F.map((r) => r.fugiu)) : 0, perto: media(L.map((r) => r.perto)), vigiou: L.filter((r) => r.vigiou).length }; };
const devagar = resumo(varias(40)), anda = resumo(varias(90)), corre = resumo(varias(190)), onca = resumo(varias(85, 40, 'onca'));
const txt = (r) => `fugiu em ${r.n}/${N}, a ${f0(r.d)} unidades (${(r.d / 48).toFixed(1)} m); parou para escutar em ${r.vigiou}; chegaram a ${f0(r.perto)}`;
confere('devagarinho', devagar.n === N && devagar.d < 220, txt(devagar)); confere('andando', anda.d > devagar.d, txt(anda)); confere('correndo', corre.d > anda.d && corre.perto > 90, txt(corre)); confere('onça', onca.n === N, txt(onca));
// sozinha por 10 minutos: faz de tudo e não vai embora
{ const D = new Dinos(null, mundo), P = { x: 3000, y: 0, z: 40 }, c = D.spawn('cutia', 0, 0), t = {}; D.spotFor = () => null; let ruim = 0;
  for (let i = 0; i < 600 * HZ; i++) { D.update(1 / HZ, P, []); t[c.state] = (t[c.state] || 0) + 1; if (![c.x, c.y, c.a, c.speed, c.senta, c.maos].every(Number.isFinite)) ruim++; }
  confere('dia dela', !ruim && ['come', 'fareja', 'walk', 'idle'].every((s) => t[s] > 0), Object.entries(t).map(([k, v]) => `${k} ${f0(v / 6 / HZ)}%`).join(', ')); }
{ const D = new Dinos(null, mundo), P = { x: 300, y: 0, z: 40 }, c = D.spawn('cutia', 0, 0); D.spotFor = () => null; const m = c.damage(12); confere('morre com um golpe', m && c.dead, `vida ${c.sp.hp}, carne ${c.sp.carne}`); }
process.exit(falhou ? 1 : 0);

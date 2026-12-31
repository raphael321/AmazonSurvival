// Prova do comportamento da cutia, sem navegador: node tools/estudio/cutia.mjs
// De que distância ela foge de quem vem parado, andando e correndo, se foge também da onça, e se o jogador a alcança.
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, Obras, Casa } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { Obras } from './obras.js'; export { Casa } from './casa.js';"), HZ = 60;
const mundo = { groundZ: () => 40, floorAt: () => 40, naRocha: () => false, streamer: { propsNear: () => [] }, field: { H: () => 40, A: () => 40, slope: () => 0, forest: () => true } };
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
// trovão antes da primeira fuga: ninguém pode virar NaN e sumir
{ const D = new Dinos(null, mundo), P = { x: 900, y: 0, z: 40 }, c = D.spawn('cutia', 0, 0), o = D.spawn('onca', 300, 0); D.spotFor = () => null; c.assusta(1, 3); for (let i = 0; i < 6 * HZ; i++) D.update(1 / HZ, P, []);
  confere('trovão', D.todos.length === 2 && [c.x, c.y, o.x, o.y].every(Number.isFinite), `${D.todos.length} de 2 bichos em cena, ela correu ${f0(Math.hypot(c.x, c.y))}`); }
// terreno de verdade, na beira do rio, com alguém atrás por 30 s: não pode ficar presa no barranco nem correr pelo rio
{ const W = new World3D(new THREE.Scene(), {}), f = W.field, beira = []; let presas = 0, pior = 0, agua = 0, t = 0, casos = 60;
  for (let y = -2600; y <= 3000; y += 60) for (let x = -2600; x <= 3000; x += 60) { const h = f.H(x, y); if (h < 6 || h > 60) continue; for (let k = 0; k < 8; k++) if (f.H(x + Math.cos(k * 0.785) * 90, y + Math.sin(k * 0.785) * 90) < -10) { beira.push([x, y, k * 0.785]); break; } }
  for (let n = 0; n < casos; n++) {
    const [x, y, a] = beira[Math.floor((n + 0.5) * beira.length / casos)], D = new Dinos(null, W), c = D.spawn('cutia', x, y), P = { x: x - Math.cos(a) * 500, y: y - Math.sin(a) * 500, z: 40 }; D.spotFor = () => null; let ant = [x, y], s = 0, m = 0;
    for (let i = 0; i < 30 * HZ; i++) { const dx = c.x - P.x, dy = c.y - P.y, d = Math.hypot(dx, dy); if (d > 30) { P.x += dx / d * 100 / HZ; P.y += dy / d * 100 / HZ; } D.update(1 / HZ, P, []); t++; if (f.H(c.x, c.y) < -2) agua++;
      if (i % HZ === HZ - 1) { s = c.state === 'flee' && Math.hypot(c.x - ant[0], c.y - ant[1]) < 6 ? s + 1 : 0; m = Math.max(m, s); ant = [c.x, c.y]; } }
    pior = Math.max(pior, m); if (m >= 4) presas++; }
  confere('barranco', !presas && agua / t < 0.05, `${presas} de ${casos} presas por 4 s ou mais (pior ${pior} s), ${(100 * agua / t).toFixed(1)}% do tempo na água rasa`); }
// casa no caminho da fuga: quatro paredes entre ela e o mato. Ela tem de contornar, sem atravessar
{ const W = new World3D(new THREE.Scene(), {}), nada = { geometry: new THREE.BoxGeometry() }, O = new Obras(new THREE.Scene(), W, { aviso() {}, som() {}, relva: { tapete: { apaga() {} } }, impactos: { solta() {} }, fogo: { x: 1e6, y: 1e6, z: 0, cinza: nada, base: nada } });
  O.mostra = () => {}; O.malha = () => new THREE.Object3D();
  const c = { x: -852.25, y: 784.66, z: 261.23, ang: 0, r: 192, casa: new Casa() }; O.casas.push(c); let faltou = 0;
  const poe = (t, x, y, z) => { const v = t === 'fundacao' ? [x / 3, z / 3, 0, -1] : c.casa.procura(t, x, y, z, 2.4); if (v) O.ergue(c, c.casa.poe(t, v, 0), true); else faltou++; };
  for (const [x, z] of [[0, 0], [3, 0], [0, 3], [3, 3]]) poe('fundacao', x, 0, z);
  for (const z of [0, 3]) { poe('parede', -1.5, 1.4, z); poe('parede', 4.5, 1.4, z); } for (const x of [0, 3]) { poe('parede', x, 1.4, -1.5); poe('parede', x, 1.4, 4.5); }
  const X = c.x + 72, Y = c.y + 72; let dentro = 0, perto = 0, casos = 24;
  for (let n = 0; n < casos; n++) {
    let a = n * 0.262, x, y; const D = new Dinos(null, W); D.spotFor = () => null; const c1 = D.spawn('cutia', X, Y); for (let j = 0; j < 24; j++) { x = X + Math.cos(a) * 230; y = Y + Math.sin(a) * 230; if (c1.okGround(W, x, y)) break; a += 0.262; }
    Object.assign(c1, { x, y, home: [x, y], bodyR: 16 }); const P = { x: x + Math.cos(a) * 200, y: y + Math.sin(a) * 200, z: 40 };
    for (let i = 0; i < 12 * HZ; i++) { const dx = c1.x - P.x, dy = c1.y - P.y, d = Math.hypot(dx, dy); if (d > 30) { P.x += dx / d * 190 / HZ; P.y += dy / d * 190 / HZ; } D.update(1 / HZ, P, []); if (W.ocupado(c1.x, c1.y, 0)) dentro++; if (Math.hypot(c1.x - X, c1.y - Y) < 190) perto++; } }
  confere('casa', !faltou && !dentro && perto > 0 && W.ocupado(c.x - 72, c.y, 10), `${dentro} quadros dentro da parede, ${f0(perto / HZ)} s correndo rente à casa em ${casos} fugas`); }
process.exit(falhou ? 1 : 0);

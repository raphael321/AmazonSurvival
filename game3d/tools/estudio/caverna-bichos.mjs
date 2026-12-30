// Bicho atravessa ou morde através da rocha da caverna? Uso: node tools/estudio/caverna-bichos.mjs [1|2|3: só uma parte]   (RAIZ=outra versão, para o "antes")
import { abre } from './cru.mjs';
const M = await abre("export { World3D } from './world3d.js'; export { DEFAULTS3D } from './field.js'; export { Cave } from './cave.js'; export { Waterfall } from './waterfall.js'; export { Dinos } from './dinos.js'; import './cavelife.js';");
let semente = 5; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const { THREE } = M, cena = new THREE.Scene(), W = new M.World3D(cena, { ...M.DEFAULTS3D }), DT = 1 / 60;
const wf = new M.Waterfall(cena, W), wl = wf.find(0, 0); wf.build(wl); W.clearZones = wf.clearZones; const sp = wf.viewpoint() || W.findSpawn(0, 0);
for (let k = 0; k <= 6; k++) W.clearZones.push({ x: sp[0] + (wf.top[0] - sp[0]) * (k / 6), y: sp[1] + (wf.top[1] - sp[1]) * (k / 6), r: 170, corredor: true });
const C = new M.Cave(cena, W), sitio = C.find(...sp); C.build(sitio, null); W.cave = C;
try { C.setModels({}); } catch (e) { if (!C.mouthBody) { console.log('FALHA a boca não montou:', e.message); process.exit(1); } }
W.clearZones.push({ x: sitio.x, y: sitio.y, r: C.size * 0.8 });
{ // os mesmos penhascos em volta da boca que o main.js põe
  const bx = sitio.x - sitio.front[0] * C.size * 0.5, by = sitio.y - sitio.front[1] * C.size * 0.5;
  W.fixed.push({ id: 'caverna-fundo', kind: 'cliff', variant: 2, size: 1.5, foot: 140, x: bx, y: by, z: W.field.H(bx, by) - 10, shadow: 0 });
  // a pedra da caverna continua para os dois lados e para trás: afloramento, não um domo solto
  const [ffx, ffy] = sitio.front;
  for (const [l, d, v, s] of [[-285, -150, 2, 1.0], [305, -120, 2, 1.25], [-150, -420, 2, 1.3], [210, -400, 2, 1.2], [470, -230, 2, 0.8]]) {
    const x = sitio.x + ffx * d - ffy * l, y = sitio.y + ffy * d + ffx * l, z = W.field.H(x, y);
    if (z > 6) W.fixed.push({ id: 'caverna-' + l, kind: 'cliff', variant: v, size: s, foot: 110 * s, x, y, z: z - 45, rot: Math.atan2(ffx, ffy) + l * 0.0012 });
  }
}
const H = (x, y) => W.field.H(x, y), G = C.gruta, parte = process.argv[2]; let ruim = 0;
const prova = (nome, ok, t) => { if (!ok) ruim++; console.log(ok ? 'ok  ' : 'NÃO ', nome + ':', t); };

const _r = new THREE.Raycaster();
const corta = (b, a, c) => { // a rocha b corta a linha entre dois pontos do jogo?
  const o = new THREE.Vector3(a[0], a[2], a[1]).applyMatrix4(b.inv), f = new THREE.Vector3(c[0], c[2], c[1]).applyMatrix4(b.inv), v = f.clone().sub(o), l = v.length(); if (l < 0.01) return false;
  const h = b.bvh.raycastFirst(new THREE.Ray(o, v.divideScalar(l)), THREE.DoubleSide); return !!h && h.distance < l;
};
const D = new M.Dinos(cena, W); D.spotFor = () => null;
const corpo = (d) => { const c = Math.cos(d.a), s = Math.sin(d.a), L = (d.sp.length || 40) * 0.18 * d.scale; d.bodyR = { onca: 20, amazon: 56, cobra: 14, aranha: 12 }[d.kind] || 12; d.pelvis = [d.x - c * L, d.y - s * L, d.z + 30]; d.chest = [d.x + c * L, d.y + s * L, d.z + 30]; d.mouth = [d.x + c * L * 2, d.y + s * L * 2, d.z + 30]; };

// um jogador parado em (x, y, z) e um bicho que quer pegá-lo, por alguns segundos
const roda = (x, y, z, kind, bx, by, seg, casa) => {
  D.todos = []; const d = D.spawn(kind, bx, by); if (casa) { d.z = casa[2]; d.home = [casa[0], casa[1]]; }
  const r = { mordidas: 0, pelaRocha: 0, buraco: 0, cruzou: 0, puxao: 0, pertoS: 0, parada: 0, encalhada: 0 }, P = { x, y, z, hp: 100, dead: false }; W.streamer.clear(); for (let i = 0; i < 300; i++) { W.streamer.update(bx, by); if (!W.streamer.stats.queue) break; }
  let ex = d.x, ey = d.y, et = 0;
  for (let i = 0; i < seg * 60; i++) {
    if (Math.hypot(d.x - ex, d.y - ey) > 25 || d.state === 'arma' || d.state === 'rest') { ex = d.x; ey = d.y; et = 0; } else if ((et += DT) > 3) r.encalhada += DT; // mais de 3 s no mesmo lugar
    if (process.env.RASTRO && i % 60 === 0) console.log('  ', i / 60, d.state, 'v', d.speed | 0, Math.round(d.x), Math.round(d.y), 'dist', Math.hypot(d.x - x, d.y - y) | 0, 'livre', d.okGround(W, d.x, d.y), 'trav', (d.travado || 0).toFixed(1));
    d.angry = 5; corpo(d); const a = [d.x, d.y, d.z + 30], ev = []; P.x = x; P.y = y; D.update(DT, P, ev); r.puxao = Math.max(r.puxao, Math.hypot(P.x - x, P.y - y));
    if (ev.length) { r.mordidas += ev.length; const p = [x, y, z + 55], q = [d.x, d.y, d.z + (d.jz || 0) + 30]; if (corta(C.body, p, q) || corta(C.mouthBody, p, q)) r.pelaRocha++; }
    if (!d.sp.cave) { if (C.inHole(d.x, d.y)) r.buraco += DT; if (corta(C.mouthBody, a, [d.x, d.y, d.z + 30])) { r.cruzou++; if (process.env.VER) console.log('cruzou', d.state, 'v', d.speed | 0, 'jz', d.jz | 0, 'de', a.map(Math.round).join(), 'a', Math.round(d.x), Math.round(d.y), 'z', d.z | 0, 'passo', Math.hypot(d.x - a[0], d.y - a[1]).toFixed(1), 'livre', d.okGround(W, d.x, d.y), 'fora', !!d.fora); } if (Math.hypot(d.x - x, d.y - y) < 120) r.pertoS += DT; if (d.travado > 0.5) r.parada += DT; }
  }
  return r;
};
const soma = (L) => L.reduce((a, b) => { for (const k in b) a[k] = k === 'puxao' ? Math.max(a[k] || 0, b[k]) : (a[k] || 0) + b[k]; return a; }, {});

// 1. dentro da caverna, bicho em cima da terra
const dentro = []; for (let i = 6; i < C.path.length; i += 4) dentro.push([C.path[i].x, C.path[i].y, C.path[i].floor + 2]);
for (const g of G.galerias) { const p = g.pts[g.pts.length >> 1]; dentro.push([p.x, p.y, p.floor + 2], [g.cam.x, g.cam.y, g.cam.floor + 2]); }
for (let k = 0; k < 4; k++) dentro.push([C.hall.x + Math.cos(k * 1.57) * 280, C.hall.y + Math.sin(k * 1.57) * 280, C.hall.floor + 2]);
if (!parte || parte === '1') for (const kind of ['onca', 'amazon']) {
  const L = []; for (const [x, y, z] of dentro) for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; L.push(roda(x, y, z, kind, x + Math.cos(a) * 260, y + Math.sin(a) * 260, 25)); }
  const s = soma(L); prova(`${kind} em cima, jogador em ${dentro.length} pontos da caverna`, !s.mordidas && s.puxao < 0.5 && s.buraco < 0.5, `${s.mordidas} mordidas, empurrão de ${s.puxao.toFixed(0)}, ${s.buraco.toFixed(1)} s andando sobre o buraco`);
}
const naPedra = (x, y) => [0, 1, 2, 3, 4, 5, 6, 7].some((k) => corta(C.mouthBody, [x, y, H(x, y) + 30], [x + Math.cos(k * 0.785) * 45, y + Math.sin(k * 0.785) * 45, H(x, y) + 30]));
const miolo = (x, y) => { const b = C.mouthBody, z = H(x, y) + 40; let n = 0; for (const [a, c, e] of [[0, 0, 1], [1, 0, 0.3], [-1, 0.2, 0.3], [0, 1, 0.3], [0.2, -1, 0.3]]) { const o = new THREE.Vector3(x, z, y).applyMatrix4(b.inv), v = new THREE.Vector3(a, e, c).transformDirection(b.inv), h = b.bvh.raycastFirst(new THREE.Ray(o, v), THREE.DoubleSide); if (h && h.face.normal.dot(v) > 0) n++; } return n > 2; }; // dentro da pedra
// 2. do lado de fora, em volta da boca: não atravessa o arco nem anda sobre o buraco, mas continua caçando
if (!parte || parte === '2') {
  const L = [], [fx, fy] = sitio.front;
  for (const [f, l] of [[330, 0], [330, 200], [330, -200], [150, 330], [150, -330], [-60, 420], [-60, -420], [500, 0], [500, 250], [500, -250]]) for (let k = 0; k < 6; k++) {
    const x = sitio.x + fx * f - fy * l, y = sitio.y + fy * f + fx * l, a = k * 1.047, bx = x + Math.cos(a) * 420, by = y + Math.sin(a) * 420;
    if (H(x, y) < 4 || H(bx, by) < 4 || C.inside(x, y, H(x, y)) || miolo(x, y) || miolo(bx, by) || C.inHole(bx, by) || naPedra(bx, by)) continue; const q = roda(x, y, H(x, y), 'onca', bx, by, 40); L.push(q); if (process.env.VER) console.log('ponto', f, l, 'de', k, 'pedra perto', naPedra(x, y), JSON.stringify(q));
  }
  const s = soma(L); prova(`onça em volta da boca, ${L.length} rodadas`, s.cruzou === 0 && s.buraco < 0.5 && s.pelaRocha === 0, `atravessou o arco ${s.cruzou} vezes, ${s.buraco.toFixed(1)} s sobre o buraco, ${s.pelaRocha} mordidas através da pedra`);
  prova('e continua caçando do lado de fora', s.mordidas > L.length, `${s.mordidas} mordidas em campo aberto`);
}
// 2b. vinda de longe, como nasce no jogo, com os penhascos em volta: não pode ficar encalhada num canto
if (!parte || parte === '2') {
  const L = [], [fx, fy] = sitio.front, livre = new M.Dinos(cena, W).spawn('onca', 0, 0); livre.bodyR = 20;
  for (const [f, l] of [[330, 0], [450, 260], [450, -260], [700, 0]]) for (let k = 0; k < 12; k++) {
    const x = sitio.x + fx * f - fy * l, y = sitio.y + fy * f + fx * l, a = k * 0.5236, bx = x + Math.cos(a) * 640, by = y + Math.sin(a) * 640;
    if (H(x, y) < 4 || H(bx, by) < 10 || miolo(x, y) || miolo(bx, by) || !livre.okGround(W, bx, by) || W.fixed.some((p) => p.kind === 'cliff' && Math.hypot(p.x - bx, p.y - by) < p.foot + 40)) continue;
    const q = roda(x, y, H(x, y), 'onca', bx, by, 40); L.push(q); if (process.env.VER) console.log('longe', f, l, 'de', k, JSON.stringify(q));
  }
  const s = soma(L); prova(`onça vinda de longe, ${L.length} rodadas de 40 s`, s.encalhada / L.length < 4 && s.mordidas > L.length, `${s.mordidas} mordidas, ${(s.encalhada / L.length).toFixed(1)} s encalhada por rodada, ${L.filter((q) => q.encalhada > 10).length} com mais de 10 s`);
}
// 3. os bichos do salão: mordem quem está à vista, não quem está atrás de um pilar ou da parede
if (!parte || parte === '3') {
  const h = C.hall, L = [], pontos = []; for (let k = 0; k < 40; k++) for (const r of [170, 260, 340, 420]) { const x = h.x + Math.cos(k * 0.157) * r, y = h.y + Math.sin(k * 0.157) * r, d = G.d(x, y, h.floor + 45); if (d < -14 && d > -40) pontos.push([x, y, h.floor + 2]); }
  for (const kind of ['cobra', 'aranha', 'morcego']) for (const [i, p] of pontos.entries()) { if (i % 3) continue; const a = i * 2.4; L.push(roda(...p, kind, h.x + Math.cos(a) * 200, h.y + Math.sin(a) * 200, 15, [h.x, h.y, h.floor])); }
  const s = soma(L); prova(`bichos do salão, jogador encostado na pedra em ${Math.ceil(pontos.length / 3)} pontos`, s.pelaRocha === 0 && s.mordidas > 20, `${s.mordidas} mordidas, ${s.pelaRocha} através da pedra`);
}
process.exit(ruim ? 1 : 0);

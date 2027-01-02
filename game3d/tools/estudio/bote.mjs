// O bote de quem ataca vai para o jogador? Roda no Node, sem malha: a caça inteira, do aviso ao recuo, em muitos lugares do mapa.
// Para cada salto: para onde o bicho estava virado, onde caiu e se ficou parado no ar. RAIZ=outra versão do game3d para comparar.
// uso: node tools/estudio/bote.mjs [casos por situação]
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; import './cavelife.js';");
let semente = 11; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const N = +(process.argv[2] || 60), DT = 1 / 60, W = new World3D(new THREE.Scene(), {}), f = W.field;
const D = new Dinos(new THREE.Scene(), W), dif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), graus = (r) => Math.round(r * 57.3);
const salao = { near2D: () => false, hall: { x: 0, y: 0, r: 700, floor: 0 }, walkable: (x, y) => Math.hypot(x, y) < 480, inside: () => true, ready: true };
W.floorAt = ((g) => function (x, y, z) { return W.cave === salao ? 0 : g.call(this, x, y, z); })(W.floorAt);
// lugares: mata qualquer, e beira de água funda ou barranco com o jogador de um lado e o bicho do outro
const mata = [], beira = [];
for (let y = -2600; y <= 3000; y += 90) for (let x = -2600; x <= 3000; x += 90) {
  const h = f.H(x, y); if (h < 10 || f.slope(x, y) > 0.5) continue;
  if (f.forest(x, y)) mata.push([x, y]);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if ([110, 140].some((r) => { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; return f.H(X, Y) < -30 || (f.H(X, Y) > 0 && f.slope(X, Y) > 1.5); })) { beira.push([x, y, a]); break; } }
}
const q = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
for (const [kind, onde, v] of [['onca', 'mata', 0], ['onca', 'mata', 115], ['onca', 'mata', 230], ['onca', 'mata', 'desvia'], ['onca', 'beira', 0], ['aranha', 'caverna', 0], ['aranha', 'caverna', 150], ['cobra', 'caverna', 0], ['cobra', 'caverna', 150], ['morcego', 'caverna', 0], ['amazon', 'mata', 0], ['amazon', 'mata', 150]].filter(([k, , v]) => (!process.env.SO || process.env.SO.split(' ').includes(k)) && (!process.env.V || process.env.V === String(v)))) {
  const S = [], angM = []; let mordidas = 0, seg = 0, cargas = 0, travou = 0, primeiros = [];
  for (let n = 0; n < N; n++) {
    const L = onde === 'beira' ? beira : mata, [x, y, a = 0] = onde === 'caverna' ? [0, 0] : L[Math.floor((n + 0.5) * L.length / N)];
    const P = { x, y, z: onde === 'caverna' ? 0 : f.H(x, y), hp: 100, dead: false };
    W.cave = onde === 'caverna' ? salao : null;
    if (onde !== 'caverna') { W.streamer.clear(); for (let k = 0; k < 400; k++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; } }
    D.todos = []; const r = onde === 'caverna' ? 300 : onde === 'beira' ? 240 : 450; let A = onde === 'beira' ? a : n * 2.4, d = D.spawn(kind, x + Math.cos(A) * r, y + Math.sin(A) * r);
    for (let k = 0; k < 24 && !d.okGround(W, d.x, d.y); k++) { A += 0.26; d.x = x + Math.cos(A) * r; d.y = y + Math.sin(A) * r; }
    d.home = [d.x, d.y]; if (kind === 'amazon') d.provoke(); d.a = Math.random() * 6.28; const rumo = n * 1.7, k = d.scale; let s = null, ini = 0;
    let ve = 0, foge = 0, aviso = 0; // 'desvia': parado até a onça se encolher; 0,25 s depois (reação) dispara de lado, ganhando velocidade como no jogo
    for (let i = 0; i < 60 * 45; i++) {
      const px = P.x, py = P.y;
      if (v === 'desvia') { aviso = d.state === 'arma' || d.state === 'leap' ? aviso + DT : 0; if (aviso > 0 && aviso <= DT * 1.5) foge = Math.atan2(P.y - d.y, P.x - d.x) + (n % 2 ? 1.57 : -1.57); ve += Math.max(-900 * DT, Math.min(900 * DT, (aviso > 0.25 ? 230 : 0) - ve)); }
      else ve = v;
      if (ve) { const g = v === 'desvia' ? foge : rumo + Math.sin(i / 200) * 1.5, X = P.x + Math.cos(g) * ve * DT, Y = P.y + Math.sin(g) * ve * DT; if (onde === 'caverna' ? Math.hypot(X, Y) < 400 : f.H(X, Y) > 0 && f.slope(X, Y) < 1) { P.x = X; P.y = Y; } }
      if (onde !== 'caverna' && i % 30 === 0) W.streamer.update(P.x, P.y);
      const e = d.state, o = [d.x, d.y], av = d.a;
      d.pelvis = null; d.chest = [d.x + Math.cos(d.a) * 0.18 * (d.sp.length || 40) * k, d.y + Math.sin(d.a) * 0.18 * (d.sp.length || 40) * k, 0]; d.mouth = d.chest; d.bodyR = { onca: 20, amazon: 60 }[kind] || 15; // medidas do corpo, que aqui não existe
      d.update(DT, W, P); D.separate(DT); seg += DT;
      if (kind === 'amazon' && d.angry < 5) d.angry = 25;
      if (d.bit) angM.push(Math.abs(dif(d.a, Math.atan2(P.y - d.y, P.x - d.x))));
      const dp = Math.hypot(P.x - d.x, P.y - d.y);
      if (d.state === 'charge' && e !== 'charge') { cargas++; ini = i; }
      if (d.state === 'walk' && ['stalk', 'charge', 'retreat'].includes(e)) travou++;
      if (d.state === 'leap' && e !== 'leap') { s = { erro: Math.abs(dif(av, Math.atan2(P.y - o[1], P.x - o[0]))), dp, min: dp, parado: 0, voa: 0, morde: 0, x: o[0], y: o[1], espera: (i - ini) * DT }; }
      if (s) { s.voa += DT; s.andou = (s.andou || 0) + Math.hypot(P.x - px, P.y - py); s.min = Math.min(s.min, dp); if (Math.hypot(d.x - o[0], d.y - o[1]) < 40 * DT) s.parado += DT; if (d.bit) s.morde = 1; if (d.state !== 'leap') { s.fim = dp; s.longe = Math.hypot(d.x - s.x, d.y - s.y); S.push(s); s = null; } }
      if (d.bit) { d.bit = false; mordidas++; if (primeiros[n] === undefined) primeiros[n] = i * DT; }
    }
  }
  const pc = (t) => (100 * S.filter(t).length / (S.length || 1)).toFixed(0) + '%';
  console.log(`${kind} na ${onde}, jogador ${{ 0: 'parado', 115: 'andando', 230: 'correndo' }[v] || (v === 'desvia' ? 'desviando no aviso' : 'a ' + v)}: ${cargas} investidas, ${mordidas} mordidas em ${(seg / 60).toFixed(0)} min, de costas para o jogador (mais de 70°) ${angM.filter((a) => a > 1.22).length}, ${travou} desistências`);
  if (S.length) console.log(`   ${S.length} botes | virado a mais de 30° ${pc((s) => s.erro > 0.52)}, erro mediano ${graus(q(S.map((s) => s.erro), 0.5))}°, pior ${graus(q(S.map((s) => s.erro), 1))}° | terminou mais longe do que começou ${pc((s) => s.fim > s.dp + 20)}, sem chegar perto ${pc((s) => s.min > s.dp - 30)} | parado no ar mais de 0,1 s ${pc((s) => s.parado > 0.1)} | acertou ${pc((s) => s.morde)} (com o jogador em movimento ${((m) => m.filter((s) => s.morde).length + ' de ' + m.length)(S.filter((s) => s.andou > 0.5 * (+v || 1e9) * s.voa))}) | salto mediano ${q(S.map((s) => s.longe), 0.5).toFixed(0)} u, cai a ${q(S.map((s) => s.fim), 0.5).toFixed(0)} u | espera até saltar ${q(S.map((s) => s.espera), 0.5).toFixed(2)} s`);
}

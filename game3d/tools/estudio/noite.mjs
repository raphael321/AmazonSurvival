// Noite perigosa, sem navegador: quem está protegido (cerca, casa, fogo) não leva mordida; quem está fora, leva; portão aberto deixa entrar.
// Uso: node tools/estudio/noite.mjs (uns 60 s; por partes, menos)
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, Obras, Noite, NOITE, CLIMA, alcanceDoFogo, cercado } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { Obras } from './obras.js'; export * from './noite.js'; export { CLIMA } from './clima.js'; import './cavelife.js';");
let semente = 11; const sorte = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; }; Math.random = sorte;
const DT = 1 / 30, M = 48; let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok  ' : 'ERRO', t); };
const W = new World3D(new THREE.Scene(), {}), f = W.field, D = new Dinos(new THREE.Scene(), W); D.rigs = { onca: true };
const fogo = { x: 1e6, y: 1e6, z: 0, vivo: 1, cinza: { geometry: new THREE.BoxGeometry() }, base: { geometry: new THREE.BoxGeometry() }, chama: new THREE.Object3D(), copia(x, y) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) g.add(new THREE.Object3D()); g.userData.cinza = new THREE.BoxGeometry(); return g; }, muda() {} };
const O = new Obras(new THREE.Scene(), W, { aviso() {}, som() {}, relva: { tapete: { apaga() {} } }, impactos: { solta() {} }, fogo });
O.mostra = () => {}; O.malha = () => new THREE.Object3D();
const P = { x: 0, y: 0, z: 0, hp: 100 };
const N = new Noite({ scene: new THREE.Scene(), world: W, player: P, dinos: D, obras: O, campfire: fogo, som: { toca() {} }, avisa() {} });
const prontos = () => { W.streamer.clear(); for (let i = 0; i < 400; i++) { W.streamer.update(P.x, P.y); if (!W.streamer.stats.queue) break; } };

// clareira plana e aberta
let C = null, menor = 1e9; for (let x = -4000; x < 4000; x += 160) for (let y = -4000; y < 4000; y += 160) {
  const h = f.H(x, y); if (h < 18) continue; let pior = 0;
  for (let k = 0; k < 16 && pior < menor; k++) for (const q of [200, 420, 900]) pior = Math.max(pior, Math.abs(f.H(x + Math.cos(k / 2.55) * q, y + Math.sin(k / 2.55) * q) - h) * (q > 500 ? 0.4 : 1)); if (pior < menor) { menor = pior; C = [x, y]; }
}
Object.assign(P, { x: C[0], y: C[1], z: f.H(...C) }); prontos(); for (const q of W.streamer.propsNear(P.x, P.y, 420)) W.cut.add(q.id); console.log('clareira em', C.map(Math.round).join(', '));
const peca = (t, x, y, ang, dados) => O.poeMovel(t, new THREE.Matrix4().makeRotationY(ang).scale(new THREE.Vector3(M, M, M)).setPosition(x, f.H(x, y), y), dados, true);
const lado = 3 * M; let portao; // quadrado de 3 peças por lado
for (const i of [-1, 0, 1]) for (const s of [-1.5, 1.5]) {
  const a = peca(i === 0 && s > 0 ? 'portao' : 'paliçada'.replace('ç', 'c'), C[0] + i * lado, C[1] + s * lado, 0); if (a.folha) portao = a.folha.peca;
  peca('palicada', C[0] + s * lado, C[1] + i * lado, Math.PI / 2);
}

const so = process.argv[2]; // cerca | aberto | presa | fogo | noite: roda só uma parte (em processos separados cabem lado a lado)
const parte = (n) => !so || so === n;
function joga(nome, s = 45, prep) {
  let mordidas = 0, cravou = 0, travou = 0, entrou = 0, rondou = 0; const n = 6;
  for (let k = 0; k < n; k++) {
    P.hp = 100; P.dead = false; prontos(); D.todos = []; N.espera = 0; N.falta = 1e9; N.tCerco = 0; N.era = true; prep?.();
    let A = k * 1.047, d; for (let j = 0; j < 24; j++, A += 0.26) { d = D.spawn('onca', C[0] + Math.cos(A) * 900, C[1] + Math.sin(A) * 900); if (d.okGround(W, d.x, d.y)) break; D.todos.length = 0; }
    d.ronda = N.nova(1e9); d.setState('ronda', 9); let parado = 0;
    for (let i = 0; i < s / DT; i++) {
      if (i % 30 === 0) W.streamer.update(P.x, P.y); d.bodyR = 20; d.pelvis = null; d.chest = [d.x + Math.cos(d.a) * 21, d.y + Math.sin(d.a) * 21, 0]; d.mouth = d.chest;
      N.update(DT); const o = [d.x, d.y]; d.update(DT, W, P); D.separate(DT);
      if (d.bit) { d.bit = false; mordidas++; } if (O.naLinha(d.x, d.y, 0)) cravou += DT;
      if (Math.max(Math.abs(d.x - C[0]), Math.abs(d.y - C[1])) < 1.5 * lado - 12) entrou += DT; if (d.state === 'ronda') rondou += DT;
      parado = Math.hypot(d.x - o[0], d.y - o[1]) < 0.02 && d.state === 'ronda' && !(d.ronda?.pausa > 0) ? parado + DT : 0; travou = Math.max(travou, parado);
    }
  }
  console.log(`     ${nome}: mordidas ${mordidas}, dentro da estaca ${cravou.toFixed(1)} s, dentro da cerca ${entrou.toFixed(1)} s, rondando ${Math.round(rondou / n)} de ${s} s, maior travada ${travou.toFixed(1)} s`);
  return { mordidas, cravou, entrou, rondou, travou };
}
CLIMA.hora = 22; let r;
N.tCerco = 0; N.update(DT); ok(N.abrigo?.tipo === 'cerca' && N.abrigo.firme, `cerca fechada reconhecida: raio ${Math.round(N.abrigo?.r)}`);
if (parte('cerca')) {
r = joga('no meio da cerca fechada'); ok(!r.mordidas && !r.entrou && r.cravou < 0.3, 'cerca fechada: nenhuma mordida'); ok(r.rondou > 6 * 30, 'fica rondando');
Object.assign(P, { x: C[0] + lado * 1.5 - 24 }); r = joga('encostado na cerca, por dentro'); ok(!r.mordidas, 'encostado por dentro: nenhuma mordida');
}
if (parte('aberto')) {
P.x = C[0]; portao.aberta = true; N.tCerco = 0; N.update(DT); ok(!N.abrigo && N.cerco?.fechado === false, 'portão aberto: não protege');
r = joga('portão aberto', 60); ok(r.mordidas > 0 && r.entrou > 0, 'portão aberto: ela entra e morde'); portao.aberta = false;
P.x = C[0] + 1000; r = joga('fora, sem fogo', 45); ok(r.mordidas > 0, 'desprotegido: ela ataca');
}
if (parte('presa')) {
  // trancada do lado de dentro: a cerca não protege dela, e não se dorme
  let m = 0; P.x = C[0]; P.y = C[1]; P.hp = 100; prontos();
  D.todos = []; N.era = true; N.falta = 1e9; const d = D.spawn('onca', C[0] + 150, C[1] + 60);
  for (let i = 0; i < 45 / DT; i++) { d.bodyR = 20; d.pelvis = null; d.chest = [d.x + Math.cos(d.a) * 21, d.y + Math.sin(d.a) * 21, 0]; d.mouth = d.chest; N.update(DT); if (i === 20) ok(N.sono().nao?.includes('aqui dentro') && !N.abrigo, 'onça trancada dentro: não deixa dormir'); d.update(DT, W, P); D.separate(DT); if (d.bit) { d.bit = false; m++; } }
  ok(m > 0, `onça trancada dentro ataca: ${m} mordidas`); D.todos = [];
  // a mesma onça, em visitas seguidas, não perde a vontade
  P.x = C[0] + 1000; prontos(); const v = [];
  for (let k = 0; k < 4; k++) { let b = 0; for (const o of D.list) o.medo = 0; N.chama(); for (let i = 0; i < 60 / DT; i++) { if (i % 30 === 0) W.streamer.update(P.x, P.y); N.update(DT); for (const o of D.list) { o.bodyR = 20; o.pelvis = null; o.chest = [o.x + Math.cos(o.a) * 21, o.y + Math.sin(o.a) * 21, 0]; o.mouth = o.chest; o.update(DT, W, P); if (o.bit) { o.bit = false; b++; N.mordeu(o); } } } v.push(b); for (const o of N.rondas) N.vaiEmbora(o); for (let i = 0; i < 20 / DT; i++) for (const o of D.list) o.update(DT, W, P); }
  ok(v.every((b) => b > 0), 'mordidas por visita, sem proteção: ' + v.join(', '));
  // base comprida: vale fechada também na ponta
  const longa = []; for (let i = 0; i < 24; i++) for (const s of [-1, 1]) longa.push({ x: (i + 0.5) * lado, y: s * lado, ux: 1, uy: 0 }); for (const x of [0, 24 * lado]) for (const s of [-0.5, 0.5]) longa.push({ x, y: s * lado, ux: 0, uy: 1 });
  const barra = (q, x, y) => O.naPeca(q, x, y, 14), t0 = performance.now(); const rs = [[100, 0], [12 * lado, 0], [24 * lado - 100, 0]].map(([x, y]) => cercado(x, y, longa, barra)?.fechado); ok(rs.every(Boolean), `cerca de 72 m vale nas pontas e no meio (${((performance.now() - t0) / 3).toFixed(1)} ms cada conta)`);
  longa.splice(20, 1); ok(cercado(100, 0, longa, barra)?.fechado === false, 'tirando uma peça, abre');
}
for (const p of [...O.linhas]) { p.fora = true; if (p.folha) W.obras.splice(W.obras.indexOf(p.folha), 1); W.obras.splice(W.obras.indexOf(p), 1); O.moveis.splice(O.moveis.indexOf(p), 1); } O.linhas.length = 0;
P.x = C[0] + 70; P.y = C[1]; const F = peca('fogueira', C[0], C[1], 0); N.tCerco = 0;
if (parte('fogo')) {
r = joga('ao pé do fogo cheio', 45, () => { F.lenha = 1; }); ok(!r.mordidas, 'fogo cheio: nenhuma mordida');
r = joga('ao pé da brasa', 45, () => { F.lenha = 0.02; }); ok(r.mordidas > 0, 'brasa: ela ataca');
}
if (parte('noite')) {
// chuva e lenha
F.lenha = 1; let t = 0; while (alcanceDoFogo(F.lenha) > 0 && t < 900) { N.queima(1); t++; } ok(t > 200 && t < 320, `fogo cheio segura por ${t} s de noite; na chuva forte o raio cai de ${alcanceDoFogo(1)} para ${Math.round(alcanceDoFogo(1, 1))}`);
CLIMA.hora = 12; F.lenha = 0.5; N.queima(100); ok(F.lenha === 0.5, 'de dia não gasta');
// visitas de uma noite inteira, três vezes
for (const noites of [0, 1, 3]) {
  D.todos = []; N.noites = noites; N.era = false; CLIMA.hora = 18.9; F.lenha = 1; let visitas = 0, juntas = 0, golpes = 0; const eram = new Set();
  for (let i = 0; i < 480 / DT; i++) {
    CLIMA.hora = (18.9 + (i * DT) / 45) % 24; F.lenha = 1; if (i % 30 === 0) W.streamer.update(P.x, P.y); N.update(DT);
    for (const d of D.list) { d.bodyR = 20; d.pelvis = null; d.chest = [d.x + Math.cos(d.a) * 21, d.y + Math.sin(d.a) * 21, 0]; d.mouth = d.chest; if (d.kind === 'onca') { d.update(DT, W, P); if (d.bit) { d.bit = false; golpes++; } } if (d.ronda && !eram.has(d.ronda)) { eram.add(d.ronda); visitas++; } }
    juntas = Math.max(juntas, N.rondas.length);
  }
  console.log(`     noite ${noites + 1}: ${visitas} visitas, no máximo ${juntas} juntas, ${golpes} mordidas ao pé do fogo sempre cheio; de manhã rondando: ${N.rondas.length}`); ok(visitas > 0 && !golpes && !N.rondas.length && juntas <= NOITE.juntas(noites), 'visitas dentro do previsto');
}
// sono
CLIMA.hora = 21; P.x = C[0] + 70; F.lenha = 1; N.procuraAbrigo(1); const s = N.sono(); ok(!s.inteira && s.ate > 1 && s.ate < 4, `dormir às 21h só com fogo: acorda às ${s.ate?.toFixed(1)}h`);
F.lenha = 0.15; N.procuraAbrigo(1); ok(N.sono().nao, 'fogo baixo: não deixa dormir');
}
console.log(erros ? erros + ' erro(s)' : 'tudo certo'); process.exit(erros ? 1 : 0);

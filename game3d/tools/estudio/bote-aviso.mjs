// O aviso do bote quadro a quadro, sem navegador: a IA e o corpo de verdade num chão liso. Confere que ela avisa sempre, quanto dura
// o aviso e a guarda aberta, se o corpo dá tranco e se as patas alcançam o chão; e mede os sons (tamanho, volume e onde está a energia).
// Uso: node tools/estudio/bote-aviso.mjs [v: conta cada pata]
import { abre, modelo } from './cru.mjs';
const M = await abre("export { RigBody } from './rigs.js'; export { Dino, SPECIES } from './dinos.js'; export * from './voz-onca.js';"), { THREE, RigBody, Dino, SPECIES } = M, DT = 1 / 60;
let semente = 7; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const gltf = await modelo(M, 'assets/bicho-onca.glb'), W = { floorAt: () => 0, groundZ: () => 0, field: { H: () => 50, A: () => 50, slope: () => 0 } };
let erros = 0; const ok = (v, t) => { if (!v) erros++; console.log(v ? 'ok    ' : 'FALHOU', t); };
const verbo = process.argv[2] === 'v', graus = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 57.3;

function cena(nome, { de = 330, foge = false, bate = null } = {}) {
  const d = new Dino('onca', -de, 0, W), P = { x: 0, y: 0, z: 0, hp: 100 }, T = {}, B = new RigBody(new THREE.Scene(), gltf, d.sp); let t = 0, t0 = null, mordeu = null, antes = null, pior = [0], chao = 0, vida = null;
  Object.assign(d, { a: 0, scale: 1, speed: de > 150 ? 300 : 60, orbit: 1, body: B }); d.setState('charge', 4); B.quatro.fase = 0; let ap = 0;
  while (t < 8 && !(d.state === 'stalk')) {
    if (d.state === 'arma') t0 ??= t; if (foge && t0 !== null && t - t0 > 0.3) P.y += Math.min(230, (t - t0 - 0.3) * 900) * DT;
    if (bate && d.state === bate && vida === null) { vida = d.hp; d.damage(20); }
    d.update(DT, W, P); if (d.bit) { d.bit = false; mordeu ??= d.state === 'leap' || ap === 'leap' ? 'no salto' : 'sem aviso (' + d.state + ')'; }
    B.update(d, W, true, DT); T[d.state] = (T[d.state] || 0) + DT; t += DT; ap = d.state;
    const Q = Object.entries(B.bones).map(([n, b]) => [n, b.getWorldQuaternion(new THREE.Quaternion())]); if (antes) Q.forEach(([n, q], i) => { const g = graus(q, antes[i][1]); if (g > pior[0]) pior = [g, n, d.state, (t - (t0 ?? t)).toFixed(2)]; }); antes = Q;
    if (d.state === 'arma') { let m = 9; for (const b of [B.bones.Head_0, B.bones.Spine_4]) m = Math.min(m, b.getWorldPosition(new THREE.Vector3()).y); chao = m; }
    if (verbo && t0 !== null && Math.round(t * 60) % 6 === 0) console.log((t - t0).toFixed(2), d.state, 'v', d.speed.toFixed(0), B.quatro.pernas.map((p) => { const X = (p.pe.x - d.x) * Math.cos(d.a) + (p.pe.y - d.y) * Math.sin(d.a); return `${p.nome}${p.pe.ar ? '^' : '_'}${(X - p.casa.x * B.quatro.k).toFixed(0)}`; }).join(' '));
  }
  console.log(`  ${nome}: ${Object.entries(T).map(([k, v]) => k + ' ' + v.toFixed(2)).join(' · ')} | mordida ${mordeu || 'nenhuma'} | maior giro num quadro ${pior[0].toFixed(0)}° (${pior.slice(1).join(' ')})`);
  return { T, mordeu, d, pior, vida };
}
const perto = (a, b) => Math.abs((a || 0) - b) < 0.05, S = SPECIES.onca;
let r = cena('parado'); ok(perto(r.T.arma, S.aviso) && r.mordeu === 'no salto' && !r.T.cansa, 'avisa, acerta quem fica parado e não se cansa');
r = cena('corre para o lado', { foge: true }); ok(perto(r.T.arma, S.aviso) && !r.mordeu && perto(r.T.cansa, S.folego), 'avisa, erra quem corre e fica aberta'); ok(r.pior[0] < 75, 'junta nenhuma gira mais num quadro do que no galope de antes (68°)');
for (const de of [40, 70, 100]) { r = cena('encostada, a ' + de, { de }); ok(r.T.arma > 0.8 && r.mordeu !== null && r.mordeu === 'no salto', 'de perto também avisa antes de morder'); }
r = cena('apanha no aviso', { bate: 'arma' }); ok(r.vida === 90 && r.T.roar > 0, 'golpe no aviso desmancha o bote');
r = cena('apanha sem fôlego', { foge: true, bate: 'cansa' }); ok(perto(r.T.cansa, S.folego), 'golpe sem fôlego não encurta a guarda aberta');
if (M.rosna) for (const [n, f, s] of [['rosnado', M.rosna, M.AVISO], ['urro', M.urra, 0.5], ['arfada', M.arfa, 1.45]]) { // energia por faixa: caixa de som de celular não toca abaixo de uns 250 Hz
  const sr = 16000, d = new Float32Array(s * sr); f(d, sr); const F = [40, 250, 800, 2000, 6000], E = F.slice(1).map(() => 0), N = 1024; let pico = 0, dc = 0; for (const v of d) { pico = Math.max(pico, Math.abs(v)); dc += v / d.length; }
  for (let i = 0; i + N <= d.length; i += N) for (let k = 1; k < N / 2; k += 2) { let a = 0, b = 0; for (let j = 0; j < N; j++) { const w = 0.5 - 0.5 * Math.cos(6.283 * j / N); a += d[i + j] * w * Math.cos(6.283 * k * j / N); b += d[i + j] * w * Math.sin(6.283 * k * j / N); } const h = k * sr / N, q = F.findIndex((x, z) => h >= x && h < F[z + 1]); if (q >= 0) E[q] += a * a + b * b; }
  const soma = E.reduce((a, b) => a + b), env = [...Array(8)].map((_, q) => { const p = d.subarray(q * d.length / 8, (q + 1) * d.length / 8); return Math.sqrt(p.reduce((a, v) => a + v * v, 0) / p.length).toFixed(2); });
  console.log(`  ${n}: pico ${pico.toFixed(2)}, média ${dc.toFixed(3)}, energia 40–250–800–2000–6000 Hz: ${E.map((e) => Math.round(100 * e / soma) + '%').join(' ')}, volume no tempo ${env.join(' ')}`);
  ok(pico <= 1 && Math.abs(dc) < 0.02 && (E[1] + E[2] + E[3]) / soma > 0.35 && [...d].every(Number.isFinite), n + ' cabe no volume e se ouve em caixa pequena');
}
console.log(erros ? erros + ' falha(s)' : 'tudo certo'); process.exit(erros ? 1 : 0);

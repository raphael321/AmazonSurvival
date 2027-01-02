// Começo de jogo novo: a onça não ataca enquanto dura a calma, e volta a atacar depois: node tools/estudio/calma.mjs
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; import './cavelife.js';");
let semente = 9; Math.random = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
const W = new World3D(new THREE.Scene(), {}), DT = 1 / 60, [x, y] = W.findSpawn(-700, 600); for (let i = 0; i < 400; i++) { W.streamer.update(x, y); if (!W.streamer.stats.queue) break; }
const joga = (calma, seg) => { let m = 0, caca = 0; for (let k = 0; k < 6; k++) { W.calma = calma ? seg + 1 : 0; const P = { x, y, z: W.groundZ(x, y), hp: 100, dead: false }, D = new Dinos(new THREE.Scene(), W); D.spotFor = () => null; let d, a = k; do { a += 0.3; d = D.spawn('onca', x + Math.cos(a) * 420, y + Math.sin(a) * 420); if (!d.okGround(W, d.x, d.y)) { D.list.length = 0; d = null; } } while (!d && a < k + 7); if (!d) continue;
  for (let i = 0; i < seg * 60; i++) { W.calma -= DT; d.bodyR = 20; d.pelvis = null; d.chest = d.mouth = [d.x + Math.cos(d.a) * 21, d.y + Math.sin(d.a) * 21, d.z + 30]; const ev = []; D.update(DT, P, ev); m += ev.length; if (['stalk', 'charge', 'arma', 'leap'].includes(d.state)) caca += DT; } } return [m, caca]; };
const A = joga(true, 40), B = joga(false, 40), ok = A[0] === 0 && A[1] === 0 && B[0] > 0;
console.log(ok ? 'ok    ' : 'FALHOU', `na calma: ${A[0]} mordidas, ${A[1].toFixed(0)} s caçando; sem ela: ${B[0]} mordidas, ${B[1].toFixed(0)} s caçando`); process.exit(ok ? 0 : 1);

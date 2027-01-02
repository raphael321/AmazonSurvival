// Caça salto de junta com o corpo fazendo de tudo ao acaso, sem navegador: node tools/estudio/acaso.mjs [m|f] [semente] [segundos] [teto]
// Anda, vira, pula, troca de arma, golpeia, atira, nada, come, pega coisa do chão, apoia a mão em árvore e leva mordida, misturado.
// Soma por situação quantos quadros passaram do teto e mostra o pior de cada uma (--lista mostra um por um).
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { OSSOS } from './esqueleto.js'; export { gesto, GESTOS, CORTAR } from './gestos-vida.js'; export { GOLPES } from './golpes.js'; export { Tiro } from './arco.js'; export { Cambaleio } from './reacao.js';"), { THREE } = M, V = THREE.Vector3, dt = 1 / 60;
const num = process.argv.slice(3).filter((a) => /^\d+$/.test(a)).map(Number), [semente = 1, dura = 240, TETO = 45] = num, corpo = process.argv[2] || 'm', lista = process.argv.includes('--lista');
let s = semente * 7919; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), (s >> 8) / 0x7fffff), um = (a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
const ARMAS = ['facao', 'machado', 'espada', 'arco', 'lanca'], itens = (await modelo(M, 'assets/ferramentas.glb')).scene, P = new M.PersonMesh(new THREE.Scene()); P.pedido = corpo; P.monta(await modelo(M, `assets/pessoa-${corpo}.glb`), { scene: itens });
const chao = (x, y) => 14 * Math.sin(x / 130) + 11 * Math.sin(y / 90 + 1), lagoa = -1e4; P.chao = chao;
const T = new M.Tiro(), C = new M.Cambaleio(), p = { x: 0, y: 0, z: chao(0, 0), vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao', tiro: T, mira: new V(1, 0, 0), running: false, cambaleia: C };
let alvoV = 0, alvoA = 0, prox = 0, fila = null, seg = 0, aperta = false, ate = {}, antes = {}, feito = '', nadaAte = -1; const soma = {}, log = [];
const nomeGesto = Object.keys(M.GESTOS).filter((n) => !/sentar/.test(n));
for (let t = 0; t < dura; t += dt) {
  if (t > prox) {
    prox = t + 0.3 + r() * 1.6; const q = r();
    if (q < 0.3) { alvoV = um([0, 40, 105, 105, 235]); alvoA = p.angle + (r() - 0.5) * um([1, 3, 6]); feito = 'muda passo'; }
    else if (q < 0.42 && !p.attack) { p.weapon = um(ARMAS); feito = 'troca arma'; }
    else if (q < 0.55 && !p.attack && !p.swimming && p.weapon !== 'arco') { p.attack = { t: 0, golpe: um(M.GOLPES[p.weapon]) }; feito = 'golpe'; }
    else if (q < 0.65 && p.weapon === 'arco' || (q < 0.48 && p.weapon === 'arco')) { seg = t + 0.2 + r() * 1.8; aperta = true; feito = 'tiro'; }
    else if (q < 0.73 && !p.attack && !p.swimming && p.grounded) { const n = um(nomeGesto); p.attack = { t: 0, hit: true, zuniu: true, golpe: M.gesto(n, p.weapon), aim: 0, segura: [], ponto: { x: p.x + Math.cos(p.angle) * 36, y: p.y + Math.sin(p.angle) * 36, z: p.z + (/oferec/.test(n) ? 30 : 4) } }; alvoV = 0; feito = 'gesto ' + n; }
    else if (q < 0.82 && !p.attack && !p.swimming && p.grounded) { const d = 20 + r() * 26; P.faz('coletar', { x: p.x + Math.cos(p.angle) * d, y: p.y + Math.sin(p.angle) * d, z: p.z + um([2, 4, 30, 72]) }); alvoV = 0; feito = 'pega'; }
    else if (q < 0.9 && p.grounded && !p.swimming) { p.grounded = false; p.vz = 360; feito = 'pulo'; }
    else if (q < 0.96 && !p.swimming) { const a = r() * 6.28; C.comeca(p, Math.cos(a), Math.sin(a), 1); p.dor = { x: Math.cos(a), y: Math.sin(a), forca: 1.1, cai: true, firme: C.firme, soltaEm: C.soltaEm }; p.attack = null; feito = 'mordida'; }
    else if (!p.attack) { nadaAte = t + 2 + r() * 2; feito = 'nada'; }
  }
  if (p.attack && (p.attack.t += dt) > p.attack.golpe.dura) p.attack = null;
  if (p.attack?.golpe.livre && alvoV > 0 && p.attack.t > 0.3) p.attack = null; // quem anda larga o gesto
  p.swimming = t < nadaAte; if (p.swimming) { p.attack = null; p.grounded = false; }
  if (C.movendo) { p.vx -= C.sobra[0]; p.vy -= C.sobra[1]; if (C.trava < 0.5) alvoV = 0; }
  let da = Math.atan2(Math.sin(alvoA - p.angle), Math.cos(alvoA - p.angle)); p.angle += Math.max(-9 * dt, Math.min(9 * dt, da)); const v = Math.hypot(p.vx, p.vy), nv = v + Math.max(-900 * dt, Math.min(600 * dt, (p.attack ? alvoV * 0.5 : alvoV) - v));
  p.vx = Math.cos(p.angle) * nv; p.vy = Math.sin(p.angle) * nv; p.running = nv > 150; if (C.movendo) { p.vx += C.sobra[0]; p.vy += C.sobra[1]; } C.passo(p, dt); p.x += p.vx * dt; p.y += p.vy * dt; const H = chao(p.x, p.y);
  if (p.swimming) { p.z += (H + 20 - p.z) * 0.1; p.vz = 0; } else if (!p.grounded) { p.vz -= 1500 * dt; p.z += p.vz * dt; if (p.z <= H && p.vz < 0) { p.grounded = true; p.vz = 0; p.z = H; } } else p.z = H;
  const el = 0.4 * Math.sin(t); p.mira.set(Math.cos(p.angle) * Math.cos(el), Math.sin(el), Math.sin(p.angle) * Math.cos(el)); T.passo(dt, { segura: t < seg, aperta, pode: p.weapon === 'arco' && !p.attack && !p.swimming && !C.movendo }); aperta = false;
  // árvores numa grade de 130
  const l = p.weapon === 'arco' ? 1 : -1, c = Math.cos(p.angle), k = Math.sin(p.angle), ox = p.x - k * l * 10, oy = p.y + c * l * 10;
  if (p.attack || p.swimming || !p.grounded || nv > 150 || T.mirando) p.apoio = null;
  else if (p.apoio) { const a = p.apoio.ponto, x = a.x * 48 - ox, y = a.z * 48 - oy; if (Math.hypot(x, y) > 30 || x * c + y * k < -9) p.apoio = null; }
  else { const X = Math.round(ox / 130) * 130, Y = Math.round(oy / 130) * 130, x = X - ox, y = Y - oy, d = Math.hypot(x, y); if (d - 9 < 27 && d > 9 && x * c + y * k > -4 && (-x * k + y * c) * l > -14) { const n = new V(-x / d, 0, -y / d); p.apoio = { ponto: new V((X + n.x * 11) / 48, (p.z + 62) / 48, (Y + n.z * 11) / 48), normal: n, id: X + ',' + Y }; } }
  P.update(p, dt); p.dor = null;
  for (const n of M.OSSOS) { const q = P.passo.e.o[n].quaternion; if (antes[n] && t > 0.5) { const a = antes[n].angleTo(q) * 57.3; if (a > TETO) { const k = `${feito}${p.apoio || P.passo.contato?.k > 0 ? '+apoio' : ''}${p.swimming ? '+nado' : ''} ${p.weapon}`, o = (soma[k] ||= { n: 0, max: 0, onde: '' }); o.n++; if (a > o.max) { o.max = a; o.onde = `${n} aos ${t.toFixed(2)} s`; } if (lista) console.log(t.toFixed(2), k, n, a.toFixed(0)); } } antes[n] = q.clone(); }
}
const L = Object.entries(soma).sort((a, b) => b[1].max - a[1].max); for (const [k, o] of L) console.log(k.padEnd(34), String(o.n).padStart(4), 'x, pior', o.max.toFixed(0) + '°', o.onde);
console.log(`${corpo}, semente ${semente}, ${dura} s: ${L.reduce((a, b) => a + b[1].n, 0)} saltos acima de ${TETO}°`);

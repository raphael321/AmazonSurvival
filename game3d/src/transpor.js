// Passar por cima do que está no caminho: acha o tronco, escolhe o jeito e leva o corpo até o outro lado.
// A pose fica em salto.js. Aqui tudo é do jogo (1 m = 48 unidades); o que vai para a pose sai em metros.
import { JEITOS } from './salto.js';
import { STEP } from './physics3d.js';

const M = 48, ALTO = 1.42 * M, GROSSO = 1.9 * M, PASSO = 4;

/** Corte do caminho à frente: beira de cá, beira de lá, altura da casca e chão do outro lado. null se não dá para passar. */
export function sonda(world, p, dx, dy, alcance, lado = 0) {
  const F = world.physics, x0 = p.x - dy * lado, y0 = p.y + dx * lado, corpos = F.bodiesNear(p.x + dx * 70, p.y + dy * 70, 200).filter((b) => !b.ponte);
  if (!corpos.length) return null;
  const casca = (s) => { let h = -Infinity; for (const b of corpos) h = Math.max(h, F.alturaEm(b, x0 + dx * s, y0 + dy * s, p.z + 150)); return h; };
  let perto = null, longe = 0, topo = -Infinity;
  for (let s = 4; s < alcance + GROSSO + 30; s += PASSO) {
    const h = casca(s), chao = world.field.H(x0 + dx * s, y0 + dy * s), alto = h > Math.max(chao, p.z - 20) + STEP * 0.7;
    if (perto === null) {
      if (s > alcance) return null;
      if (alto && h - p.z > STEP + 1) perto = s;
      else continue;
    }
    if (alto) { longe = s; topo = Math.max(topo, h); } else if (s - longe > 9) break;
    if (h - p.z > ALTO || longe - perto > GROSSO) return null;
  }
  return perto === null ? null : { perto: perto - PASSO / 2, longe: longe + PASSO / 2, topo, casca };
}

/** Começa a passar por cima, se houver o quê. quer = [x, y] para onde o jogador anda; pediu = apertou espaço. */
export function tenta(world, p, dt, quer, pediu) {
  if (p.salta || p.swimming || p.grounded === false || p.attack) { p.empurra = 0; return false; }
  const q = Math.hypot(quer[0], quer[1]);
  if (q < 0.1 && !pediu) { p.empurra = 0; return false; }
  let dx = q > 0.1 ? quer[0] / q : Math.cos(p.angle), dy = q > 0.1 ? quer[1] / q : Math.sin(p.angle);
  const v = Math.hypot(p.vx, p.vy), corre = p.running && v > 150, alcance = corre ? 74 : pediu ? 60 : 30;
  let c = sonda(world, p, dx, dy, alcance);
  if (!c) { p.empurra = 0; return false; }
  // de lado para o tronco: endireita até 40 graus para cruzar de frente; mais que isso é andar ao longo dele
  const e = sonda(world, p, dx, dy, alcance + 40, 10), d = sonda(world, p, dx, dy, alcance + 40, -10);
  if (e && d) {
    const a = -Math.atan2(e.perto - d.perto, 20);
    if (Math.abs(a) > 0.85) return false;
    const g = Math.max(-0.7, Math.min(0.7, a)), cx = Math.cos(g), sx = Math.sin(g), nx = dx * cx - dy * sx, ny = dx * sx + dy * cx, c2 = sonda(world, p, nx, ny, alcance + 25);
    if (c2 && c2.longe - c2.perto <= c.longe - c.perto + 2) { dx = nx; dy = ny; c = c2; }
  }
  // sem correr, precisa insistir um instante contra o tronco
  p.empurra = (p.empurra || 0) + dt;
  if (!corre && !pediu && p.empurra < 0.14) return false;
  const topo = c.topo - p.z, modo = corre ? (topo < 0.66 * M ? 'pula' : 'corre') : 'anda', depois = modo === 'anda' ? 27 : modo === 'corre' ? 50 : 58;
  const fim = c.longe + depois, X = p.x + dx * fim, Y = p.y + dy * fim, chao = world.groundAt(X, Y, p.z + 6);
  if (chao - p.z > 34 || chao - p.z < -58 || world.physics.inDeepWater(X, Y, chao)) return false;
  for (const s of [c.perto, c.longe, fim]) for (const t of world.colliders(p.x + dx * s, p.y + dy * s)) if (Math.hypot(t.x - p.x - dx * s, t.y - p.y - dy * s) < t.collider + 11) return false; // árvore no caminho
  comeca(p, { ...c, modo, fim, chao, dx, dy, cascaDe: (s, lado) => { const l = sonda(world, p, dx, dy, alcance + 40, lado), h = l ? l.casca(s) : -Infinity; return h > c.topo - 20 ? h : c.topo; } });
  return true;
}

export function comeca(p, c) {
  const livre = p.weapon === 'arco' ? 1 : -1, lado = -livre * 0.23 * M; // a mão da arma fica livre; a outra apoia
  const sMao = c.perto + Math.min(0.36 * M, (c.longe - c.perto) * 0.42);
  // a mão pousa na casca de verdade, ao lado do corpo
  const hMao = c.cascaDe ? c.cascaDe(sMao, lado) : c.topo;
  const v0 = Math.min(230, Math.hypot(p.vx, p.vy)), v1 = c.modo === 'anda' ? 105 : 205, vm = c.modo === 'anda' ? 0 : c.modo === 'corre' ? 172 : 200;
  const dura = c.modo === 'anda' ? 0.98 + Math.max(0, (c.topo - p.z) / M - 0.6) * 0.35 : c.fim / vm;
  const S = (p.salta = {
    id: {}, modo: c.modo, t: 0, dura, livre, x0: p.x, y0: p.y, z0: p.z, z1: c.chao, dx: c.dx, dy: c.dy, D: c.fim, v0: c.modo === 'anda' ? 0 : v0, v1, s: 0,
    perto: c.perto / M, longe: c.longe / M, topo: c.topo / M, chao0: p.z / M, chao1: c.chao / M, fim: c.fim / M,
    mao: { x: -livre * 0.23, y: hMao / M, s: sMao / M },
  });
  S.corpoEm = (t) => caminho(S, t) / M;
  p.empurra = 0;
}

// andando, o corpo espera o pé subir antes de ir
const caminho = ({ D, dura, v0, v1, modo }, u) => { const k = modo === 'anda' ? 0.13 : 0, T = dura * (1 - k), t = Math.max(0, (u - k) / (1 - k)); const t2 = t * t, t3 = t2 * t; return D * (3 * t2 - 2 * t3) + v0 * T * (t3 - 2 * t2 + t) + v1 * T * (t3 - t2); };

/** Um quadro da travessia. Devolve o que aconteceu: 'mao', 'pousa', 'fim' ou nada. */
export function avanca(p, dt) {
  const S = p.salta, J = JEITOS[S.modo], antes = S.t;
  S.t = Math.min(1, S.t + dt / S.dura);
  // curva com a velocidade de entrada e de saída certas: a corrida não para nem dá salto
  const t = S.t, s = caminho(S, t), v = (s - S.s * M) / Math.max(dt, 1e-4);
  S.s = s / M;
  p.x = S.x0 + S.dx * s; p.y = S.y0 + S.dy * s;
  const k = Math.max(0, Math.min(1, (t - 0.3) / 0.5)); p.z = S.z0 + (S.z1 - S.z0) * k * k * (3 - 2 * k);
  p.vx = S.dx * v; p.vy = S.dy * v; p.vz = 0; p.grounded = true;
  p.angle = Math.atan2(S.dy, S.dx);
  p.running = S.modo !== 'anda';
  if (t >= 1) { p.salta = null; p.vx = S.dx * S.v1; p.vy = S.dy * S.v1; return 'fim'; }
  return J.mao && antes < J.mao && t >= J.mao ? 'mao' : antes < J.pousa && t >= J.pousa ? 'pousa' : null;
}

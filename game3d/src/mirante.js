import * as THREE from 'three';
import { bloco, blocos, fbm, junta, marca, passo, raiz, rochaViva } from './pedras.js';
import { CHEIA } from './nivel.js';
import { sorteio, V } from './mudas.js';

// Mirantes: pedras altas de topo plano que se veem do chão e não se alcançam a pé. A parede é a de um lajedo que a
// chuva cortou (fendas em pé, bancadas rasas), e a árvore do topo desce as raízes por ela. Uma tem um cipó grosso
// pendurado e se sobe de mãos nuas; as outras pedem a corda com gancho (escalada.js).
// Os lugares são procurados no relevo, então valem para qualquer semente. Unidades do jogo: 48 = 1 m.

/** parede: altura acima do chão mais alto em volta (a que não deixa subir a pé); vao: quanto o chão pode variar em volta; fundo: chão mais baixo aceito. */
export const MIRANTES = [
  { nome: 'cipo', titulo: 'Pedra do Cipó', seed: 5, R: 112, parede: 172, vao: 40, fundo: 12, cipo: true },
  { nome: 'mata', titulo: 'Pedra da Mata', seed: 23, R: 150, parede: 292, vao: 228, fundo: -24 }, // pode nascer no pé da escarpa e passar dela
  { nome: 'alta', titulo: 'Pedra Alta', seed: 41, R: 190, parede: 380, vao: 60, fundo: 10 },
];

const TAU = Math.PI * 2, prensa = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A forma: raio da parede e altura do topo. a = ângulo na planta (x, z do modelo). */
function forma({ seed, R, H, frente = 0 }) {
  const S = sorteio(seed), planos = [], dif = (a) => Math.abs(Math.atan2(Math.sin(a - frente), Math.cos(a - frente))); // planta de pedra quebrada: um polígono de faces largas, de quinas gastas
  // cada face tem a sua inclinação; a de quem chega fica quase em pé, para a corda descer reta
  for (let i = 0; i < 7; i++) { const b = (i / 7) * TAU + (S() - 0.5) * 0.55, d = 0.86 + 0.20 * S(), q = S(), livre = passo(0.5, 1.2, dif(b)); planos.push([b, d * (1 + 0.10 * livre), 0.04 + livre * (0.05 + 0.27 * q * q)]); }
  const ex = 1.12, planta = (a, t = 0) => { let s = 0; for (const [b, d, k] of planos) { const c = Math.cos(a - b); if (c > 0.15) s += (c / (d * (1 - k * t))) ** 14; } return R * s ** (-1 / 14) * (1 + (ex - 1) * Math.cos(2 * (a - 0.4))); };
  // um pedaço que se soltou do alto deixa um ombro, fundo demais para se alcançar do chão; nas pedras baixas não há
  const oA = frente + (S() < 0.5 ? 1.75 : -1.75), oY = H - 158, ombro = (a, y) => (H < 330 ? 0 : 0.36 * R * passo(1.06, 0.62, Math.abs(Math.atan2(Math.sin(a - oA), Math.cos(a - oA)))) * passo(oY - 16, oY + 12, y));
  const LB = Math.max(74, R * 0.66); // largura dos blocos: pedra maior, blocos maiores
  // parede: y do chão ao topo. Quase em pé; alarga no pé, onde a terra e os cacos se juntam
  const parede = (a, y) => {
    const t = y / H, r = planta(a, prensa(t, 0, 1)), c = Math.cos(a), n = Math.sin(a), x = c * r, z = n * r;
    const [fenda, deg] = blocos(x / LB + seed, y / (LB * 1.75) + seed * 0.3, z / LB), f = passo(0, 0.10, fenda); // blocos mais altos que largos: diáclases em pé
    const laje = y / 58 + 0.55 * fbm(x / 190 + seed, 1, z / 190), q = laje - Math.floor(laje), beiral = passo(0.0, 0.16, q) * (1 - passo(0.55, 1, q) * 0.7);
    const solto = passo(0.35, 0.9, dif(a)), d = 0.05 * H * (1 - prensa(t, 0, 1)) + 26 * Math.exp(-Math.max(0, y) / 26) + (15 + 16 * solto) * (fbm(x / 95, y / 95 + seed, z / 95) - 0.45) + (9 + 7 * solto) * deg * f - 7 * (1 - f) + 3.4 * beiral;
    return [r + d - ombro(a, y), 0.40 + 0.60 * f * (0.72 + 0.28 * beiral)];
  };
  // topo: laje levemente abaulada, com uma ou duas depressões rasas de terra
  const lasca = (x, z) => { const h = Math.hypot(x, z) / R; return h < 0.5 ? 0 : 30 * passo(0.55, 1.0, h) * passo(0.42, 0.85, dif(Math.atan2(z, x))) * passo(0.38, 0.62, fbm(x / 46 + seed, 7, z / 46)); }; // a beirada, fora da frente, lascada
  const topo = (x, z) => H - lasca(x, z) + 9 * (fbm(x / 80 + seed * 3, 2, z / 80) - 0.45) + 2.5 * fbm(x / 21, 5, z / 21) - 5 * Math.hypot(x, z) / R;
  return { planta, parede, topo };
}

/** Um ponto da superfície por ângulo e por u: 0 no pé, 1 na beira, 2 no centro do topo. */
function pele(F, { H }, a, u) {
  const c = Math.cos(a), n = Math.sin(a), RIM = 15; // raio da beirada gasta
  // a parede acaba onde o topo começa: na beirada lascada, mais baixo
  const rb = F.parede(a, H - RIM)[0] - RIM, HB = Math.min(H + 6, F.topo(c * rb, n * rb)) - RIM;
  if (u <= 1) {
    const y = -70 + (HB + 70) * u, [r, s] = F.parede(a, y); return [V(c * r, y, n * r), s];
  }
  const [r0, s0] = F.parede(a, HB), b = u - 1, CURVA = 0.16;
  if (b < CURVA) { // quarto de volta da parede para o topo
    const g = (b / CURVA) * Math.PI / 2, r = r0 - RIM * (1 - Math.cos(g)), T = F.topo(c * (r0 - RIM), n * (r0 - RIM)); return [V(c * r, HB + (T - HB) * Math.sin(g), n * r), s0 + (0.95 - s0) * Math.sin(g)];
  }
  const r = (r0 - RIM) * (1 - (b - CURVA) / (1 - CURVA)); return [V(c * r, F.topo(c * r, n * r), n * r), 0.95];
}

function malha(F, M, NA, NP, NT) {
  const pos = [], dado = [], idx = [], us = [];
  for (let i = 0; i <= NP; i++) us.push(i / NP);
  for (let i = 1; i <= 5; i++) us.push(1 + (i / 5) * 0.16);
  for (let i = 1; i <= NT; i++) us.push(1.16 + 0.84 * (i / NT));
  for (const u of us) for (let j = 0; j < NA; j++) { const [p, s] = pele(F, M, (j / NA) * TAU, u); pos.push(p.x, p.y, p.z); dado.push(0, s); }
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < NA; j++) { const a = i * NA + j, b = i * NA + ((j + 1) % NA), c = a + NA, d = b + NA; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return marca(g, dado);
}

/** Desenho, corpo de colisão e onde pôr as coisas. frente: ângulo da face livre (sem blocos nem raízes) onde se sobe. */
export function fazMirante(M, frente) {
  const F = forma({ ...M, frente }), R = sorteio(M.seed * 7 + 1), dif = (a) => Math.abs(Math.atan2(Math.sin(a - frente), Math.cos(a - frente)));
  const partes = [malha(F, M, 150, Math.round(M.H / 5.5), 14)], longe = [malha(F, M, 40, 9, 3)];
  // cacos que caíram, meio enterrados no pé: baixos, para não virarem escada
  for (let i = 0; i < 9; i++) {
    const a = frente + 0.75 + (i + R() * 0.7) * (TAU - 1.5) / 9, r = F.parede(a, 0)[0] + 4 + 22 * R(), t = 15 + 21 * R() * R();
    const b = bloco(M.seed * 100 + i, [Math.cos(a) * r, t * 0.1, Math.sin(a) * r], [t * (1 + 0.5 * R()), t * 0.8, t * (0.9 + 0.4 * R())], 6); partes.push(b); if (t > 24) longe.push(b);
  }
  const corpo = junta(partes.map((g) => { const c = g.clone(); c.deleteAttribute('normal'); return c; }));
  // raízes da árvore do topo: saem do meio, passam da beira e descem coladas na parede
  const nR = M.cipo ? 5 : 8, pe = V(R() * 20 - 10, 0, R() * 20 - 10);
  for (let i = 0; i < nR; i++) {
    const a = frente + 0.62 + (i + 0.5 * R()) * (TAU - 1.24) / nR, ate = 0.25 + 0.65 * R(), pts = [], fase = R() * 6; if (dif(a) < 0.4) continue;
    const r1 = 3.2 + 3.4 * R(), fora = (p, q) => p.add(V(Math.cos(q), 0, Math.sin(q)).multiplyScalar(r1 * 0.55));
    for (let k = 0; k <= 5; k++) { const u = 1.98 - (0.80 * k) / 5, q = a + 0.35 * Math.sin(k * 0.8 + fase) * (1 - k / 5), [p] = pele(F, M, q, u); if (!k) p.set(pe.x, M.H + 6, pe.z); p.y += r1 * 0.35; pts.push(p); }
    { const [p] = pele(F, M, a, 1.09); p.y += r1 * 0.6; pts.push(fora(p, a)); }
    for (let k = 0; k <= 9; k++) { const y = (M.H - 16) * (1 - (ate * k) / 9), q = a + 0.10 * Math.sin(k * 0.9 + fase), s = F.parede(q, y)[0]; pts.push(fora(V(Math.cos(q) * s, y, Math.sin(q) * s), q)); }
    partes.push(raiz(pts, r1, r1 * 0.35));
  }
  const g = junta(partes), gl = junta(longe);
  return { geo: g, longe: gl, corpo: { geometry: corpo, size: corpo.boundingBox.getSize(new THREE.Vector3()) }, F, raioMax: Math.max(...Array.from({ length: 32 }, (_, i) => F.parede((i / 32) * TAU, 0)[0])), material: rochaViva() };
}

// ---------- onde ficam ----------
/** O chão de (x, y) serve para M? Devolve as medidas do lugar, ou null. */
function chao(world, M, x, y, pts) {
    const f = world.field, r3 = M.R * 1.15 + 50;
    let mi = f.H(x, y), ma = mi; const serve = () => mi >= M.fundo && ma - mi <= M.vao; if (!serve()) return null;
    for (const r of [M.R * 0.6, M.R * 1.15, r3]) { for (let k = 0; k < 10; k++) { const h = f.H(x + Math.cos(k * 0.628) * r, y + Math.sin(k * 0.628) * r); mi = Math.min(mi, h); ma = Math.max(ma, h); } if (!serve()) return null; }
    // o lado de quem vem da trilha tem de ser o alto, e de chão que se pisa
    let b = pts[0], d = 1e9; for (const p of pts) { const q = Math.hypot(x - p[0], y - p[1]); if (q < d) { d = q; b = p; } }
    const dx = (b[0] - x) / d, dy = (b[1] - y) / d, h1 = f.H(x + dx * M.R * 1.15, y + dy * M.R * 1.15), h2 = f.H(x + dx * r3, y + dy * r3); if (h1 < CHEIA + 4 || ma - Math.min(h1, h2) > 34 || Math.abs(h1 - h2) > 22) return null;
    return { vao: ma - mi, x, y, z: mi, H: ma - mi + M.parede, longe: d, chega: b, frente: Math.atan2(dy, dx) };
}
/** Procura o melhor lugar no relevo. nota(x, y) menor = melhor; null = não serve. */
function acha(world, M, [cx, cy], raio, pts, nota) {
  const G = 28; let melhor = null, v = 1e9;
  for (let y = cy - raio; y <= cy + raio; y += G) for (let x = cx - raio; x <= cx + raio; x += G) {
    const n = nota(x, y); if (n === null || n >= v) continue;
    const c = chao(world, M, x, y, pts); if (!c) continue;
    const q = n + c.vao * (M.vao > 100 ? 0.1 : 1.6); if (q < v) { v = q; const { vao, ...onde } = c; melhor = onde; }
  }
  return melhor;
}

/** Acha os lugares e devolve cada mirante com { x, y, z (pé), H, frente (rumo de quem vem da trilha) }. Chamar depois da trilha e antes de o mundo nascer. presos: { nome: [x, y] ou null } do jogo salvo, que valem sobre a procura (null: não nasce nele). */
export function lugares(world, { inicio, olhar, trilha, evita, presos = {} }) {
  const f = world.field, L = [], pts = trilha.ramos.flatMap((r) => r.p.map((q) => [q.x, q.y])), longeDe = (P, x, y) => { let d = 1e9; for (const [a, b] of P) d = Math.min(d, Math.hypot(x - a, y - b)); return d; };
  const [ix, iy] = inicio, ax = olhar[0] - ix, ay = olhar[1] - iy, al = Math.hypot(ax, ay) || 1;
  const livre = (M, x, y) => {
    const dT = longeDe(pts, x, y); if (dT < M.R * 1.15 + 58) return null;
    for (const e of evita) if (Math.hypot(x - e.x, y - e.y) < e.r + M.R * 1.2) return null;
    for (const o of L) if (Math.hypot(x - o.x, y - o.y) < 620) return null;
    const px = x - ix, py = y - iy, s = (px * ax + py * ay) / al, lado = Math.abs(px * ay - py * ax) / al; // não tampa a queda vista do começo
    if (s > 0 && s < al && lado < M.R * 1.2 + 30 + s * 0.06) return null;
    return dT;
  };
  const poe = (M, onde) => onde && L.push({ ...M, ...onde }), [cipo, mata, alta] = MIRANTES;
  for (const M of MIRANTES) if (presos[M.nome]) { const c = chao(world, M, ...presos[M.nome], pts); if (c) { const { vao, ...onde } = c; poe(M, onde); } else presos = { ...presos, [M.nome]: undefined }; } // o relevo mudou numa versão nova: procura outro
  const falta = (M) => presos[M.nome] === undefined;
  // a da mata se vê logo no começo, de lado; a do cipó fica à beira da trilha, um pouco adiante; a alta, longe
  if (falta(mata)) poe(mata, acha(world, mata, inicio, 900, pts, (x, y) => { const d = Math.hypot(x - ix, y - iy); if (d < 300) return null; const t = livre(mata, x, y); if (t === null) return null; const c = ((x - ix) * ax + (y - iy) * ay) / (d * al); return c < 0.2 ? null : Math.abs(d - 420) * 0.3 + t * 0.15 + (1 - c) * 320; }));
  if (falta(cipo)) poe(cipo, acha(world, cipo, inicio, 1050, pts, (x, y) => { const d = Math.hypot(x - ix, y - iy); if (d < 420) return null; const t = livre(cipo, x, y); return t === null ? null : Math.max(0, t - 230) * 1.2 + Math.abs(d - 650) * 0.12; }));
  if (falta(alta)) poe(alta, acha(world, alta, inicio, 1900, pts, (x, y) => { const d = Math.hypot(x - ix, y - iy); if (d < 1050) return null; const t = livre(alta, x, y); return t === null ? null : Math.max(0, t - 260) * 0.12 + Math.abs(d - 1350) * 0.10; }));
  return L;
}

/** Põe os mirantes no mundo: pedra, plantas do topo, clareiras em volta e a lista em world.mirantes. */
export function poeMirantes(world, o) {
  const L = (world.mirantes = lugares(world, o)), props = (world.fixos = []), antes = world.clearZones.length;
  for (const M of L) {
    const P = fazMirante(M, M.frente), nome = 'm:mirante_' + M.nome, m = new THREE.Matrix4().setPosition(M.x, M.z, M.y);
    world.pool.define(nome, { geo: P.geo, mat: P.material, cast: true, far: 1500 });
    world.pool.define(nome + '@lod', { geo: P.longe, mat: P.material, cast: false, near: 1500, far: 6400 });
    M.topo = M.z + M.H; M.F = P.F; M.raio = P.raioMax;
    M.prop = { id: 'mirante-' + M.nome, kind: 'cliff', mirante: M, picked: false, eraColhido: false, x: M.x, y: M.y, z: M.z, foot: M.R / 0.8, parts: [[nome, m], [nome + '@lod', m]], phys: { name: nome, model: P.corpo, m, reach: P.raioMax } };
    props.push(M.prop);
    const [dx, dy] = [Math.cos(M.frente), Math.sin(M.frente)], R = sorteio(M.seed * 13 + 3);
    world.clearZones.push({ x: M.x, y: M.y, r: M.R * 1.12 + 26 }, { x: M.x + dx * (M.R + 74), y: M.y + dy * (M.R + 74), r: 62 }, { x: M.x + dx * (M.R + 150), y: M.y + dy * (M.R + 150), r: 105, rasteira: true }); // chão limpo de moita onde se lança a corda
    // da trilha (ou do começo) até a pedra não fica tronco na frente
    for (const [ax, ay, r] of [[...M.chega, 64], ...(M.nome === 'mata' ? [[...o.inicio, 84]] : [])]) for (let k = 0; k <= 8; k++) world.clearZones.push({ x: ax + (M.x - ax) * (k / 8), y: ay + (M.y - ay) * (k / 8), r, vista: true });
    // e do alto se vê longe: da Pedra da Mata, a cachoeira; da Pedra Alta, a Pedra do Cipó lá embaixo
    const alvo = M.nome === 'mata' ? o.olhar : M.nome === 'alta' ? L.find((q) => q.cipo) && [L.find((q) => q.cipo).x, L.find((q) => q.cipo).y] : null;
    if (alvo) { const l = Math.hypot(alvo[0] - M.x, alvo[1] - M.y) || 1, ate = M.nome === 'mata' ? l : Math.min(l, 1050); for (let k = 1; k <= 12; k++) { const s = M.R * 0.6 + (ate - M.R * 0.6) * (k / 12); world.clearZones.push({ x: M.x + ((alvo[0] - M.x) / l) * s, y: M.y + ((alvo[1] - M.y) / l) * s, r: 74 + k * (M.nome === 'mata' ? 11 : 6), vista: true }); } }
    M.avista = alvo || o.olhar; const rumo = Math.atan2(M.avista[1] - M.y, M.avista[0] - M.x), desvio = (a) => Math.abs(Math.atan2(Math.sin(a - rumo), Math.cos(a - rumo)));
    // o que cresce no topo: uma árvore baixa e mato nas bordas; o lado de quem chega e o miolo ficam livres
    const noAlto = (a, r) => { const x = Math.cos(a) * r, z = Math.sin(a) * r; return [M.x + x, M.y + z, M.z + P.F.topo(x, z)]; }, poe = (kind, sp, a, r, s, mais) => { const [x, y, z] = noAlto(a, r); props.push({ id: `${M.prop.id}-${props.length}`, kind, sp, x, y, z: z - 3, s, rot: R() * 6.283, ...mais }); };
    poe('tree', M.cipo ? 'arvoreta3' : 'arvoreta2', M.cipo || desvio(M.frente + Math.PI) > 1 ? M.frente + Math.PI : rumo + (Math.sin(M.frente + Math.PI - rumo) > 0 ? 1.15 : -1.15), M.R * 0.34, M.cipo ? 0.62 : 0.86, { collider: 5 });
    if (M.R > 170) poe('tree', 'arvoreta', M.frente + 2.1, M.R * 0.55, 0.7, { collider: 5 });
    const mato = ['ubim', 'filodendro', 'feto', 'capim', 'filodendro2', 'anturio', 'capim', 'feto2'];
    // boa parte na beira, debruçada: quebra a linha do topo
    for (let i = 0; i < M.R / 4.5; i++) { const beira = i % 3 > 0, a = M.frente + (beira ? 0.36 + R() * 5.56 : 0.6 + R() * 5.08), tapa = desvio(a) < 0.5, rb = P.F.parede(a, M.H - 15)[0] - 17, r = beira ? rb - 9 * R() : Math.min(rb, M.R * (0.42 + 0.44 * Math.sqrt(R()))); poe('planta', tapa ? 'capim' : mato[(R() * mato.length) | 0], a, r, (tapa ? 0.4 : 0.55) + 0.45 * R() * (tapa ? 0.4 : 1)); }
  }
  world.zonasDosMirantes = new Set(world.clearZones.slice(antes));
  world.pool.dirty = true;
  return L;
}

/** O que já estava no mundo de um jogo salvo antes de a pedra existir manda nela. coisas: [{ x, y, z, r }]. Devolve as que caíram em cima de alguma coisa. jaHavia: o salvo já é de quando a pedra existia; encostar nela ou subir nela é do jogo, só conta o que está dentro. */
export const ocupados = (world, coisas, jaHavia) => (world.mirantes || []).filter((M) => coisas.some((c) => Math.hypot(c.x - M.x, c.y - M.y) < (jaHavia ? M.R * 0.9 : c.r + M.raio) && !(jaHavia && c.z > M.topo - 60)));

/** Põe tudo de novo com outros lugares (o jogo salvo só chega depois de o mundo começar a nascer). */
export function mudaMirantes(world, o) {
  const Z = world.zonasDosMirantes; world.clearZones = world.clearZones.filter((z) => !Z.has(z));
  for (const M of world.mirantes) for (const n of ['m:mirante_' + M.nome, 'm:mirante_' + M.nome + '@lod']) { const e = world.pool.entries.get(n); if (e?.mesh) world.pool.scene.remove(e.mesh); world.pool.entries.delete(n); }
  poeMirantes(world, o); world.streamer.clear(); // o pedaço de mapa já nascido refaz a mata
}

import { queimaUniforms, QUEIMA_GLSL } from './queima.js';
import { barrancoNu } from './barranco.js';
import * as THREE from 'three';
import { TEX } from './texturas.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { LONGE } from './flora-meta.js';
import { windUniforms, WIND_GLSL } from './wind.js';
import { VISTA, CURVA_GLSL } from './vista.js';
import { rastroUniforms, RASTRO_GLSL, prende, centra } from './rastro.js';
import { regiaUniforms, REGIA_GLSL } from './regia.js';
import { REFLEXO_GLSL, uniformesReflexo } from './reflexo.js';
import { CHAO_NR, CAMADAS } from './texturas.js';
import { NR_LE, NR_USA, NORMAL_MACIA, CEU_REFLETIDO, sombraFurada } from './materia.js';
import { mudas } from './mudas.js';
import { copas } from './copas.js';
import { palmeiras } from './palmeiras.js';
import { BEIRA_GLSL } from './beira.js';
import { RIO } from './nivel.js';

// Flora amazônica: modelos feitos no Blender (tools/blender/flora.py) em metros; 48 unidades = 1 m.
// Perto: malha com folhas fotografadas. Longe: uma foto da própria planta num cartão que gira
// para a câmera (2 triângulos), todas as espécies numa única chamada de desenho.
export const M = 48;

// tronco (raio de colisão), vida e madeira no machado, e peças da malha
export const ARVORES = {
  sumauma: { nome: 'Samaúma', raio: 96, hp: 40, madeira: 14 },
  castanheira: { nome: 'Castanheira', raio: 34, hp: 28, madeira: 10 },
  angelim: { nome: 'Angelim', raio: 27, hp: 18, madeira: 7 },
  matamata: { nome: 'Matamatá', raio: 24, hp: 15, madeira: 6 },
  angelim2: { nome: 'Angelim', raio: 27, hp: 18, madeira: 7 },
  matamata2: { nome: 'Matamatá', raio: 24, hp: 15, madeira: 6 },
  ipe: { nome: 'Ipê-amarelo', raio: 21, hp: 18, madeira: 7 },
  igapo: { nome: 'Árvore do igapó', raio: 34, hp: 12, madeira: 5 },
  acai: { nome: 'Açaizeiro', raio: 30, hp: 5, madeira: 2 },
  buriti: { nome: 'Buriti', raio: 17, hp: 8, madeira: 3 },
  paxiuba: { nome: 'Paxiúba', raio: 30, hp: 5, madeira: 2 },
  embauba: { nome: 'Embaúba', raio: 12, hp: 4, madeira: 2 },
  arvoreta: { nome: 'Árvore jovem', raio: 8, hp: 3, madeira: 1 },
  arvoreta2: { nome: 'Árvore jovem', raio: 8, hp: 3, madeira: 1 },
  arvoreta3: { nome: 'Cacau-do-mato', raio: 8, hp: 3, madeira: 1 },
  arvoreta4: { nome: 'Árvore jovem', raio: 8, hp: 3, madeira: 1 },
};
export const RIGIDOS = new Set(['pedra_a', 'pedra_b', 'pedra_c', 'matacao', 'tronco_a', 'tronco_b']);

// ---------- onde cada espécie nasce (pesos por ambiente) ----------
// terra firme: angelim, matamatá, castanheira; várzea: samaúma, açaí, embaúba; baixio: buriti...
const DOSSEL = {
  terra: [0.6, { angelim: 1.5, angelim2: 1.5, matamata: 1.6, matamata2: 1.4, castanheira: 0.9, ipe: 0.16, sumauma: 0.1, acai: 0.7, paxiuba: 1.3, embauba: 0.12 }],
  varzea: [0.52, { sumauma: 0.42, matamata: 0.9, matamata2: 0.8, igapo: 0.8, angelim: 0.4, angelim2: 0.4, acai: 2, embauba: 1.1, paxiuba: 0.7, buriti: 0.15 }],
  igapo: [0.5, { igapo: 4, acai: 0.7, buriti: 0.3 }],
  buritizal: [0.5, { buriti: 3, acai: 1.3, embauba: 0.4, paxiuba: 0.3 }],
  clareira: [0.1, { embauba: 3, angelim: 0.5, angelim2: 0.5, ipe: 0.6, acai: 0.6 }],
  serra: [0.1, { matamata: 1, ipe: 0.6 }],
};
// andar do meio: árvores jovens finas que fecham a vista entre os troncos
const JOVEM = {
  terra: [0.27, { arvoreta: 0.8, arvoreta2: 0.6, arvoreta3: 1.2, arvoreta4: 1 }],
  varzea: [0.2, { arvoreta: 0.7, arvoreta2: 0.6, arvoreta3: 1.1, arvoreta4: 1 }],
  igapo: [0.1, { arvoreta2: 1 }],
  buritizal: [0.12, { arvoreta: 0.8, arvoreta3: 1, arvoreta4: 1 }],
  clareira: [0.05, { arvoreta2: 0.6, arvoreta4: 1 }],
  serra: [0.12, { arvoreta2: 1 }],
};
const MEIO = {
  terra: [0.52, { muda: 3, ubim: 3.6, sororoca: 2.4, mamorana: 0.9, heliconia: 0.5 }],
  varzea: [0.48, { muda: 1.7, heliconia: 3, sororoca: 2.6, mamorana: 1.6, ubim: 1.8 }],
  igapo: [0.12, { mamorana: 3, muda: 1 }],
  buritizal: [0.36, { heliconia: 3, mamorana: 1.4, muda: 1 }],
  clareira: [0.24, { heliconia: 3, muda: 2, mamorana: 1 }],
};
const CHAO = {
  terra: [0.6, { feto: 3.2, filodendro: 2.6, anturio: 1.8, calateia: 1.2, taja: 0.5 }],
  varzea: [0.6, { taja: 1.4, filodendro: 2, capim: 2.4, feto: 1.5, anturio: 1 }],
  igapo: [0.1, { taja: 2, capim: 1 }],
  buritizal: [0.6, { capim: 6, taja: 1.6, feto: 0.6 }],
  clareira: [0.62, { capim: 7, feto: 1, anturio: 0.3 }],
  serra: [0.08, { capim: 2, feto: 1 }],
  praia: [0.26, { capim: 4, taja: 1.6, filodendro: 0.8 }],
};
const DE_ENCOSTA = [0.6, { arvoreta: 2, arvoreta2: 1.6, arvoreta3: 1.6, arvoreta4: 1.2 }], DE_PAREDE = [0.55, { feto: 3, filodendro: 2.4, debruca: 2, barranco: 1.6, cortina: 0.35 }];
const ENCOSTA = { terra: DE_ENCOSTA, varzea: DE_ENCOSTA, serra: DE_ENCOSTA }, PAREDE = { terra: DE_PAREDE, varzea: DE_PAREDE, serra: DE_PAREDE };
const FORRO = { terra: [0.5, { filodendro: 3, capim: 1 }], varzea: [0.45, { filodendro: 2, capim: 2 }] };
// quanto da luz chega ao sub-bosque: a foto de longe não recebe a sombra das copas
const LUZ_HAB = { terra: 0.56, varzea: 0.63, igapo: 0.7, buritizal: 0.8 };
const COM_RAIZ = new Set(['angelim', 'angelim2', 'matamata', 'matamata2', 'castanheira', 'ipe']);
const COM_FORMA = new Set(['muda', 'sororoca', 'debruca', 'cortina']);
// altura (m) dos galhos de onde o cipó pende, dentro da copa: ele nunca começa no ar
const GALHO = { angelim: 10.5, angelim2: 11.5, matamata: 9.5, matamata2: 9, castanheira: 17, sumauma: 19, ipe: 10.5, igapo: 5.8 };
// Beira do rio e paredão da cachoeira: em vez de tudo misturado por igual (que de longe vira cerca viva), cada
// trecho de 4 a 8 m tem um dono, como na sucessão da várzea: capim, embaubal, trepadeira, palmeiras ou folhas largas.
export const BEIRA = [
  { meio: { capim: 5, taja: 2, feto: 1.6, debruca: 0.8 }, dens: 0.75, jovem: {} },
  { meio: { heliconia: 2.4, capim: 2, debruca: 1 }, dens: 0.5, jovem: { embauba: 1 } },
  { meio: { cortina: 1, debruca: 2, feto: 1.6, filodendro: 1 }, dens: 0.55, jovem: { arvoreta: 0.4 } },
  { meio: { ubim: 3, mamorana: 1, feto: 1.5 }, dens: 0.5, jovem: { acai: 2, paxiuba: 0.6 } },
  { meio: { sororoca: 3, muda: 1, debruca: 1.4 }, dens: 0.5, jovem: { arvoreta3: 1, arvoreta4: 1 } },
];
export function trecho(f, x, y) {
  const n = f.amz.n2, a = n.noise(x / 210 + 3.1, y / 210), b = n.noise(x / 230 - 7.7, y / 230 + 4.4);
  return BEIRA[Math.abs(a) < 0.10 ? 0 : a > 0 ? (b > 0 ? 1 : 2) : b > 0 ? 3 : 4];
}
// quanto o chão desce sob o lado de baixo do tronco: o pé, que é reto, aparecia cortado na beira do barranco
const sobe = (f, x, y) => { // planta que nasceria na parede do barranco vai para a beirada, de onde pende
  for (let k = 0; k < 6 && f.H(x, y) < 34 && f.slope(x, y) > 0.5; k++) { const a = f.H(x + 14, y) - f.H(x - 14, y), b = f.H(x, y + 14) - f.H(x, y - 14), m = Math.hypot(a, b) || 1; x += (a / m) * 7; y += (b / m) * 7; }
  return [x, y];
};
const pende = (f, x, y, r) => {
  const h = f.H(x, y); let m = h;
  if (f.slope(x, y) > 0.15 || h < 40) for (let k = 0; k < 8; k++) m = Math.min(m, f.H(x + Math.cos(k * 0.785) * r * 1.3, y + Math.sin(k * 0.785) * r * 1.3)); // na beira o centro é plano e o lado de fora já cai
  return Math.min(75, h - m);
};
// direção e ângulo da descida do terreno: o que nasce no barranco deita com ele, virado para a água
export function descida(f, x, y) {
  const gx = f.H(x - 14, y) - f.H(x + 14, y), gy = f.H(x, y - 14) - f.H(x, y + 14);
  return { rot: Math.atan2(-gy, gx), inc: -Math.atan(Math.hypot(gx, gy) / 28) };
}
// tronco caído: deita na inclinação do chão e encosta nele. Devolve false se ficaria no ar ou atravessando uma árvore
export const MEIO_TRONCO = { tronco_a: 128, tronco_b: 156 };
export function deita(f, o, arvores) {
  const L = MEIO_TRONCO[o.sp] * o.s, cx = Math.cos(o.rot), cy = -Math.sin(o.rot), N = 9, hs = [];
  let m = 0, k = 0, q = 0;
  for (let i = 0; i < N; i++) { const u = (i / (N - 1) * 2 - 1) * L, h = f.H(o.x + cx * u, o.y + cy * u); hs.push([u, h]); m += h / N; k += u * h; q += u * u; }
  k /= q;
  if (Math.abs(k) > 0.6) return false;
  let vao = 0;
  for (const [u, h] of hs) vao = Math.max(vao, Math.abs(m + k * u - h));
  if (vao > 13 || hs.some(([, h]) => h < 1)) return false;
  for (const a of arvores) {
    const dx = a.x - o.x, dy = a.y - o.y, u = Math.max(-L, Math.min(L, dx * cx + dy * cy));
    if (Math.hypot(dx - cx * u, dy - cy * u) < a.collider * 1.25 + 34 * o.s) return false;
  }
  o.inc = Math.atan(k); o.z = m - 4 - vao * 0.6;
  return true;
}
const PEDRA = { serra: 0.05, igarape: 0.03, terra: 0.004, buritizal: 0.012 };

function hash2(i, j, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function escolhe(tab, r) {
  let t = 0;
  for (const k in tab) t += tab[k];
  r *= t;
  for (const k in tab) if ((r -= tab[k]) <= 0) return k;
  return Object.keys(tab)[0];
}

const i4 = (v) => Math.floor(v / 4);
const naTrilha = (f, x, y, r) => f.trilha !== null && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => f.trilha.peso(x + a, y + b) > 0.02);

// Na beira da água a planta alta só nasce em moitas espaçadas: entre elas a margem fica baixa e o rio aparece.
const ALTAS = new Set(['sororoca', 'heliconia', 'muda', 'mamorana']);
const vaoDoRio = (f, x, y) => hash2(Math.floor(x / 300), Math.floor(y / 300), (f.p.seed | 0) + 1419) < 0.7
  && [[150, 0], [-150, 0], [0, 150], [0, -150], [75, 75], [-75, -75], [75, -75], [-75, 75]].some(([a, b]) => f.H(x + a, y + b) < 0);
// plantas de um chunk; longe (soDossel) só entram as árvores
export function planta(world, ci, cj, soDossel, out) {
  const f = world.field, p = f.p, seed = p.seed | 0, B = 1024;
  const queda = f.trilha && f.trilha.queda; // a faixa da cachoeira é tratada junto com a água
  const longeDaQueda = (x, y) => !queda || Math.hypot(x - queda[0], y - queda[1]) > 400;
  const naBeira = (x, y) => { const e = f.amz.at(x, y).e0; return e > -20 && e < 300; };
  const camada = (n, tab, s, dens, jit, make) => {
    const cel = B / n;
    for (let b = 0; b < n; b++)
      for (let a = 0; a < n; a++) {
        const i = ci * n + a, j = cj * n + b, r = hash2(i, j, seed + s);
        if (r >= 0.62 * dens) continue; // nenhum ambiente passa disso: evita consultar o relevo à toa
        const x = (i + 0.5 + (hash2(i, j, seed + s + 1) - 0.5) * jit) * cel, y = (j + 0.5 + (hash2(i, j, seed + s + 2) - 0.5) * jit) * cel;
        const hab = f.habitat(x, y), t = tab[hab];
        if (!t || r >= t[0] * dens) continue;
        make(escolhe(t[1], hash2(i, j, seed + s + 3)), x, y, hash2(i, j, seed + s + 4), hash2(i, j, seed + s + 5), i + ',' + j, hab);
      }
  };
  camada(4, DOSSEL, 1101, p.forestTrees, 0.8, (sp, x, y, r1, r2, id) => {
    const h = f.H(x, y);
    if (h < (sp === 'igapo' ? -26 : sp === 'buriti' || sp === 'acai' ? 0 : 3) || f.slope(x, y) > 0.75) return;
    const s = 0.8 + r1 * 0.38;
    out.push({ id: 'a' + id, kind: 'tree', sp, x, y, z: h - 6 - pende(f, x, y, ARVORES[sp].raio * s), s, rot: r2 * 6.283, collider: ARVORES[sp].raio * s });
    // raízes à flor da terra, só onde o chão é plano o bastante para não ficarem no ar
    if (!soDossel && COM_RAIZ.has(sp) && h > 6 && f.slope(x, y) < 0.22 && !naTrilha(f, x, y, 130)) out.push({ id: 'r' + id, kind: 'planta', sp: 'raiz', forma: r1 > 0.5 ? 'raiz2' : null, x, y, z: h - 1, s: s * (0.9 + 0.5 * r2), rot: r2 * 30 });
    if (!soDossel && GALHO[sp]) for (let k = 0; k < 2; k++) if (hash2(i4(x), i4(y), seed + 1110 + k) < 0.55) {
      const a = r2 * 40 + k * 2.6, d = (sp === 'sumauma' ? 270 : 120) * s, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, hc = f.H(cx, cy), f2 = r1 * 9 % 2 > 1;
      if (hc > 0 && !naTrilha(f, cx, cy, 110)) out.push({ id: 'l' + k + id, arv: 'a' + id, kind: 'planta', sp: 'cipo', forma: f2 ? 'cipo2' : null, x: cx, y: cy, z: hc - 1, s: 0.85 + 0.4 * r1, alto: (GALHO[sp] * s + (h - hc) / M) / (f2 ? 7.5 : 9.5), rot: a * 3 });
    }
    if (sp === 'castanheira' && !soDossel) out.push({ id: 'o' + id, kind: 'deco', variant: 1, x: x + 90 * Math.cos(r2 * 40), y: y + 90 * Math.sin(r2 * 40) });
  });
  camada(6, JOVEM, 1151, p.forestTrees, 0.95, (sp, x, y, r1, r2, id) => {
    const h = f.H(x, y);
    if (h < 2 || f.slope(x, y) > 0.8) return;
    let s = 0.7 + r1 * 0.75;
    if (naBeira(x, y)) {
      const t = trecho(f, x, y).jovem;
      if (!Object.keys(t).length) return;
      sp = escolhe(t, r2);
      if (!sp.startsWith('arvoreta')) s = 0.75 + r1 * 0.45;
    }
    out.push({ id: 'j' + id, kind: 'tree', sp, x, y, z: h - 4 - pende(f, x, y, Math.min(ARVORES[sp].raio, 30) * s), s, rot: r2 * 6.283, collider: Math.min(ARVORES[sp].raio, 30) * s });
  });
  // barranco alto: arvoretas agarradas na encosta íngreme, para o morro não aparecer pelado de longe
  camada(11, ENCOSTA, 1171, p.forestTrees, 1, (sp, x, y, r1, r2, id) => {
    const h = f.H(x, y), sl = f.slope(x, y);
    if (h < 14 || sl < 0.6 || sl > 3.2 || !longeDaQueda(x, y)) return;
    const s = 0.55 + r1 * 0.6;
    out.push({ id: 'e' + id, kind: 'tree', sp, x, y, z: h - 5 - 9 * sl, s, rot: r2 * 6.283, collider: ARVORES[sp].raio * s });
  });
  // trilha: a mata que fecha o corredor (escolhida em trilha.js)
  const beira = () => { if (f.trilha) for (const q of f.trilha.plantasEm(ci, cj)) if (soDossel ? q.kind === 'tree' : !(ALTAS.has(q.sp) && vaoDoRio(f, q.x, q.y))) out.push(q); };
  if (soDossel) return beira();
  camada(8, MEIO, 1201, p.bush, 0.95, (sp, x, y, r1, r2, id, hab) => {
    const h = f.H(x, y);
    const beirada = h > 3 && naBeira(x, y) && longeDaQueda(x, y) ? trecho(f, x, y) : null;
    if (beirada) {
      if (r1 > beirada.dens + 0.2) return;
      sp = escolhe(beirada.meio, hash2(x | 0, y | 0, seed + 1213));
    }
    if (ALTAS.has(sp) && vaoDoRio(f, x, y)) return;
    if (h > (sp === 'mamorana' ? -8 : 3) && f.slope(x, y) < 0.9) out.push({ id: 'm' + id, kind: 'planta', sp: sp === 'mamorana' && r1 > 0.5 ? 'mamorana2' : sp, forma: COM_FORMA.has(sp) && r1 > 0.5 ? sp + '2' : null, x, y, z: h - 2, s: sp === 'muda' ? 0.5 + 1.05 * hash2(x | 0, y | 0, seed + 1207) : 0.75 + r1 * 0.55, rot: r2 * 6.283, luz: LUZ_HAB[hab] }); // a muda, a mais comum, varia mais: do arbusto baixo à arvorezinha
  });
  camada(20, CHAO, 1301, p.bush, 1, (sp, x, y, r1, r2, id, hab) => {
    const h = f.H(x, y);
    if (h > 2.5 && f.slope(x, y) < 0.95) out.push({ id: 'c' + id, kind: 'planta', sp: r2 > 0.5 && (sp === 'feto' || sp === 'anturio') ? sp + '2' : sp, forma: (sp === 'capim' || sp === 'filodendro') && r2 > 0.5 ? sp + '2' : null, x, y, z: h - 1.5, s: 0.7 + r1 * 0.6, rot: r2 * 12.566, luz: LUZ_HAB[hab] });
  });
  // o que se agarra no barranco alto: samambaia, trepadeira e cortina de cipó deitadas na encosta
  camada(22, PAREDE, 1331, p.bush, 1, (sp, x, y, r1, r2, id) => {
    const h = f.H(x, y), sl = f.slope(x, y);
    if (h < 12 || sl < 0.7 || sl > 4 || !longeDaQueda(x, y) || naTrilha(f, x, y, 30)) return;
    const d = descida(f, x, y), deitado = sp === 'barranco' || sp === 'debruca';
    out.push({ id: 'w' + id, kind: 'planta', sp, forma: r2 > 0.5 && sp !== 'feto' ? sp + '2' : null, x, y, z: h - (sp === 'cortina' ? 20 : 2), s: 0.8 + 0.6 * r1, rot: d.rot + (r2 - 0.5) * 0.9, inc: deitado ? d.inc * 0.6 : 0, luz: 0.7 });
  });
  // forro da mata: plantinhas rasteiras nos vãos entre as maiores
  camada(20, FORRO, 1351, p.bush, 1, (sp, x, y, r1, r2, id) => {
    const h = f.H(x, y);
    if (h > 2.5 && f.slope(x, y) < 0.95 && !naTrilha(f, x, y, 20)) out.push({ id: 'g' + id, kind: 'planta', sp, forma: r2 > 0.5 ? sp + '2' : null, x, y, z: h - 1.5, s: 0.38 + r1 * 0.32, rot: r2 * 50, luz: 0.6 });
  });
  // barranco da margem: raízes lavadas, capim e samambaia que caem, arbustos debruçados sobre a água
  for (let b = 0; b < 24; b++)
    for (let a = 0; a < 24; a++) {
      const i = ci * 24 + a, j = cj * 24 + b, r = hash2(i, j, seed + 1451);
      if (r > 0.8) continue;
      let x = (i + hash2(i, j, seed + 1452)) * (B / 24), y = (j + hash2(i, j, seed + 1453)) * (B / 24), o = f.amz.at(x, y);
      if (Math.min(o.e0, o.d1, o.d2) > 95) continue;
      const h = f.H(x, y), sl = f.slope(x, y);
      if (h < 2 || h > 40 || !longeDaQueda(x, y) || naTrilha(f, x, y, 30)) continue;
      const praia = f.habitat(x, y) === 'praia', r1 = hash2(i, j, seed + 1454), r2 = hash2(i, j, seed + 1455), dono = trecho(f, x, y);
      if (praia && (r > 0.56 || h < 5)) continue; // na praia, só capim e raiz lá no alto
      const sp = escolhe(praia ? { capim: 4, barranco: 1, debruca: 0.5 } : sl > 0.28 ? { barranco: 3, capim: 2.6, feto: 2, debruca: dono === BEIRA[0] ? 0.6 : 1.8, filodendro: 1 } : { capim: 4, feto: 1.5, taja: 1.2, debruca: 0.8 }, r1), d = descida(f, x, y), deitado = sp === 'barranco' || sp === 'debruca';
      if (sl > 0.28 && r < 0.8 * 0.85 * barrancoNu(x, y) && sp !== 'barranco') continue; // trechos em que a terra e a beirada ficam à mostra
      let hp = h; if (sl > 0.5 && !deitado) { [x, y] = sobe(f, x, y); hp = f.H(x, y); }
      out.push({ id: 'z' + i + ',' + j, kind: 'planta', sp, forma: (deitado || sp === 'capim' || sp === 'filodendro') && r2 > 0.5 ? sp + '2' : null, x, y, z: hp - (deitado ? 1 : 3), s: (sp === 'capim' ? 1 : 0.8) + 0.5 * r2, rot: deitado ? d.rot + (r2 - 0.5) * 0.8 : r1 * 50, inc: sp === 'barranco' ? d.inc : sp === 'debruca' ? d.inc * 0.3 : 0, luz: 0.8 });
    }
  // paredão alto (o do acampamento, visto do rio): a face íngreme ficava lisa e pelada. Quanto mais a pique, mais moitas por
  // metro de mapa, porque a face é maior do que a sua sombra no chão. Casas grossas acham o paredão; as finas só existem dentro delas
  const G = 13, F = 3, canto = [];
  for (let b = 0; b <= G; b++) for (let a = 0; a <= G; a++) canto.push(f.H((ci + a / G) * B, (cj + b / G) * B));
  for (let b = 0; b < G * F; b++)
    for (let a = 0; a < G * F; a++) {
      const k = ((b / F) | 0) * (G + 1) + ((a / F) | 0), c0 = canto[k], c1 = canto[k + 1], c2 = canto[k + G + 1], c3 = canto[k + G + 2], alto = Math.max(c0, c1, c2, c3);
      if (alto < 45 || alto - Math.min(c0, c1, c2, c3) < 45) { a |= F - 1; continue; }
      const i = ci * G * F + a, j = cj * G * F + b, r = hash2(i, j, seed + 1461); if (r > 0.8) continue;
      const x = (i + hash2(i, j, seed + 1462)) * (B / (G * F)), y = (j + hash2(i, j, seed + 1463)) * (B / (G * F)), h = f.H(x, y); if (h < 34) continue;
      if (r > 0.34 * ((alto - Math.min(c0, c1, c2, c3)) * G / B) ** 2 * 3) continue; // ladeira mansa na casa grossa: nem mede a inclinação exata
      const sl = f.slope(x, y); if (sl < 0.75 || r > Math.min(0.15 * sl * sl, 0.42) * (1 + 0.7 * f.amz.n2.noise(x / 60 + 9.1, y / 60 - h / 50)) || !longeDaQueda(x, y) || naTrilha(f, x, y, 14)) continue;
      const r1 = hash2(i, j, seed + 1464), r2 = hash2(i, j, seed + 1465), sp = escolhe({ barranco: 4, debruca: 1.2, feto: 1.6, filodendro: 1.4 }, r1), d = descida(f, x, y), deitado = sp === 'barranco' || sp === 'debruca';
      out.push({ id: 'y' + i + ',' + j, kind: 'planta', sp, forma: (deitado || sp === 'filodendro') && r2 > 0.5 ? sp + '2' : null, x, y, z: h - (deitado ? 1 : 4), s: 0.9 + 0.7 * r2, rot: deitado ? d.rot + (r2 - 0.5) * 0.8 : r1 * 50, inc: sp === 'barranco' ? d.inc : sp === 'debruca' ? d.inc * 0.3 : 0, luz: 0.85 });
    }
  // vitória-régia nos lagos, pedras no leito e na serra, troncos caídos, camu-camu na beira
  for (let b = 0; b < 16; b++)
    for (let a = 0; a < 16; a++) {
      const i = ci * 16 + a, j = cj * 16 + b, r = hash2(i, j, seed + 1401);
      if (r > 0.3) continue;
      const x = (i + hash2(i, j, seed + 1402)) * 64, y = (j + hash2(i, j, seed + 1403)) * 64, r1 = hash2(i, j, seed + 1404), id = i + ',' + j, hab = f.habitat(x, y), h = f.H(x, y);
      // margem: pedras e galhos trazidos pela água
      if (hab === 'praia' && h > -3 && h < 14 && r < 0.10) { out.push({ id: 'p' + id, kind: 'planta', sp: r1 < 0.8 ? ['pedra_a', 'pedra_b', 'pedra_c'][(r1 * 3.7) | 0] : 'tronco_b', x, y, z: h - 5, s: 0.22 + 0.4 * hash2(i, j, seed + 1407), rot: r1 * 50 }); continue; }
      if (hab === 'lago') { if (h < -9) out.push({ id: 'v' + id, kind: 'planta', sp: 'vitoria', x, y, z: h + 1.5, s: 0.6 + r1 * 0.7, rot: r1 * 40 }); continue; }
      if (r < (PEDRA[hab] || 0) * (p.rock / 0.03)) { out.push({ id: 'p' + id, kind: 'planta', sp: ['pedra_a', 'pedra_b', 'pedra_c', 'matacao'][(r1 * 4) | 0], x, y, z: h - 6 - 15 * (0.5 + r1 * 0.9), s: 0.5 + r1 * 0.9, rot: r1 * 50 }); continue; }
      // barranco da margem: plantas que se agarram e caem sobre a água, no lugar da faixa de terra lisa
      if (h > 2 && h < 34 && hab !== 'praia' && f.slope(x, y) > 0.3) {
        if (hash2(i, j, seed + 1409) < 0.8 * barrancoNu(x, y)) continue;
        const sp = r1 < 0.4 ? 'feto' : r1 < 0.7 ? 'filodendro' : r1 < 0.88 || vaoDoRio(f, x, y) ? 'taja' : 'sororoca', [bx, by] = sobe(f, x, y);
        out.push({ id: 'b' + id, kind: 'planta', sp, forma: sp === 'sororoca' ? 'sororoca2' : null, x: bx, y: by, z: f.H(bx, by) - 5, s: 0.8 + 0.6 * hash2(i, j, seed + 1408), rot: r1 * 50, luz: 0.8 });
        continue;
      }
      if (h < 4) continue;
      const mata = hab === 'terra' || hab === 'varzea', r2 = hash2(i, j, seed + 1405);
      if (mata && r2 < p.deco * 1.8) out.push({ id: 't' + id, kind: 'planta', sp: r1 < 0.55 ? 'tronco_a' : 'tronco_b', x, y, z: h - 4, s: 0.8 + r1 * 0.5, rot: r1 * 60 });
      else if (r2 > 1 - (hab === 'varzea' || hab === 'buritizal' ? 0.13 : 0.02) * (p.camu / 0.1)) out.push({ id: 'k' + id, kind: 'bush', fruit: true, variant: 0, x, y });
    }
  beira();
  // só agora se sabe onde estão as árvores (deste trecho e da trilha): tronco que não assenta no chão não entra
  const arv = out.filter((o) => o.kind === 'tree');
  for (let k = out.length - 1; k >= 0; k--) if (MEIO_TRONCO[out[k].sp] && !deita(f, out[k], arv)) out.splice(k, 1);
}

// ---------- materiais ----------
const NEAR_FADE = /* glsl */ `
  {
    float corte = smoothstep(22.0, 32.0, vCamD); // só a folha colada na lente se desfaz
    if (corte < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715)))) > corte) discard;
  }`;
// Folha larga (só a célula dela no atlas): furos e mordidas de inseto com borda queimada, ponta seca,
// manchas e nervuras. A semente vem da cor da folha e do tom da planta: cada folha envelhece de um jeito.
const FOLHA_LARGA = /* glsl */ `
float gVeia = 0.0, gSeca = 0.0, gPassa = 1.0;
float flH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float flN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(flH(i), flH(i + vec2(1.0, 0.0)), f.x), mix(flH(i + vec2(0.0, 1.0)), flH(i + vec2(1.0)), f.x), f.y); }
void folhaLarga(vec2 uv, vec3 cor, float tom, inout vec4 c) {
  float cr = cor.r / max(cor.b, 0.001);
  if (uv.x > 0.488 || uv.y < 0.765 || cr > 2.5) return; // fora da célula, ou pétala vermelha
  vec2 l = vec2((uv.x - 0.03) / 0.445, (uv.y - 0.874) / 0.1075);
  float sem = cr * 31.0 + tom * 53.0, y = abs(l.y), velha = 0.5 + 0.5 * sin(sem * 2.3), dano = 0.5 + 0.5 * sin(sem * 3.7 + 1.0);
  vec2 q = vec2(l.x * 9.0, l.y * 3.2) + vec2(sem, sem * 0.61), fw = fwidth(q);
  float perto = 1.0 - smoothstep(0.35, 1.1, max(fw.x, fw.y));
  // nervuras laterais, em arco para a ponta
  float fase = (l.x - y * y * 0.16 - y * 0.10) * 88.0, veia = smoothstep(0.55, 1.0, cos(fase)) * smoothstep(0.03, 0.10, y);
  gVeia = -sin(fase) * 0.30 * perto * smoothstep(0.03, 0.10, y);
  c.rgb *= mix(1.0, 1.22, veia * perto);
  // tom desigual: placas claras e escuras, pintas e amarelado nas folhas velhas
  float n1 = flN(q * 0.55), n2 = flN(q * 2.7 + 9.0);
  c.rgb *= 0.74 + 0.52 * n1;
  c.rgb = mix(c.rgb, c.rgb * vec3(1.75, 1.25, 0.55), smoothstep(0.45, 0.85, n1 * 0.6 + velha * 0.55) * 0.75);
  float lum = dot(c.rgb, vec3(0.3, 0.6, 0.1));
  c.rgb = mix(c.rgb, vec3(0.95, 0.62, 0.30) * lum * 0.55, smoothstep(0.80, 0.88, n2) * (0.35 + 0.5 * velha));
  // ponta e borda secas
  gSeca = smoothstep(0.0, 0.10, l.x + 0.10 * n1 + 0.05 * n2 + 0.10 * y - (1.12 - 0.34 * velha * velha));
  gSeca = max(gSeca, smoothstep(0.0, 0.16, y - 0.80 + 0.45 * n1 - 0.30 * (1.0 - velha)) * velha);
  // furos: longe da nervura central, com a borda queimada
  float f = flN(q * 1.35 + 31.0) + 0.16 * n2 - (0.98 - 0.22 * dano), livre = smoothstep(0.08, 0.16, y);
  float furo = smoothstep(0.0, 0.015, f) * livre;
  gSeca = max(gSeca, smoothstep(-0.09, -0.01, f) * livre);
  c.rgb = mix(c.rgb, vec3(1.25, 0.72, 0.34) * (0.35 * lum + 0.030) * (0.7 + 0.6 * n2), gSeca * 0.88);
  c.a *= 1.0 - furo * perto;
  gPassa = 1.7 * (1.0 - 0.45 * veia) * (1.0 - 0.6 * gSeca);
}\n`;
function vento(m, { folha = false, cor3 = false, fade = false, rigido = false, musgo = false, larga = false, regia = false, mole = 1 } = {}) {
  const solta = rigido && !m.normalMap && !!m.map; // pedra sem mapa próprio: relevo de rocha projetado do mundo
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, windUniforms, { uNivel: RIO.u }, rastroUniforms, regia ? regiaUniforms : {}, uniformesReflexo, queimaUniforms, { uMole: { value: mole }, uVista: VISTA.uVista, uLenda: VISTA.uLenda, uCascos: VISTA.uCascos, uCascosZ: VISTA.uCascosZ }, { tNR: { value: CHAO_NR } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vQm;' + QUEIMA_GLSL + WIND_GLSL + RASTRO_GLSL + CURVA_GLSL + (regia ? REGIA_GLSL : '') + '\nuniform float uChuva, uMole;\nattribute vec3 aHaste, aMeio, aRumo;\nattribute vec2 aPega;\nvarying vec3 vTom;\nvarying float vCamD, vPe;\nvarying vec3 vNW, vPW;')
      .replace('#include <project_vertex>', /* glsl */ `
vec4 wpos = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wpos = instanceMatrix * wpos;
  vec4 worg = modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
#else
  vec4 worg = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#endif
wpos = modelMatrix * wpos;
${regia ? 'wpos.y += max(0.0, uNivel + 0.6 - worg.y); boia(wpos.xyz, worg.xz);' : ''}
vPW = wpos.xyz; vNW = inverseTransformDirection(transformedNormal, viewMatrix); vPe = wpos.y - worg.y;
vQm = vec4(0.0);
if (uQueima.z > 0.0) { // incendio.js: o fogo do chão chama até uns 2 m; no folhiço da mata, até meio metro
  vec4 qm = queima(worg.xz);
  vQm = vec4(qm.xy, mix(55.0, 205.0, smoothstep(0.70, 0.98, qm.x)), queima(wpos.xz).w * exp(-max(0.0, vPe) / 190.0));
${rigido ? '' : `  if (qm.x > 0.01 && uMole > 0.5 && uMole < 1.5) { // o talo chamuscado murcha: tomba inteiro a partir do pé, sem deformar a folha
    mat4 mQ = modelMatrix;
    #ifdef USE_INSTANCING
      mQ = modelMatrix * instanceMatrix;
    #endif
    vec3 pe = (mQ * vec4(aHaste, 1.0)).xyz, ru = (mQ * vec4(aRumo, 0.0)).xyz;
    float hq = fract(sin(dot(floor(pe.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453); vec2 az = ru.xz + 6.0 * vec2(cos(hq * 6.283), sin(hq * 6.283)); az /= length(az) + 1e-4;
    float ja = 1.5708 - atan(ru.y, length(ru.xz) + 1e-3); // quanto o talo já pende: ninguém passa do chão
    vec4 gq = vec4(az.y, 0.0, -az.x, smoothstep(0.15, 0.9, qm.x) * (0.25 + 0.55 * hq) * clamp(1.35 - ja, 0.0, 1.0));
    wpos.xyz = pe + giraVista(wpos.xyz - pe, gq); vNW = giraVista(vNW, gq); vNormal = normalize((viewMatrix * vec4(vNW, 0.0)).xyz);
  }`}
}
${rigido ? '' : /* glsl */ `float swH = max(0.0, wpos.y - worg.y);
vec2 swW = windAt(worg.xz);
float swF = sin(uTime * 1.7 + worg.x * 0.02 + wpos.y * 0.013) * 0.5 + sin(uTime * 2.9 + wpos.x * 0.03 + wpos.z * 0.027) * ${folha ? '0.5' : '0.0'};
float swK = min(swH, 420.0);
wpos.xz += swW * (9.0 * swK * swK / 90000.0 + 0.012 * min(swH, 900.0)) * (1.0 + 0.35 * swF);
${folha ? 'wpos.y += (sin(uTime * 2.3 + wpos.x * 0.045 + wpos.z * 0.05) * uWindStr + uChuva * 0.8 * sin(uTime * 13.0 + wpos.x * 0.21 + worg.z) * sin(uTime * 3.1 + worg.x + wpos.z * 0.09)) * min(2.2, swH * 0.012);' : ''}
if (distance(worg.xz, uRastroC) < 900.0) {
  mat4 mP = modelMatrix;
  #ifdef USE_INSTANCING
    mP = modelMatrix * instanceMatrix;
  #endif
  vec3 fM = (mP * vec4(aMeio, 1.0)).xyz; // centro da folha
  if (uMole > 0.5 && uMole < 1.5) { vec3 fH = (mP * vec4(aHaste, 1.0)).xyz; wpos.xyz += cedePlanta(fH, max(0.0, aPega.y * length(mP[1].xyz)), fM, aPega.x); }
  else if (uMole > 1.5) { vec2 f = cede(${folha ? 'fM' : 'wpos.xyz'}); wpos.xz += f; }
  // o que está no caminho da vista dá passagem (vista.js), sem mudar de forma
  if (uMole < 0.5) {
    vec3 c = ${folha ? 'fM' : 'wpos.xyz'};
    float cv = ergueVista(c) * smoothstep(30.0, 120.0, c.y - worg.y) * smoothstep(3.0, 45.0, distance(c.xz, worg.xz)); // tronco e raiz ficam no lugar
    wpos.y += cv; fM.y += cv;
  } else if (uMole < 1.5) {
    vec3 pe = (mP * vec4(aHaste, 1.0)).xyz; vec4 g = deitaVista(pe, (mP * vec4(aRumo, 0.0)).xyz);
    if (g.w > 0.001) {
      wpos.xyz = pe + giraVista(wpos.xyz - pe, g); fM = pe + giraVista(fM - pe, g);
      vNW = giraVista(vNW, g); vNormal = normalize((viewMatrix * vec4(vNW, 0.0)).xyz);
    }
  }
  if (uMole > 0.5) {
    bool talo = uMole < 1.5; vec3 pe = talo ? (mP * vec4(aHaste, 1.0)).xyz : worg.xyz; vec4 g = deitaCasco(pe, talo ? (mP * vec4(aRumo, 0.0)).xyz : vec3(0.0, 40.0, 0.0));
    if (g.w > 0.001) {
      wpos.xyz = pe + giraVista(wpos.xyz - pe, g); fM = pe + giraVista(fM - pe, g);
      vNW = giraVista(vNW, g); vNormal = normalize((viewMatrix * vec4(vNW, 0.0)).xyz);
    }
  }${folha && fade ? `
  { // folha que ainda ficou rente à lente se afasta inteira para fora da tela
    vec3 dc = fM - cameraPosition, olha = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), fora = dc - olha * dot(dc, olha);
    wpos.xyz += fora / (length(fora) + 12.0) * 75.0 * (1.0 - smoothstep(55.0, 150.0, length(dc)));
  }` : ''}
}`}
vec4 mvPosition = viewMatrix * wpos;
gl_Position = projectionMatrix * mvPosition;
vCamD = -mvPosition.z;
float t1 = fract(sin(dot(floor(worg.xz), vec2(12.9898, 78.233))) * 43758.5453), t2 = fract(t1 * 57.31);
vTom = vec3(${folha ? '1.08 + 0.46 * t1' : '0.80 + 0.42 * t1'}) * mix(vec3(0.92, 1.0, 0.95), vec3(1.16, 1.02, 0.80), t2 * t2);
`);
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + REFLEXO_GLSL + (larga ? FOLHA_LARGA : '') + (folha ? '' : 'uniform float uTime;\n' + BEIRA_GLSL) + 'float gMolha, gMusgo = 0.0;\nuniform highp sampler2DArray tNR;\nvarying vec3 vTom, vNW, vPW;\nvarying float vCamD, vPe;\nvarying vec4 vQm;' + QUEIMA_GLSL);
    fs = fs.replace('#include <map_fragment>', `#include <map_fragment>
  gMolha = ${folha ? 'uMolhado' : 'max(uMolhado, molhaBeira(vPW, uTime))'}; // chuva, ou a margem que a água lava
  diffuseColor.rgb *= vTom;
  ${larga ? 'folhaLarga(vMapUv, vColor.rgb, vTom.r / vTom.b, diffuseColor);' : ''}
  ${rigido ? `// limo por cima de pedras e troncos caídos: o topo é verde, o lado mostra a pedra
  float lm = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  float limo = smoothstep(0.35, 0.85, vNW.y + 0.35 * sin(vPW.x * 0.061 + 2.0 * sin(vPW.z * 0.047)) + (lm - 0.12) * 1.6);
  diffuseColor.rgb = mix(mix(vec3(lm), diffuseColor.rgb, 0.7) * 1.45, vec3(0.42, 0.52, 0.16) * (0.05 + lm * 1.5), limo * 0.85);
  // terra e folhas acumuladas no pé: a pedra nasce do chão em vez de pousar nele
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.095, 0.055) * (0.5 + 2.0 * lm), 0.85 * smoothstep(34.0, 14.0, vPe + 70.0 * (lm - 0.15) + 5.0 * sin(vPW.x * 0.11 + 1.7 * sin(vPW.z * 0.13))));` : ''}
  ${musgo ? `// musgo no pé do tronco e em manchas que sobem pelo lado da sombra
  float mr = sin(vPW.x * 0.083 + 2.0 * sin(vPW.y * 0.031)) * sin(vPW.z * 0.091 + 1.7 * sin(vPW.y * 0.047)), ml = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  gMusgo = smoothstep(0.35, 0.75, 0.95 - vPe / 330.0 + 0.42 * mr - 0.25 * vNW.z) * smoothstep(0.02, 0.10, ml + 0.05);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.47, 0.13) * (0.10 + ml * 1.35), gMusgo * 0.72);` : ''}
  float kQ = vQm.x <= 0.0 ? 0.0 : vQm.x * smoothstep(vQm.z * 1.15, vQm.z * 0.55, vPe + vQm.z * (0.28 * sin(vPW.x * 0.09 + 2.0 * sin(vPW.z * 0.07 + vPe * 0.03)) + 0.07 * sin(vPW.x * 0.37 + 1.9 * sin(vPW.y * 0.29 + vPW.z * 0.23))));
  if (kQ > 0.0) {
    diffuseColor.rgb = carvao(diffuseColor.rgb, ${folha ? 'kQ' : 'kQ * 0.84'}, 0.5 + 0.5 * sin(vPW.x * 0.9 + vPW.y * 0.5));
    ${folha ? `// a beirada e uns buracos foram comidos pelo fogo; o resto da folha fica, preto
    diffuseColor.a *= 1.0 - smoothstep(0.55, 1.0, kQ) * step(0.50, sin(vMapUv.x * 43.0 + 2.2 * sin(vMapUv.y * 57.0)) * sin(vMapUv.y * 47.0 + 1.9 * sin(vMapUv.x * 61.0)) + 0.10 * sin(vMapUv.x * 301.0) * sin(vMapUv.y * 277.0));` : ''}
  }
  diffuseColor.rgb *= mix(1.0, ${folha ? '0.52' : '0.46'}, gMolha);
  ${folha ? 'vec2 mm = fwidth(vMapUv * vec2(textureSize(map, 0))); diffuseColor.a *= 1.0 + max(0.0, log2(max(mm.x, mm.y))) * 0.19; // folhas não "somem" de longe' : ''}
  ${fade ? NEAR_FADE : ''}`);
    fs = fs.replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uQLuz.rgb * vQm.w${folha ? '' : ` + vec3(1.0, 0.18, 0.02) * uQLuz.w * smoothstep(0.35, 0.9, kQ) * vQm.y * smoothstep(70.0, 5.0, vPe) * smoothstep(0.2, 0.9, sin(vPW.x * 0.31 + 2.0 * sin(vPW.y * 0.22)) * sin(vPW.z * 0.29 + 1.6 * sin(vPW.y * 0.17)))`};`);
    if (cor3) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 3.0 * (1.0 - 0.88 * kQ);');
    if (folha) {
      // normal da copa (não vira nas costas do cartão) + luz que atravessa a folha contra o sol
      fs = fs.replace('#include <normal_fragment_begin>', NORMAL_MACIA)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    vec3 passa = mix(directLight.color, directionalLights[0].color, 0.25); // a luz que atravessa também respeita a sombra
    float contra = max(0.0, -dot(normal, directionalLights[0].direction));
    float olho = pow(max(0.0, dot(normalize(vViewPosition), -directionalLights[0].direction)), 4.0);
    float forte = smoothstep(1.2, 2.8, dot(directionalLights[0].color, vec3(0.333))); // sol a pino faz a folha faiscar; o luar não
    reflectedLight.directSpecular *= mix(0.30, 0.75, forte) * (1.0 - 0.85 * kQ); // folhas vizinhas tapam boa parte do sol rasante
    // e o brilho não passa da luz que a folha recebe: rasante, a borda ficava branca (visível de noite, ao luar)
    float dD = dot(reflectedLight.directDiffuse, vec3(0.3, 0.6, 0.1)), dS = dot(reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1));
    reflectedLight.directSpecular *= min(1.0, mix(0.8, 1.3, forte) * dD / max(dS, 1e-5));
    reflectedLight.directDiffuse += passa * diffuseColor.rgb * vec3(1.05, 1.15, 0.55) * (1.0 - kQ) * (0.30 * contra + 0.42 * olho)${larga ? ' * gPassa' : ''} * RECIPROCAL_PI * 2.0;
  #endif`);
    }
    else fs = fs.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { // casca e pedra molhadas brilham, mas não ficam brancas como gesso
    float dD = dot(reflectedLight.directDiffuse, vec3(0.3, 0.6, 0.1)), dS = dot(reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1));
    reflectedLight.directSpecular *= min(1.0, 0.7 * dD / max(dS, 1e-5));
  }`);
    // aspereza e relevo do mapa; molhado alisa, mais ainda no que está virado para cima
    const liso = `mix(1.0, mix(${folha ? '0.55, 0.26' : '0.50, 0.28'}, smoothstep(0.1, 0.8, vNW.y)), gMolha)`;
    fs = fs.replace('#include <roughnessmap_fragment>', NR_LE(liso) + (larga ? '\n  nrN.x += gVeia * (1.0 - 0.8 * kQ); roughnessFactor = mix(roughnessFactor, 0.92, gSeca);' : '') + (solta ? /* glsl */ `
  vec3 pN = pow(abs(normalize(vNW)), vec3(4.0)); pN /= pN.x + pN.y + pN.z;
  vec3 rX = texture(tNR, vec3(vPW.zy / 260.0, ${CAMADAS.indexOf('chao_rocha')}.0)).xyz, rY = texture(tNR, vec3(vPW.xz / 260.0, ${CAMADAS.indexOf('chao_rocha')}.0)).xyz, rZ = texture(tNR, vec3(vPW.xy / 260.0, ${CAMADAS.indexOf('chao_rocha')}.0)).xyz;
  roughnessFactor = clamp(dot(vec3(rX.z, rY.z, rZ.z), pN) * (${liso}), 0.06, 1.0);` : '') + (musgo ? '\n  roughnessFactor = mix(roughnessFactor, 0.95, gMusgo * 0.8);' : '') + '\n  roughnessFactor = mix(roughnessFactor, 1.0, kQ * (1.0 - 0.6 * gMolha)); // carvão é fosco')
      .replace('#include <normal_fragment_maps>', NR_USA + (solta ? /* glsl */ `
  rX = rX * 2.0 - 1.0; rY = rY * 2.0 - 1.0; rZ = rZ * 2.0 - 1.0;
  normal = normalize(normal + (viewMatrix * vec4(vec3(0.0, -rX.y, rX.x) * pN.x + vec3(rY.x, 0.0, -rY.y) * pN.y + vec3(rZ.x, -rZ.y, 0.0) * pN.z, 0.0)).xyz * 1.1);` : ''))
      // debaixo da copa quase não há céu para refletir; o lado de baixo da folha não vê nenhum
      .replace('#include <lights_fragment_maps>', CEU_REFLETIDO(folha ? '(0.06 + 0.22 * smoothstep(0.0, 0.9, vNW.y)) * mix(1.0, 0.45, uMolhado) + filme' : '(0.10 + 0.30 * smoothstep(-0.2, 0.8, vNW.y)) * mix(1.0, 0.6, uMolhado) + filme')
        // película de água: brilha só onde o espelho aponta para o céu aberto; a curva da folha, as nervuras e o relevo da casca quebram o brilho (manchas desenhadas pareciam estampa)
        .replace('#if defined(RE_IndirectDiffuse)', `vec3 rW = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  float filme = gMolha * ${folha
    ? '2.6 * pow(smoothstep(0.35, 1.0, rW.y), 4.0) * mix(1.0, 0.4, smoothstep(250.0, 700.0, length(vViewPosition)))'
    : rigido ? '0.45 * smoothstep(0.2, 0.95, rW.y)' : '1.5 * smoothstep(0.0, 0.85, rW.y)'};
  #if defined(RE_IndirectDiffuse)`));
    // perto do chão, as outras plantas tapam o céu: o pé da planta escurece e assenta no solo
    fs = fs.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(0.40, 1.0, smoothstep(-5.0, 150.0, vPe));'
      + (folha ? '\n  reflectedLight.indirectSpecular = mix(vec3(dot(reflectedLight.indirectSpecular, vec3(0.3, 0.6, 0.1))), reflectedLight.indirectSpecular, 0.40) * vec3(0.84, 1.0, 0.76); // na mata a folha reflete outras folhas e um pouco do céu' : ''));
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['flora22', folha, cor3, fade, rigido, solta, musgo, larga, regia].join();
  return m;
}
// o tajá escaneado é uma variedade quase branca; na mata fica verde-claro
const TOM = { scan_potted_plant_02_S: '#8fb07a', scan_calathea_orbifolia_01_S: '#c4d2b4' };
const nr = (nome, k) => ({ normalMap: TEX[nome + '_nr'], normalScale: new THREE.Vector2(k, -k), metalness: 0 });
const mats = {};
// mole: quanto a planta cede a quem passa (ver rastro.js); o programa é o mesmo, só muda o valor
export function material(nome, mole = 1) {
  const chave = nome + '|' + mole;
  if (mats[chave]) return mats[chave];
  let m;
  if (nome === 'folhagem') m = vento(new THREE.MeshStandardMaterial({ map: TEX.folhagem, ...nr(nome, 0.8), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true }), { folha: true, cor3: true, fade: true, larga: true, mole });
  else if (nome === 'fruta') m = vento(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }), { cor3: true, fade: true, mole });
  else if (nome.startsWith('casca')) m = vento(new THREE.MeshStandardMaterial({ map: TEX[nome], ...nr(nome, 1.3), vertexColors: true }), { cor3: true, fade: true, musgo: true, mole });
  else if (nome.endsWith('_S')) m = vento(new THREE.MeshStandardMaterial({ map: TEX[nome], ...nr(nome, 1.0), alphaTest: 0.42, side: THREE.DoubleSide, color: TOM[nome] || '#ffffff' }), { folha: true, fade: true, mole });
  else m = vento(new THREE.MeshStandardMaterial({ map: TEX[nome], ...nr(nome, 1.2) }), { rigido: nome.endsWith('_R'), fade: true, mole });
  return (mats[chave] = m);
}

// ---------- foto da planta que gira para a câmera ----------
// a "matriz" da instância guarda: coluna 0 = largura, altura, ladrilho; coluna 3 = posição
const cartao = new THREE.ShaderMaterial({
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...LUZ, uMolhado: uniformesReflexo.uMolhado, map: { value: TEX.longe }, ...queimaUniforms },
  fog: true,
  vertexShader: /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv2;
varying vec3 vN, vTom;
varying float vAlt;
varying vec2 vSem, vLoc;
varying float vBaixa;
varying vec3 vQm;${QUEIMA_GLSL}
void main() {
  vec3 org = instanceMatrix[3].xyz;
  float w = instanceMatrix[0].x, h = instanceMatrix[0].y, tile = instanceMatrix[0].z;
  vec2 to = normalize(cameraPosition.xz - org.xz + 0.001);
  w *= 1.0 + 0.35 * smoothstep(1800.0, 3600.0, distance(cameraPosition.xz, org.xz)); // dossel fecha ao longe
  vec3 r = vec3(to.y, 0.0, -to.x);
  float t1 = fract(sin(dot(floor(org.xz), vec2(12.9898, 78.233))) * 43758.5453), t2 = fract(t1 * 57.31);
  vTom = vec3(1.02 + 0.44 * t1) * mix(vec3(0.92, 1.0, 0.95), vec3(1.16, 1.02, 0.80), t2 * t2);
  // cada espécie com o seu verde (escuro, azulado, amarelado) e altura própria; perto da troca pelo modelo, nada muda
  float dL = distance(cameraPosition.xz, org.xz), lg = h < 430.0 ? 0.8 * smoothstep(680.0, 1100.0, dL) : smoothstep(1500.0, 2300.0, dL), t3 = fract(t1 * 91.7);
  vec3 esp = t3 < 0.30 ? vec3(0.52, 0.62, 0.50) : t3 < 0.55 ? vec3(0.78, 1.02, 0.96) : t3 < 0.80 ? vec3(1.02, 1.05, 0.82) : t3 < 0.94 ? vec3(1.42, 1.32, 0.70) : vec3(1.55, 1.05, 0.72);
  vTom *= mix(vec3(1.0), esp, lg);
  vBaixa = 1.0 - smoothstep(110.0, 230.0, h); // planta de chão: é vista de perto, com o céu refletido na folha
  vSem = vec2(t1 * 17.0, t2 * 23.0);
  h *= 1.0 + lg * (0.42 * fract(t1 * 33.3) - 0.14);
  vTom *= instanceMatrix[1].x;
  vec3 p = org + r * position.x * w + vec3(0.0, position.y * h, 0.0);
  float u = t2 > 0.5 ? position.x + 0.5 : 0.5 - position.x;
  vUv2 = (vec2(mod(tile, 8.0), floor(tile / 8.0)) + vec2(mix(0.008, 0.992, u), 1.0 - mix(0.004, 0.996, position.y))) / vec2(8.0, 5.0);
  { vec4 qm = queima(org.xz); vQm = vec3(qm.x, mix(55.0, 205.0, smoothstep(0.70, 0.98, qm.x)), position.y * h); }
  vAlt = position.y; vLoc = position.xy;
  vN = r * position.x * 0.9 + vec3(0.0, (position.y - 0.45) * 1.7, 0.0) + vec3(to.x, 0.0, to.y) * 0.65;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: /* glsl */ `
#include <common>
#include <fog_pars_fragment>
${LUZ_GLSL}
uniform sampler2D map;
uniform float uMolhado;
varying vec2 vUv2;
varying vec3 vN, vTom;
varying float vAlt;
varying vec2 vSem, vLoc;
varying float vBaixa;
varying vec3 vQm;${QUEIMA_GLSL}
void main() {
  vec4 t = texture2D(map, vUv2, -0.7);
  vec2 mm = fwidth(vUv2 * vec2(textureSize(map, 0)));
  if (t.a * (1.0 + max(0.0, log2(max(mm.x, mm.y))) * 0.25) < 0.45) discard;
  // volume da copa: cada ramo contra a média em volta dele, e o vão debaixo da copa mais escuro
  vec4 md = textureLod(map, vUv2, 4.5);
  float l0 = dot(t.rgb, vec3(0.3, 0.6, 0.1)), l1 = dot(md.rgb, vec3(0.3, 0.6, 0.1)) + 0.004, ramo = clamp(l0 / l1, 0.45, 1.9);
  t.rgb *= mix(1.0, ramo, mix(0.75, 0.30, vBaixa)) * mix(mix(0.66, 0.86, vBaixa), 1.08, smoothstep(0.30, 0.92, vAlt));
  // o modelo de perto tem brilho de céu na folha, que tira a saturação: sem isto a foto fica verde-escura ao lado dele
  t.rgb = mix(t.rgb, vec3(dot(t.rgb, vec3(0.3, 0.6, 0.1))) * vec3(0.96, 1.10, 0.74) + vec3(0.006, 0.009, 0.006), 0.32 * vBaixa) * mix(1.0, 1.12, vBaixa);
  // tufos em andares: cada um claro em cima e escuro embaixo, onde o de cima faz sombra
  vec2 q = vLoc * vec2(6.0, 9.0) + vSem;
  float onda = sin(q.x * 1.7 + 1.3 * sin(q.y * 0.6)) * 0.35 + sin(q.x * 3.9 + vSem.y) * 0.18, andar = fract(q.y * 0.55 + onda), copa = smoothstep(0.30, 0.45, vAlt);
  t.rgb *= mix(1.0, mix(0.76, 1.14, smoothstep(0.0, 0.85, andar) * smoothstep(1.0, 0.93, andar)), copa * (1.0 - 0.8 * vBaixa));
  t.rgb *= mix(1.0, 0.40, smoothstep(0.78, 0.95, t.r / (t.g + 0.001)) * smoothstep(0.28, 0.48, t.b / (t.g + 0.001))); // galho e haste claros ficam na sombra das folhas
  if (vQm.x > 0.0) t.rgb = carvao(t.rgb, vQm.x * smoothstep(vQm.y * 1.15, vQm.y * 0.55, vQm.z), ramo * 0.5);
  vec3 n = normalize(vN + vec3(0.0, (ramo - 1.0) * 0.9 + (andar - 0.5) * 0.8 * copa, 0.0));
  gl_FragColor = vec4(t.rgb * vTom * luzDifusa(n) * 0.9 * mix(1.0, 0.72, uMolhado), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
});

// vitória-régia: prato com borda erguida e nervuras (gerada por código)
function vitoria() {
  const N = 26, P = [], C = [], I = [], anel = [[0, 0, 0.5], [0.45, 0, 0.75], [0.94, 0, 0.9], [1, 0.09, 1.0], [1.0, 0.0, -1]];
  for (const [r, y, k] of anel) for (let i = 0; i < N; i++) {
    const a = 0.10 + (i / (N - 1)) * (Math.PI * 2 - 0.20), v = (i % 2 ? 0.88 : 1.06) * Math.abs(k);
    P.push(Math.cos(a) * r, y, Math.sin(a) * r);
    C.push(...(k < 0 ? [0.20, 0.06, 0.07] : [0.075 * v, 0.17 * v, 0.045 * v]));
  }
  for (let j = 0; j < anel.length - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; I.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// registra tudo no pool de instâncias. `partes`: { 'sumauma__T': { geometry, matName } }
const copaFurada = {}; // um por textura: o three troca o mapa do material de sombra a cada desenho
// até onde vai o modelo inteiro; dali em diante é a foto (quando há), com troca suave no PropPool
const PERTO = { tree: 1250, planta: 720 };
export const ateOnde = (sp) => ARVORES[sp] ? PERTO.tree : RIGIDOS.has(sp) ? 2600 : /^(cipo|raiz|debruca)/.test(sp) ? 1500 : sp.startsWith('cortina') ? 1000 : sp.startsWith('ubim') ? 1150 : /* 120 faces: a foto só entra bem longe */ sp.startsWith('barranco') ? 1200 : sp.startsWith('capim') ? 750 : sp.startsWith('sororoca') ? 950 : PERTO.planta;
export function registra(pool, partes) {
  const q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  pool.define('longe', { geo: q, mat: cartao, cast: false, far: 7600, receive: false });
  const esp = {};
  // o escaneamento do tronco_b tem 500 faces para 3 m e aparece facetado: usa a malha do tronco_a no mesmo comprimento
  const ta = partes.tronco_a__R, tb = partes.tronco_b__R;
  if (ta && tb) {
    const lado = (g) => { g.computeBoundingBox(); const v = g.boundingBox.getSize(new THREE.Vector3()); return Math.max(v.x, v.z); };
    const k = lado(tb.geometry) / lado(ta.geometry);
    partes = { ...partes, tronco_b__R: { ...ta, geometry: ta.geometry.clone().scale(k, k, k).rotateY(2.1) } };
  }
  partes = { ...partes, ...mudas(), ...copas(), ...palmeiras() }; // o sub-bosque feito por código fica no lugar do modelo do GLB
  // plantas moles: cada folha presa ao seu talo, para ceder a quem passa (rastro.js)
  const moles = {};
  for (const [nome, { geometry, matName }] of Object.entries(partes)) { const [sp] = nome.split('__'); if (!ARVORES[sp] && !RIGIDOS.has(sp)) ((moles[sp] ||= [[], []])[matName.startsWith('casca') ? 0 : 1]).push(geometry); }
  for (const [t, f] of Object.values(moles)) prende(t, f);
  for (const [nome, { geometry, matName }] of Object.entries(partes)) if (ARVORES[nome.split('__')[0]] && !matName.startsWith('casca')) centra(geometry);
  for (const [nome, { geometry, matName }] of Object.entries(partes)) {
    const [sp, tag] = nome.split('__'), arv = !!ARVORES[sp];
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const e = (esp[sp] ||= { pecas: [], h: 0, r: 0 });
    e.h = Math.max(e.h, bb.max.y);
    e.r = Math.max(e.r, bb.max.x, -bb.min.x, bb.max.z, -bb.min.z);
    e.pecas.push('f:' + nome);
    const rig = RIGIDOS.has(sp);
    pool.define('f:' + nome, { geo: geometry, mat: material(matName, arv ? 0 : /^(cipo|cortina|raiz|debruca|barranco)/.test(sp) ? 2 : 1), sombra: arv && !sp.startsWith('arvoreta') && (matName === 'folhagem' || matName.endsWith('_S')) ? (copaFurada[matName] ||= sombraFurada()) : null, cast: arv || rig || sp === 'mamorana' || sp.startsWith('muda') || sp.startsWith('sororoca') || /^(cipo|debruca|cortina)/.test(sp), far: ateOnde(sp) });
    if (rig) pool.flora[sp] = { geometry, size: bb.getSize(new THREE.Vector3()) };
  }
  pool.define('f:vitoria', { geo: vitoria(), mat: vento(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), { rigido: true, regia: true }), cast: false, far: 3600 });
  esp.vitoria = { pecas: ['f:vitoria'], h: 0.1, r: 1 };
  pool.especies = esp;
}
// plantas feitas por código sem foto própria: a de longe é a de uma planta do mesmo porte
export function foto(sp) {
  return LONGE[sp] || LONGE[sp.replace(/[2-4]$/, '')] || null;
}

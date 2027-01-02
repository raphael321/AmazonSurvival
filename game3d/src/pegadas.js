import * as THREE from 'three';
import { rng } from '../../game/src/engine/math.js';

// Marcas no barro: um mapa de altura em volta do jogador, lido pelo material do chão. Guarda as pegadas antigas
// da trilha (gente, capivara, anta, onça, porco-do-mato) e as que o jogador vai deixando. O mapa dá a volta em si
// mesmo: ao andar, só a faixa que entra é apagada e carimbada de novo.

const N = 1024, U = 0.8, LADO = N * U, FOLGA = 48; // texels, unidades por texel
const dados = new Uint8Array(N * N).fill(128);
const tex = new THREE.DataTexture(dados, N, N, THREE.RedFormat);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
tex.magFilter = tex.minFilter = THREE.LinearFilter;
tex.needsUpdate = true;

export const pegadasUniforms = { tPegada: { value: tex }, uPegada: { value: new THREE.Vector2(1e9, 1e9) }, uMarcaForte: { value: 0 } }; // uMarcaForte: 1 = a marca aparece também no folhiço
// marcaChao(posição, distância): x, y = inclinação que a marca dá ao chão; z = quanto afundou (0..1); w = borda erguida
export const PEGADAS_GLSL = /* glsl */ `
uniform sampler2D tPegada;
uniform vec2 uPegada;
uniform float uMarcaForte;
float pegAlt(vec2 p) { return texture2D(tPegada, p / ${LADO.toFixed(1)}).r * 2.0 - 1.0039; }
vec4 marcaChao(vec2 p, float dist) {
  vec2 q = abs(p - uPegada);
  float k = smoothstep(${(LADO / 2 - FOLGA * U).toFixed(1)}, ${(LADO / 2 - FOLGA * U - 60).toFixed(1)}, max(q.x, q.y)) * smoothstep(620.0, 380.0, dist);
  if (k <= 0.0) return vec4(0.0);
  const float e = ${U.toFixed(1)};
  float c = pegAlt(p), a = pegAlt(p + vec2(e, 0.0)) - pegAlt(p - vec2(e, 0.0)), b = pegAlt(p + vec2(0.0, e)) - pegAlt(p - vec2(0.0, e));
  return vec4(vec2(a, b) * 1.9 * k, max(0.0, -c) * k, max(0.0, c) * k);
}`;

const elipse = (u, v, a, b) => Math.sqrt((u * u) / (a * a) + (v * v) / (b * b));
const cova = (d) => (d < 0.82 ? -1 : d < 1 ? -1 + (d - 0.82) / 0.18 : d < 1.22 ? 0.42 * Math.sin(((d - 1) / 0.22) * 3.1416) : 0); // fundo, parede e barro empurrado para a borda
const junta = (a, b) => (Math.min(a, b) < 0 ? Math.min(a, b) : Math.max(a, b));
// u = para a frente, v = para o lado (unidades do jogo: 48 = 1 m). Devolve de -1 (fundo) a 0,4 (borda)
const FORMAS = {
  bota: { r: 9.5, f(u, v, l) {
    const c = v - l * 0.35 * Math.sin((u + 7) * 0.2), frente = elipse(u - 2.6, c, 5.0, 2.95), salto = elipse(u + 4.9, c, 2.7, 2.2), meio = elipse(u + 1.6, c, 3.4, 1.9);
    const s = junta(cova(frente), cova(salto)); let h = meio < 0.9 ? Math.min(s, -0.45) : s;
    if (h < -0.8) h += 0.24 * (Math.cos(u * 3.1) > 0.25 ? 1 : 0); // cravos da sola
    return h;
  } },
  // pé descalço: calcanhar redondo, peito largo, arco raso por dentro e cinco dedos soltos (o Curupira, lendas.js)
  descalco: { r: 11, f(u, v, l) {
    const c = v * l, s = Math.min(cova(elipse(u + 5.2, c, 2.7, 2.35)), cova(elipse(u - 2.6, c - 0.25, 3.2, 3.3))), meio = elipse(u + 1.4, c + 0.9, 4.2, 1.7); let h = junta(cova(elipse(u + 5.2, c, 2.7, 2.35)), cova(elipse(u - 2.6, c - 0.25, 3.2, 3.3))); if (meio < 1) h = Math.min(s, -0.8);
    for (const [a, b, q] of [[7.6, 2.5, 1.25], [8.3, 0.75, 0.95], [7.9, -0.75, 0.88], [7.1, -2.05, 0.82], [6.0, -3.2, 0.76]]) h = junta(h, cova(elipse(u - a, c - b, q * 1.15, q)));
    return h;
  } },
  onca: { r: 6, f(u, v) { let h = cova(elipse(u + 1.1, v, 1.9, 2.3)); for (const [a, b] of [[1.7, -2.3], [2.7, -0.8], [2.7, 0.9], [1.6, 2.3]]) h = junta(h, cova(elipse(u - a, v - b, 1.05, 0.8))); return h; } },
  capivara: { r: 6.5, f(u, v) { let h = cova(elipse(u + 1.6, v, 1.5, 1.7)); for (const a of [-0.55, 0, 0.55]) { const c = Math.cos(a), s = Math.sin(a), x = (u + 1.2) * c + v * s, y = -(u + 1.2) * s + v * c; h = junta(h, cova(elipse(x - 3.0, y, 2.1, 0.75))); } return h; } },
  anta: { r: 8, f(u, v) { let h = cova(elipse(u + 1.2, v, 2.4, 2.6)); for (const a of [-0.62, 0, 0.62]) { const c = Math.cos(a), s = Math.sin(a), x = (u + 1.4) * c + v * s, y = -(u + 1.4) * s + v * c; h = junta(h, cova(elipse(x - 3.9, y, 2.0, 1.35))); } return h; } },
  porco: { r: 4.5, f(u, v) { return junta(cova(elipse(u, v - 0.95, 2.3, 0.8)), cova(elipse(u, v + 0.95, 2.3, 0.8))); } },
};

const volta = (i) => ((i % N) + N) % N;
// carimba dentro do retângulo de texels dado (pontas de fora excluídas)
function carimba(m, x0, y0, x1, y1) {
  const F = FORMAS[m.t], R = F.r * m.k, c = Math.cos(m.a), s = Math.sin(m.a);
  const i0 = Math.max(x0, Math.floor((m.x - R) / U)), i1 = Math.min(x1, Math.ceil((m.x + R) / U)), j0 = Math.max(y0, Math.floor((m.y - R) / U)), j1 = Math.min(y1, Math.ceil((m.y + R) / U));
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const dx = ((i + 0.5) * U - m.x) / m.k, dy = ((j + 0.5) * U - m.y) / m.k, h = F.f(dx * c + dy * s, -dx * s + dy * c, m.l) * m.f;
    if (h === 0) continue;
    const q = volta(j) * N + volta(i), v = (dados[q] - 128) / 127;
    // pisou por cima: a marca nova manda no fundo e só soma um resto na borda
    dados[q] = 128 + 127 * Math.max(-1, Math.min(1, h < 0 ? Math.min(h, v * 0.4 + h * 0.6) : v < 0 ? v * (1 - h) : Math.max(v, h)));
  }
}

let fixas = [], dona = null, comTrilha = null, novas = [], postas = [], ox = null, oy = 0;
/** Marcas postas de fora, no lugar das anteriores: [{ t: forma, x, y, a: rumo dos dedos, l: 1 | -1, f: fundo, k: tamanho }] */
export function marcasPostas(L) { postas = L; ox = null; pegadasUniforms.uMarcaForte.value = L.length ? 1 : 0; }

// pegadas antigas ao longo da trilha, sempre as mesmas para o mesmo mapa
function antigas(tr) {
  const out = [], r = rng(0x5bd1e995);
  const naPoca = (x, y) => tr.pocas.some((q) => Math.hypot(x - q.x, y - q.y) < q.r * 0.9);
  // uma marca não cai sobre outra: amontoadas viravam buracos sem leitura
  const casas = new Map(), casa = (x, y) => Math.floor(x / 9) * 1e5 + Math.floor(y / 9);
  const livre = (x, y) => { for (const a of [-9, 0, 9]) for (const b of [-9, 0, 9]) { const q = casas.get(casa(x + a, y + b)); if (q && q.some((m) => Math.hypot(m[0] - x, m[1] - y) < 8.5)) return false; } return true; };
  const poe = (t, x, y, a, l, f, k = 1) => { if (naPoca(x, y) || !livre(x, y)) return; out.push({ t, x, y, a, l, f, k }); const c = casa(x, y); if (!casas.has(c)) casas.set(c, []); casas.get(c).push([x, y]); };
  for (const { p } of tr.ramos) {
    const em = (s) => { const i = Math.max(0, Math.min(p.length - 2, Math.floor(s))), t = s - i, a = p[i], b = p[i + 1]; return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.w + (b.w - a.w) * t, Math.atan2(b.y - a.y, b.x - a.x), Math.hypot(b.x - a.x, b.y - a.y)]; };
    // gente: idas e vindas, cada uma no seu sulco, com trechos já apagados
    for (let g = 0; g < 4; g++) {
      const vai = g % 2 ? 1 : -1, f0 = 0.6 + 0.4 * r(), fase = r() * 6, k = 0.92 + 0.14 * r(); let l = 1;
      for (let s = vai > 0 ? r() : p.length - 1.01 - r(); s >= 0 && s < p.length - 1;) {
        const [x, y, w, a, L] = em(s), lat = vai * w * 0.38 + 13 * Math.sin(s * 0.7 + fase) + (r() - 0.5) * 4, c = Math.cos(a), sn = Math.sin(a);
        const some = Math.sin(s * 0.55 + fase * 2) > 0.1 + 0.5 * r();
        if (!some) poe('bota', x - sn * (lat + l * 4.6), y + c * (lat + l * 4.6), a + (vai > 0 ? 0 : Math.PI) + l * vai * 0.14 + (r() - 0.5) * 0.12, l, f0 * (0.65 + 0.35 * r()), k);
        l = -l; s += (vai * (33 + 5 * r())) / L;
      }
    }
    // bichos: seguem um trecho ou atravessam
    const n = Math.round(p.length / 3);
    for (let g = 0; g < n; g++) {
      const t = ['capivara', 'porco', 'anta', 'capivara', 'onca', 'porco'][(r() * 6) | 0], [x0, y0, w, a0] = em(r() * (p.length - 1.01)), cruza = r() < 0.5, passo = { capivara: 19, porco: 15, anta: 29, onca: 27 }[t], larg = { capivara: 4.5, porco: 3, anta: 6.5, onca: 3.6 }[t];
      let a = a0 + (cruza ? (r() < 0.5 ? 1.3 : -1.3) : (r() < 0.5 ? 0 : Math.PI)) + (r() - 0.5) * 0.5, x = x0 - Math.cos(a) * w * (cruza ? 1 : 0.2), y = y0 - Math.sin(a) * w * (cruza ? 1 : 0.2);
      const f = 0.65 + 0.35 * r();
      for (let q = 0, m = cruza ? (2 * w) / passo : 8 + r() * 10; q < m; q++) for (const l of [1, -1]) { // pata de trás quase em cima da da frente
        const px = x - Math.sin(a) * l * larg + (l > 0 ? Math.cos(a) * passo * 0.5 : 0), py = y + Math.cos(a) * l * larg + (l > 0 ? Math.sin(a) * passo * 0.5 : 0);
        poe(t, px, py, a + (r() - 0.5) * 0.2, l, f * (0.7 + 0.3 * r()), 1); if (r() < 0.6) poe(t, px - Math.cos(a) * (3 + 3 * r()), py - Math.sin(a) * (3 + 3 * r()), a + (r() - 0.5) * 0.3, l, f * 0.75, 0.9);
        if (l < 0) { x += Math.cos(a) * passo; y += Math.sin(a) * passo; a += (r() - 0.5) * 0.16; }
      }
    }
  }
  // beira das poças: os bichos vêm beber
  for (const q of tr.pocas) for (let i = 0; i < 7; i++) { const a = r() * 6.283, d = q.r * (1.1 + 0.4 * r()); poe(r() < 0.6 ? 'capivara' : 'porco', q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, a + Math.PI + (r() - 0.5), 1, 0.6 + 0.4 * r()); }
  return out;
}

function repoe(x0, y0, x1, y1) {
  for (let j = y0; j < y1; j++) { const l = volta(j) * N; for (let i = x0; i < x1; i++) dados[l + volta(i)] = 128; }
  const a = x0 * U - 12, b = x1 * U + 12, c = y0 * U - 12, d = y1 * U + 12;
  for (const L of [fixas, novas, postas]) for (const m of L) if (m.x > a && m.x < b && m.y > c && m.y < d) carimba(m, x0, y0, x1, y1);
}

/** Por quadro. passo: a marcha do jogador (passo.js), de onde saem os pés que tocaram o chão. */
export function pegadas(px, py, field, passo) {
  let mudou = false;
  const trilha = field.trilha;
  if (dona !== field || comTrilha !== trilha) { dona = field; comTrilha = trilha; fixas = trilha ? antigas(trilha) : []; novas = []; ox = null; }
  const nx = Math.round(px / U) - N / 2, ny = Math.round(py / U) - N / 2;
  if (ox === null || Math.abs(nx - ox) >= N || Math.abs(ny - oy) >= N) { ox = nx; oy = ny; repoe(ox, oy, ox + N, oy + N); mudou = true; }
  else if (Math.abs(nx - ox) >= FOLGA || Math.abs(ny - oy) >= FOLGA) {
    const ax = ox, ay = oy; ox = nx; oy = ny;
    if (nx > ax) repoe(ax + N, ny, nx + N, ny + N); else if (nx < ax) repoe(nx, ny, ax, ny + N);
    if (ny > ay) repoe(nx, ay + N, nx + N, ny + N); else if (ny < ay) repoe(nx, ny, nx + N, ay);
    mudou = true;
  }
  pegadasUniforms.uPegada.value.set((ox + N / 2) * U, (oy + N / 2) * U);
  if (passo) for (const p of passo.pes) {
    const toca = p.noChao && p.modo === 'solo';
    if (toca && !p.marcou) {
      const M = passo.METRO, x = p.ancora.x * M, y = p.ancora.z * M, u = novas[novas.length - 1];
      // em cima de ponte, pedra ou tronco o barro lá embaixo não leva marca
      if (Math.abs(p.ancora.y * M - field.H(x, y)) < 6 && !novas.slice(-2).some((q) => Math.hypot(q.x - x, q.y - y) < 4)) {
        const m = { t: 'bota', x, y, a: Math.PI / 2 - p.giro, l: p.lado, f: 1, k: 1 };
        novas.push(m); if (novas.length > 500) novas.shift();
        carimba(m, ox, oy, ox + N, oy + N); mudou = true;
      }
    }
    p.marcou = toca;
  }
  if (mudou) tex.needsUpdate = true;
}

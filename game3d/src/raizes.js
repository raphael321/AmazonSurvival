import * as THREE from 'three';
import { TEX } from './texturas.js';
import { climaUniforms } from './clima.js';
import { Chao } from './barranco.js';
import { rng } from '../../game/src/engine/math.js';

// Raízes que acompanham o chão: saem das árvores e atravessam a trilha, ou descem pelo barranco até a água.
// Uma malha só por pedaço do mapa, calculada sobre os mesmos triângulos do terreno de perto: assentada na
// altura exata do campo, a raiz boiava ou sumia no meio de cada triângulo.

const T = new THREE.Vector3(), L = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), LESTE = new THREE.Vector3(1, 0, 0);
// pts: [x, altura, y, raio, exposta 0..1]
function tubo(M, pts, tom) {
  const n = pts.length;
  if (n < 3) return;
  const LADOS = pts[0][3] > 4 ? 7 : 5; // raiz fina não precisa de tanto lado
  for (let v = 0; v < 2; v++) { // eixo alisado: sem quina entre um passo e outro
    let a = pts[0];
    for (let i = 1; i < n - 1; i++) { const c = pts[i], b = pts[i + 1], q = [(a[0] + 2 * c[0] + b[0]) / 4, (a[1] + 2 * c[1] + b[1]) / 4, (a[2] + 2 * c[2] + b[2]) / 4, c[3], c[4]]; a = c; pts[i] = q; }
  }
  const o = M.p.length / 3;
  let comp = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], c = pts[i];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (i === 0) L.crossVectors(T, Math.abs(T.y) > 0.95 ? LESTE : UP); else L.addScaledVector(T, -L.dot(T)); // o lado de um anel segue o do anterior: tubo a prumo não torce
    L.normalize(); N.crossVectors(L, T);
    if (i) comp += Math.hypot(c[0] - pts[i - 1][0], c[1] - pts[i - 1][1], c[2] - pts[i - 1][2]);
    for (let k = 0; k <= LADOS; k++) {
      const an = (k / LADOS) * 6.283, cs = Math.cos(an), sn = Math.sin(an), r = c[3] * (1 + 0.10 * Math.sin(comp * 0.13 + k * 1.8) + 0.13 * Math.sin(comp * 0.071 + n));
      const nx = L.x * cs + N.x * sn, ny = L.y * cs + N.y * sn, nz = L.z * cs + N.z * sn;
      M.p.push(c[0] + nx * r, c[1] + ny * r * 0.95, c[2] + nz * r);
      M.n.push(nx, ny, nz);
      M.u.push((k / LADOS) * 0.5, comp / 75);
      // barro grudado embaixo e onde ela mergulha; em cima, gasta de tanto pisarem
      const luz = (0.30 + 0.70 * Math.max(0, 0.35 + 0.65 * ny)) * (0.45 + 0.55 * c[4]);
      M.c.push(tom[0] * luz, tom[1] * luz, tom[2] * luz);
    }
  }
  const q = LADOS + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < LADOS; k++) { const a = o + i * q + k; M.i.push(a, a + q, a + 1, a + 1, a + q, a + q + 1); }
}

// caminha pelo chão a partir de (x, y): guia(px, py, t) devolve o rumo desejado
function corre(chao, r, x, y, ang, comp, r0, r1, guia, solta = 0, some = 0.55) {
  const pts = [], passo = 9, n = Math.max(4, Math.round(comp / passo)), f1 = 5 + r() * 5, f2 = r() * 6.28, f3 = r() * 6.28;
  let antes = 0, cai = false;
  for (let i = 0; i <= n; i++) {
    const t = i / n, raio = (r0 + (r1 - r0) * Math.pow(t, 0.8)) * Math.min(1, 0.3 + i * 0.12), /* o começo também sai fino de dentro da terra */ onda = 0.5 + 0.5 * Math.sin(t * f1 + f2);
    // mergulha e volta a aparecer; as pontas ficam enterradas
    const fora = Math.min(1, t * 6 + (i ? 0.2 : 0)) * Math.min(1, (1 - t) * 5) * (1 - some + some * onda); let z = chao.z(x, y);
    if (solta && i) z = Math.min(z, antes + 4); // quem vem por baixo da beirada não salta para cima dela
    if (solta && i > 2 && z < antes - 8) { cai = true; break; }
    antes = z;
    pts.push([x, z - raio * 0.95 + fora * raio * 1.5 + solta * Math.sin(Math.min(1, t * 1.3) * 3.14) * (0.4 + 0.6 * onda), y, raio, fora]);
    const alvo = guia(x, y, t, z);
    if (alvo === null) { // poça, água ou fogueira no caminho: a ponta afina e mergulha, em vez de acabar num toco
      for (let k = 1; k <= 5 && pts.length - k >= 0; k++) { const q = pts[pts.length - k], v = (k - 1) / 5; q[1] -= q[3] * 1.6 * (1 - v); q[3] *= 0.25 + 0.75 * v; }
      break;
    }
    ang += Math.atan2(Math.sin(alvo - ang), Math.cos(alvo - ang)) * 0.28 + 0.22 * Math.sin(t * 13 + f3) + (r() - 0.5) * 0.30;
    x += Math.cos(ang) * passo; y += Math.sin(ang) * passo;
  }
  if (cai) { // passou da beirada: pende solta, afinando, até perto da água
    const q = pts[pts.length - 1], g = q[3], R = 3 + 3 * g, l = R + Math.min(Math.max(2, q[1] + 3 - R), 2 + 34 * r() * r()), m = Math.max(8, Math.round(l / 2.6)), arco = R * 1.571, todo = arco + l - R, c = Math.cos(ang), s = Math.sin(ang), vai = 1 + 4 * r();
    for (let k = 1; k <= m; k++) { const t = k / m, w = t * todo, a = Math.min(w / R, 1.571), h = Math.max(0, w - arco) , fora = R * Math.sin(a) + vai * 0.12 * h * Math.sin(f2) * 0.6, d = 0.16 * h * Math.sin(t * f1 + f2); pts.push([q[0] + c * fora - s * d, q[1] - R * (1 - Math.cos(a)) - h, q[2] + s * fora + c * d, Math.max(0.2, g * Math.pow(1 - t, 0.8)), 0.9]); }
    pts[0][1] = Math.min(pts[0][1], chao.z(pts[0][0], pts[0][2]) - pts[0][3] * 2.5 - 9); pts[1][1] -= pts[1][3] * 1.6;
    return pts;
  }
  // as duas pontas mergulham de vez: em barranco íngreme a boca do tubo aparecia
  for (const q of [pts[0], pts[pts.length - 1]]) q[1] = Math.min(q[1], chao.z(q[0], q[2]) - q[3] * 2.5 - (solta ? 9 : 2));
  return pts;
}

const TONS = [[0.92, 0.80, 0.62], [0.74, 0.62, 0.48], [1.05, 0.90, 0.68], [0.66, 0.50, 0.36]];

/** Raízes do pedaço (ci, cj), em fatias. lista: plantas do pedaço. Devolve a malha ou null. */
export function* raizesDoPedaco(field, ci, cj, lado, lista, buraco, chao = new Chao(field), beiras = []) {
  const M = { p: [], n: [], u: [], c: [], i: [] }, tr = field.trilha, x0 = ci * lado, y0 = cj * lado;
  const r = rng(Math.imul(ci, 40503) ^ Math.imul(cj, 2654435) ^ 0x3c6ef372), dentro = (x, y) => x >= x0 && y >= y0 && x < x0 + lado && y < y0 + lado;
  if (tr && tr.x1 > x0 && tr.x0 < x0 + lado && tr.y1 > y0 && tr.y0 < y0 + lado) {
    const naPoca = (x, y) => tr.pocas.some((q) => Math.hypot(x - q.x, y - q.y) < q.r * q.al * 1.25), naAgua = (x, y) => field.H(x, y) < 4 || buraco(x, y);
    const fogo = (x, y) => tr.fogueira && Math.hypot(x - tr.fogueira[0], y - tr.fogueira[1]) < 125;
    for (const { p } of tr.ramos) {
      let falta = 40 + 90 * r();
      for (let k = 2; k < p.length - 2; k++) {
        const e = p[k];
        if ((falta -= 40) > 0) continue;
        falta = 70 + 130 * r();
        if (!dentro(e.x, e.y)) continue;
        // feixe que nasce de um lado, junto da árvore mais perto, e atravessa meio de través
        let l = r() < 0.5 ? 1 : -1, base = null, bd = 230;
        for (const a of lista) { if (a.kind !== 'tree') continue; const d = Math.hypot(a.x - e.x, a.y - e.y); if (d < bd) { bd = d; base = a; } }
        if (base) l = (base.x - e.x) * -e.ty + (base.y - e.y) * e.tx > 0 ? 1 : -1;
        const nasce = e.w + 34, ox = base ? base.x : e.x - e.ty * l * nasce, oy = base ? base.y : e.y + e.tx * l * nasce, rumo = Math.atan2(-e.tx * l, e.ty * l), n = 3 + ((r() * 3) | 0), tom = TONS[(r() * 4) | 0];
        for (let m = 0; m < n; m++) {
          const ao = Math.atan2(e.y - oy, e.x - ox), vies = (m - (n - 1) / 2) * 0.42 + (r() - 0.5) * 0.35, sai = base ? (base.collider || 14) * 0.7 : 0, r0 = 4.2 + 4.6 * r(), comp = (base ? bd : nasce) + e.w * (0.3 + 1.5 * r());
          const pts = corre(chao, r, ox + Math.cos(ao + vies) * sai + (base ? 0 : e.tx * (m - 1) * 16), oy + Math.sin(ao + vies) * sai + (base ? 0 : e.ty * (m - 1) * 16), ao + vies, comp, r0, 0.7, (x, y) => (naPoca(x, y) || naAgua(x, y) || fogo(x, y) ? null : rumo + vies * 0.8));
          tubo(M, pts, tom);
          // forquilha
          if (pts.length > 12 && r() < 0.75) { const q = pts[(pts.length * (0.3 + 0.3 * r())) | 0], lf = r() < 0.5 ? 1 : -1; tubo(M, corre(chao, r, q[0], q[2], rumo + lf * 0.9, comp * (0.3 + 0.3 * r()), q[3] * 0.62, 0.5, (x, y) => (naPoca(x, y) || naAgua(x, y) || fogo(x, y) ? null : rumo + lf * 0.7)), tom); }
        }
        yield;
      }
    }
  }
  // barranco do rio: raízes lavadas que saem da beirada e descem coladas na terra até a água
  const queda = tr && tr.queda, G = 64;
  for (let j = 0; j < lado / G; j++) {
    yield;
    for (let i = 0; i < lado / G; i++) {
      const x = x0 + (i + r()) * G, y = y0 + (j + r()) * G, s = r(), h = field.H(x, y);
      if (h < 13 || h > 66 || s < 0.42 || (queda && Math.hypot(x - queda[0], y - queda[1]) < 440)) continue;
      let gx = field.H(x + 26, y) - field.H(x - 26, y), gy = field.H(x, y + 26) - field.H(x, y - 26); const g = Math.hypot(gx, gy);
      if (g < 12) continue;
      gx /= -g; gy /= -g; // para onde desce
      if (field.H(x + gx * 62, y + gy * 62) > 1 || (tr && tr.margem(x, y) < 30)) continue;
      const n = 3 + ((r() * 5) | 0), tom = TONS[(r() * 4) | 0], desce = (px, py, t, z) => {
        if (z < -14) return null;
        const a = chao.z(px + 12, py) - chao.z(px - 12, py), b = chao.z(px, py + 12) - chao.z(px, py - 12);
        return Math.hypot(a, b) < 1.5 ? Math.atan2(gy, gx) : Math.atan2(-b, -a);
      };
      for (let m = 0; m < n; m++) {
        const lt = (r() - 0.5) * 46, tr0 = 10 + 44 * r(), a = Math.atan2(gy, gx) + (r() - 0.5) * 2.2, r0 = 0.7 + 2.3 * r() * r() + (m === 0 ? 1.6 * r() : 0);
        const pts = corre(chao, r, x - gx * tr0 - gy * lt, y - gy * tr0 + gx * lt, a, 95 + 70 * r(), r0, Math.min(0.6, r0 * 0.6), desce, 1 + 3 * r() * r(), 0.25);
        tubo(M, pts, tom);
        if (pts.length > 6 && r() < 0.7) { const q = pts[(pts.length * 0.4) | 0]; tubo(M, corre(chao, r, q[0], q[2], a + (r() < 0.5 ? 0.9 : -0.9), 50 + 40 * r(), q[3] * 0.6, 0.35, desce, 1, 0.25), tom); }
      }
    }
  }
  // radicelas penduradas por baixo da beirada, onde a água levou a terra
  for (const b of beiras) {
    if (b.a < 9 || r() > 0.16) continue;
    for (let m = 0, n = 2 + ((r() * 5) | 0); m < n; m++) {
      const l = 4 + 17 * r() * r(), rc = (r() - 0.8) * b.a * 0.35, la = (r() - 0.5) * 5, x = b.x + rc * b.ox - la * b.oy, y = b.y + rc * b.oy + la * b.ox, f = r() * 6.3, g = 0.18 + 0.4 * r() * r(), pts = [];
      for (let k = 0; k < 6; k++) { const t = k / 5; pts.push([x + Math.sin(f + t * 4) * l * 0.2 * t, b.z + 3 - (l + 3) * t, y + Math.cos(f * 1.7 + t * 3) * l * 0.2 * t, g * (1 - 0.7 * t), 0.8]); }
      tubo(M, pts, [0.42, 0.32, 0.22]);
    }
  }
  if (!M.i.length) return null;
  const geo = new THREE.BufferGeometry(), nv = M.p.length / 3;
  for (const [k, a, n] of [['position', M.p, 3], ['normal', M.n, 3], ['uv', M.u, 2], ['color', M.c, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  geo.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(M.i, 1) : new THREE.Uint16BufferAttribute(M.i, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, casca());
  mesh.receiveShadow = mesh.castShadow = true;
  mesh.name = 'raizes';
  return mesh;
}

/** Um grão de raiz que fica sempre na cena: na abertura, segura o material e a sombra mesmo sem pedaço com raiz por perto. */
export function moldeDeRaiz() {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
  const m = new THREE.Mesh(g, casca());
  m.castShadow = m.receiveShadow = true; m.visible = false; m.name = 'molde-raiz';
  return m;
}

let mat = null;
function casca() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ map: TEX.casca_escura, normalMap: TEX.casca_escura_nr, normalScale: new THREE.Vector2(1.5, -1.5), roughness: 0.85, vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMolhado = climaUniforms.uMolhado;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMolhado;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.18, 0.95, 0.74), diffuseColor.rgb, 0.30) * 0.95 * mix(1.0, 0.5, uMolhado) + vec3(0.034, 0.024, 0.015) * vColor * mix(1.0, 0.5, uMolhado);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.42, uMolhado);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.75; reflectedLight.indirectSpecular *= 0.25;');
  };
  mat.customProgramCacheKey = () => 'raizesDoChao';
  return mat;
}

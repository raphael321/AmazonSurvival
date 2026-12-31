import { topoDaTora } from './coleta.js';
import * as THREE from 'three';
import { loadGlb } from './assets.js';
import { recorta } from './vista.js';
import { preparo } from './pelagem.js';
import { cartoesDeChama } from './incendio.js';
import { windUniforms } from './wind.js';
import { CorpoLenda } from './corpo-lenda.js';

// Corpo do Boitatá: cobra de fogo de 12 m. O couro é carvão em escamas, com a brasa correndo por baixo; o lombo solta
// labaredas (as mesmas do fogo no mato) e os olhos são dois faróis. A espinha segue o rastro da cabeça: por onde ela
// passou, o corpo todo passa, sem escorregar de lado. Modelo em tools/bichos/lendas.py.

const { Vector3: V, Matrix4: M4 } = THREE, { clamp, lerp, smoothstep: sm } = THREE.MathUtils, v3 = (x, y, z) => new V(x, y, z);
const N = 44, PASSO = 13, LABAREDAS = 150, X = v3(1, 0, 0);
const _x = v3(), _y = v3(), _z = v3(), _m = new M4();
/** Meia grossura do corpo no osso i, a mesma conta do modelo. */
const grosso = (i) => { const t = (8 + i * PASSO - 14) / (N * PASSO); return Math.max(0.3, 8.6 + 6.8 * sm(t, 0, 0.34) - 14.6 * Math.max(0, (t - 0.42) / 0.58) ** 1.45); };

let pronto = null;
export async function preparaBoitata(base = '') { return (pronto ||= loadGlb(base, 'assets/bicho-boitata.glb')); }

function couroDeBrasa(m, D, U) {
  m.roughness = 0.55; m.envMapIntensity = 0.35; m.name = 'boitata';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uD: { value: D }, uTime: windUniforms.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uD;\nvarying vec3 vM;\nvarying float vFornalha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vM = (uD * vec4(position, 1.0)).xyz; vFornalha = color.a;');
    sh.fragmentShader = `varying vec3 vM;\nvarying float vFornalha;\nuniform float uTime, uForca;\nuniform highp sampler3D uGrao;\nvec4 escama; float calor; vec2 relevo;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    // escamas em losango, em volta do corpo e ao longo dele; na barriga, placas largas de través; na cabeça, plaquinhas irregulares
    float ang = atan(vM.z, vM.y) * 0.15915494, barriga = smoothstep(0.36, 0.40, abs(ang)) * step(vM.x, -4.0), cabeca = smoothstep(-9.0, -3.0, vM.x);
    vec3 torto = texture(uGrao, vM * 0.021).rgb - 0.5; float a = ang * 26.0 + torto.x * 0.9, b = vM.x / 4.6 + torto.y * 0.9; vec2 q = vec2(a + b, a - b), c = floor(q), f = fract(q) - 0.5;
    float d = max(abs(f.x), abs(f.y)), px = clamp(max(fwidth(vM.x), max(fwidth(vM.y), fwidth(vM.z))) / 3.4, 0.0, 1.0), h = fract(sin(dot(c, vec2(12.98, 78.23))) * 43758.5);
    vec2 incl = -4.0 * f; relevo = vec2(dot(incl, vec2(dFdx(ang) * 26.0 + dFdx(vM.x) / 4.6, dFdx(ang) * 26.0 - dFdx(vM.x) / 4.6)), dot(incl, vec2(dFdy(ang) * 26.0 + dFdy(vM.x) / 4.6, dFdy(ang) * 26.0 - dFdy(vM.x) / 4.6)));
    float pb = fract(vM.x / 5.2) - 0.5; d = mix(d, abs(pb), barriga); relevo = mix(relevo, -4.0 * pb * vec2(dFdx(vM.x), dFdy(vM.x)) / 5.2, barriga);
    if (cabeca > 0.0) {
      vec3 p = vec3(vM.x / 4.4, vM.y / 3.4, abs(vM.z) / 3.4), ip = floor(p - 0.5); float d1 = 9.0, d2 = 9.0; vec3 ce = p;
      for (int i = 0; i < 8; i++) { vec3 g = ip + vec3(i & 1, (i >> 1) & 1, i >> 2), k = fract(sin(vec3(dot(g, vec3(127.1, 311.7, 74.7)), dot(g, vec3(269.5, 183.3, 246.1)), dot(g, vec3(113.5, 271.9, 124.6)))) * 43758.5); vec3 o = g + 0.5 + (k - 0.5) * 0.7; float l = distance(p, o); if (l < d1) { d2 = d1; d1 = l; ce = o; } else d2 = min(d2, l); }
      d = mix(d, 0.5 - 0.42 * smoothstep(0.0, 0.42, d2 - d1), cabeca); vec3 gr = -2.6 * (p - ce) / vec3(4.4, 3.4, 3.4 * sign(vM.z + 1e-4)); relevo = mix(relevo, vec2(dot(gr, dFdx(vM)), dot(gr, dFdy(vM))), cabeca); h = mix(h, fract(ce.x * 7.7 + ce.y * 3.1), cabeca);
    }
    relevo = clamp(relevo, -0.7, 0.7) * (1.0 - px);
    // a brasa falha de fresta em fresta: acesa por igual, a escama vira uma rede
    // o calor corre por baixo do couro, em ondas que descem da cabeça para o rabo
    float n = texture(uGrao, vec3(vM.x * 0.010 + uTime * 0.16, vM.yz * 0.018)).r, n2 = texture(uGrao, vec3(vM.x * 0.045 + uTime * 0.05, vM.yz * 0.05)).a;
    calor = smoothstep(0.47, 0.72, n + 0.55 * (n2 - 0.5));
    float fresta = mix(smoothstep(0.43 - 0.13 * calor, 0.50, d), 0.10 + 0.16 * calor, px); calor *= uForca; float dorso = 1.0 - smoothstep(0.05, 0.33, abs(ang));
    escama = vec4(relevo, fresta, h);
    diffuseColor.rgb *= (0.6 + 1.1 * h) * (1.0 - 0.6 * fresta); diffuseColor.rgb += vec3(0.05, 0.045, 0.04) * n2 * (1.0 - fresta) * dorso; // cinza no lombo
    fresta *= 1.0 - smoothstep(0.15, 0.6, vFornalha); relevo *= 1.0 - 0.8 * smoothstep(0.15, 0.6, vFornalha); escama.xyz = vec3(relevo, fresta); // dentro da boca não há escama
    calor = max(calor * smoothstep(0.30, 0.62, texture(uGrao, vM * 0.085 + uTime * 0.02).r + 0.25 * calor), 0.012 * uForca) * (0.75 + 0.4 * dorso + 0.35 * barriga);
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.42 + 0.3 * escama.w, 0.95, escama.z);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 ex = dFdx(vViewPosition), ey = dFdy(vViewPosition), r1 = cross(ey, normal), r2 = cross(normal, ex); float det = dot(ex, r1);
    float hx = 0.55 * escama.x, hy = 0.55 * escama.y; vec3 nr = abs(det) * normal + sign(det) * (hx * r1 + hy * r2); if (dot(nr, nr) > 1e-20) normal = normalize(nr);
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float g = escama.z * calor, tr = texture(uGrao, vec3(vM.xy * 0.045, uTime * 0.30)).r, fundo = smoothstep(33.0, 4.0, vM.x), forn = vFornalha * uForca * (0.10 + 0.9 * fundo) * smoothstep(0.22, 0.75, tr + 0.25 * fundo);
    totalEmissiveRadiance += mix(vec3(0.55, 0.018, 0.0008), vec3(1.0, 0.16, 0.008), smoothstep(0.15, 0.9, g)) * (g * 0.46 + 0.008 * calor) + mix(vec3(0.7, 0.03, 0.001), vec3(1.0, 0.26, 0.018), forn) * forn * 0.75;
  }`);
  };
  m.customProgramCacheKey = () => 'boitata'; recorta(m);
}

export class CorpoBoitata extends CorpoLenda {
  constructor(scene, gltf, uGrao) {
    super(scene, gltf); this.U = { uGrao, uForca: { value: 1 } }; this.scene = scene;
    for (const o of this.malhas) {
      o.castShadow = o.receiveShadow = o.userData.move = true; o.frustumCulled = false;
      if (o.material.name === 'boitata') { const m = (o.material = o.material.clone()); couroDeBrasa(m, preparo(o, 1, X).D, this.U); } else { o.material.emissive.set('#ff4a0a'); o.material.emissiveIntensity = 0.05; recorta(o.material); }
    }
    const bola = new THREE.SphereGeometry(1, 20, 14); this.matOlho = new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 } },
      vertexShader: 'varying vec3 p, n, v; void main() { p = position; n = normalMatrix * normal; vec4 c = modelViewMatrix * vec4(position, 1.0); v = -c.xyz; gl_Position = projectionMatrix * c; }',
      // farol: miolo quase branco, borda de brasa e uma fenda de pé que mal aparece
      fragmentShader: 'varying vec3 p, n, v; uniform float uK; void main() { float f = max(0.0, dot(normalize(n), normalize(v))), fenda = smoothstep(0.07, 0.17, abs(p.x) + 0.12 * p.y * p.y); vec3 c = mix(vec3(1.0, 0.10, 0.006), vec3(1.5, 0.78, 0.22), smoothstep(0.25, 0.8, f)); c = mix(c, vec3(1.5, 0.95, 0.38), smoothstep(0.80, 1.0, f)); gl_FragColor = vec4(c * mix(0.03, 1.0, fenda) * (0.05 + 0.62 * uK), 1.0); }' });
    this.olhos = [1, -1].map((s) => { const o = new THREE.Mesh(bola, this.matOlho); o.scale.setScalar(2.6); o.position.set(14.2, 3.9, s * 6.9); o.userData.move = true; this.b.Cabeca.add(o); return o; });
    // o clarão em volta de cada olho; alfa 0 = só soma luz, porque a camada dos transparentes compõe pelo alfa
    this.matHalo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uK: { value: 1 } },
      vertexShader: 'varying vec2 q; uniform float uK; void main() { q = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * (6.0 + 4.0 * uK); c.z += 6.0; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'varying vec2 q; uniform float uK; void main() { float r = length(q); if (r > 1.0) discard; float g = pow(1.0 - r, 3.0) * 0.55 + 0.35 * pow(max(0.0, 1.0 - abs(q.y) * 14.0), 2.0) * (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.50, 0.16) * g * uK * 0.30, 0.0); }' });
    const cartao = new THREE.PlaneGeometry(2, 2); this.halos = this.olhos.map((o) => { const h = new THREE.Mesh(cartao, this.matHalo); h.layers.set(2); h.renderOrder = 5; h.position.copy(o.position).multiply(_x.set(1, 1, 1.25)); h.frustumCulled = false; this.b.Cabeca.add(h); return h; });
    this.chamas = cartoesDeChama(uGrao, LABAREDAS); scene.add(this.chamas); this.Pt = Array.from({ length: N + 1 }, () => v3()); this.rastro = null; this.S = 0;
  }
  dispose() { super.dispose(); this.scene.remove(this.chamas); }

  /** Ponto do rastro a uma distância s do começo do caminho. */
  noRastro(s, out) {
    const L = this.rastro; let i = this.cursor; while (i > 0 && L[i].s > s) i--; this.cursor = i; const a = L[i], b = L[Math.min(i + 1, L.length - 1)], k = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0;
    out.x = lerp(a.x, b.x, k); out.y = lerp(a.y, b.y, k); out.a = Math.atan2(b.y - a.y, b.x - a.x); out.sobe = lerp(a.h || 0, b.h || 0, k); return out;
  }

  /** d: { x, y, z, a, speed, t, ergue 0..1, olha (rad), boca 0..1, forca 0..1 (some e aparece), encara 0..1 } */
  update(d, world, dt) {
    this.t += dt; const t = this.t, S = (n, a, r) => this.vai(n, a, r, dt), b = this.b, forca = d.forca ?? 1;
    const chao = (x, y) => { const g = world.floorAt ? world.floorAt(x, y, d.z + 30) : 0; return isFinite(g) ? g : d.z; };
    // ---- rastro ----
    // tora ou pedra baixa no caminho: ela passa por cima. A altura se mede uma vez por ponto do rastro, olhando um pouco à frente para a subida ser rampa
    const monte = () => { let m = 0; if (world.physics) for (const k of [0, 22, 44]) { const x = d.x + Math.cos(d.a) * k, y = d.y + Math.sin(d.a) * k, h = world.field.H(x, y), g = Math.max(world.physics.groundAt(x, y, h + 60), topoDaTora(world, x, y)) - h; if (g > m && g < 90) m = g; } return m; };
    if (!this.rastro || Math.hypot(d.x - this.hx, d.y - this.hy) > 200) { this.rastro = []; for (let i = 170; i >= 0; i--) { const w = 0.5 * Math.sin(i * 0.02), r = i * 5; this.rastro.push({ x: d.x - Math.cos(d.a + w * 0.5) * r, y: d.y - Math.sin(d.a + w * 0.5) * r, s: (170 - i) * 5 }); } this.S = 850; this.hs = this.hm = 0; }
    else { const l = Math.hypot(d.x - this.hx, d.y - this.hy); this.S += l; const u = this.rastro.at(-1), w = this.rastro.at(-2); this.hs += clamp(this.hm - this.hs, -1.1 * l, 1.5 * l); if (this.S - w.s > 5) { this.hm = monte(); this.rastro.push({ x: d.x, y: d.y, s: this.S, h: this.hs }); } else { u.x = d.x; u.y = d.y; u.s = this.S; u.h = this.hs; } if (this.rastro.length > 400) this.rastro.splice(0, 160); }
    this.hx = d.x; this.hy = d.y;
    // ---- espinha: anda para trás pelo rastro, com o S da cobra preso ao chão ----
    const erg = S('ergue', d.ergue ?? 0.35, 3), alto = 62 * erg, P = this.Pt, q = {}; this.cursor = this.rastro.length - 1;
    const ponto = (D, out) => {
      const s = this.S - D; this.noRastro(s, q); const A = 21 * sm(D, 25, 150) * (1 - 0.45 * sm(D, 420, 620)), o = A * Math.sin(s * 0.0335) + 3 * Math.sin(t * 1.1 - D * 0.02) * sm(D, 20, 0) , x = q.x - Math.sin(q.a) * o, y = q.y + Math.cos(q.a) * o;
      const i = Math.min(N - 1, D / PASSO), sobe = alto * (1 - sm(D, 10, 70 + 95 * erg)) + (D < 60 ? 1.6 * Math.sin(t * 1.7 + D * 0.05) * erg : 0); return out.set(x, chao(x, y) + q.sobe + grosso(i) * 0.86 + sobe, y);
    };
    let D = 0; ponto(0, P[0]); const cand = v3(), ant = v3();
    for (let i = 1; i <= N; i++) { ant.copy(P[i - 1]); let n = 0; do { D += 2.6; ponto(D, cand); n++; } while (cand.distanceTo(P[i - 1]) < PASSO && n < 12); const l = cand.distanceTo(P[i - 1]) || 1; P[i].lerpVectors(P[i - 1], cand, Math.min(1.2, PASSO / l)); D -= 2.6 * clamp((l - PASSO) / 2.6, 0, 1); }
    // ---- ossos ----
    const O = this.group.position.copy(P[0]); this.group.updateMatrixWorld(true);
    const poe = (o, p, dir) => { _x.copy(dir).normalize(); _z.crossVectors(_x, _y.set(0, 1, 0)).normalize(); _y.crossVectors(_z, _x); o.position.copy(p).sub(O); o.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
    const tg = v3(); for (let i = 0; i < N; i++) { tg.subVectors(P[Math.max(0, i - 1)], P[i + 1]); poe(b[`E${i}`], P[i], tg); }
    // cabeça: um passo à frente do primeiro osso, virada para quem ela olha
    const a = d.a + S('olha', clamp(d.olha || 0, -0.9, 0.9), 5), desce = -0.12 - 0.30 * erg * (d.encara ? 0.4 : 1) + 0.05 * Math.sin(t * 1.3), frente = v3(Math.cos(a) * Math.cos(desce), Math.sin(desce), Math.sin(a) * Math.cos(desce)), h = P[0].clone().addScaledVector(frente, 5).addScaledVector(tg.subVectors(P[0], P[1]).normalize(), 3);
    poe(b.Cabeca, h, frente); this.cabeca = h; const boca = S('boca', d.boca ?? 0.15, 9); this.giraOsso('Queixo', 0, 0, 0.17 - 0.62 * boca - 0.04 * boca * Math.sin(t * 23));
    // ---- fogo do lombo ----
    this.U.uForca.value = forca * (0.9 + 0.12 * Math.sin(t * 7.3) * Math.sin(t * 2.9)); const enc = S('encara', d.encara || 0, 4); this.matHalo.uniforms.uK.value = forca * (0.55 + 0.75 * enc); this.matOlho.uniforms.uK.value = forca * (0.8 + 0.6 * enc);
    const { aF, aG } = this.chamas.geometry.attributes; let n = 0;
    for (let k = 0; k < LABAREDAS; k++) {
      const u = 1.2 + (k / LABAREDAS) * (N - 3), i = Math.floor(u), f = u - i, r = grosso(u), s = ((k * 0.61803) % 1), lado = ((k * 0.381966) % 1) - 0.5, o = b[`E${i}`], sobeH = lerp(0.55, 1.15, sm(u, 0, 14)) * lerp(1, 0.35, sm(u, 26, N)); if (forca < 0.03) break;
      _x.lerpVectors(P[i], P[i + 1], f); _z.set(0, 0, 1).applyQuaternion(o.quaternion); _x.addScaledVector(_z, lado * r * 0.9); _x.addScaledVector(_z.set(0, 1, 0).applyQuaternion(o.quaternion), r * (0.80 - 1.1 * lado * lado)); _x.y -= 2;
      aF.array.set([_x.x, _x.y, _x.z, s], n * 4); aG.array.set([(21 + 24 * s) * sobeH * (0.4 + 0.6 * forca), (8 + 7 * ((k * 0.7548) % 1)) * lerp(1, 0.6, sm(u, 26, N)), forca * 0.95, 0], n * 4); n++;
    }
    aF.needsUpdate = aG.needsUpdate = true; this.chamas.geometry.instanceCount = n; this.chamas.visible = n > 0;
  }
}

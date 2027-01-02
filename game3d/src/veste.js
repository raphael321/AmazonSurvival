import * as THREE from 'three';
import { climaUniforms } from './clima.js';
import { VISTA } from './vista.js';
import { talhaCalca } from './calca.js';

// Uso e tempo na pessoa: barro que sobe da barra da calça e da bota, manchas de suor e chuva no tecido,
// pele com poros, vermelhidão e barba por fazer. Tudo na pose de descanso, para não escorregar com o gesto.
const RUIDO = /* glsl */ `
float vH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vH(i), vH(i + vec3(1, 0, 0)), f.x), mix(vH(i + vec3(0, 1, 0)), vH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(vH(i + vec3(0, 0, 1)), vH(i + vec3(1, 0, 1)), f.x), mix(vH(i + vec3(0, 1, 1)), vH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// a altura vira relevo pela derivada na tela
vec3 vRelevo(vec3 n, float h) { vec3 x = dFdx(vViewPosition), y = dFdy(vViewPosition), a = cross(y, n), b = cross(n, x); float d = dot(x, a);
  vec3 r = abs(d) * n - sign(d) * (dFdx(h) * a + dFdy(h) * b); return dot(r, r) > 1e-20 ? normalize(r) : n; }`;

const TECIDO = {
  cor: /* glsl */ `
  float mancha = vN(vP * 9.0) * 0.6 + vN(vP * 31.0) * 0.4, fino = vN(vP * 140.0);
  float barro = clamp(smoothstep(0.50, 0.02, vP.y + (vN(vP * 14.0) - 0.45) * 0.62) * 1.1 * smoothstep(0.30, 0.55, mancha + 0.35 * smoothstep(0.25, 0.0, vP.y)) + smoothstep(0.60, 0.74, mancha) * 0.5, 0.0, 0.88) * (0.6 + 0.4 * fino);
  float encard = smoothstep(0.42, 0.62, vN(vP * 5.0 + 3.0)); // encardido em áreas grandes
  // suor: gola, meio das costas e axilas
  float suor = max(exp(-pow(vP.x / 0.10, 2.0)) * smoothstep(1.12, 1.40, vP.y), smoothstep(0.10, 0.03, length(vec2(abs(vP.x) - 0.17, vP.y - 1.36)))) * smoothstep(0.25, 0.55, mancha);
  float umido = clamp(max(uMolhado * 1.25 - 0.55 * mancha + 0.3 * smoothstep(1.05, 1.5, vP.y), suor * 0.75), 0.0, 1.0); // a chuva pega primeiro os ombros
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.46 + 0.62 * mancha) * mix(vec3(1.0), vec3(0.80, 0.74, 0.62), encard), vec3(0.125, 0.078, 0.042) * (0.7 + 0.6 * fino), barro);
  umido = max(umido, uRio.y * smoothstep(0.05, -0.05, vP.y - uRio.x * (0.35 + 0.65 * uRio.y) + (mancha - 0.5) * 0.16));
  diffuseColor.rgb *= mix(1.0, 0.36, umido);`,
  aspereza: 'roughnessFactor = mix(clamp(roughnessFactor + barro * 0.15, 0.0, 1.0), 0.46 + 0.25 * fino, umido * 0.85);',
  relevo: 'normal = vRelevo(normal, (vN(vP * 34.0) * 0.0035 + barro * vN(vP * 60.0) * 0.003) * 48.0);',
};
// calça (malha de calca.js): costuras com pontos, joelho reforçado e gasto, bolso, sombra no fundo da dobra
const CALCA = (cargo) => ({
  cor: /* glsl */ `
  float volta = atan(vCalca.x, vCalca.y), arco = volta * 0.088, pxT = max(length(fwidth(vP)), 1e-5), perto = 1.0 - smoothstep(0.0012, 0.0040, pxT);
  float alturaC = 0.0, linha = 0.0, funda = 0.0;
${cargo ? `  { // costura de fora e de dentro: rebaixo e dois pespontos
    float dF = abs(abs(arco) - 0.138), pes = 0.0; funda = exp(-pow(dF / 0.0016, 2.0)) * step(vP.y, 0.95);
    linha = exp(-pow((dF - 0.0050) / 0.0009, 2.0)) * smoothstep(0.25, 0.45, abs(fract(vP.y / 0.0052) - 0.5) * 2.0);
    // joelho reforçado: remendo de pano com pesponto em volta
    vec2 j = abs(vec2(arco, vP.y - 0.535)) - vec2(0.074, 0.092); float dJ = max(j.x, j.y);
    linha = max(linha, exp(-pow((dJ + 0.0050) / 0.0009, 2.0)) * smoothstep(0.25, 0.45, abs(fract((j.x > j.y ? vP.y : arco) / 0.0052) - 0.5) * 2.0));
    funda = max(funda, exp(-pow(dJ / 0.0014, 2.0))); alturaC += 0.0010 * smoothstep(0.001, -0.001, dJ);
    // bolso de cargo no lado de fora: contorno, aba e botão
    vec2 b = vec2(arco - 0.149, vP.y); float dB = max(abs(b.x) - 0.066, abs(b.y - 0.679) - 0.079), aba = abs(b.y - 0.712);
    funda = max(funda, max(exp(-pow(dB / 0.0022, 2.0)), step(dB, 0.0) * exp(-pow(min(0.0, b.y - 0.712) / 0.0035, 2.0)) * step(b.y, 0.713)));
    linha = max(linha, step(dB, -0.002) * exp(-pow((dB + 0.0055) / 0.0009, 2.0)) * smoothstep(0.25, 0.45, abs(fract((b.x + b.y) / 0.0052) - 0.5) * 2.0));
    linha = max(linha, step(dB, -0.004) * exp(-pow((b.y - 0.7175) / 0.0009, 2.0)) * smoothstep(0.25, 0.45, abs(fract(b.x / 0.0052) - 0.5) * 2.0));
    float bot = length(vec2(abs(b.x) - 0.040, b.y - 0.728)); alturaC += 0.0016 * smoothstep(0.0072, 0.0060, bot); funda = max(funda, exp(-pow((bot - 0.0078) / 0.0012, 2.0)));
  }` : ''}
  // trama do pano, com o quadriculado do tecido antirrasgo
  vec2 tr = vec2(arco, vP.y); vec2 rip = abs(fract(tr / 0.0065) - 0.5);
  float trama = (sin(tr.x * 5200.0) * sin(tr.y * 5200.0) * 0.5 + ${cargo ? '1.4 * smoothstep(0.42, 0.49, max(rip.x, rip.y))' : 'sin((tr.x + tr.y) * 3600.0) * 0.6'}) * (1.0 - smoothstep(0.0003, 0.0011, pxT));
  // gasto: o lombo da dobra, o joelho e a borda do bolso desbotam; o fundo guarda a cor e a sujeira
  float gasto = clamp((1.0 - vCalca.z) * 0.30 + 0.75 * exp(-pow((vP.y - 0.545) / 0.07, 2.0)) * smoothstep(0.1, 0.9, vCalca.y) + 0.35 * funda, 0.0, 1.0) * smoothstep(0.25, 0.65, vN(vP * 26.0) * 0.6 + vN(vP * 90.0) * 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + vec3(0.020, 0.018, 0.012), gasto);
  diffuseColor.rgb *= (1.0 - 0.60 * vCalca.z * vCalca.z) * (1.0 - 0.55 * funda * perto) * (1.0 + 0.10 * trama);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + vec3(0.02, 0.017, 0.010), linha * perto * 0.7);
` + TECIDO.cor,
  aspereza: TECIDO.aspereza,
  relevo: 'normal = vRelevo(normal, (vN(vP * 34.0) * 0.0022 + barro * vN(vP * 60.0) * 0.003 + (alturaC - 0.0016 * funda + 0.0006 * linha) * perto + trama * 0.00010) * 48.0);',
});
const PELE = (barba) => ({
  cor: /* glsl */ `
  float mancha = vN(vP * 38.0) * 0.6 + vN(vP * 95.0) * 0.4, fino = vN(vP * 420.0), topo = uTopo - vP.y; // topo = distância ao alto da cabeça, em metros
  float rosto = smoothstep(0.07, 0.11, vP.z) * step(topo, 0.32);
  float maca = rosto * exp(-pow((topo - 0.150) / 0.025, 2.0)) * smoothstep(0.012, 0.04, abs(vP.x));
  float queixo = ${barba} * step(topo, 0.30) * smoothstep(0.160, 0.188, topo) * smoothstep(0.262, 0.225, topo) * smoothstep(0.03, 0.08, vP.z);
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.66) * vec3(0.86, 0.90, 0.93); // o acabamento da imagem puxa a pele para o laranja: aqui ela sai mais parda
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.80, 0.77), mancha * 0.95);
  { // raiz do cabelo: a cor desbota em fios curtos na testa, na têmpora e na nuca
    float fr = vN(vec3(vP.x * 620.0, vP.y * 150.0, vP.z * 380.0)), raiz = smoothstep(0.021, 0.004, vCab + 0.012 * (fr - 0.45));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.016, 0.012), raiz * (0.55 + 0.45 * fr));
  }
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.80, 0.74), maca * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.50, 0.52), queixo * (0.45 + 0.5 * fino));
  float molhada = max(uMolhado, uRio.y * step(vP.y, uRio.x));
  float suor = mix(0.25, 1.0, molhada) * smoothstep(0.35, 0.75, mancha + 0.2 * rosto);`,
  aspereza: 'roughnessFactor = mix(0.60 + 0.08 * fino, 0.36, suor * 0.7);',
  relevo: 'normal = vRelevo(normal, (vN(vP * 420.0) * 0.00012 + vN(vP * 150.0) * 0.00028) * 48.0);',
});
const CABELO = {
  cor: /* glsl */ `
  float fio = vN(vec3(vP.x * 520.0, vP.y * 60.0, vP.z * 90.0)), mecha = vN(vP * vec3(110.0, 26.0, 40.0));
  diffuseColor.rgb = mix(vec3(0.014, 0.010, 0.008), vec3(0.055, 0.036, 0.024), fio * mecha);
  diffuseColor.a -= (1.0 - smoothstep(0.15, 0.6, fio * 0.7 + mecha * 0.5)) * smoothstep(0.98, 0.7, diffuseColor.a);
  if (diffuseColor.a < 0.12 + 0.76 * vIgn()) discard;`,
  aspereza: 'roughnessFactor = mix(0.70, 0.40, max(max(uMolhado, uRio.y * step(1.6, uRio.x)) * 0.8, mecha * 0.4));',
  relevo: 'normal = vRelevo(normal, (fio * 0.0011 + mecha * 0.0035) * 48.0);',
};

const PELOS = { cor: '\n  if (diffuseColor.a * 1.5 < 0.10 + 0.80 * vIgn()) discard;\n  diffuseColor.rgb *= 0.35;', aspereza: 'roughnessFactor = 0.75;', relevo: '' };
// bota de couro engraxado e gasto: ponta e dobra mais claras, barro na sola e em respingos
const COURO = {
  cor: /* glsl */ `
  float mancha = vN(vP * 26.0) * 0.6 + vN(vP * 80.0) * 0.4, fino = vN(vP * 340.0), claro = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  float vinco = smoothstep(0.60, 0.86, vN(vec3(vP.x * 30.0, vP.y * 150.0, vP.z * 60.0))) * smoothstep(0.34, 0.12, vP.y);
  diffuseColor.rgb = vec3(0.110, 0.062, 0.034) * (0.45 + 1.9 * claro) * (0.70 + 0.55 * mancha) * (1.0 - 0.45 * vinco) * (0.88 + 0.24 * fino);
  float barro = clamp(smoothstep(0.075, 0.02, vP.y + (mancha - 0.5) * 0.09) + 0.8 * smoothstep(0.56, 0.66, vN(vP * 34.0 + 7.0)) * smoothstep(0.36, 0.05, vP.y), 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.092, 0.052) * (0.65 + 0.6 * fino), barro);
  float umido = max(uMolhado, uRio.y * smoothstep(0.03, -0.03, vP.y - uRio.x));
  diffuseColor.rgb *= mix(1.0, 0.58, umido);`,
  aspereza: 'roughnessFactor = mix(mix(0.46 + 0.16 * mancha, 0.92, barro), 0.24, umido * 0.8);',
  relevo: 'normal = vRelevo(normal, (vinco * 0.0011 + fino * 0.00022 + barro * mancha * 0.0022) * 48.0);',
};

/**
 * Fios soltos por cima da casca do cabelo, presos à cabeça: quebram a silhueta de capacete.
 * H = pontos do cabelo em metros, corpo em pé de frente para +Z.
 */
export function fios(malha, H, topo, cabeca) {
  const preso = /rabo/.test(malha.material.name), idx = malha.geometry.index.array, N = preso ? 600 : 1500, // cabelo preso: poucos fios, puxados para trás
     p = [], nor = [], cor = [], ind = [];
  let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const V = (...a) => new THREE.Vector3(...a), eixo = V(0, topo - 0.115, 0); eixo.z = H.reduce((t, v) => t + v.z, 0) / H.length;
  const A = [0]; const tri = idx.length / 3;
  for (let i = 0; i < tri; i++) { const a = H[idx[i * 3]], b = H[idx[i * 3 + 1]], c = H[idx[i * 3 + 2]]; A.push(A[i] + b.clone().sub(a).cross(c.clone().sub(a)).length()); }
  for (let k = 0; k < N; k++) {
    const q = R() * A[tri]; let lo = 0, hi = tri; while (lo + 1 < hi) { const m = (lo + hi) >> 1; A[m] <= q ? lo = m : hi = m; }
    let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
    const [a, b, c] = [0, 1, 2].map((j) => H[idx[lo * 3 + j]]), o = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), w);
    const n = o.clone().sub(eixo).normalize();
    // cai para trás e para baixo, com redemoinho; perto da testa o fio sobe e vai para a frente
    const frente = THREE.MathUtils.smoothstep(n.z, 0.15, 0.75), dir = (preso ? V((R() - 0.5) * 0.3 - n.x * 0.3, 0.1, -1) : V((R() - 0.5) * 0.9 + n.x * 0.4, -0.75 + 1.0 * frente * n.y, -0.55 + 1.15 * frente)).addScaledVector(n, 0.05); dir.addScaledVector(n, -dir.dot(n)).normalize();
    const longe = 0.012 + 0.017 * R() * (0.5 + 0.5 * Math.max(0, n.y)), alto = (0.18 + 0.42 * R()) * (preso ? 0.35 : 1), larg = 0.0011 + 0.0012 * R(), lado = dir.clone().cross(n).normalize(), t0 = 0.55 + 0.75 * R(), base = p.length / 3;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3, c0 = o.clone().addScaledVector(dir, longe * t).addScaledVector(n, longe * alto * Math.sin(t * 2.2) - 0.0012), l = larg * (1 - t * 0.85);
      for (const m of [-1, 1]) { const v = c0.clone().addScaledVector(lado, m * l); p.push(v.x, v.y, v.z); nor.push(n.x + lado.x * m * 0.5, n.y + lado.y * m * 0.5, n.z + lado.z * m * 0.5); const g = t0 * (0.75 + 0.6 * t); cor.push(0.030 * g, 0.021 * g, 0.015 * g); }
      if (i < 3) { const e = base + i * 2; ind.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(ind);
  // do corpo em pé (metros) para o osso da cabeça
  const i = malha.skeleton.bones.indexOf(cabeca);
  if (i < 0) return null;
  g.applyMatrix4(malha.skeleton.boneInverses[i].clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(malha.skeleton.boneInverses[0]).invert()));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'fios', vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
  m.material.envMapIntensity = 0.3; m.frustumCulled = false; m.receiveShadow = true;
  return m;
}

/** Aplica ao material de uma malha com esqueleto. 'topo' = altura da cabeça em metros. */
export function veste(o, topo, homem, rio, olhos) {
  const m = o.material, n = m.name;
  if (m.userData.veste) return;
  m.userData.veste = true;
  const cabeca = /^corpo|cilios/.test(n) && olhos;
  if (/sobrancelha/.test(n)) m.color.set('#4a3526');
  if (/sobrancelha|cabelo|cilios/.test(n)) m.alphaTest = 0; // a borda é desfeita no pontilhado, não cortada
  const p = /^corpo/.test(n) ? PELE(homem ? '1.0' : '0.0') : /cabelo/.test(n) ? CABELO : /olhos/.test(n) ? null : /bota/.test(n) ? COURO : /sobrancelha|cilios/.test(n) ? PELOS : /calca|jeans/.test(n) ? CALCA(/calca/.test(n)) : TECIDO;
  const calca = /calca|jeans/.test(n);
  if (calca) talhaCalca(o, { niveis: /calca/.test(n) ? 3 : 1, cargo: /calca/.test(n), forca: /calca/.test(n) ? 1 : 0.22 });
  if (!p) return;
  // a posição do arquivo é comprimida (-1 a 1); a inversa do osso raiz a leva a metros, com Z para cima
  const rep = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(o.skeleton.boneInverses[0]);
  const U = { uRepV: { value: rep }, uTopo: { value: topo }, uMolhado: climaUniforms.uMolhado, uRio: { value: rio || new THREE.Vector2() }, uQuadroV: VISTA.uQuadro, uOlhoA: { value: olhos ? olhos[0] : new THREE.Vector3(9, 9, 9) }, uOlhoB: { value: olhos ? olhos[1] : new THREE.Vector3(9, 9, 9) }, uVolta: { value: rep.clone().invert() } };
  const temCab = /^corpo/.test(n) && !!o.geometry.attributes.aCabelo;
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uRepV, uVolta;\nuniform vec3 uOlhoA, uOlhoB;\nvarying vec3 vP;\nvarying float vCab;' + (temCab ? '\nattribute float aCabelo;' : '') + (calca ? '\nattribute vec3 aCalca;\nvarying vec3 vCalca;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>
  vP = (uRepV * vec4(position, 1.0)).xyz; vCab = ${temCab ? 'aCabelo' : '1.0'};${calca ? ' vCalca = aCalca;' : ''}${cabeca ? `
  { // pálpebra de cima mais baixa: o olhar deixa de ser arregalado
    vec3 oE = vP.x > 0.0 ? uOlhoA : uOlhoB, dE = vP - oE;
    float cai = exp(-pow(dE.x / 0.0150, 4.0)) * smoothstep(-0.0005, 0.0035, dE.y) * smoothstep(0.0170, 0.0070, dE.y) * smoothstep(-0.022, -0.012, dE.z);
    transformed += (uVolta * vec4(0.0, -0.0026 * cai, 0.0006 * cai, 0.0)).xyz;
  }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTopo, uMolhado, uQuadroV;\nuniform vec2 uRio;\nvarying vec3 vP;\nvarying float vCab;${calca ? '\nvarying vec3 vCalca;' : ''}\nfloat vIgn() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadroV * 5.588238, vec2(0.06711056, 0.00583715)))); }`)
      .replace('void main() {', `${RUIDO}\nvoid main() {`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + p.cor)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  ' + p.aspereza)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  ' + p.relevo);
  };
  m.customProgramCacheKey = () => chave() + '|veste3' + n + homem + temCab + !!cabeca;
}

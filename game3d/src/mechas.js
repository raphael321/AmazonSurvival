import * as THREE from 'three';
import { preparo } from './pelagem.js';
import { uMolhadoBicho } from './tempo-bicho.js';
import { recorta } from './vista.js';
import { luzPropria, noBreu } from './pele.js';

// Pelo comprido e cabelo: milhares de mechas finas plantadas na pele, cada uma uma fita que nasce para fora, tomba com o
// peso e se desfia na ponta. As camadas de pelagem.js não passam de um dedo de comprimento; aqui a mecha desenha a silhueta.
// Tudo é feito uma vez, na abertura, a partir da malha do bicho; cada mecha segue os ossos do ponto onde nasceu.

const sorteio = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * mesh: pele com ossos · escala: modelo → jogo · frente: para onde o bicho olha.
 * peso: quanto a ponta desce, em unidades, quando o osso aponta a mecha para cima
 * n = quantas mechas · passos = trechos de cada fita · brasa = quanto a ponta acende (cabelo do Curupira)
 * receita({ p, n, pelo, sorte, base, osso }) devolve null (nada nasce ali) ou { compr, larg, dir, levanta, cai, cor, peso }, no espaço do modelo:
 *   dir = para onde o pelo é penteado · levanta = quanto nasce para fora · cai = quanto o peso vence até a ponta · cor = [raiz, ponta] · peso = chance de nascer
 */
export function mechas(mesh, escala, frente, { n = 6000, passos = 4, receita, semente = 7, fios = 7, desfia = 1, balanco = 0.05, brasa = 0, peso = 0 }) {
  const { D } = preparo(mesh, escala, frente), inv = D.clone().invert(), g0 = mesh.geometry, P = g0.attributes.position, N = g0.attributes.normal, C = g0.attributes.color, I = g0.index, R = sorteio(semente);
  const ND = new THREE.Matrix3().getNormalMatrix(D), NI = new THREE.Matrix3().getNormalMatrix(inv);
  const pos = [], nor = [], nt = P.count, V = (i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(D);
  for (let i = 0; i < nt; i++) { pos.push(V(i)); nor.push(new THREE.Vector3().fromBufferAttribute(N, i).applyMatrix3(ND).normalize()); }
  // sorteio de pontos pela área dos triângulos
  const T = I.count / 3, soma = new Float32Array(T), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(); let total = 0;
  for (let t = 0; t < T; t++) { const a = I.getX(t * 3), b = I.getX(t * 3 + 1), c = I.getX(t * 3 + 2); total += e1.subVectors(pos[b], pos[a]).cross(e2.subVectors(pos[c], pos[a])).length() / 2; soma[t] = total; }
  const vp = [], vn = [], vt = [], vc = [], vm = [], si = [], sw = [], ix = [], JI = g0.attributes.skinIndex, JW = g0.attributes.skinWeight;
  const p = new THREE.Vector3(), no = new THREE.Vector3(), lado = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3(), tan = new THREE.Vector3(), v = new THREE.Vector3(), BAIXO = new THREE.Vector3(0, -1, 0);
  let feitas = 0;
  for (let k = 0; k < n; k++) {
    const alvo = R() * total; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (soma[m] < alvo) lo = m + 1; else hi = m; }
    let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
    const a = I.getX(lo * 3), b = I.getX(lo * 3 + 1), c = I.getX(lo * 3 + 2), s = 1 - u - w;
    p.set(0, 0, 0).addScaledVector(pos[a], s).addScaledVector(pos[b], u).addScaledVector(pos[c], w);
    no.set(0, 0, 0).addScaledVector(nor[a], s).addScaledVector(nor[b], u).addScaledVector(nor[c], w).normalize();
    const pelo = C && C.itemSize === 4 ? C.getW(a) * s + C.getW(b) * u + C.getW(c) * w : 1;
    let forte = -1, qual = 0; for (let j = 0; j < 4; j++) { const f = JW.getComponent(a, j); if (f > forte) { forte = f; qual = JI.getComponent(a, j); } }
    const base = C ? [C.getX(a), C.getY(a), C.getZ(a)] : [0.2, 0.1, 0.05];
    const r = receita({ p, n: no, pelo, sorte: R, base, osso: mesh.skeleton.bones[qual].name }); if (!r || R() > (r.peso ?? 1)) continue;
    const compr = r.compr * (0.7 + 0.6 * R()), larg = r.larg * (0.7 + 0.6 * R()), raiz = r.cor[0], ponta = r.cor[1], tom = 0.72 + 0.56 * R();
    // penteado: a direção pedida, rente à pele, com um pouco de desordem
    dir.copy(r.dir); dir.addScaledVector(no, -dir.dot(no)); if (dir.lengthSq() < 1e-6) dir.set(R() - 0.5, R() - 0.5, R() - 0.5); dir.normalize();
    dir.x += (R() - 0.5) * 0.55; dir.y += (R() - 0.5) * 0.35; dir.z += (R() - 0.5) * 0.55; dir.addScaledVector(no, r.levanta ?? 0.5).normalize();
    lado.crossVectors(dir, no).normalize(); const giro = (R() - 0.5) * 1.1; lado.applyAxisAngle(dir, giro);
    // ossos do ponto: os quatro que mais pesam no triângulo
    const M = new Map(); for (const [i, f] of [[a, s], [b, u], [c, w]]) for (let j = 0; j < 4; j++) { const wj = JW.getComponent(i, j) * f; if (wj > 0) M.set(JI.getComponent(i, j), (M.get(JI.getComponent(i, j)) || 0) + wj); }
    const O = [...M].sort((x, y) => y[1] - x[1]).slice(0, 4), so = O.reduce((x, y) => x + y[1], 0) || 1; while (O.length < 4) O.push([0, 0]);
    const o = vp.length / 3, sr = R(); q.copy(p).addScaledVector(no, -0.25); tan.copy(dir);
    for (let i = 0; i <= passos; i++) {
      const f = i / passos, l = larg * (f < 0.15 ? 0.75 + f * 1.7 : 1) * (1 - 0.62 * f * f);
      nn.copy(no).addScaledVector(tan, -no.dot(tan)).normalize().lerp(no, 0.5).normalize();
      for (const z of [-1, 1]) {
        v.copy(q).addScaledVector(lado, z * l * 0.5).applyMatrix4(inv); vp.push(v.x, v.y, v.z);
        v.copy(nn).addScaledVector(lado, z * 0.35).normalize().applyMatrix3(NI).normalize(); vn.push(v.x, v.y, v.z);
        v.copy(tan).transformDirection(inv); vt.push(v.x, v.y, v.z);
        const m = (0.55 + 0.45 * Math.min(1, f * 2.2)) * tom; for (let h = 0; h < 3; h++) vc.push((raiz[h] + (ponta[h] - raiz[h]) * f * f) * m);
        vm.push(z * 0.5 + 0.5, f, sr); for (const [j, wj] of O) { si.push(j); sw.push(wj / so); }
      }
      if (i < passos) { const j = o + i * 2; ix.push(j, j + 1, j + 3, j, j + 3, j + 2); }
      // o peso vence aos poucos, e a mecha não entra na pele
      tan.addScaledVector(BAIXO, ((r.cai ?? 1) * 1.6) / passos); const den = tan.dot(no); if (den < 0.06) tan.addScaledVector(no, 0.06 - den); tan.normalize();
      q.addScaledVector(tan, compr / passos);
    }
    feitas++;
  }
  const g = new THREE.BufferGeometry(), F = (L, t) => new THREE.Float32BufferAttribute(L, t);
  g.setAttribute('position', F(vp, 3)); g.setAttribute('normal', F(vn, 3)); g.setAttribute('aTan', F(vt, 3)); g.setAttribute('color', F(vc, 3)); g.setAttribute('aMecha', F(vm, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', F(sw, 4)); g.setIndex(ix);
  const o = new THREE.SkinnedMesh(g, material(fios, desfia, balanco / preparo(mesh, escala, frente).k * escala, brasa, peso));
  o.bind(mesh.skeleton, mesh.bindMatrix); o.bindMode = mesh.bindMode; o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale);
  o.castShadow = o.receiveShadow = true; o.userData.move = true; o.userData.mechas = feitas; o.boundingSphere = mesh.boundingSphere; o.frustumCulled = !!mesh.boundingSphere;
  mesh.parent.add(o);
  return o;
}

/** Escurece a pele debaixo do pelo (alfa da cor do vértice), para o vão entre as mechas ler como sombra. Chamar depois de `mechas`. */
export function sombreia(mesh, quanto, de, ate) {
  const g = mesh.geometry, C = g.attributes.color; if (C?.itemSize !== 4 || g.userData.sombreada) return; g.userData.sombreada = true;
  const D = new Float32Array(C.count * 4); for (let i = 0; i < C.count; i++) { const k = 1 + (quanto - 1) * THREE.MathUtils.smoothstep(C.getW(i), de, ate); D.set([C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k, C.getW(i)], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(D, 4));
}

const uTempo = { value: 0 };
export const mexeMechas = (t) => { uTempo.value = t; };

function material(fios, desfia, balanco, brasa, peso) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.2, side: THREE.DoubleSide });
  Object.assign(m, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.name = 'mechas';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uMolhado: uMolhadoBicho, uTempo, uFios: { value: fios }, uDesfia: { value: desfia }, uBalanco: { value: balanco }, uPeso: { value: peso }, uBrasa: { value: brasa } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aTan, aMecha;\nuniform float uTempo, uBalanco, uPeso;\nvarying vec3 vFioT, vMecha;\nvarying float vAlt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vMecha = aMecha; vAlt = aMecha.y;
  { float s = aMecha.z * 40.0, f = aMecha.y * aMecha.y; transformed += vec3(sin(uTempo * 1.7 + s), 0.3 * sin(uTempo * 2.3 + s * 1.3), cos(uTempo * 1.4 + s * 0.7)) * f * uBalanco; }
  vec3 fioT = aTan;
#ifdef USE_SKINNING
  fioT = (bindMatrixInverse * skinMatrix * bindMatrix * vec4(fioT, 0.0)).xyz;
#endif
  vFioT = normalMatrix * fioT;`)
      // com o osso virado para cima, o peso ainda puxa a ponta para o chão
      .replace('#include <project_vertex>', '{ vec3 w = normalize((modelMatrix * vec4(fioT, 0.0)).xyz); float cai = clamp(w.y + 0.55, 0.0, 1.0); transformed += (inverse(modelMatrix) * vec4(0.0, -uPeso * cai * aMecha.y * aMecha.y, 0.0, 0.0)).xyz; }\n#include <project_vertex>');
    sh.fragmentShader = 'varying vec3 vFioT, vMecha;\nvarying float vAlt;\nuniform float uMolhado, uFios, uDesfia, uBrasa;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  // a fita vira fios: cada coluna tem o seu tamanho e o seu tom, e o vão entre elas cresce até a ponta
  float cx = vMecha.x * uFios, col = floor(cx), h1 = fract(sin(col * 12.9898 + vMecha.z * 437.23) * 43758.5453), h2 = fract(h1 * 57.31);
  float px = max(fwidth(cx), 1e-3), junto = smoothstep(0.35, 1.0, px); // de longe os fios se fundem
  float larg = 0.52 - (0.36 - 0.12 * uMolhado) * vAlt * uDesfia, beira = abs(fract(cx) - 0.5 - (h2 - 0.5) * 0.2);
  float fio = 1.0 - smoothstep(larg - px * 0.5, larg + px * 0.5, beira), fim = 1.0 - smoothstep(-0.06, 0.02, vAlt - (0.62 + 0.38 * h1));
  // fundida, a mecha é uma língua que afina até um fio, torta para um lado, e não uma tira de ponta reta
  float mx = abs(vMecha.x * 2.0 - 1.0 - (vMecha.z - 0.5) * 1.1 * vAlt * vAlt), afina = 1.0 - smoothstep(-0.16, 0.16, mx - 1.12 * (1.0 - pow(vAlt, 1.5)));
  float cobre = mix(fio * fim, afina, junto) * smoothstep(0.0, 0.06, vAlt + 0.04);
  if (cobre < 0.3) discard;
  diffuseColor.rgb *= mix(0.72 + 0.56 * h2, 0.82 + 0.36 * h2, junto) * (1.0 - 0.38 * uMolhado);
  diffuseColor.a = cobre;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * uBrasa * vAlt * vAlt * (0.4 + 0.9 * h2);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.5, uMolhado);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);') // a fita tem dois lados, o pelo não: a luz é a da pele de onde ele nasce
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  { float c = mix(0.35, 1.08, sqrt(vAlt)); reflectedLight.indirectDiffuse *= c; reflectedLight.indirectSpecular *= c; }');
    luzPropria(sh, 'pelo'); noBreu(sh);
  };
  m.customProgramCacheKey = () => 'mechas';
  recorta(m);
  return m;
}

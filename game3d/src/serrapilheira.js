import * as THREE from 'three';
import { TEX } from './texturas.js';
import { Tapete } from './tapete.js';
import { NR_LE, NR_USA, NORMAL_MACIA, CEU_REFLETIDO } from './materia.js';
import { climaUniforms } from './clima.js';
import { windUniforms, WIND_GLSL } from './wind.js';
import { rastroUniforms, RASTRO_GLSL } from './rastro.js';
import { queimaUniforms, QUEIMA_GLSL } from './queima.js';
import { rng } from '../../game/src/engine/math.js';

// Serrapilheira: folhas secas curvadas, gravetos e brotos no chão da mata, em volta do personagem.
// É o que tira o chão do "papel de parede": tem volume, pega luz e sombra.
const CEL = 128, POR_CEL = 820;
export const folhasSettings = { radius: 820, density: 1 };

// folha dobrada na nervura e arqueada; UV na folha única do atlas (folhagem.webp)
function folha() {
  const P = [], U = [], I = [], S = 3;
  for (let i = 0; i <= S; i++) for (const w of [-0.5, 0, 0.5]) {
    const t = i / S;
    P.push(t, Math.abs(w) * 0.22 - 0.16 * (2 * t - 1) ** 2, w);
    U.push(0.03 + 0.445 * t, 0.874 + w * 0.215);
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; I.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  // de longe a curva da folha não aparece: 6 e depois 2 triângulos
  for (let i = 0; i < S; i++) { const a = i * 3; I.push(a, a + 2, a + 5, a, a + 5, a + 3); }
  I.push(0, 2, S * 3 + 2, 0, S * 3 + 2, S * 3);
  g.setIndex(I);
  return g;
}

export class Serrapilheira {
  constructor(scene, world) {
    this.world = world;
    this.u = { uPe: { value: new THREE.Vector3() }, uRaio: { value: folhasSettings.radius } };
    const mat = new THREE.MeshStandardMaterial({ map: TEX.folhagem, normalMap: TEX.folhagem_nr, normalScale: new THREE.Vector2(0.9, -0.9), alphaTest: 0.4, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u, { uMolhado: climaUniforms.uMolhado }, windUniforms, rastroUniforms, queimaUniforms);
      // aB: comprimento, inclinação, tom, tipo (0 folha seca, 1 broto, 2 graveto)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${WIND_GLSL}${RASTRO_GLSL}${QUEIMA_GLSL}
attribute vec4 aA, aB;
uniform vec3 uPe;
uniform float uRaio, uMolhado;
varying vec2 vTT;
varying vec3 vQm;`).replace('#include <beginnormal_vertex>', /* glsl */ `
float cg = cos(aA.w), sg = sin(aA.w), ci = cos(aB.y), si = sin(aB.y);
vec3 eX = vec3(cg * ci, si, sg * ci), eZ = vec3(-sg, 0.0, cg), eY = normalize(cross(eZ, eX));
if (eY.y < 0.0) eY = -eY;
// folha seca encharcada murcha e cola no chão; curvada e lisa ela parecia seixo
float curva = aB.w > 0.5 ? 1.0 : 1.0 - 0.8 * uMolhado;
vec3 objectNormal = normalize(eY + (eZ * position.z * 0.9 + eX * (position.x - 0.5) * 0.7) * curva);
vTT = aB.zw;`).replace('#include <begin_vertex>', /* glsl */ `
float some = 1.0 - smoothstep(uRaio * 0.72, uRaio, distance(aA.xyz, uPe) * (0.85 + 0.3 * fract(aB.z * 7.7)));
some *= smoothstep(45.0, 95.0, distance(aA.xyz, cameraPosition)); // câmera rente ao chão: broto e folha colados na lente cobriam o jogador
vec4 qm = queima(aA.xz);
float qs = fract(aB.z * 37.7), qk = smoothstep(qs * 0.5, qs * 0.5 + 0.42, qm.x);
some *= mix(1.0, aB.w > 1.5 ? 1.0 : 0.62 + 0.25 * qs, qk); // encolhe ao virar carvão, não desaparece
vQm = vec3(qk, qm.y, qm.w);
float larg = aB.w > 1.5 ? 0.022 : aB.w > 0.5 ? 0.42 : 0.16 + 0.24 * fract(aB.z * 17.0);
vec3 lp = vec3(position.x, position.y * (aB.w > 1.5 ? 0.12 * sin(aB.z * 40.0) : aB.w > 0.5 ? 1.0 : 1.0 - 0.75 * uMolhado), position.z * larg) * aB.x * some;
vec3 transformed = aA.xyz + eX * lp.x + eY * lp.y + eZ * lp.z;
if (aB.w > 0.5 && aB.w < 1.5) transformed.xz += windAt(aA.xz) * position.x * position.x * 1.6 * (1.0 + 0.5 * sin(uTime * 2.6 + aA.x)) + cede(aA.xyz + vec3(0.0, 20.0, 0.0)) * 0.8 * position.x;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uMolhado;
varying vec2 vTT;
varying vec3 vQm;${QUEIMA_GLSL}`).replace('#include <map_fragment>', /* glsl */ `
vec4 ft = texture2D(map, vMapUv);
if (vTT.y > 1.5) ft = vec4(0.30, 0.30, 0.30, 1.0);
float fl = dot(ft.rgb, vec3(0.3, 0.6, 0.1)), t1 = fract(vTT.x * 31.7), t2 = fract(vTT.x * 57.3);
vec3 seca = mix(vec3(0.46, 0.25, 0.11), mix(vec3(0.78, 0.47, 0.20), vec3(0.40, 0.31, 0.21), t2), t1) * (0.30 + 0.85 * fract(vTT.x * 91.7));
seca = mix(seca, vec3(dot(seca, vec3(0.33))) * vec3(1.0, 0.93, 0.84), 0.5 * step(0.80, fract(vTT.x * 13.3))); // parte já ficou cinza ou preta
seca *= mix(1.0, 0.55, step(0.90, fract(vTT.x * 23.9)));
if (t1 > 0.985) seca = vec3(0.85, 0.56, 0.13);          // recém-caída, amarela
vec3 cor = vTT.y > 1.5 ? vec3(0.085, 0.058, 0.036) * (0.6 + 0.9 * t1) : vTT.y > 0.5 ? ft.rgb * mix(vec3(0.85, 0.95, 0.8), vec3(1.5, 1.35, 0.9), t1 * t1) : seca * (fl * 4.2 + 0.08);
if (vTT.y < 0.5) cor /= 1.0 + 3.0 * dot(cor, vec3(0.3, 0.6, 0.1)); // folha seca de verdade não passa de um terço de claridade
cor = carvao(cor, vQm.x, t1);
cor = mix(cor, vec3(0.27, 0.262, 0.245) * (0.5 + 0.8 * fl), smoothstep(0.7, 1.0, vQm.x) * step(0.66, t2) * (vTT.y > 1.5 ? 0.0 : 0.8)); // folha que virou cinza inteira
diffuseColor = vec4(cor * mix(1.0, vTT.y > 0.5 && vTT.y < 1.5 ? 0.7 : 0.42, uMolhado), ft.a);`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uQLuz.rgb * vQm.z + vec3(1.0, 0.19, 0.02) * uQLuz.w * vQm.x * smoothstep(0.08, 0.5, vQm.y) * step(0.5, fract(vTT.x * 77.0)) * smoothstep(0.02, 0.10, fl);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float dD = dot(reflectedLight.directDiffuse, vec3(0.3, 0.6, 0.1)), dS = dot(reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1)); reflectedLight.directSpecular *= min(1.0, 0.4 * dD / max(dS, 1e-5)); } // sem folha branca ao sol`)
        .replace('#include <normal_fragment_begin>', NORMAL_MACIA)
        .replace('#include <roughnessmap_fragment>', NR_LE('(vTT.y > 0.5 && vTT.y < 1.5 ? mix(1.0, 0.5, uMolhado) : mix(1.5, 1.0, uMolhado))'))
        .replace('#include <normal_fragment_maps>', NR_USA)
        .replace('#include <lights_fragment_maps>', CEU_REFLETIDO('mix(0.22, 0.10, uMolhado)'));
    };
    this.tapete = new Tapete(scene, { geo: folha(), mat, cel: CEL, porCel: POR_CEL, raioMax: folhasSettings.radius, lado: 2, niveis: [[0, 0, 36], [36, 36, 18], [125, 54, 6]] });
    this.mesh = this.tapete.mesh;
  }

  reset() { this.tapete.reset(); }

  preenche(ci, cj, poe) {
    const f = this.world.field, H = (x, y) => f.H(x, y);
    const r = rng(Math.imul(ci, 83492791) ^ Math.imul(cj, 29986577) ^ 0x3c6ef372);
    const um = (x, y, tam, inc, tipo, giro = r() * 6.283) => {
      // no barro da trilha sobram poucas folhas, mais nas bordas
      if (f.trilha !== null && f.trilha.peso(x, y) * 0.8 > r()) return;
      if (tipo === 1 && this.world.ocupado !== null && this.world.ocupado(x, y, 6)) return; // broto não fura o assoalho
      if (this.world.cave && this.world.cave.holeR && this.world.cave.inHole(x, y)) return; // ali o morro foi aberto: a folha ficava pendurada no teto do túnel
      const h = H(x, y), k = Math.max(4, tam * 0.6);
      if (h < 45 && Math.hypot(H(x + 9, y) - h, H(x, y + 9) - h) > 5.4) return; // barranco do rio: a parede avança sobre este ponto e a folha ficava parada no ar
      const sub = Math.atan2(H(x + Math.cos(giro) * k, y + Math.sin(giro) * k) - h, k); // deita na encosta
      poe(x, h + (tipo === 1 ? 0 : 0.7 + r() * 0.8), y, giro, tam, tipo === 1 ? inc : sub + inc, r(), tipo);
    };
    // montinhos: o ambiente é consultado uma vez por monte
    for (let m = 0; m < 15; m++) {
      const mx = (ci + r()) * CEL, my = (cj + r()) * CEL, q = r();
      const h = H(mx, my);
      if (h < 7 || h > f.rockH || f.slope(mx, my) > 0.9) continue;
      const hab = f.habitat(mx, my), k = hab === 'terra' ? 1 : hab === 'varzea' ? 0.95 : hab === 'buritizal' ? 0.7 : hab === 'praia' ? 0.5 : hab === 'clareira' ? 0.3 : 0;
      const n = Math.round(64 * k * folhasSettings.density * (0.35 + q));
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = (0.15 + r()) * 58; um(mx + Math.cos(a) * d, my + Math.sin(a) * d, 2.2 + r() ** 2.4 * 8.5, (r() - 0.4) * 0.32, 0); }
      if (k) for (let q2 = r() * 3.4 | 0; q2 >= 0; q2--) um(mx + (r() - 0.5) * 90, my + (r() - 0.5) * 90, 7 + r() ** 2 * 48, 0.02, 2); // gravetos
      // broto: roseta de folhas novas
      const bc = this.world.cave && this.world.cave.mouth, breu = bc && Math.hypot(mx - bc.x, my - bc.y) < 230; // no escuro da caverna não brota nada
      if (k > 0.5 && !breu && r() < 0.55) { const g = r() * 6.283, nf = 4 + (r() * 3 | 0), s = 7 + r() * r() * 22; for (let i = 0; i < nf; i++) um(mx + 9, my + 4, s * (0.8 + r() * 0.4), 0.25 + r() * 0.75, 1, g + i * 2.4); }
    }
  }

  update(px, py, pz, budgetMs = 1.5) {
    this.u.uPe.value.set(px, pz, py);
    this.u.uRaio.value = folhasSettings.radius;
    this.tapete.update(px, py, folhasSettings.radius, budgetMs, (i, j, poe) => this.preenche(i, j, poe));
  }
}

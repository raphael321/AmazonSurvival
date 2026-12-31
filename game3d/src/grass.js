import * as THREE from 'three';
import { windUniforms, WIND_GLSL } from './wind.js';
import { rastroUniforms, RASTRO_GLSL, encosta, passoRastro } from './rastro.js';
import { pegadas } from './pegadas.js';
import { climaUniforms } from './clima.js';
import { VISTA, SOB_CASCO } from './vista.js';
import { NORMAL_MACIA, CEU_REFLETIDO } from './materia.js';
import { queimaUniforms, QUEIMA_GLSL } from './queima.js';
import { Tapete } from './tapete.js';
import { Serrapilheira } from './serrapilheira.js';
import { rng } from '../../game/src/engine/math.js';

// Campo em volta do personagem: capim em touceiras presas ao mundo. A folha encolhe perto da borda
// do raio, dobra com o vento (mesmo campo Perlin), abre quando o personagem passa e recebe a sombra
// das árvores. As folhas caídas e os brotos (serrapilheira.js) andam junto.

const CELL = 128;
const TOUCEIRAS = 84, FOLHAS = 11; // por célula (densidade 1)

// quanto o vento já andou; sem isso a onda dispara quando ele muda de direção depois de muito tempo
const ANDOU = windUniforms.uWindDesl ? 'uWindDesl' : 'uWindDir * uTime';

export const grassSettings = { radius: 1050, density: 1, height: 1 };

// lâmina afinando em 3 segmentos (7 vértices, 5 triângulos); y vai de 0 a 1
function lamina() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.9, 0.35, 0, 0.9, 0.35, 0, -0.55, 0.72, 0, 0.55, 0.72, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, /* média */ 0, 1, 4, 4, 1, 5, 4, 5, 6, /* longe */ 0, 1, 6]);
  return g;
}

export class Grass {
  constructor(scene, world) {
    this.world = world;
    this.uniforms = { uPlayer: { value: new THREE.Vector3() }, uRadius: { value: 1 }, uHeight: { value: 1 } };
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, windUniforms, rastroUniforms, queimaUniforms, { uMolhado: climaUniforms.uMolhado, uCascos: VISTA.uCascos });
      // aB: altura, largura, tom da folha, tom da touceira
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${WIND_GLSL}${RASTRO_GLSL}${QUEIMA_GLSL}${SOB_CASCO}
uniform vec3 uPlayer;
uniform float uRadius, uHeight;
attribute vec4 aA, aB;
varying vec3 vCap;
varying vec4 vQm;`).replace('#include <beginnormal_vertex>', /* glsl */ `
float gc = cos(aA.w), gs = sin(aA.w), gt = position.y;
vec3 objectNormal = normalize(vec3(-gs * 0.45 + gc * position.x * 0.35, 1.0, gc * 0.45 + gs * position.x * 0.35));
vCap = vec3(gt, aB.zw);`).replace('#include <begin_vertex>', /* glsl */ `
float gd = length(aA.xz - uPlayer.xz);
float borda = 1.0 - smoothstep(uRadius * 0.72, uRadius, gd);
// longe, menos folhas, porém mais largas: mesmo tapete, metade do custo
float ralo = smoothstep(uRadius * 0.3, uRadius * 0.8, gd);
float vive = step(fract(aB.z * 7.31), 1.0 - 0.55 * ralo);
float gh = aB.x * uHeight * borda * vive * (1.0 - 0.93 * sobCasco(aA.xz)); // o casco amassa o capim
// queimada: cada folha arde na sua hora e sobra um toco preto, que depois brota
vec4 qm = queima(aA.xz);
float qs = fract(aB.z * 41.3 + aB.w * 17.7), qk = smoothstep(qs * 0.5, qs * 0.5 + 0.42, qm.x), broto = smoothstep(qs * 0.6, qs * 0.6 + 0.4, qm.z);
// o toco vira broto verde-claro ainda baixo e só então cresce; x negativo = broto tenro
float virou = smoothstep(0.0, 0.18, broto);
gh *= mix(1.0, mix(0.13 + 0.24 * qs * qs, 1.0, smoothstep(0.05, 1.0, broto) * (0.30 + 0.70 * qm.z)), qk);
vQm = vec4(qk * (1.0 - virou) - virou * smoothstep(0.02, 0.3, qm.x + 0.2 * step(0.01, qm.x)) * (1.0 - smoothstep(0.72, 1.0, qm.z)), qm.y, qs, qm.w);
vec3 gp = vec3(position.x * gc, 0.0, position.x * gs) * aB.y * (1.0 + 0.9 * ralo) * step(0.01, gh);
vec2 gw = windAt(aA.xz);
float onda = wNoise(aA.xz * 0.0035 - ${ANDOU} * 0.6), trem = wNoise(aA.xz * 0.02 + vec2(uTime * 0.9, uTime * 0.7)) * 0.12;
vec2 dobra = gw * (0.55 + 0.45 * onda + trem) * gh * 0.38 * gt * gt;
dobra += cede(aA.xyz + vec3(0.0, 22.0, 0.0)) * 1.25 * gt; // abre para quem passa e volta balançando
dobra += vec2(-gs, gc) * gt * gt * gh * (0.30 + 0.55 * fract(aB.z * 13.7)) * (1.0 + 0.25 * uMolhado); // cada folha arqueia para fora
vec3 transformed = aA.xyz + gp + vec3(dobra.x, gt * gh - length(dobra) * 0.42 * gt, dobra.y);`)
        .replace('uniform vec3 uPlayer;', 'uniform float uMolhado;\nuniform vec3 uPlayer;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uMolhado;
varying vec3 vCap;
varying vec4 vQm;${QUEIMA_GLSL}`).replace('#include <map_fragment>', /* glsl */ `
// base escura (sombra das vizinhas), ponta clara; touceiras de tons diferentes e folhas secas
vec3 verde = mix(vec3(0.088, 0.134, 0.040), vec3(0.158, 0.176, 0.060), vCap.z);
verde = mix(verde, vec3(0.40, 0.33, 0.145), smoothstep(0.72, 0.95, vCap.y) * 0.75);
verde = mix(verde, vec3(0.36, 0.31, 0.13), smoothstep(0.78, 1.0, vCap.x) * vCap.z * 0.6);
// estiagem: o capim doura da ponta para o pé, umas touceiras antes das outras
float palha = smoothstep(0.45, 1.0, uQueima.w * 0.95 + 0.30 * (vCap.z - 0.5) + 0.22 * (vCap.y - 0.5) + 0.20 * (vCap.x - 0.6));
verde = mix(verde, mix(vec3(0.40, 0.31, 0.12), vec3(0.50, 0.40, 0.19), vCap.y), palha * 0.86);
verde = mix(verde, mix(vec3(0.085, 0.175, 0.022), vec3(0.200, 0.330, 0.050), vCap.x), 0.85 * max(0.0, -vQm.x)); // broto novo
verde = carvao(verde, vQm.x, vQm.z);
verde = mix(verde, vec3(0.24, 0.23, 0.215), smoothstep(0.75, 1.0, vQm.x) * step(0.72, fract(vQm.z * 7.7)) * smoothstep(0.55, 1.0, vCap.x) * 0.7); // ponta de cinza
diffuseColor.rgb = verde * (0.10 + 0.92 * smoothstep(0.0, 0.95, vCap.x)) * mix(1.0, 0.72, uMolhado);`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uQLuz.rgb * vQm.w * (0.35 + 0.65 * vCap.x)
  + vec3(1.0, 0.20, 0.022) * uQLuz.w * max(0.0, vQm.x) * smoothstep(0.10, 0.6, vQm.y) * smoothstep(0.35, 1.0, vCap.x) * step(0.45, fract(vQm.z * 5.3));`)
        .replace('#include <normal_fragment_begin>', NORMAL_MACIA)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, roughness, vCap.x) * mix(1.0, 0.55, uMolhado);')
        .replace('#include <lights_fragment_maps>', CEU_REFLETIDO('0.22 * vCap.x'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  // sol atravessando a folha
  float olho = pow(max(0.0, dot(normalize(vViewPosition), -directLight.direction)), 3.0);
  reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.2, 1.25, 0.5) * (1.0 - max(0.0, vQm.x)) * (0.08 + 0.42 * olho) * vCap.x * RECIPROCAL_PI;
#endif`);
    };
    this.tapete = new Tapete(scene, { geo: lamina(), mat, cel: CELL, porCel: Math.round(TOUCEIRAS * FOLHAS * 1.0), raioMax: 1200, lado: 2, niveis: [[0, 0, 15], [120, 15, 9], [340, 24, 3]] });
    this.mesh = this.tapete.mesh;
    this.folhas = new Serrapilheira(scene, world);
  }

  reset() {
    this.tapete.reset();
    this.folhas.reset();
  }

  preenche(ci, cj, poe) {
    const f = this.world.field, rockH = f.rockH, r = rng(Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663) ^ 0x5bd1e995);
    const n = Math.round(TOUCEIRAS * Math.min(1, grassSettings.density));
    for (let k = 0; k < n; k++) {
      const x = (ci + r()) * CELL, y = (cj + r()) * CELL, tom = r(), viço = r(), sorte = r(), sem = r() * 1e9;
      const h = f.H(x, y);
      if (this.world.ocupado !== null && this.world.ocupado(x, y, 12)) continue;
      if (h < 5 || h > rockH) continue; // nada de capim na água, na lama da margem nem na rocha
      // trilha e poças: barro limpo no meio, capim ralo na borda
      if (f.trilha !== null) { const b = f.trilha.peso(x, y); if (b > 0.02 && (b > 0.55 || b * 1.6 + 0.25 > sorte)) continue; }
      const hab = f.habitat(x, y);
      if (hab === 'praia' || hab === 'serra' || hab === 'varzea' || hab === 'igapo') continue;
      // sub-bosque tem só 2–15% da luz: o capim rareia e encolhe na borda da mata, sem corte seco
      let borda = 1;
      if (hab === 'terra') { borda = 1 - (f.gen.forestAt(x / 64, y / 64) - f.gen.forestTh) / 0.10; if (borda * borda < sorte) continue; }
      if (f.slope(x, y) > 0.95) continue;
      const beira = h < 22 ? 1.5 : 1, alt = (15 + 34 * viço * viço) * beira * (0.3 + 0.7 * borda), q = rng(sem | 0);
      for (let i = 0; i < FOLHAS; i++) {
        const a = q() * 6.283, d = q() * (5 + alt * 0.28), gx = x + Math.cos(a) * d, gy = y + Math.sin(a) * d;
        // a folha se abre para fora da touceira
        poe(gx, f.H(gx, gy) - 1, gy, a - 1.571 + (q() - 0.5), alt * (0.55 + 0.65 * q()), 0.65 + 0.75 * q(), q(), tom);
      }
    }
  }

  update(px, py, pz, passo = null, budgetMs = 2.5) {
    const s = grassSettings;
    this.uniforms.uPlayer.value.set(px, pz, py);
    this.uniforms.uRadius.value = s.radius;
    this.uniforms.uHeight.value = s.height;
    const t = performance.now();
    encosta(this, px, py, pz);
    if (passo) for (const p of passo.pes) encosta(p, p.onde.x * passo.METRO, p.onde.z * passo.METRO, pz, 17); // a perna que avança sai de baixo do corpo
    passoRastro(px, py, (t - (this.antes || t)) / 1000);
    this.antes = t;
    pegadas(px, py, this.world.field, passo);
    this.tapete.update(px, py, s.radius, budgetMs, (i, j, poe) => this.preenche(i, j, poe));
    this.folhas.update(px, py, pz);
  }
}

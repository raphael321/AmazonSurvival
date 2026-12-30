import * as THREE from 'three';

// Velocidade de quem se mexe (pessoas, animais, objetos marcados com userData.move): cada malha ganha
// uma gêmea numa cena à parte, desenhada com a pose deste quadro e a do anterior. O resto do mundo é
// parado e sai só da profundidade. Resultado: quanto cada ponto andou na tela (0 a 1), alfa 1.
const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform mat4 uVP, uVPAnt, uMAnt;
varying vec4 vAgora, vAntes;
#ifdef USE_SKINNING
uniform highp sampler2D uOssosAnt;
uniform mat4 uBIAnt;
mat4 ossoAnt(const in float i) {
  int n = textureSize(uOssosAnt, 0).x, j = int(i) * 4, x = j % n, y = j / n;
  return mat4(texelFetch(uOssosAnt, ivec2(x, y), 0), texelFetch(uOssosAnt, ivec2(x + 1, y), 0), texelFetch(uOssosAnt, ivec2(x + 2, y), 0), texelFetch(uOssosAnt, ivec2(x + 3, y), 0));
}
#endif
void main() {
  vec4 p = vec4(position, 1.0), q = p;
  #ifdef USE_SKINNING
    vec4 b = bindMatrix * p;
    p = bindMatrixInverse * ((getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w) * b);
    q = uBIAnt * ((ossoAnt(skinIndex.x) * skinWeight.x + ossoAnt(skinIndex.y) * skinWeight.y + ossoAnt(skinIndex.z) * skinWeight.z + ossoAnt(skinIndex.w) * skinWeight.w) * b);
    p.w = q.w = 1.0;
  #endif
  vAgora = uVP * modelMatrix * p;
  vAntes = uVPAnt * uMAnt * q;
  gl_Position = projectionMatrix * modelViewMatrix * p;
}`;
const FRAG = 'varying vec4 vAgora, vAntes; void main() { gl_FragColor = vec4((vAgora.xy / vAgora.w - vAntes.xy / vAntes.w) * 0.5, 0.0, 1.0); }';

export class Movimento {
  constructor() {
    this.cena = new THREE.Scene();
    this.cena.matrixWorldAutoUpdate = false;
    this.gemeas = new Map();
    this.uVP = { value: new THREE.Matrix4() };
    this.uVPAnt = { value: new THREE.Matrix4() };
    // um molde com ossos e um sem, nunca descartados: sem eles, quando o último bicho sumia o shader ia junto, e o próximo parava o jogo compilando
    const g = new THREE.BufferGeometry(), zero = (n) => new THREE.Float32BufferAttribute(new Float32Array(3 * n), n);
    g.setAttribute('position', zero(3)); g.setAttribute('skinIndex', zero(4)); g.setAttribute('skinWeight', zero(4));
    const pele = new THREE.SkinnedMesh(g, this.material(new THREE.Matrix4()));
    pele.bind(new THREE.Skeleton([new THREE.Bone()]), new THREE.Matrix4());
    this.moldes = [pele, new THREE.Mesh(g, this.material(new THREE.Matrix4()))];
    for (const o of this.moldes) { o.frustumCulled = false; this.cena.add(o); }
    this.n = 0;
  }

  material(antes) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide, blending: THREE.NoBlending,
      uniforms: { uVP: this.uVP, uVPAnt: this.uVPAnt, uMAnt: { value: antes }, uOssosAnt: { value: null }, uBIAnt: { value: new THREE.Matrix4() } },
    });
  }

  procura(scene) {
    const vivas = new Set();
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !(o.isSkinnedMesh || o.userData.move) || o.userData.pelo) return; // pelo: vale a velocidade do corpo
      vivas.add(o);
      if (this.gemeas.has(o)) return;
      const m = this.material(o.matrixWorld.clone());
      const g = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m);
      g.frustumCulled = false; g.matrixAutoUpdate = false;
      if (o.isSkinnedMesh) { g.skeleton = o.skeleton; g.bindMode = o.bindMode; }
      this.cena.add(g);
      this.gemeas.set(o, g);
    });
    for (const [o, g] of this.gemeas) if (!vivas.has(o)) { this.cena.remove(g); g.material.uniforms.uOssosAnt.value?.dispose(); g.material.dispose(); this.gemeas.delete(o); }
  }

  /** Antes de desenhar: põe as gêmeas no lugar. Devolve quantas aparecem. */
  prepara(scene, camera) {
    if (this.n++ % 40 === 0) this.procura(scene);
    let vistas = 0;
    for (const [o, g] of this.gemeas) {
      let v = true;
      for (let p = o; p !== scene; p = p.parent) if (!p || !p.visible) { v = false; break; } // fora da cena também não aparece
      const e = o.matrixWorld.elements, c = camera.position;
      if (v && Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z) > 3500) v = false;
      g.visible = v && g.pronta === true;
      g.viva = v;
      if (!v) { g.pronta = false; continue; }
      g.matrixWorld.copy(o.matrixWorld);
      if (o.isSkinnedMesh) { g.bindMatrix.copy(o.bindMatrix); g.bindMatrixInverse.copy(o.bindMatrixInverse); }
      if (g.visible) vistas++;
    }
    return vistas;
  }

  /** Depois de desenhar: a pose de agora vira a anterior. */
  guarda() {
    for (const [o, g] of this.gemeas) {
      if (!g.viva) continue;
      const u = g.material.uniforms;
      u.uMAnt.value.copy(o.matrixWorld);
      if (o.isSkinnedMesh) {
        const s = o.skeleton, n = s.boneTexture;
        if (!n) continue;
        if (!u.uOssosAnt.value || u.uOssosAnt.value.image.width !== n.image.width) {
          u.uOssosAnt.value?.dispose();
          u.uOssosAnt.value = new THREE.DataTexture(new Float32Array(s.boneMatrices.length), n.image.width, n.image.height, THREE.RGBAFormat, THREE.FloatType);
        }
        u.uOssosAnt.value.image.data.set(s.boneMatrices);
        u.uOssosAnt.value.needsUpdate = true;
        u.uBIAnt.value.copy(o.bindMatrixInverse);
      }
      g.pronta = true;
    }
  }
}

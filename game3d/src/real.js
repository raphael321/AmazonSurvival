import * as THREE from 'three';
import { SKY } from './sky.js';

// Material realista (PBR) de pessoas e animais: relevo, aspereza e oclusão vêm das texturas; o
// reflexo do ambiente vem de um céu simples, assado uma vez ao abrir o jogo.

/** Céu, horizonte e chão da mata num mapa de reflexo pequeno. */
export function ambiente(renderer) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), p = g.attributes.position, c = [];
  const alto = new THREE.Color('#8fb4dd'), chao = new THREE.Color('#4a4a2c'), cor = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y > 0) cor.copy(SKY.horizon).lerp(alto, Math.sqrt(y)); else cor.copy(SKY.horizon).lerp(chao, Math.min(1, -y * 5));
    c.push(cor.r, cor.g, cor.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  s.add(new THREE.Mesh(g, m));
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.03).texture;
  pm.dispose(); g.dispose(); m.dispose();
  return t;
}

const pele = [];
/** Roupa, couro e pelo encharcados: mais escuros e mais lisos. */
export function molha(f) {
  for (const [m, r, c] of pele) { m.roughness = r * (1 - 0.42 * f); m.color.copy(c).multiplyScalar(1 - 0.24 * f); }
}

/** Ajusta o material que veio do .glb. 'recorte' > 0 = fios e bordas recortados pelo alfa. */
export function afinaMaterial(m, { recorte = 0 } = {}) {
  if (m.userData.afinado) return m;
  m.userData.afinado = true;
  pele.push([m, m.roughness, m.color.clone()]);
  if (m.map) m.map.anisotropy = 4;
  if (m.roughnessMap) { m.aoMap = m.roughnessMap; m.aoMapIntensity = 0.8; } // a oclusão vem no canal R
  // a luz do céu já vem da HemisphereLight: aqui fica o brilho, não uma segunda luz cheia
  m.envMapIntensity = m.metalness > 0.5 && !m.metalnessMap ? 1.6 : 0.3;
  if (recorte) { m.transparent = false; m.depthWrite = true; m.alphaTest = recorte; m.alphaToCoverage = false; m.side = THREE.DoubleSide; }
  return m;
}

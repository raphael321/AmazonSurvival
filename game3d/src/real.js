import * as THREE from 'three';

// Material realista (PBR) de pessoas e animais: relevo, aspereza e oclusão vêm das texturas; a
// luz e o reflexo do ambiente vêm do céu do momento (ambiente.js).

const pele = [];
/** Roupa, couro e pelo encharcados: mais escuros e mais lisos. */
export function molha(f) {
  for (const [m, r, c] of pele) { if (m.userData.veste) continue; // a roupa e a pele cuidam do próprio molhado (veste.js)
    m.roughness = r * (1 - 0.42 * f); m.color.copy(c).multiplyScalar(1 - 0.24 * f); }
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

import * as THREE from 'three';
import './nevoa.js'; // troca a névoa antes de qualquer material nascer

// Luz compartilhada pelos shaders próprios (água, capim, árvores distantes): a mesma conta do
// MeshLambertMaterial do three, para perto e longe terem exatamente a mesma cor.
export const LUZ = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color() },
  uSkyCol: { value: new THREE.Color() },
  uGroundCol: { value: new THREE.Color() },
};
export const LUZ_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol;
vec3 luzDifusa(vec3 n) {
  return (mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5) + uSunCol * max(0.0, dot(n, uSunDir))) * 0.318309886;
}`;
export function atualizaLuz(hemi, sun) {
  LUZ.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
  LUZ.uSkyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity);
  LUZ.uGroundCol.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
}

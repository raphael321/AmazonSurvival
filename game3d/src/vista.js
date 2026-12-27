import * as THREE from 'three';

// Recorte da vista: o que fica entre a câmera e o personagem some em pontilhado, num círculo em
// volta dele na tela. uAlvo = x, y, raio (px) e profundidade · uAlvoW = posição no mundo.
// uQuadro muda a cada quadro: somado ao pontilhado, o antisserrilhado temporal o desfaz.
export const VISTA = { uAlvo: { value: new THREE.Vector4(0, 0, 0, 1) }, uAlvoW: { value: new THREE.Vector3() }, uQuadro: { value: 0 } };

// aplica o recorte a um material comum do three (animais); encadeia com o shader que já houver
export function recorta(m) {
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.uAlvo = VISTA.uAlvo; sh.uniforms.uQuadro = VISTA.uQuadro;
    sh.fragmentShader = 'uniform vec4 uAlvo;\nuniform float uQuadro;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vViewPosition.z < uAlvo.w - 25.0) {
    float corte = smoothstep(0.55, 1.15, distance(gl_FragCoord.xy, uAlvo.xy) / uAlvo.z) + 0.06;
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715)))) > corte) discard;
  }`);
  };
  m.customProgramCacheKey = () => chave() + '|vista';
  return m;
}

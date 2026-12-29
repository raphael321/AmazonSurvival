import * as THREE from 'three';

// Recorte da vista: um BICHO entre a câmera e o personagem some em pontilhado, num círculo em volta
// dele na tela. uAlvo = x, y, raio (px) e profundidade. Planta não some mais (a câmera é que desvia).
// uQuadro muda a cada quadro: somado ao pontilhado, o antisserrilhado temporal o desfaz.
export const VISTA = { uAlvo: { value: new THREE.Vector4(0, 0, 0, 1) }, uQuadro: { value: 0 }, uBoca: { value: new THREE.Vector4(1e9, 1e9, 1, 0) }, uBocaAlto: { value: -1e9 }, uVista: { value: new THREE.Vector4(0, 0, 0, 0) } }; // uBoca: boca da caverna e para onde ela olha

// Mata entre a câmera e o personagem: a planta do chão se deita e o ramo que pende se ergue, só na faixa da vista.
// Para cima e para baixo, nunca para os lados: ao girar a câmera, a folha que cruza o eixo não salta de um lado ao outro.
export const CURVA_GLSL = /* glsl */ `
uniform vec4 uVista;
float curvaVista(vec3 p, float pende) {
  if (uVista.w <= 0.0) return 0.0;
  vec3 eixo = uVista.xyz - cameraPosition; float L = length(eixo); eixo /= L;
  vec3 q = p - cameraPosition; vec2 h = normalize(eixo.xz);
  float t = dot(q.xz, h) / max(length(eixo.xz), 0.2), lado = abs(q.x * h.y - q.z * h.x);
  float vista = cameraPosition.y + eixo.y * t, perto = clamp(t / L, 0.0, 1.0);
  if (pende > 0.5) {
    // a altura toda se redistribui: apertar só o que estava baixo fazia dos ramos um teto reto, e faixa estreita esticava a folha da borda
    float k = uVista.w * (1.0 - smoothstep(20.0, 135.0, lado)) * smoothstep(-90.0, 10.0, t) * (1.0 - smoothstep(L - 60.0, L + 40.0, t));
    float y = p.y - vista - 26.0 - 22.0 * perto; // acima (+) ou abaixo (-) do que precisa ficar livre
    return k * (y > -110.0 ? 110.0 * (1.0 - smoothstep(-110.0, 260.0, y)) : 110.0 * smoothstep(-290.0, -110.0, y));
  }
  float k = uVista.w * (1.0 - smoothstep(24.0, 90.0, lado)) * smoothstep(-20.0, 30.0, t) * (1.0 - smoothstep(L - 34.0, L - 6.0, t));
  return -k * 0.85 * max(0.0, p.y - (vista - 26.0 - 44.0 * perto));
}
`;

// Troca de detalhe sem salto: cada instância traz aTroca = quanto dela já deu lugar à outra versão.
// 0 = inteira · positivo t = saindo (perde a fração t dos pixels) · negativo t = entrando (ganha essa mesma fração).
const TROCA_V = 'attribute float aTroca;\nvarying float vTroca;\n';
const TROCA_F = 'uniform float uQuadro;\nvarying float vTroca;\n';
export const TROCA_CORTA = `
  if (vTroca != 0.0) {
    float gT = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715))));
    if (vTroca > 0.0 ? gT < vTroca : gT >= -vTroca) discard;
  }`;
/** Prepara um material instanciado do PropPool para a troca suave; encadeia com o shader que já houver. */
export function trocavel(m) {
  if (m.userData.trocavel) return m;
  m.userData.trocavel = true;
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.uQuadro = VISTA.uQuadro;
    sh.vertexShader = TROCA_V + sh.vertexShader.replace('void main() {', 'void main() {\n  vTroca = aTroca;');
    sh.fragmentShader = TROCA_F + sh.fragmentShader.replace(/uniform float uQuadro;|uniform float uTemCena, uQuadro;/, (t) => (t.includes('uTemCena') ? 'uniform float uTemCena;' : ''))
      .replace('void main() {', 'void main() {' + TROCA_CORTA);
  };
  m.customProgramCacheKey = () => chave() + '|troca';
  return m;
}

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

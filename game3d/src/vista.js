import * as THREE from 'three';

// Recorte da vista: um BICHO entre a câmera e o personagem some em pontilhado, num círculo em volta
// dele na tela. uAlvo = x, y, raio (px) e profundidade. Planta não some mais (a câmera é que desvia).
// uQuadro muda a cada quadro: somado ao pontilhado, o antisserrilhado temporal o desfaz.
export const VISTA = { uAlvo: { value: new THREE.Vector4(0, 0, 0, 1) }, uQuadro: { value: 0 }, uBoca: { value: new THREE.Vector4(1e9, 1e9, 1, 0) }, uBocaAlto: { value: -1e9 }, uVista: { value: new THREE.Vector4(0, 0, 0, 0) } }; // uBoca: boca da caverna e para onde ela olha

// Mata entre a câmera e o personagem. Nenhuma folha muda de forma: a planta do chão se inclina inteira a partir do pé
// (cada talo com as suas folhas), para o lado de fora da vista; na árvore, o galho se ergue e cada folha vai com ele,
// movida pelo centro. Mover vértice por vértice esticava as folhas em tiras.
export const CURVA_GLSL = /* glsl */ `
uniform vec4 uVista;
// quanto sobe o que pende da árvore no ponto p
float ergueVista(vec3 p) {
  if (uVista.w <= 0.0) return 0.0;
  vec3 eixo = uVista.xyz - cameraPosition; float L = length(eixo); eixo /= L;
  vec3 q = p - cameraPosition; vec2 h = normalize(eixo.xz);
  float t = dot(q.xz, h) / max(length(eixo.xz), 0.2), lado = abs(q.x * h.y - q.z * h.x);
  // a altura toda se redistribui: apertar só o que estava baixo fazia dos ramos um teto reto
  float k = uVista.w * (1.0 - smoothstep(25.0, 150.0, lado)) * smoothstep(-90.0, 10.0, t) * (1.0 - smoothstep(L - 60.0, L + 40.0, t));
  float y = p.y - (cameraPosition.y + eixo.y * t) - 26.0 - 22.0 * clamp(t / L, 0.0, 1.0); // acima (+) ou abaixo (-) do que precisa ficar livre
  return k * (y > -110.0 ? 110.0 * (1.0 - smoothstep(-110.0, 260.0, y)) : 110.0 * smoothstep(-290.0, -110.0, y));
}
// giro da planta do chão: xyz = eixo, w = ângulo. pe: onde o talo sai da terra; rumo: do pé até o alto dele
vec4 deitaVista(vec3 pe, vec3 rumo) {
  if (uVista.w <= 0.0 || rumo.y < 8.0) return vec4(1.0, 0.0, 0.0, 0.0);
  vec3 E = uVista.xyz - cameraPosition; float Lh = max(length(E.xz), 1.0); vec2 h = E.xz / Lh, n = vec2(-h.y, h.x), q = pe.xz - cameraPosition.xz;
  float t = dot(q, h), ld = dot(q, n), alto = ld + dot(rumo.xz, n), lat = ld * alto < 0.0 ? 0.0 : min(abs(ld), abs(alto));
  float k = uVista.w * (1.0 - smoothstep(30.0, 140.0, lat)) * smoothstep(-120.0, -20.0, t) * (1.0 - smoothstep(Lh - 60.0, Lh - 14.0, t));
  if (k <= 0.0) return vec4(1.0, 0.0, 0.0, 0.0);
  float perto = clamp(t / Lh, 0.0, 1.0), livre = cameraPosition.y + E.y * perto - pe.y - 18.0 - 40.0 * perto; // altura até onde a planta não tapa ninguém
  // abre como cortina, para fora da vista de cada lado; no meio, para o lado da câmera. A passagem de um lado ao outro é
  // larga e o peso do talo fica abaixo do resto: com a câmera girando, a planta não chicoteia
  float s = clamp(ld / 100.0, -1.0, 1.0); vec2 pende = rumo.xz / rumo.y;
  vec2 az = normalize(0.6 * pende / max(1.0, length(pende)) + n * s - h * (1.0 - abs(s)) + vec2(1e-4));
  float a = dot(rumo.xz, az), L = length(vec2(a, rumo.y));
  return vec4(az.y, 0.0, -az.x, max(0.0, atan(rumo.y, a) - asin(clamp(livre / L, 0.24, 1.0))) * k);
}
vec3 giraVista(vec3 v, vec4 g) { float c = cos(g.w), s = sin(g.w); return v * c + cross(g.xyz, v) * s + g.xyz * dot(g.xyz, v) * (1.0 - c); }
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
